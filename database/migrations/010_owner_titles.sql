-- Demo data only. Run once on an existing demo after 009. Fresh installations get it from seed.sql.
-- Gives every company owner the job title CEO. Two of them were called Project Lead although they lead no project.
-- Assumes the seeded IDs.
USE office_chat_v2;

START TRANSACTION;
SET @now = CURRENT_TIMESTAMP;

-- In companies 1 and 3 only the owner has this title.
UPDATE positions SET name = 'CEO', updated_at = @now WHERE id IN (1, 7) AND name = 'Project Lead';

-- C2E1 shared theirs with C2E2, who is still a Product Manager.
INSERT INTO positions (id, company_id, name, created_at, updated_at) VALUES (10, 2, 'CEO', @now, @now);
UPDATE company_members SET position_id = 10, updated_at = @now WHERE id = 6 AND is_owner = 1;

COMMIT;
