import { Router } from 'express';
import { pool } from '../db.js';

const router = Router();

// Active coworkers of the caller, at most ten. The owner comes first when browsing without a search.
async function findCoworkers(member, q = '') {
  const like = `%${q.replace(/[!%_]/g, '!$&')}%`;
  const [rows] = await pool.query(
    `SELECT m.id, m.name, m.email, m.is_owner, p.name AS position
     FROM company_members m
     LEFT JOIN positions p ON p.id = m.position_id AND p.company_id = m.company_id
       AND p.status = 1 AND p.deleted_at IS NULL
     WHERE m.company_id = CAST(? AS UNSIGNED) AND m.status = 1
       AND m.id <> CAST(? AS UNSIGNED)
       ${q ? "AND (m.name LIKE ? ESCAPE '!' OR m.email LIKE ? ESCAPE '!')" : ''}
     ORDER BY ${q ? '' : 'm.is_owner DESC, '}m.name, m.id
     LIMIT 10`,
    [member.company_id, member.id, ...(q ? [like, like] : [])]
  );
  return rows.map((row) => ({ ...row, is_owner: Boolean(row.is_owner) }));
}

router.get('/', async (req, res) => {
  res.json(await findCoworkers(req.member));
});

// Everyone active in the caller's company, the caller included.
router.get('/all', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT m.id, m.name, m.email, m.is_owner, p.name AS position
     FROM company_members m
     LEFT JOIN positions p ON p.id = m.position_id AND p.company_id = m.company_id
       AND p.status = 1 AND p.deleted_at IS NULL
     WHERE m.company_id = CAST(? AS UNSIGNED) AND m.status = 1
     ORDER BY m.name, m.id`,
    [req.member.company_id]
  );
  res.json(rows.map((row) => ({ ...row, is_owner: Boolean(row.is_owner) })));
});

router.get('/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  res.json(q ? await findCoworkers(req.member, q) : []);
});

export default router;
