-- Demo data only. Run once on an existing demo after 013. Fresh installations get it from seed.sql.
-- Adds shared files and links to Cricket Fan App. The files are in database/sample-files and belong in storage/sample.
-- Stops on the first error. Nothing is saved before COMMIT.
USE office_chat_v2;

START TRANSACTION;
SET @fan_app = (SELECT id FROM conversations WHERE name = 'Cricket Fan App' AND relationship_id IS NOT NULL);
SET @screens = (
    SELECT MIN(id) FROM messages WHERE conversation_id = @fan_app AND sender_member_id = 9 AND body LIKE 'The first screens are ready.%'
);

-- After everything that is in the chat already, but never later than now.
SELECT MAX(id), GREATEST(MAX(created_at), CURRENT_TIMESTAMP - INTERVAL 40 MINUTE) INTO @newest, @start
FROM messages WHERE conversation_id = @fan_app;
SET @first = LEAST(CURRENT_TIMESTAMP, @start + INTERVAL 5 MINUTE), @second = LEAST(CURRENT_TIMESTAMP, @start + INTERVAL 15 MINUTE),
    @third = LEAST(CURRENT_TIMESTAMP, @start + INTERVAL 25 MINUTE), @fourth = LEAST(CURRENT_TIMESTAMP, @start + INTERVAL 35 MINUTE);

SET @guide = 'https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API',
    @videos = 'https://nextjs.org/docs/app/guides/videos';
INSERT INTO messages (conversation_id, sender_member_id, body, created_at, updated_at) VALUES
    (@fan_app, 4, 'Here is the example with live scores, and a small widget that shows them.', @first, @first);
SET @example = LAST_INSERT_ID();
INSERT INTO messages (conversation_id, sender_member_id, body, created_at, updated_at) VALUES
    (@fan_app, 9, 'The results of our first trial, and a plan for the launch.', @second, @second);
SET @results = LAST_INSERT_ID();
INSERT INTO messages (conversation_id, sender_member_id, body, created_at, updated_at) VALUES
    (@fan_app, 16, CONCAT('This explains how the app can get every update without a reload: ', @guide), @third, @third);
INSERT INTO message_links (conversation_id, message_id, url, created_at, updated_at) VALUES
    (@fan_app, LAST_INSERT_ID(), @guide, @third, @third);
INSERT INTO messages (conversation_id, sender_member_id, body, created_at, updated_at) VALUES
    (@fan_app, 26, CONCAT('We will show our clips like this: ', @videos), @fourth, @fourth);
INSERT INTO message_links (conversation_id, message_id, url, created_at, updated_at) VALUES
    (@fan_app, LAST_INSERT_ID(), @videos, @fourth, @fourth);
SET @last = (SELECT MAX(id) FROM messages WHERE conversation_id = @fan_app);

INSERT INTO message_attachments
    (conversation_id, message_id, file_name, folder, file_path, mime_type, size_bytes, created_at, updated_at)
SELECT m.conversation_id, m.id, f.file_name, f.folder, CONCAT('sample/', f.path), f.mime_type, f.size_bytes, m.created_at, m.created_at
FROM messages m
JOIN (
    SELECT 0 AS place, @screens AS message_id, 'first-screens.png' AS file_name, NULL AS folder, 'first-screens.png' AS path,
           'image/png' AS mime_type, 196005 AS size_bytes
    UNION ALL SELECT 1, @example, 'README.md', 'live-scores-example', 'live-scores-example/README.md', 'text/plain', 565
    UNION ALL SELECT 2, @example, 'live-scores.json', 'live-scores-example', 'live-scores-example/live-scores.json', 'text/plain', 578
    UNION ALL SELECT 3, @example, 'widget.css', 'live-scores-example/src', 'live-scores-example/src/widget.css', 'text/plain', 368
    UNION ALL SELECT 4, @example, 'widget.js', 'live-scores-example/src', 'live-scores-example/src/widget.js', 'text/plain', 1212
    UNION ALL SELECT 5, @results, 'trial-results.pdf', NULL, 'trial-results.pdf', 'application/pdf', 47650
    UNION ALL SELECT 6, @results, 'launch-plan.docx', NULL, 'launch-plan.docx', 'application/octet-stream', 2654
) f ON f.message_id = m.id
ORDER BY f.place;

-- Whoever had read everything has read these too.
UPDATE conversation_participants SET last_read_message_id = @last
WHERE conversation_id = @fan_app AND last_read_message_id = @newest;

COMMIT;
