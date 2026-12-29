import { Router } from 'express';
import { inTransaction, parseId, pool } from '../db.js';
import { check, sendCheckErrors } from '../services/checks.js';
import { GROUP } from '../services/conversation-types.js';
import { addNote, deliverMessage, hideSoFar } from '../services/messages.js';
import { publishMessagingEvent } from '../services/messaging-events.js';
import { activePeople, addMembers, groupDetails, GROUP_DETAILS_ERROR } from '../services/participants.js';
import { memberRoutes, presentRoster } from './roster-chats.js';

// A relationship is one chat for people from any number of companies. The owner who started it decides which companies
// are in it and what they may do. Each company chooses its own people, and its owner is always in the chat.
const router = Router();

const PERSON = `m.id, m.name, m.company_id, company.name AS company, m.is_owner, p.name AS position`;
const PERSON_TABLES = `JOIN companies company ON company.id = m.company_id
     LEFT JOIN positions p ON p.id = m.position_id AND p.company_id = m.company_id
       AND p.status = 1 AND p.deleted_at IS NULL`;

function person({ is_owner, is_admin, conversation_id, ...row }, inChat) {
  return { ...row, is_owner: Number(is_owner) === 1, is_leader: false, is_admin: Number(is_admin) === 1, in_chat: inChat };
}

// What the caller may do with one of the companies. The buttons and the checks both follow this.
function actionsFor({ status, hidden_to }, { me, host, canInvite, olderHidden, own, askedByUs }) {
  if (!me.is_owner) return [];
  if (status === 'joined') {
    // Only someone who can read the older messages can share them.
    return [!olderHidden && BigInt(hidden_to) > 0n && 'share', ...(host && !own ? ['permit', 'remove'] : [])].filter(Boolean);
  }
  return [
    status !== 'invited' && canInvite && 'invite',
    (host || askedByUs) && 'withdraw',
    status === 'invited' && host && 'permit',
  ].filter(Boolean);
}

