import { Router } from 'express';
import { pool, inTransaction, parseId } from '../db.js';
import { publishMessagingEvent } from '../services/messaging-events.js';
import { addMembers } from '../services/participants.js';

const router = Router();
const INVITED = 1,
  CONFIRMED = 3,
  DECLINED = 4;

function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

function groupName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  check(name && name.length <= 255, 'Enter a group name up to 255 characters.');
  return name;
}

async function ownProject(db, id, company) {
  const [[project]] = await db.query('SELECT id,name FROM projects WHERE id=? AND company_id=? FOR SHARE', [
    parseId(id),
    company,
  ]);
  check(project, 'Select a project from your company.');
  return project;
}

async function selected(db, company, ids) {
  check(Array.isArray(ids) && ids.length && ids.every(parseId), 'Select at least one employee.');
  const unique = [...new Set(ids.map(String))];
  const [rows] = await db.query(
    'SELECT id FROM company_members WHERE company_id=? AND status=1 AND id IN (?) FOR SHARE',
    [company, unique]
  );
  check(rows.length === unique.length, 'Select only active employees of your company.');
  return rows.map((row) => row.id);
}

async function ownersOf(db, companies) {
  const [rows] = await db.query('SELECT id FROM company_members WHERE company_id IN (?) AND is_owner=1 AND status=1', [
    companies.filter(Boolean),
  ]);
  return rows.map((row) => row.id);
}

// Each company's owner is always in its shared groups.
const withOwner = async (db, company, ids) => [...new Set([...(await ownersOf(db, [company])), ...ids])];

// Both owners see the invitations and groups between them, so both hear about every change.
const announce = (owners, me) => publishMessagingEvent(owners, { type: 'invitation.changed', by: me.id });

function groupPurpose(value) {
  const purpose = typeof value === 'string' ? value.trim() : '';
  check(purpose.length <= 2000, 'Enter a purpose up to 2,000 characters.');
  return purpose || null;
}

async function saveContacts(db, relationship, company, ids) {
  const members = await withOwner(db, company, await selected(db, company, ids));
  await db.query(
    'DELETE FROM company_relationship_contacts WHERE company_relationship_id=? AND company_id=?',
    [relationship, company]
  );
  await db.query(
    `INSERT INTO company_relationship_contacts
    (company_relationship_id,company_id,company_member_id,created_at,updated_at) VALUES ?`,
    [members.map((id) => [relationship, company, id, new Date(), new Date()])]
  );
}

// Only expose private groups the owner belongs to. Shared chats never become a source.
async function groupOptions(db, me) {
  const [rows] = await db.query(
    `SELECT c.id,c.name,c.project_id, m.id AS member_id
    FROM conversations c
    JOIN conversation_participants mine ON mine.conversation_id=c.id AND mine.member_id=?
    JOIN conversation_participants cp ON cp.conversation_id=c.id
    JOIN company_members m ON m.id=cp.member_id AND m.company_id=? AND m.status=1
    WHERE c.type IN (2,4) AND c.relationship_id IS NULL
    ORDER BY c.type DESC,c.name,c.id,m.name`,
    [me.id, me.company_id]
  );
  const groups = new Map();
  for (const { id, name, project_id, member_id } of rows) {
    if (!groups.has(id)) groups.set(id, { id, name, projectId: project_id, memberIds: [] });
    groups.get(id).memberIds.push(member_id);
  }
  return [...groups.values()];
}

