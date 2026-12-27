-- Run once on an existing demo after 002. Fresh installations use schema.sql and seed.sql.
USE office_chat_v2;
ALTER TABLE conversation_participants
    ADD last_read_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER member_id;

-- Start existing members at the current end of each conversation.
UPDATE conversation_participants AS p
SET p.last_read_message_id = COALESCE(
    (SELECT MAX(m.id) FROM messages m WHERE m.conversation_id = p.conversation_id), 0
);
