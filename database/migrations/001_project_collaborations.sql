-- One-time upgrade of the original seeded office_chat_v2 demo only.
-- For a new database run schema.sql and seed.sql instead.
USE office_chat_v2;

CREATE TABLE project_collaborations (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    relationship_id BIGINT UNSIGNED NOT NULL,
    source_project_id BIGINT UNSIGNED NOT NULL,
    target_project_id BIGINT UNSIGNED NULL,
    requested_by BIGINT UNSIGNED NOT NULL,
    name VARCHAR(255) NOT NULL,
    status ENUM('pending','active','rejected','cancelled','disconnected') NOT NULL DEFAULT 'pending',
    conversation_id BIGINT UNSIGNED NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (relationship_id) REFERENCES company_relationships(id),
    FOREIGN KEY (source_project_id) REFERENCES projects(id),
    FOREIGN KEY (target_project_id) REFERENCES projects(id),
    FOREIGN KEY (requested_by) REFERENCES company_members(id),
    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
) ENGINE=InnoDB;

CREATE TABLE collaboration_activity (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    collaboration_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    action VARCHAR(32) NOT NULL,
    details JSON NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (collaboration_id) REFERENCES project_collaborations(id),
    FOREIGN KEY (actor_id) REFERENCES company_members(id)
) ENGINE=InnoDB;

START TRANSACTION;
SET @seed_time=CURRENT_TIMESTAMP;
-- Archive the old demo connection. Legacy types 3/5 are excluded by the API.
UPDATE company_relationships SET updates_stopped_at=@seed_time WHERE id=1 AND inviting_company_id=1 AND invited_company_id=2;
UPDATE projects SET relationship_id=NULL WHERE id=1 AND relationship_id=1;
-- Private projects for the other two companies. Shared groups are created on acceptance.
INSERT INTO projects (id,company_id,name,description,issue_key,created_at,updated_at) VALUES
    (3,2,'Cricket Integration','Integrate scores into the sports dashboard.','INTG',@seed_time,@seed_time),
    (4,3,'Sports Analytics','Build a match analytics dashboard.','STAT',@seed_time,@seed_time);

INSERT INTO project_members (project_id,company_member_id,is_leader,created_at,updated_at) VALUES
    (3,6,1,@seed_time,@seed_time), (3,7,0,@seed_time,@seed_time), (3,9,0,@seed_time,@seed_time),
    (3,10,0,@seed_time,@seed_time), (3,11,0,@seed_time,@seed_time),
    (4,15,1,@seed_time,@seed_time), (4,16,0,@seed_time,@seed_time), (4,17,0,@seed_time,@seed_time);

INSERT INTO conversations (type,project_id,name,created_by,created_at,updated_at)
SELECT 4,id,name,IF(company_id=2,6,15),@seed_time,@seed_time FROM projects WHERE id IN (3,4);

INSERT INTO conversation_participants (conversation_id,member_id,created_at,updated_at)
SELECT c.id,p.company_member_id,@seed_time,@seed_time FROM conversations c
JOIN project_members p ON p.project_id=c.project_id WHERE c.type=4 AND c.project_id IN (3,4);
COMMIT;
