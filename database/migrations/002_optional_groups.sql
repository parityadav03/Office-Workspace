-- Upgrade existing demos after 001. Existing linked projects keep their chats and permissions.
USE office_chat_v2;
ALTER TABLE project_collaborations
    MODIFY source_project_id BIGINT UNSIGNED NULL,
    ADD source_group_id BIGINT UNSIGNED NULL AFTER source_project_id,
    ADD invited_member_ids JSON NULL AFTER requested_by,
    ADD FOREIGN KEY (source_group_id) REFERENCES conversations(id);