// The caller's relationships: for an owner all of the company's, with invitations that wait for an answer.
// Everyone else only sees those whose chat they are in.
async function load(db, me, id) {
  const owner = Boolean(me.is_owner);
  const [rows] = await db.query(
    `SELECT r.id, r.company_id AS host_id, host.name AS started_by, mine.status, mine.can_invite,
            mine.hidden_to_message_id AS hidden_to, mine.updated_at AS asked_at, asker.name AS asked_by,
            COALESCE(asker_company.name, host.name) AS invited_by,
            chat.id AS chat_id, chat.name, chat.purpose, chat.created_at, creator.name AS created_by
     FROM relationships r
     JOIN companies host ON host.id = r.company_id
     JOIN relationship_companies mine ON mine.relationship_id = r.id AND mine.company_id = CAST(? AS UNSIGNED)
     JOIN conversations chat ON chat.relationship_id = r.id
     LEFT JOIN company_members asker ON asker.id = mine.asked_by
     LEFT JOIN companies asker_company ON asker_company.id = asker.company_id
     LEFT JOIN company_members creator ON creator.id = chat.created_by
     WHERE r.closed_at IS NULL
       AND ${owner ? "mine.status IN ('invited', 'joined')" : `mine.status = 'joined' AND EXISTS (
         SELECT 1 FROM conversation_participants cp
         WHERE cp.conversation_id = chat.id AND cp.member_id = CAST(? AS UNSIGNED))`}
       ${id ? 'AND r.id = CAST(? AS UNSIGNED)' : ''}
     ORDER BY chat.name, r.id`,
    [me.company_id, ...(owner ? [] : [me.id]), ...(id ? [id] : [])]
  );
  if (!rows.length) return [];

  const [[sides], [inChats], [staff]] = await Promise.all([
    db.query(
      `SELECT side.relationship_id, side.company_id AS id, company.name, side.status, side.joined_at,
              side.hidden_to_message_id AS hidden_to, side.can_invite, side.can_delete_files,
              asker.name AS asked_by, asker.company_id AS asked_by_company_id, asker_company.name AS asked_by_company
       FROM relationship_companies side
       JOIN companies company ON company.id = side.company_id
       LEFT JOIN company_members asker ON asker.id = side.asked_by
       LEFT JOIN companies asker_company ON asker_company.id = asker.company_id
       WHERE side.relationship_id IN (?)
       ORDER BY side.company_id = CAST(? AS UNSIGNED) DESC, company.name, company.id`,
      [rows.map((row) => row.id), me.company_id]
    ),
    db.query(
      `SELECT ${PERSON}, cp.conversation_id, cp.is_admin
       FROM conversation_participants cp
       JOIN company_members m ON m.id = cp.member_id AND m.status = 1
       ${PERSON_TABLES}
       WHERE cp.conversation_id IN (?)
       ORDER BY m.is_owner DESC, m.name, m.id`,
      [rows.map((row) => row.chat_id)]
    ),
    db.query(
      `SELECT ${PERSON} FROM company_members m ${PERSON_TABLES}
       WHERE m.company_id = CAST(? AS UNSIGNED) AND m.status = 1
       ORDER BY m.is_owner DESC, m.name, m.id`,
      [me.company_id]
    ),
  ]);

  return rows.map(({ host_id, status, can_invite, hidden_to, chat_id, asked_at, asked_by, created_at, created_by, ...row }) => {
    const joined = status === 'joined';
    const host = host_id === me.company_id;
    const people = inChats.filter((other) => other.conversation_id === chat_id);
    const ours = people.filter((other) => other.company_id === me.company_id);
    const mine = ours.find((other) => other.id === me.id);
    const canManage = joined && (owner || Number(mine?.is_admin) === 1);
    const canInvite = joined && owner && (host || Number(can_invite) === 1);
    // Empty for a company that was added later and hasn't joined yet.
    const olderHidden = hidden_to === null || BigInt(hidden_to) > 0n;

    // Everyone sees who is in or invited. Suggestions are between owners, and a refusal is for the one who asked and
    // the one who started the relationship.
    const askedByUs = (side) => side.asked_by_company_id === me.company_id;
    const companies = sides.filter((side) => side.relationship_id === row.id && (
      ['joined', 'invited'].includes(side.status)
      || (joined && owner && (side.status === 'suggested' || host || askedByUs(side)))
    ));

    return {
      ...row,
      status,
      asked_at,
      asked_by,
      older_hidden: olderHidden,
      companies: companies.map((side) => {
        const own = side.id === me.company_id;
        const actions = joined
          ? actionsFor(side, { me, host, canInvite, olderHidden, own, askedByUs: askedByUs(side) }) : [];
        return {
          id: side.id,
          name: side.name,
          status: side.status,
          own,
          joined_at: side.joined_at,
          older_hidden: BigInt(side.hidden_to ?? 0) > 0n,
          people: people.filter((other) => other.company_id === side.id).length,
          asked_by: side.asked_by,
          asked_by_company: side.asked_by_company,
          actions,
          ...(actions.includes('permit') && {
            can_invite: Number(side.can_invite) === 1, can_delete_files: side.can_delete_files,
          }),
        };
      }),
      chatId: chat_id,
      chat: { name: row.name, purpose: row.purpose, created_at, created_by },
      hiddenTo: hidden_to,
      in_chat: Boolean(mine),
      can_manage: canManage,
      can_appoint: joined && owner,
      can_run: joined && owner && host,
      can_invite: canInvite,
      // Anyone from the company can join, so whoever manages its people sees all of them.
      members: canManage
        ? staff.map((other) => {
          const present = ours.find((participant) => participant.id === other.id);
          return person({ ...other, is_admin: present?.is_admin }, Boolean(present));
        })
        : ours.map((other) => person(other, true)),
      // An invited owner learns how many people are in it, not who.
      partners: joined ? people.filter((other) => other.company_id !== me.company_id).map((other) => person(other, true)) : [],
    };
  });
}

// Holds a relationship and its chat, in this order. Sending a message holds the chat too, so nobody can write between
// choosing which messages are hidden from a company and the note that it joined.
const hold = (db, id) => db.query(
  `SELECT r.id FROM relationships r STRAIGHT_JOIN conversations chat ON chat.relationship_id = r.id
   WHERE r.id = CAST(? AS UNSIGNED) FOR UPDATE`,
  [id]
);

const ownName = (relationship) => relationship.companies.find(({ own }) => own).name;

// What a company may do until the owner who started the relationship chooses something else.
const STANDARD = { can_invite: false, can_delete_files: 'own' };

// In the order of the columns can_invite and can_delete_files.
function permissionValues({ can_invite, can_delete_files }) {
  check(typeof can_invite === 'boolean' && ['none', 'own', 'all'].includes(can_delete_files), 'Choose what the company may do.');
  return [can_invite, can_delete_files];
}

