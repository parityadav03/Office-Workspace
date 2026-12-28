import { parseId, pool } from '../db.js';

export async function canAccess(conversationId, memberId) {
  const [rows] = await pool.query(
    `SELECT 1
     FROM conversation_participants p JOIN conversations c ON c.id=p.conversation_id
     WHERE c.type IN (1,2,4) AND conversation_id = CAST(? AS UNSIGNED) AND member_id = CAST(? AS UNSIGNED)`,
    [conversationId, memberId]
  );
  return rows.length > 0;
}

// For routes with a chat's :id. Someone outside the chat gets the same answer as for a chat that doesn't exist.
export async function findChat(req, res, next, value) {
  const id = parseId(value);
  if (!id || !(await canAccess(id, req.member.id))) {
    return res.status(404).json({ error: 'Conversation not found' });
  }
  req.conversationId = id;
  next();
}
