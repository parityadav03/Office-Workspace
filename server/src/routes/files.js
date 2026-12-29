import { Router } from 'express';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { inTransaction, parseId, pool } from '../db.js';
import { canAccess, findChat } from '../services/access.js';
import { check, sendCheckErrors } from '../services/checks.js';
import { PROJECT_TEAM } from '../services/conversation-types.js';
import { clearUploads, openFile, openFolder, saveUpload } from '../services/files.js';
import { textAround } from '../services/links.js';
import { deliverMessage, presentMessage, readMessage } from '../services/messages.js';
import { activePeople } from '../services/participants.js';
import { report } from '../services/storage.js';

// Files, folders and links shared in chats. They follow the rules of the message they came with: only people in the
// chat can open them, and what is hidden from a company that joined later stays hidden here too.
const router = Router();
router.param('id', findChat);

const GONE = 'This file has been deleted.';

// Saves one file. It belongs to nobody's message until the uploader sends it with one.
router.post('/conversations/:id/files', async (req, res) => {
  const stopped = new AbortController();
  res.on('close', () => stopped.abort());
  try {
    res.status(201).json({ id: await saveUpload(req, { memberId: req.member.id, signal: stopped.signal }) });
  } catch (error) {
    if (!stopped.signal.aborted) throw error; // Otherwise nobody is waiting for a reply any more.
  }
});

// A message this person can see, and whether they may delete its files. Everyone may delete their own. In a team or
// project chat, its lead, admins and owner may delete everyone's. Nobody manages chats between coworkers.
// In a relationship, the owner who started it may delete everything. What they chose for a company counts for its people:
// with `none` they delete nothing, with `own` its owner and admins also what their company shared, with `all` everything.
async function findMessage(db, { conversationId, member }, value) {
  const [[message]] = await db.query(
    `SELECT m.id, m.sender_member_id AS sender_id, COALESCE(s.name, 'Former member') AS sender_name,
            company.name AS sender_company, m.created_at,
            CASE
              WHEN r.company_id = me.company_id AND me.is_owner THEN 1
              WHEN side.can_delete_files = 'none' THEN 0
              WHEN m.sender_member_id = me.id THEN 1
              WHEN side.can_delete_files = 'own' AND NOT (s.company_id <=> me.company_id) THEN 0
              ELSE (c.type = ${PROJECT_TEAM} OR c.team_id IS NOT NULL OR r.id IS NOT NULL)
                AND (me.is_owner OR COALESCE(tm.is_leader, pm.is_leader, 0) OR COALESCE(tm.is_admin, pm.is_admin, mine.is_admin))
            END AS can_delete
     FROM conversation_participants mine
     JOIN company_members me ON me.id = mine.member_id
     JOIN conversations c ON c.id = mine.conversation_id
     LEFT JOIN relationships r ON r.id = c.relationship_id
     LEFT JOIN relationship_companies side ON side.relationship_id = r.id AND side.company_id = me.company_id
     JOIN messages m ON m.conversation_id = c.id AND m.id > mine.hidden_to_message_id
     LEFT JOIN company_members s ON s.id = m.sender_member_id
     LEFT JOIN companies company ON company.id = s.company_id
     LEFT JOIN team_members tm ON tm.team_id = c.team_id AND tm.company_member_id = me.id
     LEFT JOIN project_members pm ON pm.project_id = c.project_id AND c.type = ${PROJECT_TEAM} AND pm.company_member_id = me.id
     WHERE mine.conversation_id = CAST(? AS UNSIGNED) AND mine.member_id = CAST(? AS UNSIGNED) AND m.id = CAST(? AS UNSIGNED)`,
    [conversationId, member.id, parseId(value) ?? '0']
  );
  check(message, 'Message not found', 404);
  return { ...message, can_delete: Number(message.can_delete) === 1 };
}