// The chosen people of one company, in ID order, and always its owner.
async function ourPeople(db, company, ids) {
  check(Array.isArray(ids) && ids.every(parseId), 'Choose active people from your company.');
  const chosen = new Set(ids.map(String));
  const [rows] = await db.query(
    `SELECT id, is_owner FROM company_members WHERE company_id = CAST(? AS UNSIGNED) AND status = 1 ORDER BY id FOR SHARE`,
    [company]
  );
  const people = rows.filter(({ id, is_owner }) => chosen.has(id) || Number(is_owner) === 1).map(({ id }) => id);
  check([...chosen].every((id) => people.includes(id)), 'Choose active people from your company.');
  return people;
}

// The project is optional.
async function ourProject(db, company, value) {
  if (value == null) return null;
  const [[project]] = await db.query(
    'SELECT id FROM projects WHERE id = CAST(? AS UNSIGNED) AND company_id = CAST(? AS UNSIGNED) FOR SHARE',
    [parseId(value) ?? '0', company]
  );
  check(project, 'Choose a project from your company.');
  return project.id;
}

// Another company on the platform.
async function otherCompany(db, me, value) {
  const id = parseId(value);
  const [[company]] = await db.query('SELECT id, name FROM companies WHERE id = CAST(? AS UNSIGNED)', [id ?? '0']);
  check(company && company.id !== me.company_id, 'Choose another company.');
  return company;
}

// The owners of every company that is in the relationship or invited.
async function owners(db, id) {
  const [rows] = await db.query(
    `SELECT m.id FROM relationship_companies side
     JOIN company_members m ON m.company_id = side.company_id AND m.is_owner = 1 AND m.status = 1
     WHERE side.relationship_id = CAST(? AS UNSIGNED) AND side.status IN ('joined', 'invited')`,
    [id]
  );
  return rows.map((row) => row.id);
}

// Two owners never change the same relationship at once. `work` makes the change and may return the text of a note for
// the chat. Everyone affected hears about it once it is saved.
async function change(req, res, work) {
  const { member: me, params } = req;
  const { updated, chatId, people, before, asked, note } = await inTransaction(async (db) => {
    const id = parseId(params.id);
    await hold(db, id ?? '0');
    const [relationship] = id ? await load(db, me, id) : [];
    check(relationship, 'Relationship not found', 404);
    check(me.is_owner, 'Only company owners can change a relationship.', 403);
    const chat = relationship.chatId;
    const inChat = await activePeople(db, chat);
    const askedBefore = await owners(db, id);
    const text = await work(db, relationship, me);
    return {
      note: text ? await addNote(db, chat, text) : null,
      updated: (await load(db, me, id))[0],
      chatId: chat,
      before: inChat,
      people: await activePeople(db, chat),
      asked: [...askedBefore, ...await owners(db, id)],
    };
  });
  const affected = [...new Set([...before, ...people].map(({ id }) => id))];
  if (note) deliverMessage(people, 'group.message', chatId, note);
  publishMessagingEvent(affected, { type: 'group.changed', conversationId: chatId });
  publishMessagingEvent([...new Set(asked)], { type: 'invitation.changed' });
  res.json(updated ? presentRoster(updated) : null);
}

async function takeOut(db, relationship, companyId) {
  await db.query(
    `DELETE cp FROM conversation_participants cp JOIN company_members m ON m.id = cp.member_id
     WHERE cp.conversation_id = CAST(? AS UNSIGNED) AND m.company_id = CAST(? AS UNSIGNED)`,
    [relationship.chatId, companyId]
  );
  await db.query(
    'DELETE FROM relationship_companies WHERE relationship_id = CAST(? AS UNSIGNED) AND company_id = CAST(? AS UNSIGNED)',
    [relationship.id, companyId]
  );
}

// A company that is asked again starts like a new one.
async function ask(db, relationship, company, status, me) {
  await db.query(
    `INSERT INTO relationship_companies (relationship_id, company_id, status, asked_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) AS asked
     ON DUPLICATE KEY UPDATE status = asked.status, asked_by = asked.asked_by, updated_at = CURRENT_TIMESTAMP,
       can_invite = DEFAULT(can_invite), can_delete_files = DEFAULT(can_delete_files),
       project_id = NULL, hidden_to_message_id = NULL, joined_at = NULL`,
    [relationship.id, company.id, status, me.id]
  );
}

