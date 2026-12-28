// Adds people to a chat. Earlier messages don't count as unread, and those up to `hiddenTo` stay hidden from them.
export async function addMembers(db, chat, ids, hiddenTo = '0') {
  const [[{ latest }]] = await db.query(
    'SELECT COALESCE(MAX(id), 0) AS latest FROM messages WHERE conversation_id=?', [chat]
  );
  await db.query(
    `INSERT INTO conversation_participants
    (conversation_id,member_id,last_read_message_id,hidden_to_message_id,created_at,updated_at) VALUES ?`,
    [ids.map((id) => [chat, id, latest, hiddenTo, new Date(), new Date()])]
  );
}

// The active people in a chat, with their company and the last message that is hidden from them.
export async function activePeople(db, chat) {
  const [rows] = await db.query(
    `SELECT m.id, m.name, company.name AS company, p.hidden_to_message_id AS hidden_to
     FROM conversation_participants p
     JOIN company_members m ON m.id = p.member_id AND m.status = 1
     JOIN companies company ON company.id = m.company_id
     WHERE p.conversation_id = CAST(? AS UNSIGNED)`,
    [chat]
  );
  return rows;
}

export async function activeParticipants(db, chat) {
  return (await activePeople(db, chat)).map(({ id }) => id);
}

// Trimmed name and purpose for a new group, or null when either is missing or too long.
export function groupDetails(body) {
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  const name = text(body?.name);
  const purpose = text(body?.purpose);
  return name && name.length <= 255 && purpose && purpose.length <= 2000 ? { name, purpose } : null;
}

export const GROUP_DETAILS_ERROR = 'Enter a name (up to 255 characters) and purpose (up to 2,000 characters)';