async function inviteGroups(db, me, relationship, groups, memberIds) {
  const options = await groupOptions(db, me);
  const ids =
    memberIds == null ? null : await withOwner(db, me.company_id, await selected(db, me.company_id, memberIds));
  const results = [];
  for (const entry of groups) {
    check(entry && typeof entry === 'object', 'Invalid group.');
    const source = entry.groupId != null ? options.find((g) => g.id === parseId(entry.groupId)) : null;
    check(entry.groupId == null || source, 'Choose one of your local groups.');
    const projectId = source ? source.projectId : entry.projectId;
    const project = projectId != null ? await ownProject(db, projectId, me.company_id) : null;
    if (project) await available(db, relationship, project.id);
    const name = groupName(entry.name ?? project?.name ?? source?.name);
    const [[duplicate]] = await db.query(
      `SELECT id FROM project_collaborations WHERE relationship_id=?
      AND status IN ('pending','active') AND (source_group_id=? OR name=?) FOR UPDATE`,
      [relationship, source?.id ?? null, name]
    );
    check(!duplicate, 'That group is already connected or waiting for approval.', 409);
    const [added] = await db.query(
      `INSERT INTO project_collaborations
      (relationship_id,source_project_id,source_group_id,requested_by,invited_member_ids,name,purpose)
      VALUES (?,?,?,?,?,?,?)`,
      [
        relationship,
        project?.id ?? null,
        source?.id ?? null,
        me.id,
        ids ? JSON.stringify(ids) : null,
        name,
        groupPurpose(entry.purpose),
      ]
    );
    results.push(String(added.insertId));
  }
  return results;
}

router.use((req, res, next) => {
  if (!req.member.is_owner)
    return res.status(403).json({ error: 'Only company owners can manage relationships.' });
  next();
});

router.get('/', async (req, res) => {
  const company = req.member.company_id;
  const query = async (sql, params = [company]) => (await pool.query(sql, params))[0];
  const [companies, projects, members, relationships, links, groups] = await Promise.all([
    query('SELECT id,name FROM companies WHERE id<>? ORDER BY name'),
    query('SELECT id,name FROM projects WHERE company_id=? ORDER BY name'),
    query('SELECT id,name,is_owner FROM company_members WHERE company_id=? AND status=1 ORDER BY name'),
    query(
      `SELECT id,status,inviting_company_id=? AS outgoing,
      IF(inviting_company_id=?,invited_company_id,inviting_company_id) AS partner
      FROM company_relationships WHERE ? IN (inviting_company_id,invited_company_id)
      AND updates_stopped_at IS NULL AND status IN (1,3)`,
      [company, company, company]
    ),
    query(
      `SELECT l.id,l.relationship_id,l.name,l.purpose,l.status,l.conversation_id,
      sender.company_id=? AS outgoing,l.source_group_id,l.invited_member_ids,p.name AS source_name,t.name AS target_name,
      IF(sender.company_id=?,p.id,t.id) AS local_project_id
      FROM project_collaborations l JOIN company_relationships r ON r.id=l.relationship_id
      JOIN company_members sender ON sender.id=l.requested_by LEFT JOIN projects p ON p.id=l.source_project_id LEFT JOIN projects t ON t.id=l.target_project_id
      WHERE ? IN (r.inviting_company_id,r.invited_company_id) AND r.updates_stopped_at IS NULL
      AND l.status IN ('pending','active') ORDER BY l.id DESC`,
      [company, company, company]
    ),
    groupOptions(pool, req.member),
  ]);
  const contacts = relationships.length
    ? await query(
        `SELECT c.company_relationship_id AS rel,m.id,m.company_id
    FROM company_relationship_contacts c JOIN company_members m ON m.id=c.company_member_id
    WHERE c.company_relationship_id IN (?) AND m.status=1`,
        [relationships.map((r) => r.id)]
      )
    : [];
  for (const m of members) m.is_owner = Number(m.is_owner) === 1;
  const owners = members.filter((m) => m.is_owner).map((m) => m.id);
  for (const r of relationships) {
    r.outgoing = Number(r.outgoing) === 1;
    const rows = contacts.filter((c) => c.rel === r.id);
    const own = rows.filter((c) => c.company_id === company).map((c) => c.id);
    r.memberIds = [...new Set([...owners, ...own])];
    r.partnerCount = rows.length - own.length;
  }
  const chats = links.map((l) => l.conversation_id).filter(Boolean);
  const participants = chats.length
    ? await query(
        `SELECT cp.conversation_id,m.id,m.name,m.company_id
    FROM conversation_participants cp JOIN company_members m ON m.id=cp.member_id
    WHERE cp.conversation_id IN (?) AND m.status=1 ORDER BY m.name`,
        [chats]
      )
    : [];
  for (const l of links) {
    l.outgoing = Number(l.outgoing) === 1;
    l.requestedCount = l.invited_member_ids?.length;
    if (!l.outgoing) l.source_group_id = null;
    delete l.invited_member_ids;
    l.participants = participants.filter((p) => p.conversation_id === l.conversation_id);
  }
  const [[self]] = await pool.query('SELECT name FROM companies WHERE id=?', [company]);
  res.json({ company, companyName: self.name, companies, projects, members, relationships, links, groups });
});

