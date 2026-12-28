-- Fictional demo data. Run once after schema.sql in an empty office_chat_v2.
USE office_chat_v2;

START TRANSACTION;
SET @seed_time = CURRENT_TIMESTAMP;

INSERT INTO companies (id, name, size, country, email, created_at, updated_at) VALUES
    (1, 'Willow Labs', '11-50', 'India', 'office@willow.test', @seed_time, @seed_time),
    (2, 'Harbor Sports', '11-50', 'India', 'office@harbor.test', @seed_time, @seed_time),
    (3, 'Summit Digital', '1-10', 'India', 'office@summit.test', @seed_time, @seed_time);

INSERT INTO positions (id, company_id, name, created_at, updated_at) VALUES
    (1, 1, 'CEO', @seed_time, @seed_time),
    (2, 1, 'Developer', @seed_time, @seed_time),
    (3, 1, 'Designer', @seed_time, @seed_time),
    (4, 2, 'Product Manager', @seed_time, @seed_time),
    (5, 2, 'Developer', @seed_time, @seed_time),
    (6, 2, 'Designer', @seed_time, @seed_time),
    (7, 3, 'CEO', @seed_time, @seed_time),
    (8, 3, 'Developer', @seed_time, @seed_time),
    (9, 3, 'Designer', @seed_time, @seed_time),
    (10, 2, 'CEO', @seed_time, @seed_time);

INSERT INTO company_members
    (id, company_id, name, email, member_code, position_id, is_owner, status, created_at, updated_at)
VALUES
    (1, 1, 'C1E1', 'maya@willow.test', 'WL001', 1, 1, 1, @seed_time, @seed_time),
    (2, 1, 'C1E2', 'dev@willow.test', 'WL002', 2, 0, 1, @seed_time, @seed_time),
    (3, 1, 'C1E3', 'asha@willow.test', 'WL003', 2, 0, 1, @seed_time, @seed_time),
    (4, 1, 'C1E4', 'nikhil@willow.test', 'WL004', 2, 0, 1, @seed_time, @seed_time),
    (5, 1, 'C1E5', 'tara@willow.test', 'WL005', 3, 0, 1, @seed_time, @seed_time),
    (6, 2, 'C2E1', 'samira@harbor.test', 'HS001', 10, 1, 1, @seed_time, @seed_time),
    (7, 2, 'C2E2', 'kiran@harbor.test', 'HS002', 4, 0, 1, @seed_time, @seed_time),
    (8, 1, 'C1E6', 'ishan@willow.test', 'WL008', 2, 0, 0, @seed_time, @seed_time),
    (9, 2, 'C2E3', 'c2e3@harbor.test', 'HS003', 6, 0, 1, @seed_time, @seed_time),
    (10, 2, 'C2E4', 'c2e4@harbor.test', 'HS004', 5, 0, 1, @seed_time, @seed_time),
    (11, 2, 'C2E5', 'c2e5@harbor.test', 'HS005', 5, 0, 1, @seed_time, @seed_time),
    (12, 2, 'C2E6', 'c2e6@harbor.test', 'HS006', 6, 0, 1, @seed_time, @seed_time),
    (13, 2, 'C2E7', 'c2e7@harbor.test', 'HS007', 5, 0, 1, @seed_time, @seed_time),
    (14, 2, 'C2E8', 'c2e8@harbor.test', 'HS008', 5, 0, 1, @seed_time, @seed_time),
    (15, 3, 'C3E1', 'c3e1@summit.test', 'SD001', 7, 1, 1, @seed_time, @seed_time),
    (16, 3, 'C3E2', 'c3e2@summit.test', 'SD002', 8, 0, 1, @seed_time, @seed_time),
    (17, 3, 'C3E3', 'c3e3@summit.test', 'SD003', 9, 0, 1, @seed_time, @seed_time),
    (18, 3, 'C3E4', 'c3e4@summit.test', 'SD004', 8, 0, 1, @seed_time, @seed_time),
    (19, 3, 'C3E5', 'c3e5@summit.test', 'SD005', 8, 0, 1, @seed_time, @seed_time),
    (20, 3, 'C3E6', 'c3e6@summit.test', 'SD006', 9, 0, 1, @seed_time, @seed_time),
    (21, 3, 'C3E7', 'c3e7@summit.test', 'SD007', 8, 0, 1, @seed_time, @seed_time),
    (22, 3, 'C3E8', 'c3e8@summit.test', 'SD008', 8, 0, 1, @seed_time, @seed_time),
    (23, 1, 'C1E7', 'c1e7@willow.test', 'WL009', 2, 0, 1, @seed_time, @seed_time),
    (24, 1, 'C1E8', 'c1e8@willow.test', 'WL010', 3, 0, 1, @seed_time, @seed_time),
    (25, 1, 'C1E9', 'c1e9@willow.test', 'WL011', 3, 0, 1, @seed_time, @seed_time);

