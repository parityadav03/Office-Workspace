-- Demo data only. Run once on an existing demo after 011. Fresh installations get it from seed.sql.
-- Adds a fourth company, Cedar Media, and a relationship of all four companies.
-- Assumes the seeded IDs and stops on the first error. Nothing is saved before COMMIT.
USE office_chat_v2;

START TRANSACTION;
SET @now = CURRENT_TIMESTAMP;

INSERT INTO companies (id, name, size, country, email, created_at, updated_at) VALUES
    (4, 'Cedar Media', '1-10', 'India', 'office@cedar.test', @now, @now);

INSERT INTO positions (id, company_id, name, created_at, updated_at) VALUES
    (11, 4, 'CEO', @now, @now),
    (12, 4, 'Video Editor', @now, @now),
    (13, 4, 'Developer', @now, @now);

INSERT INTO company_members
    (id, company_id, name, email, member_code, position_id, is_owner, status, created_at, updated_at)
VALUES
    (26, 4, 'C4E1', 'c4e1@cedar.test', 'CM001', 11, 1, 1, @now, @now),
    (27, 4, 'C4E2', 'c4e2@cedar.test', 'CM002', 12, 0, 1, @now, @now),
    (28, 4, 'C4E3', 'c4e3@cedar.test', 'CM003', 13, 0, 1, @now, @now),
    (29, 4, 'C4E4', 'c4e4@cedar.test', 'CM004', 12, 0, 1, @now, @now),
    (30, 4, 'C4E5', 'c4e5@cedar.test', 'CM005', 13, 0, 1, @now, @now);

-- The owner is in every team and project, and leads none of them.
INSERT INTO teams (id, company_id, name, created_at, updated_at) VALUES (7, 4, 'Video', @now, @now);
INSERT INTO team_members (team_id, company_member_id, is_leader, is_admin, created_at, updated_at) VALUES
    (7, 27, 1, 0, @now, @now), (7, 26, 0, 0, @now, @now), (7, 29, 0, 0, @now, @now), (7, 30, 0, 0, @now, @now);

INSERT INTO projects (id, company_id, name, description, issue_key, created_at, updated_at) VALUES
    (9, 4, 'Match Highlights', 'Cut short video highlights after every match.', 'HIGH', @now, @now);
INSERT INTO project_members (project_id, company_member_id, is_leader, created_at, updated_at) VALUES
    (9, 28, 1, @now, @now), (9, 26, 0, @now, @now), (9, 27, 0, @now, @now), (9, 29, 0, @now, @now);

-- Cricket Fan App, a relationship of all four companies. Willow Labs started it with Harbor Sports and Summit Digital.
-- Cedar Media was added later, so its people can't read the older messages until an owner shares them.
SET @started = @now - INTERVAL 3 DAY, @added = @now - INTERVAL 3 HOUR;
INSERT INTO relationships (company_id, created_at, updated_at) VALUES (1, @started, @started);
SET @relationship = LAST_INSERT_ID();
INSERT INTO conversations (type, relationship_id, name, purpose, created_by, created_at, updated_at) VALUES
    (2, @relationship, 'Cricket Fan App', 'Build one app where fans follow live scores, stats and highlights.', 1, @started, @started);
SET @fan_app = LAST_INSERT_ID();

-- Body type 5 is a note that nobody wrote.
INSERT INTO messages (conversation_id, sender_member_id, body_type, body, created_at, updated_at) VALUES
    (@fan_app, 1, 1, 'Welcome! We bring the live scores, Harbor Sports builds the app and Summit Digital adds the player stats.', @started, @started),
    (@fan_app, NULL, 5, 'Harbor Sports joined', @started + INTERVAL 2 HOUR, @started + INTERVAL 2 HOUR),
    (@fan_app, NULL, 5, 'Summit Digital joined', @started + INTERVAL 5 HOUR, @started + INTERVAL 5 HOUR),
    (@fan_app, 9, 1, 'The first screens are ready. Live scores are at the top, polls and quizzes below.', @now - INTERVAL 2 DAY, @now - INTERVAL 2 DAY);
INSERT INTO messages (conversation_id, sender_member_id, body, created_at, updated_at) VALUES
    (@fan_app, 16, '@Willow Labs, which format will the live scores have? We need it for the stats.', @now - INTERVAL 26 HOUR, @now - INTERVAL 26 HOUR);
SET @question = LAST_INSERT_ID();
INSERT INTO messages (conversation_id, sender_member_id, reply_to_message_id, body, created_at, updated_at) VALUES
    (@fan_app, 4, @question, 'JSON, like our fixtures API. I will send an example today.', @now - INTERVAL 25 HOUR, @now - INTERVAL 25 HOUR);
INSERT INTO messages (conversation_id, sender_member_id, category, body, created_at, updated_at) VALUES
    (@fan_app, 18, 2, 'Two players are missing from the scores we received.', @now - INTERVAL 24 HOUR, @now - INTERVAL 24 HOUR);
SET @older = LAST_INSERT_ID();
INSERT INTO messages (conversation_id, sender_member_id, body_type, body, created_at, updated_at) VALUES
    (@fan_app, NULL, 5, 'Cedar Media joined', @added, @added),
    (@fan_app, 26, 1, 'Happy to be here. We will add short video highlights after every match.', @now - INTERVAL 2 HOUR, @now - INTERVAL 2 HOUR);
INSERT INTO messages (conversation_id, sender_member_id, body, created_at, updated_at) VALUES
    (@fan_app, 1, 'Great! @Cedar Media, can you show us the first clips on Friday?', @now - INTERVAL 1 HOUR, @now - INTERVAL 1 HOUR);
SET @clips = LAST_INSERT_ID();

INSERT INTO relationship_companies
    (relationship_id, company_id, status, asked_by, project_id, hidden_to_message_id, joined_at, created_at, updated_at)
VALUES
    (@relationship, 1, 'joined', NULL, 5, 0, @started, @started, @started),
    (@relationship, 2, 'joined', 1, 7, 0, @started + INTERVAL 2 HOUR, @started, @started + INTERVAL 2 HOUR),
    (@relationship, 3, 'joined', 1, 8, 0, @started + INTERVAL 5 HOUR, @started, @started + INTERVAL 5 HOUR),
    (@relationship, 4, 'joined', 1, 9, @older, @added, @added, @added);

-- C2E3 is an admin for Harbor Sports.
INSERT INTO conversation_participants
    (conversation_id, member_id, is_admin, last_read_message_id, hidden_to_message_id, created_at, updated_at)
SELECT @fan_app, m.id, m.id = 9, @clips, side.hidden_to_message_id, side.joined_at, side.joined_at
FROM company_members m
JOIN relationship_companies side ON side.relationship_id = @relationship AND side.company_id = m.company_id
WHERE m.id IN (1, 2, 4, 23, 6, 9, 10, 13, 15, 16, 18, 26, 27, 28);

-- Naming a company mentions its people in the chat.
INSERT INTO message_mentions (message_id, member_id, created_at, updated_at)
SELECT message.id, m.id, message.created_at, message.created_at
FROM conversation_participants p
JOIN company_members m ON m.id = p.member_id
JOIN messages message ON message.id = CASE m.company_id WHEN 1 THEN @question WHEN 4 THEN @clips END
WHERE p.conversation_id = @fan_app
ORDER BY message.id, m.id;

COMMIT;
