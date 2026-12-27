import { Router } from 'express';
import { pool } from '../db.js';
import { memberRoutes, presentRoster, sendCheckErrors } from './roster-chats.js';

const router = Router();

const PERSON = `m.id, m.name, m.company_id, m.is_owner, p.name AS position`;
const POSITION = `LEFT JOIN positions p ON p.id = m.position_id AND p.company_id = m.company_id
       AND p.status = 1 AND p.deleted_at IS NULL`;

function person({ id, name, position, is_owner, is_admin }, inChat) {
  return {
    id, name, position, is_owner: Number(is_owner) === 1, is_leader: false, is_admin: Number(is_admin) === 1, in_chat: inChat,
  };
}

// Groups shared with another company, as the caller's side sees them: its own people, whom it may change,
// and the partner's people in the chat. Owners also see invitations that nobody has answered yet.
async function load(db, me, id) {
  const owner = Boolean(me.is_owner);
  const [links] = await db.query(
    `SELECT l.id, l.name, l.purpose, l.status, l.relationship_id, l.conversation_id, l.invited_member_ids,
            l.created_at AS sent_at, sender.name AS sent_by, sender.company_id, source.name AS project,
            ours.name AS company, partner.name AS partner,
            chat.name AS chat_name, chat.purpose AS chat_purpose, chat.created_at, creator.name AS created_by
     FROM project_collaborations l
     JOIN company_relationships r ON r.id = l.relationship_id AND r.status = 3 AND r.updates_stopped_at IS NULL
     JOIN companies ours ON ours.id = CAST(? AS UNSIGNED) AND ours.id IN (r.inviting_company_id, r.invited_company_id)
     JOIN companies partner ON partner.id IN (r.inviting_company_id, r.invited_company_id) AND partner.id <> ours.id
     JOIN company_members sender ON sender.id = l.requested_by
     LEFT JOIN projects source ON source.id = l.source_project_id
     LEFT JOIN conversations chat ON chat.id = l.conversation_id
     LEFT JOIN company_members creator ON creator.id = chat.created_by
     WHERE ${owner ? "l.status IN ('active', 'pending')" : `l.status = 'active' AND EXISTS (
       SELECT 1 FROM conversation_participants mine
       WHERE mine.conversation_id = l.conversation_id AND mine.member_id = CAST(? AS UNSIGNED))`}
       ${id ? 'AND l.id = CAST(? AS UNSIGNED)' : ''}
     ORDER BY l.name, l.id`,
    [me.company_id, ...(owner ? [] : [me.id]), ...(id ? [id] : [])]
  );
  if (!links.length) return [];

  const chats = links.map((link) => link.conversation_id).filter(Boolean);
  const [inChats] = chats.length ? await db.query(
    `SELECT ${PERSON}, cp.conversation_id, cp.is_admin
     FROM conversation_participants cp
     JOIN company_members m ON m.id = cp.member_id AND m.status = 1
     ${POSITION}
     WHERE cp.conversation_id IN (?)
     ORDER BY m.is_owner DESC, m.name, m.id`,
    [chats]
  ) : [[]];
  const [staff] = await db.query(
    `SELECT ${PERSON}
     FROM company_members m
     ${POSITION}
     WHERE m.company_id = CAST(? AS UNSIGNED) AND m.status = 1
     ORDER BY m.is_owner DESC, m.name, m.id`,
    [me.company_id]
  );

  return links.map((link) => {
    const { relationship_id, company, partner } = link;
    if (link.status === 'pending') {
      const outgoing = link.company_id === me.company_id;
      const invited = (link.invited_member_ids ?? []).map(String);
      return {
        id: link.id, status: 'pending', name: link.name, relationship_id, company, partner, outgoing,
        purpose: link.purpose, project: link.project, sent_at: link.sent_at, sent_by: link.sent_by,
        invited: invited.length,
        // The receiving side learns how many people would join, not who.
        invited_names: outgoing ? staff.filter((row) => invited.includes(row.id)).map((row) => row.name) : null,
        chatId: null, chat: null, in_chat: false, can_manage: false, can_appoint: false, members: [], partners: [],
      };
    }

    const people = inChats.filter((row) => row.conversation_id === link.conversation_id);
    const ours = people.filter((row) => row.company_id === me.company_id);
    const mine = ours.find((row) => row.id === me.id);
    const canManage = owner || Number(mine?.is_admin) === 1;
    return {
      id: link.id, status: 'active', name: link.chat_name, relationship_id, company, partner,
      chatId: link.conversation_id,
      chat: {
        name: link.chat_name, purpose: link.chat_purpose, created_at: link.created_at, created_by: link.created_by,
      },
      in_chat: Boolean(mine),
      can_manage: canManage,
      can_appoint: owner,
      // Anyone from the company can join, so whoever manages the group sees everyone.
      members: canManage
        ? staff.map((row) => {
          const joined = ours.find((other) => other.id === row.id);
          return person({ ...row, is_admin: joined?.is_admin }, Boolean(joined));
        })
        : ours.map((row) => person(row, true)),
      partners: people.filter((row) => row.company_id !== me.company_id).map((row) => person(row, true)),
    };
  });
}

router.get('/chats', async (req, res) => {
  res.json((await load(pool, req.member)).map(presentRoster));
});

memberRoutes(router, {
  noun: 'group',
  people: 'your company',
  load,
  hold: (db, id) => db.query('SELECT id FROM project_collaborations WHERE id = CAST(? AS UNSIGNED) FOR UPDATE', [id]),
  setAdmin: (db, group, memberId, admin) => db.query(
    `UPDATE conversation_participants SET is_admin = ?, updated_at = CURRENT_TIMESTAMP
     WHERE conversation_id = CAST(? AS UNSIGNED) AND member_id = CAST(? AS UNSIGNED)`,
    [admin ? 1 : 0, group.chatId, memberId]
  ),
});

router.use(sendCheckErrors);

export default router;
