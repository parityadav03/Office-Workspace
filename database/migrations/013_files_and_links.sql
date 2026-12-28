-- Run once on an existing demo after 012. Fresh installations use schema.sql and seed.sql.
-- Files, folders and links shared in chats. The files themselves are in the storage folder, beside client and server.
USE office_chat_v2;

-- From Office OS, and empty until now.
ALTER TABLE message_attachments
    -- The message's chat, so that its files can be found without reading all of its messages.
    ADD conversation_id BIGINT UNSIGNED NOT NULL AFTER id,
    -- For a file from a shared folder, the folder it was in, such as "widget/src". Empty for a single file.
    ADD folder VARCHAR(1000) NULL AFTER file_name,
    -- When it was deleted, and by whom. The file itself is gone then.
    ADD deleted_at TIMESTAMP NULL AFTER size_bytes,
    ADD deleted_by BIGINT UNSIGNED NULL AFTER deleted_at,
    ADD INDEX (conversation_id, message_id),
    ADD FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    ADD FOREIGN KEY (deleted_by) REFERENCES company_members (id) ON DELETE SET NULL;

-- The links in each message, so that they can be listed and searched like files.
CREATE TABLE message_links (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT UNSIGNED NOT NULL,
    message_id BIGINT UNSIGNED NOT NULL,
    url VARCHAR(2048) NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX (conversation_id, message_id),
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Files that are uploaded but not sent yet. The server deletes what is left after a day.
CREATE TABLE message_uploads (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    member_id BIGINT UNSIGNED NOT NULL,
    file_path VARCHAR(255) NOT NULL,
    mime_type VARCHAR(255) NOT NULL,
    size_bytes BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX (created_at),
    FOREIGN KEY (member_id) REFERENCES company_members (id) ON DELETE CASCADE
) ENGINE=InnoDB;
