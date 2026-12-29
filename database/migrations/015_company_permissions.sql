-- Run once on an existing demo after 014. Fresh installations use schema.sql and seed.sql.
-- What each company may do in a relationship. The owner who started it chooses. Until then, nothing changes.
USE office_chat_v2;

ALTER TABLE relationship_companies
    -- Whether its owner may invite other companies, instead of only suggesting them.
    ADD can_invite TINYINT(1) NOT NULL DEFAULT 0 AFTER asked_by,
    -- Which shared files can be deleted from this company: none, only its own, or those of every company.
    ADD can_delete_files ENUM('none','own','all') NOT NULL DEFAULT 'own' AFTER can_invite;
