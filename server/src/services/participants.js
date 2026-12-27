export async function addMembers(db, chat, ids) {
  // Members can browse prior history without receiving badges for it on joining.
  const [[{ latest }]] = await db.query(
    'SELECT COALESCE(MAX(id), 0) AS latest FROM messages WHERE conversation_id=?', [chat]
  );
  await db.query(
    `INSERT INTO conversation_participants
    (conversation_id,member_id,last_read_message_id,created_at,updated_at) VALUES ?`,
    [ids.map((id) => [chat, id, latest, new Date(), new Date()])]
  );
}

// The active people in a chat, with their names.
export async function activePeople(db, chat) {
  const [rows] = await db.query(
    `SELECT m.id, m.name FROM conversation_participants p
     JOIN company_members m ON m.id = p.member_id AND m.status = 1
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
