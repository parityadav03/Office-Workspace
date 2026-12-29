-- Standalone MySQL 8 schema based on the supplied Office OS Laravel migrations.
-- Run once in a fresh demo database, then run seed.sql.
CREATE DATABASE IF NOT EXISTS office_chat_v2
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE office_chat_v2;

CREATE TABLE users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    email_verified_at TIMESTAMP NULL,
    password VARCHAR(255) NOT NULL,
    remember_token VARCHAR(100) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
    email VARCHAR(255) PRIMARY KEY,
    token VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE sessions (
    id VARCHAR(255) PRIMARY KEY,
    user_id BIGINT UNSIGNED NULL,
    ip_address VARCHAR(45) NULL,
    user_agent TEXT NULL,
    payload LONGTEXT NOT NULL,
    last_activity INT NOT NULL,
    INDEX sessions_user_id_index (user_id),
    INDEX sessions_last_activity_index (last_activity)
) ENGINE=InnoDB;

CREATE TABLE companies (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    logo_path VARCHAR(255) NULL,
    industry VARCHAR(255) NULL,
    size VARCHAR(255) NOT NULL,
    country VARCHAR(255) NOT NULL,
    website VARCHAR(255) NULL,
    leave_year_start TINYINT UNSIGNED NOT NULL DEFAULT 1,
    address VARCHAR(255) NULL,
    contact_name VARCHAR(255) NULL,
    email VARCHAR(255) NULL UNIQUE,
    phone_code VARCHAR(8) NULL,
    phone_number VARCHAR(30) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    features JSON NULL,
    time_rules JSON NULL
) ENGINE=InnoDB;

CREATE TABLE positions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(255) NOT NULL,
    status TINYINT(1) NOT NULL DEFAULT 1,
    description TEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE shifts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(255) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    break_start TIME NOT NULL,
    break_end TIME NOT NULL,
    work_days JSON NOT NULL,
    is_default TINYINT(1) NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE company_members (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NULL,
    email_verified_at TIMESTAMP NULL,
    is_owner TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    member_code VARCHAR(255) NULL,
    position_id BIGINT UNSIGNED NULL,
    shift_id BIGINT UNSIGNED NULL,
    own_break_start TIME NULL,
    own_break_end TIME NULL,
    employment_type TINYINT UNSIGNED NOT NULL DEFAULT 1,
    status TINYINT(1) NULL DEFAULT 1,
    joining_date DATE NULL,
    image VARCHAR(255) NULL,
    personal_email VARCHAR(255) NULL,
    phone_code VARCHAR(8) NULL,
    phone_number VARCHAR(30) NULL,
    alternate_code VARCHAR(8) NULL,
    alternate_contact VARCHAR(30) NULL,
    address TEXT NULL,
    access_version INT UNSIGNED NOT NULL DEFAULT 1,
    access_cache JSON NULL,
    UNIQUE (company_id, email),
    UNIQUE (company_id, member_code),
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    FOREIGN KEY (position_id) REFERENCES positions (id) ON DELETE SET NULL,
    FOREIGN KEY (shift_id) REFERENCES shifts (id)
) ENGINE=InnoDB;

