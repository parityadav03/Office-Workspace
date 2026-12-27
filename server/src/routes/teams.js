import { Router } from 'express';
import { pool } from '../db.js';
import { rosterChats } from './roster-chats.js';

const router = Router();

// The caller's own teams, each with its other active members, leaders first.
router.get('/', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT t.id AS team_id, t.name AS team_name,
            m.id, m.name, m.email, m.is_owner, peer.is_leader, p.name AS position
     FROM team_members mine
     JOIN teams t ON t.id = mine.team_id AND t.company_id = CAST(? AS UNSIGNED) AND t.deleted_at IS NULL
     LEFT JOIN (team_members peer
       JOIN company_members m ON m.id = peer.company_member_id AND m.status = 1)
       ON peer.team_id = t.id AND m.company_id = t.company_id AND m.id <> mine.company_member_id
     LEFT JOIN positions p ON p.id = m.position_id AND p.company_id = m.company_id
       AND p.status = 1 AND p.deleted_at IS NULL
     WHERE mine.company_member_id = CAST(? AS UNSIGNED)
     ORDER BY t.name, t.id, peer.is_leader DESC, m.name, m.id`,
    [req.member.company_id, req.member.id]
  );

  const teams = new Map();
  for (const { team_id, team_name, is_owner, is_leader, ...member } of rows) {
    if (!teams.has(team_id)) teams.set(team_id, { id: team_id, name: team_name, members: [] });
    if (member.id) {
      teams.get(team_id).members.push({
        ...member, is_owner: Boolean(is_owner), is_leader: Boolean(is_leader),
      });
    }
  }
  res.json([...teams.values()]);
});

router.use(rosterChats('team'));

export default router;
