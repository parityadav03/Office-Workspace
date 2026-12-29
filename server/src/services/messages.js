import { findLinks } from './links.js';
import { publishMessagingEvent } from './messaging-events.js';

export const KINDS = ['normal', 'issue', 'error', 'suggestion'];
// The body type of a line that nobody wrote, such as "Harbor Sports joined". Notes aren't unread or counted,
// and can't be replied to.
export const NOTE = 5;
const LINE_LENGTH = 200;

// A message in one line, for a reply that quotes it and for the list of chats: the start of the text or, without any,
// the names of the files and the folder. `message` is the name of its table in the query.
export const oneLine = (message) => `IF(${message}.body <> '', LEFT(${message}.body, ${LINE_LENGTH}), COALESCE(
              (SELECT LEFT(GROUP_CONCAT(DISTINCT COALESCE(SUBSTRING_INDEX(f.folder, '/', 1), f.file_name)
                 ORDER BY f.folder IS NOT NULL, f.id SEPARATOR ', '), ${LINE_LENGTH})
               FROM message_attachments f WHERE f.message_id = ${message}.id AND f.deleted_at IS NULL),
              'Deleted file'))`;

// Single files one by one, and a folder as a summary. A deleted one only tells who deleted it.
const FILES = `(SELECT JSON_ARRAYAGG(JSON_OBJECT(
               'id', CAST(f.id AS CHAR), 'name', IF(f.deleted_at IS NULL, f.file_name, NULL), 'type', f.mime_type,
               'size', f.size_bytes, 'deleted_by', IF(f.deleted_at IS NULL, NULL, COALESCE(deleter.name, 'a former member'))))
             FROM message_attachments f
             LEFT JOIN company_members deleter ON deleter.id = f.deleted_by
             WHERE f.message_id = m.id AND f.folder IS NULL)`;
const FOLDER = `(SELECT JSON_OBJECT(
               'name', SUBSTRING_INDEX(MIN(IF(f.deleted_at IS NULL, f.folder, NULL)), '/', 1),
               'files', SUM(f.deleted_at IS NULL), 'size', SUM(IF(f.deleted_at IS NULL, f.size_bytes, 0)),
               'deleted_by', IF(SUM(f.deleted_at IS NULL) > 0, NULL, SUBSTRING_INDEX(GROUP_CONCAT(
                 COALESCE(deleter.name, 'a former member') ORDER BY f.deleted_at DESC, f.id DESC SEPARATOR '\\n'), '\\n', 1)))
             FROM message_attachments f
             LEFT JOIN company_members deleter ON deleter.id = f.deleted_by
             WHERE f.message_id = m.id AND f.folder IS NOT NULL
             HAVING COUNT(*) > 0)`;

// What is read of a message `m`. It needs the tables in MESSAGE_NAMES.
// STRAIGHT_JOIN starts from a message's own mentions. Otherwise MySQL can go through every employee for each message.
export const MESSAGE_FIELDS = `m.id, m.sender_member_id AS sender_id, COALESCE(s.name, 'Former member') AS sender_name,
            sender_company.name AS sender_company, m.body, m.category, m.body_type, m.created_at,
            m.resolved_at, m.resolved_by, resolver.name AS resolved_by_name,
            (SELECT JSON_ARRAYAGG(JSON_OBJECT('id', CAST(person.id AS CHAR), 'name', person.name, 'company', employer.name))
             FROM message_mentions mention
             STRAIGHT_JOIN company_members person ON person.id = mention.member_id
             STRAIGHT_JOIN companies employer ON employer.id = person.company_id
             WHERE mention.message_id = m.id) AS mentions,
            IF(original.id IS NULL, NULL, JSON_OBJECT(
              'id', CAST(original.id AS CHAR), 'sender_id', CAST(original.sender_member_id AS CHAR),
              'sender_name', COALESCE(original_sender.name, 'Former member'), 'body', ${oneLine('original')}
            )) AS reply_to,
            ${FILES} AS files, ${FOLDER} AS folder`;
export const MESSAGE_NAMES = `LEFT JOIN company_members s ON s.id = m.sender_member_id
     LEFT JOIN companies sender_company ON sender_company.id = s.company_id
     LEFT JOIN company_members resolver ON resolver.id = m.resolved_by
     LEFT JOIN messages original ON original.id = m.reply_to_message_id AND original.conversation_id = m.conversation_id
     LEFT JOIN company_members original_sender ON original_sender.id = original.sender_member_id`;

export async function readMessage(db, id) {
  const [[row]] = await db.query(
    `SELECT ${MESSAGE_FIELDS} FROM messages m ${MESSAGE_NAMES} WHERE m.id = CAST(? AS UNSIGNED)`, [id]
  );
  return row;
}

// In a relationship, messages from before a company joined can be hidden from its people, up to the ID in `hidden_to`.
export const canSee = ({ hidden_to }, messageId) => BigInt(messageId) > BigInt(hidden_to);

// A message as this person sees it. A quote of a hidden message only tells that there is one.
export function presentMessage({ category, body_type, mentions, files, reply_to, ...message }, person) {
  return {
    ...message,
    kind: body_type === NOTE ? 'note' : KINDS[category - 1] ?? 'normal',
    mentions: mentions ?? [],
    links: findLinks(message.body),
    files: (files ?? []).sort((a, b) => a.id - b.id),
    reply_to: reply_to && !canSee(person, reply_to.id) ? { hidden: true } : reply_to,
    mine: message.sender_id === person.id,
  };
}

// Sends a saved message to the people in the chat, as each of them may see it.
export function deliverMessage(people, type, conversationId, row) {
  const readers = people.filter((person) => canSee(person, row.id));
  const quoteHidden = (person) => Boolean(row.reply_to) && !canSee(person, row.reply_to.id);
  for (const hidden of [false, true]) {
    const group = readers.filter((person) => quoteHidden(person) === hidden);
    if (!group.length) continue;
    // Delivery sets `mine` for each person, starting from the sender's copy.
    const message = { ...presentMessage(row, group[0]), mine: true };
    publishMessagingEvent(group.map(({ id }) => id), { type, conversationId, message });
  }
}

// Adds a note and returns it, to be delivered once everything is saved.
export async function addNote(db, chat, text) {
  const now = new Date();
  const [{ insertId }] = await db.query(
    'INSERT INTO messages (conversation_id, body_type, body, created_at, updated_at) VALUES (CAST(? AS UNSIGNED), ?, ?, ?, ?)',
    [chat, NOTE, text, now, now]
  );
  return readMessage(db, insertId);
}

// Up to which ID messages are hidden from a company that joins now: everything so far, or '0' if nobody wrote anything yet.
export async function hideSoFar(db, chat) {
  const [[{ id }]] = await db.query(
    'SELECT IF(SUM(body_type <> ?) > 0, MAX(id), 0) AS id FROM messages WHERE conversation_id = CAST(? AS UNSIGNED)', [NOTE, chat]
  );
  return String(id);
}