const COMPANY_ACTIONS = {
  invite: (db, relationship, company, me) => ask(db, relationship, company, 'invited', me),
  suggest: (db, relationship, company, me) => ask(db, relationship, company, 'suggested', me),
  // Cancels an invitation, turns a suggestion down or takes it back, or clears a refusal.
  withdraw: (db, relationship, company) => takeOut(db, relationship, company.id),
  async remove(db, relationship, company) {
    await takeOut(db, relationship, company.id);
    return `${relationship.started_by} removed ${company.name}`;
  },
  // The company can read everything from now on. Reading positions stay, so nothing old turns up as unread.
  async share(db, relationship, company, me) {
    await db.query(
      `UPDATE relationship_companies SET hidden_to_message_id = 0, updated_at = CURRENT_TIMESTAMP
       WHERE relationship_id = CAST(? AS UNSIGNED) AND company_id = CAST(? AS UNSIGNED)`,
      [relationship.id, company.id]
    );
    await db.query(
      `UPDATE conversation_participants cp JOIN company_members m ON m.id = cp.member_id
       SET cp.hidden_to_message_id = 0
       WHERE cp.conversation_id = CAST(? AS UNSIGNED) AND m.company_id = CAST(? AS UNSIGNED)`,
      [relationship.chatId, company.id]
    );
    return `${me.name} from ${ownName(relationship)} shared the older messages with ${company.name}`;
  },
  // Chooses what the company may do. Whatever isn't sent stays as it is, and so does `updated_at`, which tells when a
  // company was invited.
  async permit(db, relationship, { id, can_invite, can_delete_files }, me, chosen) {
    await db.query(
      `UPDATE relationship_companies SET can_invite = ?, can_delete_files = ?
       WHERE relationship_id = CAST(? AS UNSIGNED) AND company_id = CAST(? AS UNSIGNED)`,
      [...permissionValues({ can_invite, can_delete_files, ...chosen }), relationship.id, id]
    );
  },
};

router.get('/chats', async (req, res) => {
  res.json((await load(pool, req.member)).map(presentRoster));
});

function ownersOnly(req, res, next) {
  check(req.member.is_owner, 'Only company owners can start a relationship.', 403);
  next();
}

// The other companies on the platform.
router.get('/companies', ownersOnly, async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, name FROM companies WHERE id <> CAST(? AS UNSIGNED) ORDER BY name, id', [req.member.company_id]
  );
  res.json(rows);
});

// How many invitations and suggestions wait for this owner's answer.
router.get('/waiting', ownersOnly, async (req, res) => {
  const [[{ count }]] = await pool.query(
    `SELECT COUNT(*) AS count FROM relationship_companies side
     JOIN relationships r ON r.id = side.relationship_id AND r.closed_at IS NULL
     WHERE (side.status = 'invited' AND side.company_id = CAST(? AS UNSIGNED))
        OR (side.status = 'suggested' AND r.company_id = CAST(? AS UNSIGNED))`,
    [req.member.company_id, req.member.company_id]
  );
  res.json({ count: Number(count) });
});