async function filesOf(db, messageId) {
  const [files] = await db.query(
    `SELECT id, file_name AS name, folder, mime_type AS type, size_bytes AS size, file_path
     FROM message_attachments WHERE message_id = CAST(? AS UNSIGNED) AND deleted_at IS NULL
     ORDER BY folder, IF(folder IS NULL, id, 0), file_name, id`,
    [messageId]
  );
  return files;
}

// What a message shared, for opening its files or its folder.
router.get('/conversations/:id/messages/:messageId/files', async (req, res) => {
  const message = await findMessage(pool, req, req.params.messageId);
  const files = await filesOf(pool, message.id);
  res.json({ ...message, files: files.map(({ file_path, size, ...file }) => ({ ...file, size: Number(size) })) });
});

// Sends the content of a file. Once it has started, a failure can only end the connection. The browser then reports
// that the download failed.
async function sendContent(res, content) {
  try {
    await pipeline(content, res);
  } catch (error) {
    if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE') report(error); // That one is a person who stopped it.
  }
}

// The folder that came with a message.
router.get('/conversations/:id/messages/:messageId/folder.zip', async (req, res) => {
  const message = await findMessage(pool, req, req.params.messageId);
  const files = (await filesOf(pool, message.id)).filter(({ folder }) => folder !== null);
  check(files.length, GONE, 404);
  const content = await openFolder(files.map(({ name, folder, size, file_path }) => (
    { name: `${folder}/${name}`, size: Number(size), file_path }
  )), message.created_at);
  res.attachment(`${files[0].folder.split('/')[0]}.zip`);
  res.set('Cache-Control', 'no-store');
  await sendContent(res, content);
});

// The content of one file. It always goes out as plain data. The browser is never asked to run or show it as a page.
router.get('/conversations/:id/files/:fileId', async (req, res) => {
  const [[file]] = await pool.query(
    `SELECT f.file_name, f.file_path
     FROM conversation_participants mine
     JOIN message_attachments f ON f.conversation_id = mine.conversation_id AND f.message_id > mine.hidden_to_message_id
     WHERE mine.conversation_id = CAST(? AS UNSIGNED) AND mine.member_id = CAST(? AS UNSIGNED)
       AND f.id = CAST(? AS UNSIGNED) AND f.deleted_at IS NULL`,
    [req.conversationId, req.member.id, parseId(req.params.fileId) ?? '0']
  );
  check(file, GONE, 404);
  // A browser may keep a copy, but has to ask each time whether this person can still have it. If so, that is the whole
  // answer: a file never changes, so its random name tells that the copy is right.
  res.set({ 'Cache-Control': 'private, no-cache', Vary: 'x-member-id', ETag: `"${path.basename(file.file_path)}"` });
  if (req.fresh) return res.status(304).end();
  const { stream, size } = await openFile(file.file_path).catch((error) => {
    res.removeHeader('ETag'); // What is sent now isn't the file.
    throw error;
  });
  res.attachment(file.file_name);
  res.set({ 'Content-Type': 'application/octet-stream', 'Content-Length': size, 'X-Content-Type-Options': 'nosniff' });
  await sendContent(res, stream);
});