// How many invitations wait for this owner's answer, to connect or to share a group.
router.get('/waiting', async (req, res) => {
  const company = req.member.company_id;
  const [[{ count }]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM company_relationships
              WHERE invited_company_id=? AND status=? AND updates_stopped_at IS NULL)
      + (SELECT COUNT(*) FROM project_collaborations l
          JOIN company_relationships r ON r.id=l.relationship_id AND r.status=? AND r.updates_stopped_at IS NULL
          JOIN company_members sender ON sender.id=l.requested_by
          WHERE l.status='pending' AND sender.company_id<>?
          AND ? IN (r.inviting_company_id,r.invited_company_id)) AS count`,
    [company, INVITED, CONFIRMED, company, company]
  );
  res.json({ count: Number(count) });
});

// Lock the company pair in a stable order, including when both owners invite at once.
router.post('/', async (req, res) => {
  const me = req.member;
  const company = me.company_id;
  const { partnerId, projectId, name, memberIds } = req.body ?? {};
  const partner = parseId(partnerId);
  check(partner && partner !== company, 'Choose another company.');
  const groups = req.body?.groups ?? (projectId != null ? [{ projectId, name }] : []);
  check(Array.isArray(groups), 'Invalid groups.');
  const { owners, ...result } = await inTransaction(async (db) => {
    const [pair] = await db.query(
      'SELECT id,name,email FROM companies WHERE id IN (?,?) ORDER BY id FOR UPDATE',
      [company, partner]
    );
    const other = pair.find((c) => c.id === partner);
    check(other, 'Company not found.', 404);

    const [[previous]] = await db.query(
      `SELECT id,status FROM company_relationships
      WHERE ((inviting_company_id=? AND invited_company_id=?) OR (inviting_company_id=? AND invited_company_id=?))
      AND updates_stopped_at IS NULL FOR UPDATE`,
      [company, partner, partner, company]
    );
    let relationship = previous?.id;
    if (!previous || previous.status === DECLINED) {
      const values = [company, partner, me.id, other.name, other.name, other.email];
      if (!previous) {
        const [added] = await db.query(
          `INSERT INTO company_relationships
          (inviting_company_id,invited_company_id,invited_by_member_id,invite_company_name,invite_name,invite_email,status,invite_sent_at,created_at,updated_at)
          VALUES (?,?,?,?,?,?,1,NOW(),NOW(),NOW())`,
          values
        );
        relationship = String(added.insertId);
      } else {
        await db.query(
          `UPDATE company_relationships SET inviting_company_id=?,invited_company_id=?,invited_by_member_id=?,
          invite_company_name=?,invite_name=?,invite_email=?,status=1,declined_at=NULL,invite_sent_at=NOW() WHERE id=?`,
          [...values, relationship]
        );
        await db.query('DELETE FROM company_relationship_contacts WHERE company_relationship_id=?', [
          relationship,
        ]);
      }
      await saveContacts(db, relationship, company, memberIds);
    } else {
      check(groups.length, 'This relationship already exists.', 409);
      check(previous.status === CONFIRMED, 'A company invitation is already pending.', 409);
    }
    const linkIds = groups.length ? await inviteGroups(db, me, relationship, groups, memberIds) : [];
    return {
      id: linkIds[0] ?? relationship,
      relationshipId: relationship,
      linkIds,
      owners: await ownersOf(db, [company, partner]),
    };
  });
  announce(owners, me);
  res.status(201).json(result);
});

async function available(db, rel, project) {
  const [[used]] = await db.query(
    `SELECT id FROM project_collaborations
    WHERE relationship_id=? AND ? IN (source_project_id,target_project_id)
    AND status IN ('active','pending') FOR UPDATE`,
    [rel, project]
  );
  check(!used, 'This project is already linked or pending with this company.', 409);
}

async function lockRelationship(db, id, company) {
  const [[row]] = await db.query(
    `SELECT * FROM company_relationships WHERE id=? AND updates_stopped_at IS NULL
    AND ? IN (inviting_company_id,invited_company_id) FOR UPDATE`,
    [parseId(id), company]
  );
  check(row, 'Relationship not found.', 404);
  return row;
}

router.post('/:id', async (req, res) => {
  const company = req.member.company_id;
  const { action, memberIds } = req.body ?? {};
  const owners = await inTransaction(async (db) => {
    const r = await lockRelationship(db, req.params.id, company);
    const both = await ownersOf(db, [r.inviting_company_id, r.invited_company_id]);
    if (action === 'members' && r.status === CONFIRMED) {
      await saveContacts(db, r.id, company, memberIds);
      return both;
    }
    check(r.status === INVITED, 'Invitation no longer pending.', 409);
    if (
      (action === 'cancel' && company === r.inviting_company_id) ||
      (action === 'reject' && company === r.invited_company_id)
    ) {
      await db.query('UPDATE company_relationships SET status=4,declined_at=NOW() WHERE id=?', [r.id]);
      await db.query(
        "UPDATE project_collaborations SET status='cancelled' WHERE relationship_id=? AND status='pending'",
        [r.id]
      );
      return both;
    }
    check(action === 'accept' && company === r.invited_company_id, 'Only the invited owner can accept.', 403);
    await saveContacts(db, r.id, company, memberIds);
    await db.query(
      'UPDATE company_relationships SET status=3,accepted_at=NOW(),updated_at=NOW() WHERE id=?',
      [r.id]
    );
    return both;
  });
  announce(owners, req.member);
  res.json({ ok: true });
});

// Participant rows are a snapshot. Later changes to defaults never change existing groups.
async function changeGroup(db, me, link, body) {
  const { action, memberIds, name, projectId } = body;
  const company = me.company_id;
  const incoming = link.company_id !== company;
  let chat = link.conversation_id;
  let notify = [];
  let details = {};
  if (action === 'accept' && incoming && link.status === 'active') return { chat, notify };
  if (link.status === 'pending') {
    if ((incoming && action === 'reject') || (!incoming && action === 'cancel')) {
      await db.query('UPDATE project_collaborations SET status=? WHERE id=?', [
        incoming ? 'rejected' : 'cancelled',
        link.id,
      ]);
    } else {
      check(action === 'accept' && incoming, 'Only the invited owner can link a project.', 403);
      const target = link.source_project_id ? await ownProject(db, projectId, company) : null;
      if (target) await available(db, link.relationship_id, target.id);
      const [defaults] = await db.query(
        `SELECT company_member_id AS id,company_id FROM company_relationship_contacts
        WHERE company_relationship_id=?`,
        [link.relationship_id]
      );
      const roster = (id) => defaults.filter((row) => row.company_id === id).map((row) => row.id);
      // Skip anyone who has left the inviting company since.
      const [invited] = await db.query(
        'SELECT id FROM company_members WHERE company_id=? AND status=1 AND id IN (?) FOR SHARE',
        [link.company_id, [0, ...(link.invited_member_ids ?? roster(link.company_id))]]
      );
      const sourceMembers = await withOwner(
        db,
        link.company_id,
        invited.map((row) => row.id)
      );
      const targetMembers = await withOwner(
        db,
        company,
        await selected(db, company, memberIds ?? roster(company))
      );
      notify = [...sourceMembers, ...targetMembers];
      const [created] = await db.query(
        `INSERT INTO conversations(type,name,purpose,relationship_id,created_by,created_at,updated_at)
        VALUES(2,?,?,?,?,NOW(),NOW())`,
        [link.name, link.purpose, link.relationship_id, link.requested_by]
      );
      chat = String(created.insertId);
      await addMembers(db, chat, notify);
      await db.query(
        `UPDATE project_collaborations SET status='active',target_project_id=?,conversation_id=? WHERE id=?`,
        [target?.id ?? null, chat, link.id]
      );
      details = { members: notify };
    }
  } else {
    check(link.status === 'active', 'This project invitation is closed.', 409);
    await db.query('SELECT id FROM conversations WHERE id=? FOR UPDATE', [chat]);
    const [current] = await db.query(
      `SELECT p.member_id AS id,m.company_id FROM conversation_participants p
      JOIN company_members m ON m.id=p.member_id WHERE p.conversation_id=? FOR UPDATE`,
      [chat]
    );
    notify = current.map((m) => m.id);
    if (action === 'members') {
      const next = await withOwner(db, company, await selected(db, company, memberIds));
      const own = current.filter((m) => m.company_id === company).map((m) => m.id);
      const added = next.filter((id) => !own.includes(id));
      const removed = own.filter((id) => !next.includes(id));
      if (removed.length)
        await db.query('DELETE FROM conversation_participants WHERE conversation_id=? AND member_id IN (?)', [
          chat,
          removed,
        ]);
      if (added.length) await addMembers(db, chat, added);
      notify.push(...added);
      details = { added, removed };
    } else if (action === 'rename') {
      details = { name: groupName(name) };
      await db.query('UPDATE conversations SET name=?,updated_at=NOW() WHERE id=?', [details.name, chat]);
      await db.query('UPDATE project_collaborations SET name=? WHERE id=?', [details.name, link.id]);
    } else if (action === 'disconnect') {
      await db.query("UPDATE project_collaborations SET status='disconnected' WHERE id=?", [link.id]);
      await db.query('DELETE FROM conversation_participants WHERE conversation_id=?', [chat]);
    } else check(false, 'Invalid group action.');
  }
  await db.query(
    'INSERT INTO collaboration_activity(collaboration_id,actor_id,action,details) VALUES(?,?,?,?)',
    [link.id, me.id, action, JSON.stringify(details)]
  );
  return { chat, notify };
}

router.post('/:id/projects/:linkId', async (req, res) => {
  const { chat, notify, owners } = await inTransaction(async (db) => {
    const r = await lockRelationship(db, req.params.id, req.member.company_id);
    check(r.status === CONFIRMED, 'Accept the company invitation first.', 409);
    const [[link]] = await db.query(
      `SELECT l.*,sender.company_id FROM project_collaborations l
      JOIN company_members sender ON sender.id=l.requested_by WHERE l.id=? AND l.relationship_id=? FOR UPDATE`,
      [parseId(req.params.linkId), r.id]
    );
    check(link, 'Project link not found.', 404);
    const result = await changeGroup(db, req.member, link, req.body ?? {});
    return { ...result, owners: await ownersOf(db, [r.inviting_company_id, r.invited_company_id]) };
  });
  announce(owners, req.member);
  if (notify.length) publishMessagingEvent(notify, { type: 'group.changed', conversationId: chat });
  res.json({ conversationId: chat });
});

router.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  next(err);
});

export default router;
