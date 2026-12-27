import { pool } from '../db.js';

export async function canAccess(conversationId, memberId) {
  const [rows] = await pool.query(
    `SELECT 1
     FROM conversation_participants p JOIN conversations c ON c.id=p.conversation_id
     WHERE c.type IN (1,2,4) AND conversation_id = CAST(? AS UNSIGNED) AND member_id = CAST(? AS UNSIGNED)`,
    [conversationId, memberId]
  );
  return rows.length > 0;
}
