-- Run once on an existing demo after 006. Fresh installations use schema.sql and seed.sql.
USE office_chat_v2;

-- One internal chat (type 4) per project. Retired types can name a project too, so they don't count.
ALTER TABLE conversations
    ADD UNIQUE KEY one_chat_per_project ((IF(type = 4, project_id, NULL)));

-- Admins may change who is in the project chat.
ALTER TABLE project_members
    ADD is_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER is_leader;
