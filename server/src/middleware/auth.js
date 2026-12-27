
import { parseId, pool } from '../db.js';

// The header selects a seeded member in the local demo.
export async function auth(req, res, next) {
  const id = parseId(req.header('x-member-id'));
  if (!id) return res.status(401).json({ error: 'Select a demo user' });

  const [[member]] = await pool.query(
    'SELECT id, company_id, name, is_owner FROM company_members WHERE id = CAST(? AS UNSIGNED) AND status = 1',
    [id]
  );
  if (!member) return res.status(401).json({ error: 'Invalid or inactive member' });
  req.member = member;
  next();
}
