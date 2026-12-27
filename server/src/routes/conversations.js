import { Router } from 'express';
import { inTransaction, parseId, pool } from '../db.js';
import { canAccess } from '../services/access.js';
import { DIRECT, GROUP, PROJECT_TEAM } from '../services/conversation-types.js';
import { findMentions } from '../services/mentions.js';
import { publishMessagingEvent } from '../services/messaging-events.js';
import { activeParticipants, activePeople, groupDetails, GROUP_DETAILS_ERROR } from '../services/participants.js';

const router = Router();
const TYPES = {
  [DIRECT]: 'direct',
  [GROUP]: 'group',
  [PROJECT_TEAM]: 'project_team',
};
const KINDS = ['normal', 'issue', 'error', 'suggestion'];
const RESOLVABLE = ['issue', 'error'];
const QUOTE_LENGTH = 200; // How much of the original a reply shows.

// STRAIGHT_JOIN starts from a message's own mentions. Otherwise MySQL can go through every employee for each message.
const MESSAGE_FIELDS = `m.id, m.sender_member_id AS sender_id, COALESCE(s.name, 'Former member') AS sender_name,
            sender_company.name AS sender_company, m.body, m.category, m.created_at, m.resolved_at, m.resolved_by, resolver.name AS resolved_by_name,
            (SELECT JSON_ARRAYAGG(JSON_OBJECT('id', CAST(person.id AS CHAR), 'name', person.name))
             FROM message_mentions mention STRAIGHT_JOIN company_members person ON person.id = mention.member_id
             WHERE mention.message_id = m.id) AS mentions,
            IF(original.id IS NULL, NULL, JSON_OBJECT(
              'id', CAST(original.id AS CHAR), 'sender_id', CAST(original.sender_member_id AS CHAR),
              'sender_name', COALESCE(original_sender.name, 'Former member'), 'body', LEFT(original.body, ${QUOTE_LENGTH})
            )) AS reply_to`;
const MESSAGE_NAMES = `LEFT JOIN company_members s ON s.id = m.sender_member_id
     LEFT JOIN companies sender_company ON sender_company.id = s.company_id
     LEFT JOIN company_members resolver ON resolver.id = m.resolved_by
     LEFT JOIN messages original ON original.id = m.reply_to_message_id AND original.conversation_id = m.conversation_id
     LEFT JOIN company_members original_sender ON original_sender.id = original.sender_member_id`;

function presentMessage({ category, mentions, ...message }, me) {
  return {
    ...message, mentions: mentions ?? [], kind: KINDS[category - 1] ?? 'normal', mine: message.sender_id === me,
  };
}

function addParticipants(connection, conversationId, memberIds) {
  const joinedAt = new Date();
  return connection.query(
    'INSERT INTO conversation_participants (conversation_id, member_id, created_at, updated_at) VALUES ?',
    [memberIds.map((id) => [conversationId, id, joinedAt, joinedAt])]
  );
}

router.param('id', async (req, res, next, value) => {
  const id = parseId(value);
  if (!id || !(await canAccess(id, req.member.id))) {
    return res.status(404).json({ error: 'Conversation not found' });
  }
  req.conversationId = id;
  next();
});

