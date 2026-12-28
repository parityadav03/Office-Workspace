import 'dotenv/config';
import { createServer } from 'node:http';
import express from 'express';
import { pool } from './db.js';
import { auth } from './middleware/auth.js';
import members from './routes/members.js';
import conversations from './routes/conversations.js';
import files from './routes/files.js';
import relationships from './routes/relationships.js';
import projects from './routes/projects.js';
import teams from './routes/teams.js';
import { clearUploads } from './services/files.js';
import { attachMessagingEvents, createMessagingTicket } from './services/messaging-events.js';
import { storage } from './services/storage.js';

const app = express();
app.use(express.json({ limit: '1mb' })); // Enough to list a folder's files.

app.use('/api', auth);
app.get('/api/me', async (req, res) => {
  const [[details]] = await pool.query(
    `SELECT c.name AS company,
            EXISTS (SELECT 1 FROM messages WHERE sender_member_id = CAST(? AS UNSIGNED)) AS has_sent_message
     FROM companies c WHERE c.id = CAST(? AS UNSIGNED)`,
    [req.member.id, req.member.company_id]
  );
  res.json({
    ...req.member,
    is_owner: Boolean(req.member.is_owner),
    company: details.company,
    has_sent_message: Number(details.has_sent_message) === 1,
  });
});
app.use('/api/relationships', relationships);
app.post('/api/messaging/socket-ticket', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ticket: createMessagingTicket(req.member.id) });
});
app.use('/api/members', members);
app.use('/api/conversations', conversations);
app.use('/api', files);
app.use('/api/projects', projects);
app.use('/api/teams', teams);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

const port = process.env.PORT || 4000;
const server = createServer(app);
attachMessagingEvents(server);
server.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});

storage.check().then(() => console.log(`Shared files are in ${storage.name}`), ({ message }) => console.error(message));

const tidyUp = () => clearUploads().catch(console.error);
tidyUp();
setInterval(tidyUp, 60 * 60 * 1000).unref();
