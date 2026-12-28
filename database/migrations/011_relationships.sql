-- Run once on an existing demo after 010. Fresh installations use schema.sql and seed.sql.
-- A relationship used to link two companies, with groups in it. Now it is one shared place for any number of companies.
-- Answer or cancel open invitations first. Only active groups are moved.
USE office_chat_v2;

-- A place where companies work on something together. Its chat has the name and purpose.
CREATE TABLE relationships (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    -- The company that started it. Its owner decides which companies are in it.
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

-- The same for each person, copied from their company, because every message query starts from the person.
ALTER TABLE conversation_participants
    ADD hidden_to_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER last_read_message_id;

-- Each active group becomes a relationship of its two companies and keeps its ID, chat and projects.
INSERT INTO relationships (id, company_id, created_at, updated_at)
SELECT l.id, sender.company_id, l.created_at, CURRENT_TIMESTAMP
FROM project_collaborations l
JOIN company_members sender ON sender.id = l.requested_by
WHERE l.status = 'active';

INSERT INTO relationship_companies
    (relationship_id, company_id, status, asked_by, project_id, hidden_to_message_id, joined_at, created_at, updated_at)
SELECT s.id, company.id, 'joined', IF(company.id = s.company_id, NULL, l.requested_by),
    IF(company.id = s.company_id, l.source_project_id, l.target_project_id), 0,
    chat.created_at, l.created_at, CURRENT_TIMESTAMP
FROM relationships s
JOIN project_collaborations l ON l.id = s.id
JOIN conversations chat ON chat.id = l.conversation_id
JOIN company_relationships r ON r.id = l.relationship_id
JOIN companies company ON company.id IN (r.inviting_company_id, r.invited_company_id);

-- A chat now points to the new table. Retired chats and those of closed groups no longer point anywhere.
ALTER TABLE conversations
    DROP FOREIGN KEY conversations_ibfk_2,
    DROP INDEX relationship_id;
UPDATE conversations chat
LEFT JOIN project_collaborations l ON l.conversation_id = chat.id AND l.status = 'active'
SET chat.relationship_id = l.id
WHERE chat.relationship_id IS NOT NULL;
ALTER TABLE conversations
    ADD UNIQUE (relationship_id),
    ADD FOREIGN KEY (relationship_id) REFERENCES relationships (id) ON DELETE RESTRICT;

-- company_relationships and its contacts belong to Office OS and stay, but messaging no longer uses them.
DROP TABLE collaboration_activity, project_collaborations;
