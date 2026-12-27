-- Demo data only. Run once on an existing demo after 004. Fresh installations get it from seed.sql.
-- Assumes the seeded IDs and stops on the first error. Nothing is saved before COMMIT.
USE office_chat_v2;

START TRANSACTION;
SET @now = CURRENT_TIMESTAMP;

INSERT INTO company_members
    (id, company_id, name, email, member_code, position_id, is_owner, status, created_at, updated_at)
VALUES
    (23, 1, 'C1E7', 'c1e7@willow.test', 'WL009', 2, 0, 1, @now, @now),
    (24, 1, 'C1E8', 'c1e8@willow.test', 'WL010', 3, 0, 1, @now, @now),
    (25, 1, 'C1E9', 'c1e9@willow.test', 'WL011', 3, 0, 1, @now, @now);

-- Leads and company owners become different people.
UPDATE team_members SET is_leader = (company_member_id = 2), updated_at = @now
WHERE team_id = 1 AND company_member_id IN (1, 2);

UPDATE project_members
SET is_leader = (project_id, company_member_id) IN ((1, 3), (2, 5), (3, 7), (4, 17)), updated_at = @now
WHERE (project_id, company_member_id) IN ((1, 1), (1, 3), (2, 1), (2, 5), (3, 6), (3, 7), (4, 15), (4, 17));

INSERT INTO teams (id, company_id, name, created_at, updated_at) VALUES
    (2, 1, 'Design', @now, @now),
    (3, 2, 'Product', @now, @now),
    (4, 2, 'Platform', @now, @now),
    (5, 3, 'Analytics', @now, @now),
    (6, 3, 'Mobile', @now, @now);

INSERT INTO team_members (team_id, company_member_id, is_leader, is_admin, created_at, updated_at) VALUES
    (1, 23, 0, 0, @now, @now),
    (2, 5, 1, 0, @now, @now), (2, 3, 0, 1, @now, @now), (2, 24, 0, 0, @now, @now), (2, 25, 0, 0, @now, @now),
    (3, 7, 1, 0, @now, @now), (3, 6, 0, 0, @now, @now), (3, 9, 0, 0, @now, @now), (3, 10, 0, 0, @now, @now),
    (4, 10, 1, 0, @now, @now), (4, 11, 0, 0, @now, @now), (4, 13, 0, 0, @now, @now), (4, 14, 0, 0, @now, @now),
    (5, 16, 1, 0, @now, @now), (5, 15, 0, 0, @now, @now), (5, 17, 0, 0, @now, @now), (5, 18, 0, 0, @now, @now),
    (6, 19, 1, 0, @now, @now), (6, 20, 0, 0, @now, @now), (6, 21, 0, 0, @now, @now), (6, 22, 0, 0, @now, @now);

-- These projects have no chat yet.
INSERT INTO projects (id, company_id, name, description, issue_key, created_at, updated_at) VALUES
    (5, 1, 'Live Scores Widget', 'Embed live scores on partner websites.', 'LIVE', @now, @now),
    (6, 1, 'Billing Portal', 'Let customers view and pay their invoices.', 'BILL', @now, @now),
    (7, 2, 'Fan Engagement App', 'Polls, quizzes and match alerts for fans.', 'FANS', @now, @now),
    (8, 3, 'Player Stats Export', 'Export player statistics as reports.', 'PLYR', @now, @now);

INSERT INTO project_members (project_id, company_member_id, is_leader, created_at, updated_at) VALUES
    (5, 4, 1, @now, @now), (5, 2, 0, @now, @now), (5, 23, 0, @now, @now), (5, 24, 0, @now, @now),
    (6, 2, 1, @now, @now), (6, 1, 0, @now, @now), (6, 5, 0, @now, @now), (6, 25, 0, @now, @now),
    (7, 9, 1, @now, @now), (7, 10, 0, @now, @now), (7, 13, 0, @now, @now), (7, 14, 0, @now, @now),
    (8, 16, 1, @now, @now), (8, 18, 0, @now, @now), (8, 19, 0, @now, @now), (8, 20, 0, @now, @now);

-- The Design team's chat. C1E9 is in the team but left out of the chat.
INSERT INTO conversations (type, team_id, name, purpose, created_by, created_at, updated_at) VALUES
    (2, 2, 'Design', 'Discussion for the Design team.', 5, @now - INTERVAL 1 HOUR, @now - INTERVAL 1 HOUR);
SET @design_chat = LAST_INSERT_ID();

INSERT INTO messages (conversation_id, sender_member_id, category, body, created_at, updated_at) VALUES
    (@design_chat, 5, 1, 'Welcome to the Design team chat. The new icon set is ready to try.', @now - INTERVAL 50 MINUTE, @now - INTERVAL 50 MINUTE),
    (@design_chat, 3, 1, 'Thanks! I will add the icons to the shared library today.', @now - INTERVAL 45 MINUTE, @now - INTERVAL 45 MINUTE);

INSERT INTO conversation_participants (conversation_id, member_id, last_read_message_id, created_at, updated_at)
SELECT @design_chat, company_member_id, (SELECT MAX(id) FROM messages WHERE conversation_id = @design_chat),
       @now - INTERVAL 1 HOUR, @now - INTERVAL 1 HOUR
FROM team_members WHERE team_id = 2 AND company_member_id <> 25;

-- A lead is always in the team chat, so add the new one if Engineering already has a chat.
INSERT INTO conversation_participants (conversation_id, member_id, last_read_message_id, created_at, updated_at)
SELECT c.id, 2, COALESCE((SELECT MAX(m.id) FROM messages m WHERE m.conversation_id = c.id), 0), @now, @now
FROM conversations c
WHERE c.team_id = 1
  AND NOT EXISTS (SELECT 1 FROM conversation_participants p WHERE p.conversation_id = c.id AND p.member_id = 2);

COMMIT;
