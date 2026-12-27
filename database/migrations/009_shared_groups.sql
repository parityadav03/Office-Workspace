-- Run once on an existing demo after 008. Fresh installations use schema.sql and seed.sql.
USE office_chat_v2;

-- What a shared group is for. Sent with the invitation and copied to the chat when it is accepted.
ALTER TABLE project_collaborations
    ADD purpose TEXT NULL AFTER name;

-- Admins of a shared group may change who joins from their own company.
-- Teams and projects keep their admins in team_members and project_members.
ALTER TABLE conversation_participants
    ADD is_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER member_id;

-- Each company's owner is always in its shared groups. Earlier messages don't count as unread.
INSERT INTO conversation_participants (conversation_id, member_id, last_read_message_id, created_at, updated_at)
SELECT l.conversation_id, m.id,
    COALESCE((SELECT MAX(x.id) FROM messages x WHERE x.conversation_id = l.conversation_id), 0),
    CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM project_collaborations l
JOIN company_relationships r ON r.id = l.relationship_id
JOIN company_members m ON m.company_id IN (r.inviting_company_id, r.invited_company_id) AND m.is_owner = 1 AND m.status = 1
WHERE l.status = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM conversation_participants x WHERE x.conversation_id = l.conversation_id AND x.member_id = m.id
  );