// The chat opens right away. Companies invited at the start can read all of it, whenever they join.
// `permissions` has what each of them may do, by the company's ID, if that isn't the standard.
router.post('/', ownersOnly, async (req, res) => {
  const me = req.member;
  const details = groupDetails(req.body);
  check(details, GROUP_DETAILS_ERROR);
  const { companyIds, permissions, memberIds, projectId } = req.body;
  check(Array.isArray(companyIds) && companyIds.length, 'Choose at least one other company.');

  const { chat, people, asked } = await inTransaction(async (db) => {
    const companies = new Map();
    for (const value of companyIds) {
      const { id } = await otherCompany(db, me, value);
      companies.set(id, permissionValues({ ...STANDARD, ...permissions?.[id] }));
    }
    const ours = await ourPeople(db, me.company_id, memberIds);
    const project = await ourProject(db, me.company_id, projectId);
    const now = new Date();
    const [relationship] = await db.query(
      'INSERT INTO relationships (company_id, created_at, updated_at) VALUES (?, ?, ?)', [me.company_id, now, now]
    );
    const id = String(relationship.insertId);
    await db.query(
      `INSERT INTO relationship_companies
       (relationship_id, company_id, can_invite, can_delete_files, status, asked_by, project_id, hidden_to_message_id,
        joined_at, created_at, updated_at) VALUES ?`,
      [[
        [id, me.company_id, ...permissionValues(STANDARD), 'joined', null, project, 0, now, now, now],
        ...[...companies].map(([company, allowed]) => [id, company, ...allowed, 'invited', me.id, null, 0, null, now, now]),
      ]]
    );
    const [conversation] = await db.query(
      `INSERT INTO conversations (type, relationship_id, name, purpose, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [GROUP, id, details.name, details.purpose, me.id, now, now]
    );
    const chatId = String(conversation.insertId);
    await addMembers(db, chatId, ours);
    return { chat: chatId, people: ours, asked: await owners(db, id) };
  });
  publishMessagingEvent(people, { type: 'group.created', conversationId: chat });
  publishMessagingEvent(asked, { type: 'invitation.changed' });
  res.status(201).json({ id: chat, type: 'group', relationship: true, ...details });
});

router.post('/:id/answer', (req, res) => change(req, res, async (db, relationship, me) => {
  const { accept, memberIds, projectId } = req.body ?? {};
  check(typeof accept === 'boolean', 'Choose whether to join.');
  if (accept && relationship.status === 'joined') return null; // Answered already, for example in another tab.
  check(relationship.status === 'invited', 'Your company is already in this relationship.', 409);
  const mine = 'relationship_id = CAST(? AS UNSIGNED) AND company_id = CAST(? AS UNSIGNED)';
  if (!accept) {
    await db.query(
      `UPDATE relationship_companies SET status = 'declined', updated_at = CURRENT_TIMESTAMP WHERE ${mine}`,
      [relationship.id, me.company_id]
    );
    return null;
  }
  const people = await ourPeople(db, me.company_id, memberIds);
  const project = await ourProject(db, me.company_id, projectId);
  // Empty for a company that was added later, which starts without the older messages.
  const hiddenTo = relationship.hiddenTo ?? await hideSoFar(db, relationship.chatId);
  await db.query(
    `UPDATE relationship_companies SET status = 'joined', project_id = ?, hidden_to_message_id = ?,
       joined_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE ${mine}`,
    [project, hiddenTo, relationship.id, me.company_id]
  );
  await addMembers(db, relationship.chatId, people, hiddenTo);
  return `${ownName(relationship)} joined`;
}));

// The owner who started the relationship invites other companies, and so do owners who were allowed to. The rest can
// only suggest them.
router.post('/:id/companies', (req, res) => change(req, res, async (db, relationship, me) => {
  const { companyId, action } = req.body ?? {};
  check(typeof action === 'string' && Object.hasOwn(COMPANY_ACTIONS, action), 'Unknown action.');
  check(relationship.status === 'joined', 'Join the relationship first.', 403);
  const other = await otherCompany(db, me, companyId);
  const company = relationship.companies.find(({ id }) => id === other.id)
    ?? { ...other, actions: [relationship.can_invite ? 'invite' : 'suggest'] };
  check(company.actions.includes(action), 'This isn’t possible any more. Something has changed.', 409);
  return COMPANY_ACTIONS[action](db, relationship, company, me, req.body);
}));

router.post('/:id/details', (req, res) => change(req, res, async (db, relationship) => {
  const details = groupDetails(req.body);
  check(relationship.can_run, 'Only the company that started the relationship can change its name and purpose.', 403);
  check(details, GROUP_DETAILS_ERROR);
  await db.query(
    'UPDATE conversations SET name = ?, purpose = ?, updated_at = CURRENT_TIMESTAMP WHERE id = CAST(? AS UNSIGNED)',
    [details.name, details.purpose, relationship.chatId]
  );
}));

router.post('/:id/leave', (req, res) => change(req, res, async (db, relationship, me) => {
  check(relationship.status === 'joined', 'Your company isn’t in this relationship.', 409);
  check(!relationship.can_run, 'Your company started this relationship. Close it instead.', 409);
  await takeOut(db, relationship, me.company_id);
  return `${ownName(relationship)} left`;
}));

// Nobody can open the chat any more. Its messages stay in the database.
router.post('/:id/close', (req, res) => change(req, res, async (db, relationship) => {
  check(relationship.can_run, 'Only the company that started the relationship can close it.', 403);
  await db.query(
    'UPDATE relationships SET closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = CAST(? AS UNSIGNED)',
    [relationship.id]
  );
  await db.query('DELETE FROM conversation_participants WHERE conversation_id = CAST(? AS UNSIGNED)', [relationship.chatId]);
}));

memberRoutes(router, {
  noun: 'relationship',
  people: 'your company',
  alone: true,
  load,
  hold,
  setAdmin: (db, relationship, memberId, admin) => db.query(
    `UPDATE conversation_participants SET is_admin = ?, updated_at = CURRENT_TIMESTAMP
     WHERE conversation_id = CAST(? AS UNSIGNED) AND member_id = CAST(? AS UNSIGNED)`,
    [admin ? 1 : 0, relationship.chatId, memberId]
  ),
});

router.use(sendCheckErrors);

export default router;