-- The owner is in every team and project of the company, and leads none of them.
-- Admins manage who is in the team's chat.
INSERT INTO teams (id, company_id, name, created_at, updated_at) VALUES
    (1, 1, 'Engineering', @seed_time, @seed_time),
    (2, 1, 'Design', @seed_time, @seed_time),
    (3, 2, 'Product', @seed_time, @seed_time),
    (4, 2, 'Platform', @seed_time, @seed_time),
    (5, 3, 'Analytics', @seed_time, @seed_time),
    (6, 3, 'Mobile', @seed_time, @seed_time);

INSERT INTO team_members (team_id, company_member_id, is_leader, is_admin, created_at, updated_at) VALUES
    (1, 2, 1, 0, @seed_time, @seed_time), (1, 1, 0, 0, @seed_time, @seed_time), (1, 3, 0, 0, @seed_time, @seed_time), (1, 4, 0, 0, @seed_time, @seed_time), (1, 23, 0, 0, @seed_time, @seed_time),
    (2, 5, 1, 0, @seed_time, @seed_time), (2, 1, 0, 0, @seed_time, @seed_time), (2, 3, 0, 1, @seed_time, @seed_time), (2, 24, 0, 0, @seed_time, @seed_time), (2, 25, 0, 0, @seed_time, @seed_time),
    (3, 7, 1, 0, @seed_time, @seed_time), (3, 6, 0, 0, @seed_time, @seed_time), (3, 9, 0, 0, @seed_time, @seed_time), (3, 10, 0, 0, @seed_time, @seed_time),
    (4, 10, 1, 0, @seed_time, @seed_time), (4, 6, 0, 0, @seed_time, @seed_time), (4, 11, 0, 0, @seed_time, @seed_time), (4, 13, 0, 0, @seed_time, @seed_time), (4, 14, 0, 0, @seed_time, @seed_time),
    (5, 16, 1, 0, @seed_time, @seed_time), (5, 15, 0, 0, @seed_time, @seed_time), (5, 17, 0, 0, @seed_time, @seed_time), (5, 18, 0, 0, @seed_time, @seed_time),
    (6, 19, 1, 0, @seed_time, @seed_time), (6, 15, 0, 0, @seed_time, @seed_time), (6, 20, 0, 0, @seed_time, @seed_time), (6, 21, 0, 0, @seed_time, @seed_time), (6, 22, 0, 0, @seed_time, @seed_time);

INSERT INTO projects
    (id, company_id, relationship_id, name, description, issue_key, created_at, updated_at)
VALUES
    (1, 1, NULL, 'Cricket API v3', 'Update the fixtures and scores API.', 'CRIC', @seed_time, @seed_time),
    (2, 1, NULL, 'Fantasy App', 'Build the team selection experience.', 'FANT', @seed_time, @seed_time);

