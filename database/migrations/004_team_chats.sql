-- Run once on an existing demo after 003. Fresh installations use schema.sql and seed.sql.
USE office_chat_v2;

-- A team's chat is a type 2 group. The unique key allows one per team.
ALTER TABLE conversations
    ADD team_id BIGINT UNSIGNED NULL UNIQUE AFTER project_id,
    ADD FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE SET NULL;

-- Admins may change who is in the team chat.
ALTER TABLE team_members
    ADD is_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER is_leader;
