import { Router } from 'express';
import { parseId, pool } from '../db.js';
import { PROJECT_TEAM } from '../services/conversation-types.js';
import { rosterChats } from './roster-chats.js';

const router = Router();

async function visibleProjects(memberId, companyId, projectId) {
  const [rows] = await pool.query(
    `SELECT p.id, p.name, companies.name AS company,
            CASE WHEN project_member.id IS NOT NULL THEN p.description END AS description,
            chat.id AS conversation_id, chat.type AS conversation_type, chat.name AS conversation_name
     FROM projects p
     JOIN companies ON companies.id = p.company_id
     LEFT JOIN project_members project_member
       ON project_member.project_id = p.id AND project_member.company_member_id = CAST(? AS UNSIGNED)
     LEFT JOIN (
       SELECT c.id, COALESCE(link.project_id, c.project_id) AS project_id, c.type, c.name
       FROM conversation_participants participant
       JOIN conversations c ON c.id = participant.conversation_id
       LEFT JOIN (
         SELECT conversation_id, source_project_id AS project_id FROM project_collaborations WHERE status='active'
         UNION ALL
         SELECT conversation_id, target_project_id FROM project_collaborations WHERE status='active'
       ) link ON link.conversation_id=c.id
       JOIN projects local_project ON local_project.id=COALESCE(link.project_id,c.project_id)
       WHERE participant.member_id = CAST(? AS UNSIGNED)
         AND (c.type=? OR (link.project_id IS NOT NULL AND local_project.company_id=?))
     ) chat ON chat.project_id = p.id
     WHERE (project_member.id IS NOT NULL OR chat.id IS NOT NULL)
       ${projectId ? 'AND p.id = CAST(? AS UNSIGNED)' : ''}
     ORDER BY p.name, p.id, chat.type, chat.id`,
    [memberId, memberId, PROJECT_TEAM, companyId, ...(projectId ? [projectId] : [])]
  );

  const projects = new Map();
  for (const { id, name, company, description, conversation_id, conversation_type, conversation_name } of rows) {
    if (!projects.has(id)) projects.set(id, { id, name, company, description, chats: [] });
    if (conversation_id) {
      projects.get(id).chats.push({
        id: conversation_id,
        name: conversation_name,
        type: conversation_type === PROJECT_TEAM ? 'project_team' : 'group',
        relationship: conversation_type !== PROJECT_TEAM,
      });
    }
  }
  return [...projects.values()];
}

router.get('/', async (req, res) => {
  res.json(await visibleProjects(req.member.id, req.member.company_id));
});

router.use(rosterChats('project')); // Before /:id, which would read "chats" as a project.

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Project not found' });
  const [project] = await visibleProjects(req.member.id, req.member.company_id, id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  res.json(project);
});

export default router;