// `first_alert_id` is the first unread message that mentions the caller or replies to one of their messages.
router.get('/', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT c.id, c.type, c.created_at, c.relationship_id IS NOT NULL AS relationship,
            c.team_id IS NOT NULL AS team,
            CASE WHEN c.type = ${DIRECT} THEN COALESCE(other_member.name, c.name, 'Direct message')
                 ELSE COALESCE(c.name, p.name, 'Conversation') END AS name,
            other_member.id AS other_member_id,
            mine.last_read_message_id,
            unread.total AS unread_count,
            unread.first_alert_id,
            latest.id AS last_message_id,
            latest.body AS preview,
            latest.created_at AS last_message_at,
            author.name AS preview_name,
            (latest.sender_member_id = mine.member_id) AS preview_mine
     FROM conversation_participants mine
     JOIN conversations c ON c.id = mine.conversation_id
     CROSS JOIN LATERAL (
       SELECT COUNT(*) AS total,
              MIN(IF(mention.id IS NOT NULL OR original.sender_member_id = mine.member_id, m.id, NULL)) AS first_alert_id
       FROM messages m
       LEFT JOIN messages original ON original.id = m.reply_to_message_id
       LEFT JOIN message_mentions mention ON mention.message_id = m.id AND mention.member_id = mine.member_id
       WHERE m.conversation_id = mine.conversation_id
         AND m.id > mine.last_read_message_id
         AND NOT (m.sender_member_id <=> mine.member_id)
     ) unread
     LEFT JOIN projects p ON p.id = c.project_id
     LEFT JOIN company_members other_member ON other_member.id = (
       SELECT peer.member_id FROM conversation_participants peer
       WHERE c.type = ${DIRECT} AND peer.conversation_id = c.id AND peer.member_id <> mine.member_id
       ORDER BY peer.id
       LIMIT 1
     )
     LEFT JOIN messages latest ON latest.id = (
       SELECT m.id FROM messages m WHERE m.conversation_id = c.id
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT 1
     )
     LEFT JOIN company_members author ON author.id = latest.sender_member_id
     WHERE c.type IN (1,2,4) AND mine.member_id = CAST(? AS UNSIGNED)
     ORDER BY COALESCE(latest.created_at, c.created_at) DESC, c.id DESC`,
    [req.member.id]
  );
  res.json(rows.map(({ preview_mine, ...row }) => ({
    ...row,
    type: TYPES[row.type],
    unread_count: Number(row.unread_count),
    relationship: Number(row.relationship) === 1,
    team: Number(row.team) === 1,
    preview_mine: Number(preview_mine) === 1,
  })));
});

router.post('/direct', async (req, res) => {
  const me = req.member.id;
  const other = parseId(req.body?.memberId);
  if (!other || other === me) return res.status(400).json({ error: 'Choose another coworker' });

  const direct = await inTransaction(async (connection) => {
    // Lock both member rows in ID order so requests from either side reuse the same chat.
    const [first, second] = BigInt(me) < BigInt(other) ? [me, other] : [other, me];
    const sql = `SELECT id, name FROM company_members
                 WHERE id = CAST(? AS UNSIGNED) AND company_id = CAST(? AS UNSIGNED) AND status = 1
                 FOR UPDATE`;
    const [[firstMember]] = await connection.query(sql, [first, req.member.company_id]);
    const [[secondMember]] = await connection.query(sql, [second, req.member.company_id]);
    if (!firstMember || !secondMember) return null;

    const [[existing]] = await connection.query(
      `SELECT c.id
       FROM conversation_participants mine
       JOIN conversations c ON c.id = mine.conversation_id AND c.type = ?
       JOIN conversation_participants peer ON peer.conversation_id = c.id
         AND peer.member_id = CAST(? AS UNSIGNED)
       WHERE mine.member_id = CAST(? AS UNSIGNED)
         AND NOT EXISTS (
           SELECT 1 FROM conversation_participants extra
           WHERE extra.conversation_id = c.id AND extra.member_id NOT IN (mine.member_id, peer.member_id)
         )
       ORDER BY c.id
       LIMIT 1`,
      [DIRECT, other, me]
    );
    const name = (firstMember.id === other ? firstMember : secondMember).name;
    if (existing) return { id: existing.id, name, created: false };

    const [result] = await connection.query(
      `INSERT INTO conversations (type, created_by, created_at, updated_at)
       VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [DIRECT, me]
    );
    const id = String(result.insertId);
    await addParticipants(connection, id, [me, other]);
    return { id, name, created: true };
  });
  if (!direct) return res.status(404).json({ error: 'Coworker not found' });
  if (direct.created) publishMessagingEvent([me, other], { type: 'direct.created', conversationId: direct.id });
  res.status(direct.created ? 201 : 200).json({
    id: direct.id,
    type: TYPES[DIRECT],
    name: direct.name,
    other_member_id: other,
  });
});