INSERT INTO project_members (project_id, company_member_id, is_leader, created_at, updated_at) VALUES
    (1, 1, 0, @seed_time, @seed_time),
    (1, 2, 0, @seed_time, @seed_time),
    (1, 3, 1, @seed_time, @seed_time),
    (1, 4, 0, @seed_time, @seed_time),
    (2, 1, 0, @seed_time, @seed_time),
    (2, 3, 0, @seed_time, @seed_time),
    (2, 5, 1, @seed_time, @seed_time);

INSERT INTO conversations (id, type, project_id, relationship_id, name, purpose, created_by, created_at, updated_at) VALUES
    (1, 4, 1, NULL, 'Cricket API v3', 'Internal engineering discussion.', 1, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (2, 4, 2, NULL, 'Fantasy App', 'Internal project discussion.', 1, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (3, 2, NULL, NULL, 'Design review', 'Review workspace UI mockups.', 3, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (5, 1, NULL, NULL, NULL, NULL, 3, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY);

INSERT INTO conversation_participants (conversation_id, member_id, created_at, updated_at) VALUES
    (1, 1, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (1, 2, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (1, 3, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (1, 4, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (2, 1, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (2, 3, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (2, 5, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (3, 3, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (3, 4, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (3, 5, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (5, 3, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY),
    (5, 4, @seed_time - INTERVAL 2 DAY, @seed_time - INTERVAL 2 DAY);

INSERT INTO messages (id, conversation_id, sender_member_id, category, body, created_at, updated_at) VALUES
    (1, 1, 2, 1, 'Pushed the new fixtures endpoint to staging.', @seed_time - INTERVAL 300 MINUTE, @seed_time - INTERVAL 300 MINUTE),
    (2, 1, 4, 2, 'The scores API returns duplicates for T20 matches.', @seed_time - INTERVAL 120 MINUTE, @seed_time - INTERVAL 120 MINUTE),
    (3, 1, 3, 3, 'The staging scores endpoint returned a 500 during the retest.', @seed_time - INTERVAL 110 MINUTE, @seed_time - INTERVAL 110 MINUTE),
    (4, 2, 5, 1, 'The team builder screens are ready for review.', @seed_time - INTERVAL 1 DAY, @seed_time - INTERVAL 1 DAY),
    (5, 3, 5, 4, '@C1E3, could we try a darker sidebar for the mockups?', @seed_time - INTERVAL 170 MINUTE, @seed_time - INTERVAL 170 MINUTE),
    (7, 5, 4, 1, 'Did you review the fixtures pull request?', @seed_time - INTERVAL 20 MINUTE, @seed_time - INTERVAL 20 MINUTE);

INSERT INTO messages (id, conversation_id, sender_member_id, reply_to_message_id, body, created_at, updated_at) VALUES
    (9, 5, 3, 7, 'Yes, the tests passed and I merged it.', @seed_time - INTERVAL 15 MINUTE, @seed_time - INTERVAL 15 MINUTE);

INSERT INTO message_mentions (message_id, member_id, created_at, updated_at) VALUES
    (5, 3, @seed_time - INTERVAL 170 MINUTE, @seed_time - INTERVAL 170 MINUTE);

-- Private projects for the other two companies. Shared groups are created on acceptance.
INSERT INTO projects (id,company_id,name,description,issue_key,created_at,updated_at) VALUES
    (3,2,'Cricket Integration','Integrate scores into the sports dashboard.','INTG',@seed_time,@seed_time),
    (4,3,'Sports Analytics','Build a match analytics dashboard.','STAT',@seed_time,@seed_time);

INSERT INTO project_members (project_id,company_member_id,is_leader,created_at,updated_at) VALUES
    (3,6,0,@seed_time,@seed_time), (3,7,1,@seed_time,@seed_time), (3,9,0,@seed_time,@seed_time),
    (3,10,0,@seed_time,@seed_time), (3,11,0,@seed_time,@seed_time),
    (4,15,0,@seed_time,@seed_time), (4,16,0,@seed_time,@seed_time), (4,17,1,@seed_time,@seed_time);

INSERT INTO conversations (type,project_id,name,created_by,created_at,updated_at)
SELECT 4,id,name,IF(company_id=2,6,15),@seed_time,@seed_time FROM projects WHERE id IN (3,4);

INSERT INTO conversation_participants (conversation_id,member_id,created_at,updated_at)
SELECT c.id,p.company_member_id,@seed_time,@seed_time FROM conversations c
JOIN project_members p ON p.project_id=c.project_id WHERE c.type=4 AND c.project_id IN (3,4);

-- Projects without a chat yet.
INSERT INTO projects (id, company_id, name, description, issue_key, created_at, updated_at) VALUES
    (5, 1, 'Live Scores Widget', 'Embed live scores on partner websites.', 'LIVE', @seed_time, @seed_time),
    (6, 1, 'Billing Portal', 'Let customers view and pay their invoices.', 'BILL', @seed_time, @seed_time),
    (7, 2, 'Fan Engagement App', 'Polls, quizzes and match alerts for fans.', 'FANS', @seed_time, @seed_time),
    (8, 3, 'Player Stats Export', 'Export player statistics as reports.', 'PLYR', @seed_time, @seed_time);

INSERT INTO project_members (project_id, company_member_id, is_leader, created_at, updated_at) VALUES
    (5, 4, 1, @seed_time, @seed_time), (5, 1, 0, @seed_time, @seed_time), (5, 2, 0, @seed_time, @seed_time), (5, 23, 0, @seed_time, @seed_time), (5, 24, 0, @seed_time, @seed_time),
    (6, 2, 1, @seed_time, @seed_time), (6, 1, 0, @seed_time, @seed_time), (6, 5, 0, @seed_time, @seed_time), (6, 25, 0, @seed_time, @seed_time),
    (7, 9, 1, @seed_time, @seed_time), (7, 6, 0, @seed_time, @seed_time), (7, 10, 0, @seed_time, @seed_time), (7, 13, 0, @seed_time, @seed_time), (7, 14, 0, @seed_time, @seed_time),
    (8, 16, 1, @seed_time, @seed_time), (8, 15, 0, @seed_time, @seed_time), (8, 18, 0, @seed_time, @seed_time), (8, 19, 0, @seed_time, @seed_time), (8, 20, 0, @seed_time, @seed_time);

-- The Design team's chat. C1E9 is in the team but left out of the chat.
INSERT INTO conversations (type, team_id, name, purpose, created_by, created_at, updated_at) VALUES
    (2, 2, 'Design', 'Discussion for the Design team.', 5, @seed_time - INTERVAL 1 HOUR, @seed_time - INTERVAL 1 HOUR);
SET @design_chat = LAST_INSERT_ID();

INSERT INTO messages (conversation_id, sender_member_id, category, body, created_at, updated_at) VALUES
    (@design_chat, 5, 1, 'Welcome to the Design team chat. The new icon set is ready to try.', @seed_time - INTERVAL 50 MINUTE, @seed_time - INTERVAL 50 MINUTE),
    (@design_chat, 3, 1, 'Thanks! I will add the icons to the shared library today.', @seed_time - INTERVAL 45 MINUTE, @seed_time - INTERVAL 45 MINUTE);

INSERT INTO conversation_participants (conversation_id, member_id, created_at, updated_at)
SELECT @design_chat, company_member_id, @seed_time - INTERVAL 1 HOUR, @seed_time - INTERVAL 1 HOUR
FROM team_members WHERE team_id = 2 AND company_member_id <> 25;

-- Start existing members at the current end of each conversation.
UPDATE conversation_participants AS p
SET p.last_read_message_id = COALESCE(
    (SELECT MAX(m.id) FROM messages m WHERE m.conversation_id = p.conversation_id), 0
);
COMMIT;