// Deletes one file of a message or, without a fileId, its folder. The message stays and says who did it.
router.post('/conversations/:id/files/delete', async (req, res) => {
  const { messageId, fileId } = req.body ?? {};
  const one = fileId !== undefined;
  const { rows, people } = await inTransaction(async (db) => {
    // Lock the message first, so what is read next includes what someone else was just deleting.
    await db.query(
      'SELECT id FROM messages WHERE id = CAST(? AS UNSIGNED) AND conversation_id = CAST(? AS UNSIGNED) FOR UPDATE',
      [parseId(messageId) ?? '0', req.conversationId]
    );
    const message = await findMessage(db, req, messageId);
    check(message.can_delete, 'You don’t have permission to delete this.', 403);
    const files = (await filesOf(db, message.id)).filter(({ id, folder }) => (one ? id === parseId(fileId) : folder !== null));
    check(files.length, GONE, 404);
    const now = new Date();
    const ids = files.map(({ id }) => id);
    await db.query(
      'UPDATE message_attachments SET deleted_at = ?, deleted_by = CAST(? AS UNSIGNED), updated_at = ? WHERE id IN (?)',
      [now, req.member.id, now, ids]
    );
    // Without `created_at`, the clean-up deletes them.
    await db.query(
      `INSERT INTO message_uploads (member_id, file_path, mime_type, size_bytes)
       SELECT CAST(? AS UNSIGNED), file_path, mime_type, size_bytes FROM message_attachments WHERE id IN (?)`,
      [req.member.id, ids]
    );
    // A reply to a message without text quotes the names of its files.
    const [quotes] = await db.query(
      `SELECT reply.id FROM messages m JOIN messages reply ON reply.reply_to_message_id = m.id
       WHERE m.id = CAST(? AS UNSIGNED) AND m.body = ''`,
      [message.id]
    );
    const changed = [];
    for (const { id } of [message, ...quotes]) changed.push(await readMessage(db, id));
    return { rows: changed, people: await activePeople(db, req.conversationId) };
  });
  res.json(presentMessage(rows[0], people.find(({ id }) => id === req.member.id)));
  for (const row of rows) deliverMessage(people, 'message.changed', req.conversationId, row);
  clearUploads().catch(console.error); // Nobody can open the files any more, so nobody has to wait for this.
});

// Conditions for a search. `!` keeps % and _ in a word from being wildcards.
const like = (column) => `${column} LIKE ? ESCAPE '!'`;
const pattern = (word) => `%${word.replace(/[!%_]/g, '!$&')}%`;

// Each of the words has to be in at least one of the columns.
const everyWord = (words, columns) => ({
  sql: words.map(() => `AND (${columns.map(like).join(' OR ')})`).join(' '),
  values: words.flatMap((word) => columns.map(() => pattern(word))),
});

const FOLDER_NAME = "SUBSTRING_INDEX(f.folder, '/', 1)";
const visible = (table, item) => `FROM mine
       JOIN ${table} ${item} ON ${item}.conversation_id = mine.conversation_id AND ${item}.message_id > mine.hidden_to_message_id
       JOIN messages m ON m.id = ${item}.message_id
       LEFT JOIN company_members s ON s.id = m.sender_member_id`;

// Everything shared that this person can see and that has the words, in one chat or in all of theirs.
// `format` is what the filter goes by: folders, links, images, or the ending of the name such as ".pdf".
function findShared(memberId, chatId, words) {
  const file = everyWord(words, ['f.file_name', 's.name', 'f.folder']);
  const folder = everyWord(words, [FOLDER_NAME, 's.name']);
  const link = everyWord(words, ['l.url', 'm.body', 's.name']);
  // A word that is only in the folder's or the person's name would list everything in the folder.
  const byName = words.length ? `AND (f.folder IS NULL OR ${words.map(() => like('f.file_name')).join(' OR ')})` : '';
  return {
    sql: `WITH mine AS (
       SELECT p.conversation_id, p.hidden_to_message_id
       FROM conversation_participants p
       JOIN conversations c ON c.id = p.conversation_id AND c.type IN (1,2,4)
       WHERE p.member_id = CAST(? AS UNSIGNED) ${chatId ? 'AND p.conversation_id = CAST(? AS UNSIGNED)' : ''}
     ), found AS (
       SELECT 'file' AS kind, f.id, f.message_id, f.conversation_id, f.file_name AS name, f.folder, f.mime_type AS type,
              f.size_bytes AS size, 1 AS files, NULL AS text,
              m.sender_member_id AS sender_id, s.name AS sender_name, m.created_at,
              CASE WHEN f.mime_type LIKE 'image/%' THEN 'images'
                   WHEN f.file_name LIKE '%.%' THEN CONCAT('.', LOWER(SUBSTRING_INDEX(f.file_name, '.', -1)))
                   ELSE '' END AS format
       ${visible('message_attachments', 'f')}
       WHERE f.deleted_at IS NULL ${file.sql} ${byName}
       UNION ALL
       SELECT 'folder', MIN(f.id), f.message_id, f.conversation_id, MIN(${FOLDER_NAME}), NULL, NULL,
              SUM(f.size_bytes), COUNT(*), NULL, m.sender_member_id, s.name, m.created_at, 'folders'
       ${visible('message_attachments', 'f')}
       WHERE f.deleted_at IS NULL AND f.folder IS NOT NULL ${folder.sql}
       GROUP BY f.message_id, f.conversation_id, m.sender_member_id, s.name, m.created_at
       UNION ALL
       SELECT 'link', l.id, l.message_id, l.conversation_id, l.url, NULL, NULL, 0, 0, m.body,
              m.sender_member_id, s.name, m.created_at, 'links'
       ${visible('message_links', 'l')}
       WHERE TRUE ${link.sql}
     )`,
    values: [
      memberId, ...(chatId ? [chatId] : []),
      ...file.values, ...(byName ? words.map(pattern) : []), ...folder.values, ...link.values,
    ],
  };
}

