import { Router } from 'express';
import { inTransaction, parseId, pool } from '../db.js';
import { GROUP, PROJECT_TEAM } from '../services/conversation-types.js';
import { publishMessagingEvent } from '../services/messaging-events.js';
import { activeParticipants, addMembers, groupDetails, GROUP_DETAILS_ERROR } from '../services/participants.js';

// Teams, projects and relationships have one chat each. A roster is any of them, with the people who can be in its chat.
// These two follow the same rules. Relationships have more of their own, in relationships.js.
const KINDS = {
  team: {
    table: 'teams', memberTable: 'team_members', key: 'team_id', active: 'AND r.deleted_at IS NULL',
    lead: 'team lead', chatType: GROUP, summary: { type: 'group', team: true },
  },
  project: {
    table: 'projects', memberTable: 'project_members', key: 'project_id', active: '',
    lead: 'project leader', chatType: PROJECT_TEAM, summary: { type: 'project_team' },
  },
};

export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

// Express tells error handlers apart by their four parameters.
export function sendCheckErrors(err, req, res, next) {
  if (err.status) return res.status(err.status).json({ error: err.message });
  next(err);
}

// Someone outside the chat learns that it exists, but not its ID, details or, unless they manage it, who is in it.
export function presentRoster({ chatId, chat, members, hiddenTo, ...roster }) {
  const showChat = roster.in_chat || roster.can_manage;
  return {
    ...roster,
    has_chat: Boolean(chatId),
    conversation_id: roster.in_chat ? chatId : null,
    chat: roster.in_chat ? chat : null,
    members: showChat ? members : members.map((member) => ({ ...member, is_admin: false, in_chat: null })),
  };
}

// Hold the roster first, so what is read next includes any change that was already in progress.
async function findRoster(db, me, value, { noun, hold, load }) {
  const id = parseId(value);
  await hold(db, id ?? '0');
  const [roster] = id ? await load(db, me, id) : [];
  check(roster, `${noun[0].toUpperCase()}${noun.slice(1)} not found`, 404);
  return roster;
}

// Adding, removing and appointing people. `rules` says how to load and hold a roster, where its admins
// are kept, and how to name things. `lead` is only for kinds that have one. `alone` allows a chat with one person.
export function memberRoutes(router, rules) {
  const { noun, lead, people, alone, load, setAdmin } = rules;

  // Changes one person at a time, so two managers never overwrite each other's choices.
  async function changeMember(req, res, change) {
    const { roster, notify, chatId } = await inTransaction(async (db) => {
      const current = await findRoster(db, req.member, req.params.id, rules);
      check(current.chatId, `This ${noun} has no chat yet.`, 409);
      const target = current.members.find((member) => member.id === parseId(req.body?.memberId));
      const before = await activeParticipants(db, current.chatId);
      await change(db, current, target, before);
      const [updated] = await load(db, req.member, current.id);
      return {
        roster: updated,
        chatId: current.chatId,
        notify: [...new Set([...before, ...await activeParticipants(db, current.chatId)])],
      };
    });
    publishMessagingEvent(notify, { type: 'group.changed', conversationId: chatId });
    res.json(presentRoster(roster));
  }

  router.post('/:id/members', (req, res) => changeMember(req, res, async (db, roster, target, inChat) => {
    const add = req.body?.in_chat;
    check(roster.can_manage, `Only ${lead ? `the ${lead}, ` : ''}a ${noun} admin or the company owner can change members.`, 403);
    check(target, `Choose an active member of ${people}.`);
    check(typeof add === 'boolean', 'Choose whether to add or remove this person.');
    if (add === target.in_chat) return;
    await db.query('SELECT id FROM conversations WHERE id = CAST(? AS UNSIGNED) FOR UPDATE', [roster.chatId]);
    if (add) return addMembers(db, roster.chatId, [target.id], roster.hiddenTo);

    check(target.id !== req.member.id, 'You can’t remove yourself.');
    check(!target.is_leader, `The ${lead} can’t be removed.`);
    check(!target.is_owner, 'The company owner can’t be removed.');
    check(alone || inChat.length > 2, `A ${noun} chat needs at least two people.`);
    await setAdmin(db, roster, target.id, false);
    await db.query(
      'DELETE FROM conversation_participants WHERE conversation_id = CAST(? AS UNSIGNED) AND member_id = CAST(? AS UNSIGNED)',
      [roster.chatId, target.id]
    );
  }));

  router.post('/:id/admins', (req, res) => changeMember(req, res, async (db, roster, target) => {
    const admin = req.body?.is_admin;
    check(roster.can_appoint, `Only ${lead ? `the ${lead} or ` : ''}the company owner can choose admins.`, 403);
    check(target, `Choose an active member of ${people}.`);
    check(typeof admin === 'boolean', 'Choose whether this person is an admin.');
    check(!target.is_leader, `The ${lead} already manages this chat.`);
    check(!admin || target.in_chat, 'Add this person to the chat first.');
    await setAdmin(db, roster, target.id, admin);
  }));
}