CREATE TABLE teams (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE team_members (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    team_id BIGINT UNSIGNED NOT NULL,
    company_member_id BIGINT UNSIGNED NOT NULL,
    is_leader TINYINT(1) NOT NULL DEFAULT 0,
    -- Admins may change who is in the team chat.
    is_admin TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (team_id, company_member_id),
    FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE CASCADE,
    FOREIGN KEY (company_member_id) REFERENCES company_members (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE company_relationships (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    inviting_company_id BIGINT UNSIGNED NOT NULL,
    invited_company_id BIGINT UNSIGNED NULL,
    invited_by_member_id BIGINT UNSIGNED NULL,
    invite_company_name VARCHAR(255) NULL,
    invite_name VARCHAR(255) NOT NULL,
    invite_email VARCHAR(255) NOT NULL,
    invite_phone_code VARCHAR(8) NULL,
    invite_phone VARCHAR(30) NULL,
    -- Status: 1 invited, 2 pending confirmation, 3 confirmed, 4 declined.
    status TINYINT UNSIGNED NOT NULL DEFAULT 1,
    token VARCHAR(255) NULL UNIQUE,
    invite_sent_at TIMESTAMP NULL,
    accepted_at TIMESTAMP NULL,
    declined_at TIMESTAMP NULL,
    decline_reason VARCHAR(500) NULL,
    client_token VARCHAR(64) NULL UNIQUE,
    updates_stopped_at TIMESTAMP NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (inviting_company_id, invite_email),
    FOREIGN KEY (inviting_company_id) REFERENCES companies (id) ON DELETE RESTRICT,
    FOREIGN KEY (invited_company_id) REFERENCES companies (id) ON DELETE RESTRICT,
    FOREIGN KEY (invited_by_member_id) REFERENCES company_members (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE company_relationship_contacts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_relationship_id BIGINT UNSIGNED NOT NULL,
    company_id BIGINT UNSIGNED NOT NULL,
    company_member_id BIGINT UNSIGNED NOT NULL,
    note VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY crc_relationship_company_member_unique (company_relationship_id, company_id, company_member_id),
    FOREIGN KEY (company_relationship_id) REFERENCES company_relationships (id) ON DELETE RESTRICT,
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    FOREIGN KEY (company_member_id) REFERENCES company_members (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE projects (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    relationship_id BIGINT UNSIGNED NULL,
    name VARCHAR(255) NOT NULL,
    status TINYINT UNSIGNED NOT NULL DEFAULT 1,
    priority TINYINT UNSIGNED NOT NULL DEFAULT 2,
    start_date DATE NULL,
    expected_end_date DATE NULL,
    delivered_at DATETIME NULL,
    description TEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    features JSON NULL,
    issue_key VARCHAR(5) NULL,
    issue_counter INT UNSIGNED NOT NULL DEFAULT 0,
    UNIQUE (company_id, issue_key),
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    FOREIGN KEY (relationship_id) REFERENCES company_relationships (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE project_members (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    company_member_id BIGINT UNSIGNED NOT NULL,
    is_leader TINYINT(1) NOT NULL DEFAULT 0,
    -- Admins may change who is in the project chat.
    is_admin TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (project_id, company_member_id),
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
    FOREIGN KEY (company_member_id) REFERENCES company_members (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE shift_past_versions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    shift_id BIGINT UNSIGNED NOT NULL,
    until_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    break_start TIME NOT NULL,
    break_end TIME NOT NULL,
    work_days JSON NOT NULL,
    is_default TINYINT(1) NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (shift_id, until_date),
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    FOREIGN KEY (shift_id) REFERENCES shifts (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE member_timings (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    company_member_id BIGINT UNSIGNED NOT NULL,
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    shift_id BIGINT UNSIGNED NULL,
    start_time TIME NULL,
    end_time TIME NULL,
    break_start TIME NULL,
    break_end TIME NULL,
    reason VARCHAR(255) NULL,
    created_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    FOREIGN KEY (company_member_id) REFERENCES company_members (id) ON DELETE CASCADE,
    FOREIGN KEY (shift_id) REFERENCES shifts (id),
    FOREIGN KEY (created_by) REFERENCES company_members (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE member_past_timings (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id BIGINT UNSIGNED NOT NULL,
    company_member_id BIGINT UNSIGNED NOT NULL,
    until_date DATE NOT NULL,
    shift_id BIGINT UNSIGNED NULL,
    own_break_start TIME NULL,
    own_break_end TIME NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (company_member_id, until_date),
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    FOREIGN KEY (company_member_id) REFERENCES company_members (id) ON DELETE CASCADE,
    FOREIGN KEY (shift_id) REFERENCES shifts (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- A place where companies work on something together. Its chat has the name and purpose.
CREATE TABLE relationships (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    -- The company that started it. Its owner decides which companies are in it and what they may do.
    company_id BIGINT UNSIGNED NOT NULL,
    closed_at TIMESTAMP NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- A company has a row while it is suggested, invited or in the relationship, or after it declined.
CREATE TABLE relationship_companies (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    relationship_id BIGINT UNSIGNED NOT NULL,
    company_id BIGINT UNSIGNED NOT NULL,
    status ENUM('suggested','invited','joined','declined') NOT NULL,
    -- Who suggested or invited it.
    asked_by BIGINT UNSIGNED NULL,
    -- Whether its owner may invite other companies, instead of only suggesting them.
    can_invite TINYINT(1) NOT NULL DEFAULT 0,
    -- Which shared files can be deleted from this company: none, only its own, or those of every company.
    can_delete_files ENUM('none','own','all') NOT NULL DEFAULT 'own',
    -- The company's own project that this work belongs to, if any.
    project_id BIGINT UNSIGNED NULL,
    -- Messages up to this ID came before the company and are hidden from its people. 0 hides nothing.
    -- Empty for a company that was added later and hasn't joined yet.
    hidden_to_message_id BIGINT UNSIGNED NULL,
    joined_at TIMESTAMP NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (relationship_id, company_id),
    FOREIGN KEY (relationship_id) REFERENCES relationships (id) ON DELETE CASCADE,
    FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE RESTRICT,
    FOREIGN KEY (asked_by) REFERENCES company_members (id) ON DELETE SET NULL,
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE conversations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    -- Type: 1 Direct, 2 Group, 4 Project Team. Types 3 and 5 are retired.
    type TINYINT UNSIGNED NOT NULL,
    project_id BIGINT UNSIGNED NULL,
    -- Set on the chat of a team or a relationship, which is a type 2 group. Each has at most one.
    team_id BIGINT UNSIGNED NULL UNIQUE,
    relationship_id BIGINT UNSIGNED NULL UNIQUE,
    name VARCHAR(255) NULL,
    purpose TEXT NULL,
    created_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    -- One internal chat (type 4) per project. Retired types can name a project too, so they don't count.
    UNIQUE KEY one_chat_per_project ((IF(type = 4, project_id, NULL))),
    FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
    FOREIGN KEY (relationship_id) REFERENCES relationships (id) ON DELETE RESTRICT,
    FOREIGN KEY (created_by) REFERENCES company_members (id) ON DELETE SET NULL,
    FOREIGN KEY (team_id) REFERENCES teams (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE conversation_participants (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT UNSIGNED NOT NULL,
    member_id BIGINT UNSIGNED NOT NULL,
    -- Admins in a relationship, each for their own company. Teams and projects keep theirs in team_members and project_members.
    is_admin TINYINT(1) NOT NULL DEFAULT 0,
    last_read_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
    -- Messages up to this ID are hidden, as relationship_companies says for the person's company. 0 hides nothing.
    hidden_to_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (conversation_id, member_id),
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES company_members (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE messages (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT UNSIGNED NOT NULL,
    sender_member_id BIGINT UNSIGNED NULL,
    -- Category: 1 Normal, 2 Issue, 3 Error, 4 Suggestion.
    category TINYINT UNSIGNED NOT NULL DEFAULT 1,
    -- Body type: 1 Plain, 2 Rich text, 3 Code, 4 Link, 5 Note. A note has no sender, such as "Harbor Sports joined".
    body_type TINYINT UNSIGNED NOT NULL DEFAULT 1,
    reply_to_message_id BIGINT UNSIGNED NULL,
    body TEXT NOT NULL,
    -- When an issue or error in a project or relationship chat was marked as resolved, and by whom.
    -- Empty while it is open.
    resolved_at TIMESTAMP NULL,
    resolved_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    FOREIGN KEY (sender_member_id) REFERENCES company_members (id) ON DELETE SET NULL,
    FOREIGN KEY (resolved_by) REFERENCES company_members (id) ON DELETE SET NULL,
    FOREIGN KEY (reply_to_message_id) REFERENCES messages (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Files shared with a message. The files themselves are in the storage folder or in the cloud. See the README.
CREATE TABLE message_attachments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    -- The message's chat, so that its files can be found without reading all of its messages.
    conversation_id BIGINT UNSIGNED NOT NULL,
    message_id BIGINT UNSIGNED NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    -- For a file from a shared folder, the folder it was in, such as "widget/src". Empty for a single file.
    folder VARCHAR(1000) NULL,
    -- Its name there.
    file_path VARCHAR(255) NOT NULL,
    -- What its content is: an image type, application/pdf, text/plain, or application/octet-stream for anything else.
    mime_type VARCHAR(255) NOT NULL,
    size_bytes BIGINT UNSIGNED NOT NULL,
    -- When it was deleted, and by whom. Nobody can open the file then.
    deleted_at TIMESTAMP NULL,
    deleted_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE,
    INDEX (conversation_id, message_id),
    FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
    FOREIGN KEY (deleted_by) REFERENCES company_members (id) ON DELETE SET NULL
) ENGINE=InnoDB;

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

-- Files that belong to no message: uploaded but not sent yet or, without created_at, deleted in a chat. The server
-- deletes them, the first kind after a day.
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

CREATE TABLE message_mentions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    message_id BIGINT UNSIGNED NOT NULL,
    member_id BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE (message_id, member_id),
    FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES company_members (id) ON DELETE CASCADE
) ENGINE=InnoDB;
