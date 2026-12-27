-- Run once on an existing demo after 007. Fresh installations use schema.sql and seed.sql.
USE office_chat_v2;

-- When an issue or error in a project chat was marked as resolved, and by whom. Empty while it is open.
ALTER TABLE messages
    ADD resolved_at TIMESTAMP NULL AFTER body,
    ADD resolved_by BIGINT UNSIGNED NULL AFTER resolved_at,
    ADD FOREIGN KEY (resolved_by) REFERENCES company_members (id) ON DELETE SET NULL;