export function rosterChats(kind) {
  const { table, memberTable, key, active, lead, chatType, summary } = KINDS[kind];
  const router = Router();

  // The ones the caller belongs to, or all of the company's for an owner, with what the caller may do.
  async function load(db, me, id) {
    const [rows] = await db.query(
      `SELECT r.id AS roster_id, r.name AS roster_name, r.description, chat.id AS chat_id,
              m.id, m.name, m.is_owner, rm.is_leader, rm.is_admin, p.name AS position,
              participant.id IS NOT NULL AS in_chat,
              chat.name AS chat_name, chat.purpose, chat.created_at, creator.name AS created_by
       FROM ${table} r
       JOIN ${memberTable} rm ON rm.${key} = r.id
       JOIN company_members m ON m.id = rm.company_member_id AND m.company_id = r.company_id AND m.status = 1
       LEFT JOIN positions p ON p.id = m.position_id AND p.company_id = m.company_id
         AND p.status = 1 AND p.deleted_at IS NULL
       LEFT JOIN conversations chat ON chat.${key} = r.id AND chat.type = ${chatType}
       LEFT JOIN company_members creator ON creator.id = chat.created_by
       LEFT JOIN conversation_participants participant
         ON participant.conversation_id = chat.id AND participant.member_id = m.id
       WHERE r.company_id = CAST(? AS UNSIGNED) ${active}
         ${id ? 'AND r.id = CAST(? AS UNSIGNED)' : ''}
       ORDER BY r.name, r.id, rm.is_leader DESC, m.name, m.id`,
      [me.company_id, ...(id ? [id] : [])]
    );

    const rosters = new Map();
    for (const row of rows) {
      if (!rosters.has(row.roster_id)) {
        const { description, chat_name: name, purpose, created_at, created_by } = row;
        rosters.set(row.roster_id, {
          id: row.roster_id, name: row.roster_name, description,
          chatId: row.chat_id, chat: { name, purpose, created_at, created_by }, members: [],
        });
      }
      rosters.get(row.roster_id).members.push({
        id: row.id,
        name: row.name,
        position: row.position,
        is_owner: Number(row.is_owner) === 1,
        is_leader: Number(row.is_leader) === 1,
        is_admin: Number(row.is_admin) === 1,
        in_chat: Number(row.in_chat) === 1,
      });
    }

    const owner = Boolean(me.is_owner);
    return [...rosters.values()].flatMap((roster) => {
      const mine = roster.members.find((member) => member.id === me.id);
      if (!mine && !owner) return [];
      const canAppoint = owner || mine.is_leader;
      return [{
        ...roster,
        description: mine ? roster.description : null,
        is_member: Boolean(mine),
        in_chat: Boolean(mine?.in_chat),
        can_manage: canAppoint || (mine.is_admin && mine.in_chat),
        can_appoint: canAppoint,
      }];
    });
  }

  const rules = {
    noun: kind,
    lead,
    people: `this ${kind}`,
    load,
    hold: (db, id) => db.query(`SELECT id FROM ${table} WHERE id = CAST(? AS UNSIGNED) FOR UPDATE`, [id]),
    setAdmin: (db, roster, memberId, admin) => db.query(
      `UPDATE ${memberTable} SET is_admin = ?, updated_at = CURRENT_TIMESTAMP
       WHERE ${key} = CAST(? AS UNSIGNED) AND company_member_id = CAST(? AS UNSIGNED)`,
      [admin ? 1 : 0, roster.id, memberId]
    ),
  };

  router.get('/chats', async (req, res) => {
    res.json((await load(pool, req.member)).map(presentRoster));
  });

  router.post('/:id/chat', async (req, res) => {
    const me = req.member;
    const details = groupDetails(req.body);
    check(details, GROUP_DETAILS_ERROR);
    const selected = Array.isArray(req.body.memberIds) ? req.body.memberIds.map(parseId) : [];

    const created = await inTransaction(async (db) => {
      const roster = await findRoster(db, me, req.params.id, rules);
      check(roster.is_member, `Only members of this ${kind} can start its chat.`, 403);
      check(!roster.chatId, `This ${kind} already has a chat.`, 409);
      check(selected.every((id) => roster.members.some((member) => member.id === id)),
        `Choose active members of this ${kind}.`);
      const always = roster.members.filter((member) => member.is_leader || member.is_owner).map((member) => member.id);
      const ids = [...new Set([me.id, ...always, ...selected])];
      check(ids.length >= 3, 'Choose at least two other members');
      const [result] = await db.query(
        `INSERT INTO conversations (type, ${key}, name, purpose, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [chatType, roster.id, details.name, details.purpose, me.id]
      );
      const id = String(result.insertId);
      await addMembers(db, id, ids);
      return { id, ids };
    });
    publishMessagingEvent(created.ids, { type: 'group.created', conversationId: created.id });
    res.status(201).json({ id: created.id, ...summary, ...details });
  });

  memberRoutes(router, rules);
  router.use(sendCheckErrors);
  return router;
}