router.post('/group', async (req, res) => {
  const details = groupDetails(req.body);
  if (!details) return res.status(400).json({ error: GROUP_DETAILS_ERROR });
  const { name, purpose } = details;
  const { memberIds } = req.body;

  const me = req.member.id;
  const selected = Array.isArray(memberIds) ? memberIds.map(parseId) : [];
  if (selected.includes(null) || selected.includes(me)) {
    return res.status(400).json({ error: 'Choose active coworkers from your company' });
  }
  const ids = [...new Set(selected)];
  if (ids.length < 2) {
    return res.status(400).json({ error: 'Choose at least two other members' });
  }

  const participants = [me, ...ids];
  const placeholders = participants.map(() => 'CAST(? AS UNSIGNED)').join(', ');
  const id = await inTransaction(async (connection) => {
    const [activeMembers] = await connection.query(
      `SELECT id FROM company_members
       WHERE company_id = CAST(? AS UNSIGNED) AND status = 1 AND id IN (${placeholders})
       FOR SHARE`,
      [req.member.company_id, ...participants]
    );
    if (activeMembers.length !== participants.length) return null;
    const [result] = await connection.query(
      `INSERT INTO conversations (type, name, purpose, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [GROUP, name, purpose, me]
    );
    const conversationId = String(result.insertId);
    await addParticipants(connection, conversationId, participants);
    return conversationId;
  });
  if (!id) return res.status(400).json({ error: 'Choose active coworkers from your company' });
  publishMessagingEvent(participants, { type: 'group.created', conversationId: id });
  res.status(201).json({ id, type: TYPES[GROUP], name, purpose });
});

// What the panel beside a chat shows: its purpose, its people and how many messages of each kind it has.
// Resolved issues and errors are counted apart, so the other two numbers say what is still open.
router.get('/:id', async (req, res) => {
  const { id: me, company_id: company } = req.member;
  const id = req.conversationId;
  const [[[chat]], [members], [totals]] = await Promise.all([
    pool.query(
      `SELECT c.purpose, partner.name AS partner,
              (SELECT p.id FROM projects p
               WHERE p.company_id = CAST(? AS UNSIGNED)
                 AND (p.id = c.project_id OR EXISTS (
                   SELECT 1 FROM project_collaborations link
                   WHERE link.conversation_id = c.id AND link.status = 'active'
                     AND p.id IN (link.source_project_id, link.target_project_id)))
               LIMIT 1) AS project_id
       FROM conversations c
       LEFT JOIN company_relationships r ON r.id = c.relationship_id
       LEFT JOIN companies partner ON partner.id IN (r.inviting_company_id, r.invited_company_id)
         AND partner.id <> CAST(? AS UNSIGNED)
       WHERE c.id = CAST(? AS UNSIGNED)`,
      [company, company, id]
    ),
    pool.query(
      `SELECT m.id, m.name, position.name AS position, company.name AS company, m.is_owner,
              COALESCE(tm.is_leader, pm.is_leader) AS is_leader, COALESCE(tm.is_admin, pm.is_admin, cp.is_admin) AS is_admin
       FROM conversation_participants cp
       JOIN conversations c ON c.id = cp.conversation_id
       JOIN company_members m ON m.id = cp.member_id AND m.status = 1
       JOIN companies company ON company.id = m.company_id
       LEFT JOIN positions position ON position.id = m.position_id AND position.company_id = m.company_id
         AND position.status = 1 AND position.deleted_at IS NULL
       LEFT JOIN team_members tm ON tm.team_id = c.team_id AND tm.company_member_id = m.id
       LEFT JOIN project_members pm ON pm.project_id = c.project_id AND pm.company_member_id = m.id
       WHERE cp.conversation_id = CAST(? AS UNSIGNED)
       ORDER BY COALESCE(tm.is_leader, pm.is_leader, 0) DESC, m.company_id = CAST(? AS UNSIGNED) DESC, m.name, m.id`,
      [id, company]
    ),
    pool.query(
      `SELECT category, resolved_at IS NOT NULL AS resolved, COUNT(*) AS total
       FROM messages WHERE conversation_id = CAST(? AS UNSIGNED) GROUP BY category, resolved`,
      [id]
    ),
  ]);
  // The caller can be removed between the access check and here.
  if (!members.some((member) => member.id === me)) return res.status(404).json({ error: 'Conversation not found' });

  const counts = { all: 0, ...Object.fromEntries(KINDS.map((kind) => [kind, 0])), resolved: 0 };
  for (const { category, resolved, total } of totals) {
    counts[Number(resolved) ? 'resolved' : KINDS[category - 1] ?? 'normal'] += Number(total);
    counts.all += Number(total);
  }
  res.json({
    id,
    ...chat,
    counts,
    members: members.map((member) => ({
      ...member,
      is_owner: Number(member.is_owner) === 1,
      is_leader: Number(member.is_leader) === 1,
      is_admin: Number(member.is_admin) === 1,
    })),
  });
});

// Only advance to a message displayed by this member in this conversation.
// A late acknowledgement from another tab must never move the cursor backwards.
router.post('/:id/read', async (req, res) => {
  const messageId = parseId(req.body?.messageId);
  if (!messageId) return res.status(400).json({ error: 'Invalid message ID' });
  const [result] = await pool.query(
    `UPDATE conversation_participants p
     JOIN messages m ON m.conversation_id = p.conversation_id AND m.id = CAST(? AS UNSIGNED)
     SET p.last_read_message_id = GREATEST(p.last_read_message_id, m.id)
     WHERE p.conversation_id = CAST(? AS UNSIGNED) AND p.member_id = CAST(? AS UNSIGNED)`,
    [messageId, req.conversationId, req.member.id]
  );
  if (!result.affectedRows) return res.status(404).json({ error: 'Message not found' });
  const event = { type: 'conversation.read', conversationId: req.conversationId, messageId };
  if (result.changedRows) publishMessagingEvent([req.member.id], event);
  res.json(event);
});

// Anyone in a project chat or shared group can mark an issue or error as resolved, or reopen it.
router.post('/:id/resolved', async (req, res) => {
  const messageId = parseId(req.body?.messageId);
  const resolved = req.body?.resolved;
  if (!messageId) return res.status(400).json({ error: 'Invalid message ID' });
  if (typeof resolved !== 'boolean') return res.status(400).json({ error: 'Choose whether it is resolved' });

  const result = await inTransaction(async (connection) => {
    // Lock the message first, so what is read next includes a choice someone else was just making.
    await connection.query(
      'SELECT id FROM messages WHERE id = CAST(? AS UNSIGNED) AND conversation_id = CAST(? AS UNSIGNED) FOR UPDATE',
      [messageId, req.conversationId]
    );
    const read = async () => (await connection.query(
      `SELECT ${MESSAGE_FIELDS}, (c.type = ${PROJECT_TEAM} OR c.relationship_id IS NOT NULL) AS can_resolve
       FROM conversation_participants mine
       JOIN conversations c ON c.id = mine.conversation_id
       JOIN messages m ON m.conversation_id = c.id
       ${MESSAGE_NAMES}
       WHERE m.id = CAST(? AS UNSIGNED) AND c.id = CAST(? AS UNSIGNED) AND mine.member_id = CAST(? AS UNSIGNED)`,
      [messageId, req.conversationId, req.member.id]
    ))[0][0];
    const target = await read();
    if (!target) return { status: 404, error: 'Message not found' };
    if (!Number(target.can_resolve) || !RESOLVABLE.includes(KINDS[target.category - 1])) {
      return { status: 400, error: 'Only issues and errors in project chats and shared groups can be resolved' };
    }
    const changed = Boolean(target.resolved_at) !== resolved;
    if (changed) {
      await connection.query(
        `UPDATE messages SET resolved_at = ?, resolved_by = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = CAST(? AS UNSIGNED)`,
        [resolved ? new Date() : null, resolved ? req.member.id : null, messageId]
      );
    }
    const { can_resolve, ...row } = changed ? await read() : target;
    return { changed, row, recipients: await activeParticipants(connection, req.conversationId) };
  });
  if (result.error) return res.status(result.status).json({ error: result.error });

  const message = presentMessage(result.row, req.member.id);
  res.json(message);
  if (result.changed) {
    // Delivery sets `mine` for each person, starting from the sender's copy.
    publishMessagingEvent(result.recipients, {
      type: 'message.changed', conversationId: req.conversationId, message: { ...message, mine: true },
    });
  }
});

// `kind` narrows the list to one type of message. Issues and errors leave out resolved ones, which are
// listed together as "resolved".
router.get('/:id/messages', async (req, res) => {
  const limit = req.query.limit === undefined ? 30 : Number(req.query.limit);
  const before = parseId(req.query.before);
  const after = req.query.after === '0' ? '0' : parseId(req.query.after);
  const { kind } = req.query;
  const category = KINDS.indexOf(kind) + 1;
  if (kind !== undefined && kind !== 'resolved' && !category) {
    return res.status(400).json({ error: 'Unknown message type' });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 ||
      (req.query.before !== undefined && !before) || (req.query.after !== undefined && !after) ||
      (before && after)) {
    return res.status(400).json({ error: 'Invalid message history page' });
  }

  const [rows] = await pool.query(
    `SELECT ${MESSAGE_FIELDS}
     FROM conversation_participants cp
     JOIN messages m ON m.conversation_id = cp.conversation_id
     ${MESSAGE_NAMES}
     WHERE cp.member_id = CAST(? AS UNSIGNED) AND cp.conversation_id = CAST(? AS UNSIGNED)
       ${before ? 'AND m.id < CAST(? AS UNSIGNED)' : ''}
       ${after ? 'AND m.id > CAST(? AS UNSIGNED)' : ''}
       ${category ? 'AND m.category = ? AND m.resolved_at IS NULL' : ''}
       ${kind === 'resolved' ? 'AND m.resolved_at IS NOT NULL' : ''}
     ORDER BY m.id ${after ? 'ASC' : 'DESC'}
     LIMIT ?`,
    [
      req.member.id, req.conversationId,
      ...((before ?? after) ? [before ?? after] : []), ...(category ? [category] : []), limit,
    ]
  );
  const chronological = after ? rows : rows.reverse();
  res.json(chronological.map((row) => presentMessage(row, req.member.id)));
});

// People in the chat are mentioned by an @ with their name, or all at once by @Everyone. `replyTo` is the message being answered.
router.post('/:id/messages', async (req, res) => {
  const { body: rawBody, kind = 'normal', replyTo } = req.body ?? {};
  const body = typeof rawBody === 'string' ? rawBody.trim() : '';
  if (!body || body.length > 4000) {
    return res.status(400).json({ error: 'Message must be 1 to 4000 characters' });
  }
  const category = KINDS.indexOf(kind) + 1;
  if (!category) return res.status(400).json({ error: 'Unknown message type' });
  const originalId = parseId(replyTo);
  if (replyTo != null && !originalId) return res.status(400).json({ error: 'Invalid message ID' });

  const sent = await inTransaction(async (connection) => {
    // Allocate message IDs in commit order for this conversation's refresh cursor.
    const [[conversation]] = await connection.query(
      'SELECT id, type FROM conversations WHERE id = CAST(? AS UNSIGNED) FOR UPDATE',
      [req.conversationId]
    );
    if (!conversation) return { error: 'Conversation not found' };
    if (originalId) {
      const [[original]] = await connection.query(
        'SELECT id FROM messages WHERE id = CAST(? AS UNSIGNED) AND conversation_id = CAST(? AS UNSIGNED)',
        [originalId, req.conversationId]
      );
      if (!original) return { error: 'Message not found' };
    }
    const people = await activePeople(connection, req.conversationId);
    const mentioned = findMentions(body, people.filter(({ id }) => id !== req.member.id));
    if (mentioned.length) {
      // Saving a mention locks the people in it. Lock them in ID order first, as opening a direct chat does,
      // so that the two can't block each other.
      await connection.query(
        'SELECT id FROM company_members WHERE id IN (?) ORDER BY id FOR SHARE',
        [[req.member.id, ...mentioned.map(({ id }) => id)]]
      );
    }
    const createdAt = new Date();
    const [result] = await connection.query(
      `INSERT INTO messages (conversation_id, sender_member_id, category, body, reply_to_message_id, created_at, updated_at)
       SELECT conversation_id, member_id, ?, ?, CAST(? AS UNSIGNED), ?, ?
       FROM conversation_participants
       WHERE conversation_id = CAST(? AS UNSIGNED) AND member_id = CAST(? AS UNSIGNED)`,
      [category, body, originalId, createdAt, createdAt, req.conversationId, req.member.id]
    );
    if (!Number(result.affectedRows)) return { error: 'Conversation not found' };
    if (mentioned.length) {
      await connection.query(
        'INSERT INTO message_mentions (message_id, member_id, created_at, updated_at) VALUES ?',
        [mentioned.map(({ id }) => [result.insertId, id, createdAt, createdAt])]
      );
    }
    const [[row]] = await connection.query(
      `SELECT ${MESSAGE_FIELDS} FROM messages m ${MESSAGE_NAMES} WHERE m.id = CAST(? AS UNSIGNED)`, [result.insertId]
    );
    return { row, recipients: people.map(({ id }) => id), type: conversation.type };
  });
  if (sent.error) return res.status(404).json({ error: sent.error });
  const message = presentMessage(sent.row, req.member.id);
  res.status(201).json(message);
  publishMessagingEvent(sent.recipients, {
    type: `${TYPES[sent.type]}.message`,
    conversationId: req.conversationId,
    message,
  });
});

export default router;
