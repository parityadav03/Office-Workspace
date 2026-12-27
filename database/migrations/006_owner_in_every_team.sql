-- Run on an existing demo after 005. Fresh installations get this from seed.sql.
-- Puts each company's owner in all of its teams and projects, and in their chats.
-- Only adds missing rows, so running it again changes nothing.
USE office_chat_v2;

START TRANSACTION;
SET @now = CURRENT_TIMESTAMP;

INSERT INTO team_members (team_id, company_member_id, created_at, updated_at)
SELECT t.id, m.id, @now, @now
FROM teams t
JOIN company_members m ON m.company_id = t.company_id AND m.is_owner = 1 AND m.status = 1
WHERE t.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM team_members x WHERE x.team_id = t.id AND x.company_member_id = m.id);

INSERT INTO project_members (project_id, company_member_id, created_at, updated_at)
SELECT p.id, m.id, @now, @now
FROM projects p
JOIN company_members m ON m.company_id = p.company_id AND m.is_owner = 1 AND m.status = 1
WHERE NOT EXISTS (SELECT 1 FROM project_members x WHERE x.project_id = p.id AND x.company_member_id = m.id);

-- Team chats and internal project chats (type 4). Earlier messages don't count as unread.
INSERT INTO conversation_participants (conversation_id, member_id, last_read_message_id, created_at, updated_at)
SELECT c.id, m.id, COALESCE((SELECT MAX(x.id) FROM messages x WHERE x.conversation_id = c.id), 0), @now, @now
FROM conversations c
LEFT JOIN teams t ON t.id = c.team_id
LEFT JOIN projects p ON p.id = c.project_id AND c.type = 4
JOIN company_members m ON m.company_id = COALESCE(t.company_id, p.company_id) AND m.is_owner = 1 AND m.status = 1
WHERE NOT EXISTS (SELECT 1 FROM conversation_participants x WHERE x.conversation_id = c.id AND x.member_id = m.id);

COMMIT;