// Folders, links and images first, then the formats that were shared the most, and last those only found in folders.
const FIRST = ['folders', 'links', 'images'];
const rank = ({ key }) => (FIRST.includes(key) ? FIRST.indexOf(key) : FIRST.length);
const byUse = (a, b) => rank(a) - rank(b) || b.alone - a.alone || b.total - a.total || a.key.localeCompare(b.key);

// The newest files, folders and links, with how many there are of each format. `q` holds words to search for,
// `format` narrows the list and `conversation` limits it to one chat. A folder counts as one, and its files are
// only listed when they are searched for.
router.get('/files', async (req, res) => {
  const { conversation, q, format, limit = '5' } = req.query;
  const chat = parseId(conversation);
  check(conversation === undefined || (chat && await canAccess(chat, req.member.id)), 'Conversation not found', 404);
  check(/^\d{1,3}$/.test(limit) && Number(limit) >= 1 && Number(limit) <= 200, 'Invalid number of files');
  const words = typeof q === 'string' ? q.trim().slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 6) : [];
  const chosen = typeof format === 'string' && format ? format : null;

  const { sql, values } = findShared(req.member.id, chat, words);
  const alone = "(kind <> 'file' OR folder IS NULL)";
  let shown = alone;
  if (chosen) shown = 'format = ?';
  else if (words.length) shown = 'TRUE';
  const [[items], [counts]] = await Promise.all([
    pool.query(
      `${sql} SELECT * FROM found WHERE ${shown} ORDER BY message_id DESC, kind = 'folder', folder, IF(folder IS NULL, id, 0), name, id LIMIT ?`,
      [...values, ...(chosen ? [chosen] : []), Number(limit)]
    ),
    pool.query(`${sql} SELECT format AS \`key\`, COUNT(*) AS total, SUM(${alone}) AS alone FROM found GROUP BY format`, values),
  ]);

  const totals = counts.map(({ key, total, alone: single }) => ({ key, total: Number(total), alone: Number(single) }));
  res.json({
    items: items.map(({ format: itemFormat, size, files, text, ...item }) => ({
      ...item, size: Number(size), files: Number(files), text: text && textAround(text),
    })),
    total: chosen ? totals.find(({ key }) => key === chosen)?.total ?? 0
      : totals.reduce((sum, row) => sum + (words.length ? row.total : row.alone), 0),
    formats: totals.filter(({ key }) => key).sort(byUse).map(({ key, total }) => ({ key, total })),
  });
});

router.use(sendCheckErrors);

export default router;
