# Office Workspace | Messaging V2

Office Workspace is a local demo of company messaging inside a project portal. Employees can find coworkers, start private conversations and discuss projects. Two companies can also share a group while keeping their internal chats private.

**Current status** — The standalone demo runs on Next.js, Express and MySQL. It models Office OS membership and project concepts. Integration with Office OS sign-in and the Laravel application is still pending.

## 01 / Demo walkthrough

Start at [Home](http://localhost:3000) and use **Demo user** to switch identities. Open two tabs to play both sides of a conversation. Each tab remembers its own selection. The default is C1E3.

### Who is in the workspace?

| Company | Owner | Employees including owner | Active |
| --- | --- | --- | --- |
| C1 · Willow Labs | C1E1 | C1E1–C1E9 | 8 |
| C2 · Harbor Sports | C2E1 | C2E1–C2E8 | 8 |
| C3 · Summit Digital | C3E1 | C3E1–C3E8 | 8 |

The database has 25 members. C1E6 is inactive, so the selector shows 24. The first part of each code identifies the company. The second identifies the employee within that company. The selector also shows whether someone is an owner or leads a team. Everyone else is listed by position.

### Teams and projects

The company owner is in every team and project, and in their chats. No team or project is led by its owner, so the two roles are easy to compare. Every owner has the job title CEO. Job titles are only labels and give no rights. Add the owner too when adding a team or project to the database.

| Team | Lead | Other members | Seeded chat |
| --- | --- | --- | --- |
| C1 · Engineering | C1E2 | C1E1, C1E3, C1E4, C1E7 | None |
| C1 · Design | C1E5 | C1E1, C1E3 (admin), C1E8, C1E9 | Yes, C1E9 is excluded |
| C2 · Product | C2E2 | C2E1, C2E3, C2E4 | None |
| C2 · Platform | C2E4 | C2E1, C2E5, C2E7, C2E8 | None |
| C3 · Analytics | C3E2 | C3E1, C3E3, C3E4 | None |
| C3 · Mobile | C3E5 | C3E1, C3E6, C3E7, C3E8 | None |

| Project | Lead | Other members | Seeded chat |
| --- | --- | --- | --- |
| C1 · Cricket API v3 | C1E3 | C1E1, C1E2, C1E4 | Yes |
| C1 · Fantasy App | C1E5 | C1E1, C1E3 | Yes |
| C1 · Live Scores Widget | C1E4 | C1E1, C1E2, C1E7, C1E8 | None |
| C1 · Billing Portal | C1E2 | C1E1, C1E5, C1E9 | None |
| C2 · Cricket Integration | C2E2 | C2E1, C2E3, C2E4, C2E5 | Yes |
| C2 · Fan Engagement App | C2E3 | C2E1, C2E4, C2E7, C2E8 | None |
| C3 · Sports Analytics | C3E3 | C3E1, C3E2 | Yes |
| C3 · Player Stats Export | C3E2 | C3E1, C3E4, C3E5, C3E6 | None |

C2E6 has no team or project and shows how an empty account looks.

### A five-minute presentation

1. **Show a direct message.** In [Messages](http://localhost:3000/messages), choose C1E3 and search for C1E4. In another tab, choose C1E4 and leave the conversation closed. Send two messages from C1E3. If the chat started at zero, C1E4 sees a badge of 2 beside it in the left panel. Open the chat and view the latest message to clear the badge.
2. **Show a group.** Open Design review as C1E3. Send a Suggestion and view it as C1E5. Reply to it as C1E5, or mention @C1E3, and C1E3 gets an **@** beside the chat. Start with @Everyone instead to alert the whole chat. Switch to C1E2 to show that a coworker outside the group cannot find it.
3. **Show project context.** As C1E4, open [Projects](http://localhost:3000/projects) and enter Cricket API v3. Its internal chat is available to C1E4. Fantasy App is outside this employee’s seeded assignments.
4. **Show cross-company work.** In the current local database, open Entity Sports Analysis as C2E1 and C3E4. Both can use the shared chat. C3E4 cannot open the private Sports Analytics team chat.
5. **Show the owner controls.** As C2E1, open [Relationships](http://localhost:3000/relationships) and choose Summit Digital. Review both sides of the group. Switch to C2E2 to see the employee view without owner controls.

**Fresh installation** — The seed creates internal chats and sample data. Entity Sports Analysis was created in the running demo. Use the relationship walkthrough below to recreate it on a new database.

## 02 / Who can talk to whom?

Company membership determines who appears in coworker search. Conversation participation determines who can open a thread, read its history and send messages. Owners are in every team and internal project chat of their company. They have additional management actions, but still need to be in any other conversation to read it.

### Conversation rules

| Conversation | Who can participate | Delivery |
| --- | --- | --- |
| Direct | Two active coworkers from the same company. Selecting a coworker opens or creates their one shared thread. | WebSocket |
| Internal group | The creator and at least two other active coworkers. A name and purpose are required. | WebSocket |
| Team or project chat | One for each team or project, made up of its members. Membership alone does not grant chat access, because people can be left out. | WebSocket |
| Shared group | Employees selected by both owners. A project link is optional. The Relationship badge identifies the chat. | WebSocket |

### Membership in the local demo

| Conversation | Participants |
| --- | --- |
| Cricket API v3 · internal | C1E1, C1E2, C1E3, C1E4 |
| Fantasy App · internal | C1E1, C1E3, C1E5 |
| Design review · group | C1E3, C1E4, C1E5 |
| Design · team | C1E1, C1E3, C1E5, C1E8 |
| Cricket Integration · internal | C2E1–C2E5 |
| Sports Analytics · internal | C3E1, C3E2, C3E3 |
| Entity Sports Analysis · shared | C2E1–C2E5 and C3E1–C3E4 |

### What each role can do in a team or project chat

| | Team lead or project leader | Company owner | Chat admin |
| --- | --- | --- | --- |
| Always in the chat | Yes | Yes, in every team and project | No |
| Add and remove people | Yes | Yes, in the whole company | Yes, in that chat |
| Choose admins | Yes | Yes | No |

### Company boundaries

C3E4 can talk to C2E1 in Entity Sports Analysis. That does not make C2E1 searchable as a coworker or allow C3E4 to start a private conversation with C2E1.

### Everyday messaging

- **Home** welcomes anyone who has never sent a message with expandable boxes for Coworkers, Teams, Projects, Groups and Relationships. Owners see partner companies under Relationships. Employees see only the shared groups they belong to. The regular Home page appears after their first message.
- **The left panel** is the only list of chats. Each chat sits in one section: **Coworkers** (one-to-one chats and groups), **Teams**, **Projects** or **Relationships**, newest first. A section can be closed and then shows its unread total. The title above the page explains the section of the open chat.
- **Search** in the left panel filters accessible chat names and finds active coworkers by name or email after a 300 ms pause. The API excludes the caller and returns up to ten matches.
- **The right panel** describes the open chat. **About** says what it is for, who can see it and links to its project. **Show** counts the messages and can limit the chat to issues, errors or suggestions. In project chats and shared groups, issues and errors count only what is still open, and **Resolved** lists the rest. Unread messages stay unread while a filter hides them. **Members** lists the people and their roles. A shared group has a short list for each company, the reader’s own first, and **Show all** opens the rest. Below 1,200 pixels it opens from **Details** in the chat header.
- **New group** sits at the top of the left panel and opens in the message area with four options in a row. The chosen one expands below them. **Coworkers** creates a private group with at least two other people. Every member list has an **Everyone** box and a search for adding or excluding people. **Team** and **Project** show the details of an existing chat, with a button to open it in Messages, or create one. **Relationship** lists the groups shared with other companies. An owner starts one by inviting a connected company, and the other owner answers in the same list, choosing their own people. Employees see the shared groups they are in.
- **Team and project chats** follow the same rules, with one chat for each team or project. Any member can create it and leave people out, but the creator, the lead and the company owner are always included. The purpose starts as the project’s description. With **Manage members** in the right panel, the lead, the company owner and chat admins can remove people or add them back. This is the only place to change members. Only the lead and the owner choose admins, who carry a shield badge next to their name.
- **Shared groups** show each sender’s company. With **Manage members**, each company’s owner and the admins they choose change only their own people. Both owners are always included. Owners see a number beside **Manage relationships** while an invitation waits for their answer.
- **Resolving** works in project chats and shared groups. Anyone in the chat can mark an issue or error as resolved, which shows their name beside it, or reopen it.
- **A project’s page** opens its chat, or offers **Create chat** when there is none.
- **Mentions** alert people. Typing @ suggests the people in the chat, and anyone whose name follows an @ is told. **@Everyone** tells all the others at once, including the other company's people in a shared chat. Anyone can use it, and it is suggested when a chat has at least three people. A yellow **@** appears beside the chat in the left panel, or beside its section while that is closed, and stays until the chat is read. The chat opens at the first message that caused it, and messages meant for the reader are yellow. Only names of people in the chat are coloured, because only they are told.
- **Replies** quote the message they answer. The arrow beside a message starts one, and clicking a quote goes to the original. The person replied to is alerted like someone who is mentioned.
- **Messages** support Normal, Issue, Error and Suggestion categories. Text is limited to 4,000 characters. The chat displays the latest 30 messages and offers earlier history.
- **Unread badges** count incoming messages separately for each participant. The count survives a reload and clears when the latest message is visible. Other members keep their own counts.

## 03 / Relationships and shared groups

A relationship connects companies. A group connects selected employees. Owners can establish the company connection before deciding whether to create a chat.

### Create a relationship

1. Sign in through the demo selector as an owner. Open **Relationships** and choose the partner company. The diagram shows the two companies and invitation status.
2. Choose at least one active employee from your company. The owner is always included. Leave Groups empty to connect without a chat, or select one or more groups now.
3. Click **Send relationship invitation**. The other owner opens Relationships, selects the inviting company, chooses their own employees and clicks **Accept relationship**. If the page was already open, it says when there is something new, and Refresh shows it.
4. Approve each group invitation separately. Either owner can add groups later with **+ Add groups**.

### Choose a group

| Choice | What happens |
| --- | --- |
| No group | The companies connect. No conversation is created. |
| Existing private group | Its active members are checked automatically. The partner approves a new shared group. Private history stays in the original chat. |
| Internal project group | The name defaults to the project chat name and can be edited. The partner chooses an available local project and clicks Accept and link project. |
| New group | Enter a name and select employees. The other owner clicks Accept group. Neither side needs a project. |

The picker offers local groups the owner belongs to. Selecting multiple groups combines their members without duplicates. Review the final checkboxes carefully. **Everyone checked joins each group in that request.** Send separate invitations if the groups need different people.

### Recreate the nine-person example on a fresh database

- As **C3E1**, select Harbor Sports, choose Sports Analytics, and rename the proposed group to Entity Sports Analysis. Include C3E1–C3E4. Send the invitation.
- As **C2E1**, accept the company relationship with C2E1–C2E5. Choose Cricket Integration, verify those five employees and accept the project link. Open the group from Relationships or Messages.
- Both companies now see one nine-person thread. Each local project retains its private history. The shared thread begins empty.

### Maintain access

**Edit default members** affects future invitations. **Manage group members** changes only that shared group. Each owner controls their own side. New members can read earlier shared messages without receiving badges for them. Removing someone revokes access. **Disconnect group** closes the chat for both sides and leaves the relationship active.

## 04 / Run the demo on Windows

### Daily startup

Check that MySQL is running. Open two PowerShell terminals in the OfficeWorkspace folder. Keep both running while using the demo. Stop each process with Ctrl+C when finished.

| Terminal | First command | Second command | Expected address |
| --- | --- | --- | --- |
| Backend | `cd server` | `npm.cmd run dev` | http://localhost:4000 |
| Frontend | `cd client` | `npm.cmd run dev` | http://localhost:3000 |

Open [Messages](http://localhost:3000/messages). The current laptop already has the database and dependencies. Daily startup requires no SQL import.

### First installation on another machine

1. Install Node.js with npm and MySQL Server. The local setup used Node.js 26 and MySQL 8.4. Verify with `node -v` and `npm.cmd -v` in a new terminal.
2. In MySQL Workbench, run [schema.sql](database/schema.sql), then [seed.sql](database/seed.sql) once against a fresh database. The schema creates `office_chat_v2`. The seed supplies fictional data. To preserve existing chats, restore a database backup instead of reseeding.
3. Configure `server/.env` using the local database account. Replace both placeholders below and keep credentials private.

```dotenv
PORT=4000
DB_HOST=localhost
DB_USER=your_mysql_user
DB_PASSWORD=your_mysql_password
DB_NAME=office_chat_v2
```

4. Run `npm.cmd ci` once inside each of `server` and `client` to install from their lockfiles. Then follow Daily startup. Use `npm.cmd run build` inside client to check the frontend production build.

### Upgrading an older demo

The current schema and seed include all ten updates. Do not replay migrations after a fresh installation. For an older database, back it up, inspect its existing tables and apply only missing, applicable migrations in order.

| Migration in database/migrations | Purpose |
| --- | --- |
| [001_project_collaborations.sql](database/migrations/001_project_collaborations.sql) | Specific to the earlier seeded demo. Assumes fixed IDs and C2/C3 employees. Adds collaboration tables and private projects, and retires the old connection. |
| [002_optional_groups.sql](database/migrations/002_optional_groups.sql) | Allows groups without a project and stores the source group and invitation selections. |
| [003_unread_messages.sql](database/migrations/003_unread_messages.sql) | Adds read positions and initializes them at the latest existing message. |
| [004_team_chats.sql](database/migrations/004_team_chats.sql) | Links a chat to its team, one per team, and adds team admins. |
| [005_demo_teams_projects.sql](database/migrations/005_demo_teams_projects.sql) | Demo data only. Adds C1E7–C1E9, five teams, four projects and the Design team chat, and gives existing teams and projects a lead who is not the owner. Assumes the seeded IDs. |
| [006_owner_in_every_team.sql](database/migrations/006_owner_in_every_team.sql) | Adds each company’s owner to all of its teams and projects, and to their chats. |
| [007_project_chats.sql](database/migrations/007_project_chats.sql) | Allows one internal chat per project and adds project admins. |
| [008_resolved_messages.sql](database/migrations/008_resolved_messages.sql) | Records when an issue or error was resolved, and by whom. |
| [009_shared_groups.sql](database/migrations/009_shared_groups.sql) | Adds a purpose and admins to shared groups, and puts each company’s owner in all of its shared groups. |
| [010_owner_titles.sql](database/migrations/010_owner_titles.sql) | Demo data only. Gives every company owner the job title CEO. Assumes the seeded IDs. |

## 05 / Architecture and data flow

The frontend uses Next.js, React and JavaScript. The Express server handles HTTP and WebSocket connections. MySQL stores durable conversations and membership. The browser keeps the selected demo employee in session storage for each tab.

### Where the code lives

| Location | Responsibility |
| --- | --- |
| [client/app](client/app) | Home, Projects, Messages and Relationships routes, layout and shared styling |
| [client/components/workspace](client/components/workspace) | Left panel, search, demo identity, project links and the owner relationship interface |
| [client/components/messages](client/components/messages) | Live inbox, group forms, chat history, composer, filters and chat details |
| [client/lib](client/lib) | API client, search timing, WebSocket connection and display helpers |
| [server/src/routes](server/src/routes) | Member lookup, projects, conversations, relationship invitations and membership changes |
| [server/src/services](server/src/services) | Conversation access checks, conversation constants and WebSocket delivery |
| [server/src](server/src) | Server entry point, demo authentication middleware and MySQL connection pool |
| [database](database) | Schema, seed data and upgrade scripts |

### What happens when C1E3 sends a message to C1E4?

1. **Find the recipient.** Next.js forwards requests under `/api` to Express on port 4000. Middleware resolves the active member from the demo header. Search matches coworkers in that company.
2. **Open the thread.** Express locks both member rows in a consistent order while checking for an existing direct chat. For a new chat it inserts one conversation and two participant rows in a transaction.
3. **Save the message.** The browser sends an HTTP POST. Express validates participation, body and category, locks the conversation to order writes and commits the message to MySQL.
4. **Deliver it.** Express pushes the saved message to the active participants’ connected tabs. The client merges messages by ID so the sender sees one copy even when HTTP and WebSocket both deliver it.
5. **Update the badge.** Each recipient’s count excludes their own messages. When the latest message becomes visible, the client advances that employee’s read position. The server synchronizes their other connected tabs.

All chats use WebSockets for live messages and fetch missed messages over HTTP after reconnecting.

## 06 / Database reference

The current `office_chat_v2` schema has **23 tables**. It started with 21 tables based on the Office OS migrations. Two additional tables support the collaboration workflow.

### Tables used by messaging

| Table | What it controls |
| --- | --- |
| `companies`, `company_members`, `positions` | Organization, employee identity, active status, owner flag and directory role |
| `projects`, `project_members` | Local projects and assignments. Project descriptions are restricted to assigned employees. |
| `company_relationships` | Inviting company, receiving company, invitation details and connection status |
| `company_relationship_contacts` | Default employees selected by each side for a relationship |
| `project_collaborations` | One group invitation or link, optional source and target projects, invited employees, status and resulting conversation |
| `collaboration_activity` | Records group decisions and changes, the acting owner and details |
| `conversations` | Chat type, name, purpose, project or relationship reference and creator |
| `conversation_participants` | Who may read and send, plus each member’s last read message ID |
| `messages` | Sender, conversation, body, category, body type, timestamps, the message it replies to, and who resolved it and when |
| `message_mentions` | Who is mentioned in a message |

Other tables model users, sessions, passwords, teams, shifts, employee timings and attachments. Some exist for schema alignment only.

### Codes and compatibility

- **Conversations** use type 1 for direct chats, 2 for groups and 4 for internal project chats. A shared chat uses type 2 with a relationship reference. Legacy types 3 and 5 are excluded from the current inbox and access routes.
- **Message categories** use 1 Normal, 2 Issue, 3 Error and 4 Suggestion.
- **Relationship status** uses 1 invited, 2 pending confirmation, 3 confirmed and 4 declined. The current owner workflow uses 1, 3 and 4.
- **Group invitations** can be pending, active, rejected, cancelled or disconnected. An accepted invitation has one shared conversation ID. Project links can be empty for standalone groups.

### Check the database in Workbench

```sql
SELECT c.name, COUNT(*) AS members, SUM(m.status = 1) AS active,
       MAX(IF(m.is_owner, m.name, NULL)) AS owner
FROM office_chat_v2.companies c
JOIN office_chat_v2.company_members m ON m.company_id = c.id
GROUP BY c.id, c.name;
```

## 07 / HTTP and WebSocket reference

The browser calls `/api` on port 3000. Next.js forwards it to Express on port 4000. All HTTP routes below use the demo header `x-member-id`. The value is the numeric database ID. For example, C1E3 uses 3 and C2E1 uses 6. Treat IDs as strings in JavaScript.

### HTTP routes relative to /api

| Method and path | Behavior |
| --- | --- |
| GET /me | Return the selected employee, company name, owner flag and whether they have ever sent a message. |
| GET /members | List up to ten active coworkers, owner first. |
| GET /members/all | List everyone active in the company, including the caller. |
| GET /teams | List the caller’s own teams with their other active members. |
| GET /teams/chats or /projects/chats | List the caller’s teams or projects, or all of the company’s for an owner, with chat status and what the caller may do. |
| POST /teams/:id/chat or /projects/:id/chat | Create its chat. Pass name, purpose and memberIds. Returns 409 if it exists. |
| POST /teams/:id/members or /projects/:id/members | Pass memberId and in_chat to add or remove one person. |
| POST /teams/:id/admins or /projects/:id/admins | Pass memberId and is_admin. Lead or owner only. |
| GET /members/search?q=C1E4 | Find active coworkers by name or email. |
| GET /conversations | Return visible threads, previews, last read IDs and unread counts. first_alert_id is the first unread message that mentions the caller or replies to them. |
| GET /conversations/:id | Return the purpose, partner company, linked project, members with roles and message counts by kind. |
| POST /conversations/direct | Pass memberId. Returns 200 for an existing chat or 201 for a new one. |
| POST /conversations/group | Pass name, purpose and memberIds for at least two coworkers. |
| GET /conversations/:id/messages | Fetch chronological history. Use limit from 1 to 100 and either before or after for pagination. Pass kind to get one message type. Issues and errors leave out resolved ones, which kind=resolved returns. Each message lists its mentions and quotes the one it replies to. |
| POST /conversations/:id/messages | Send body with an optional kind and replyTo, the ID of a message in the same chat. Accepted kinds are normal, issue, error and suggestion. |
| POST /conversations/:id/resolved | Pass messageId and resolved. For issues and errors in project chats and shared groups. |
| POST /conversations/:id/read | Pass messageId. Read progress can only advance within this conversation. |
| GET /projects or /projects/:id | List accessible projects or fetch one project and its permitted chats. |
| GET /shared-groups/chats | List the shared groups the caller is in. Owners get all of the company’s, with invitations that are still open. |
| POST /shared-groups/:id/members | Pass memberId and in_chat to add or remove someone from the caller’s company. |
| POST /shared-groups/:id/admins | Pass memberId and is_admin. Owner only. |
| GET /relationships/waiting | Count the invitations that wait for this owner’s answer. |
| GET /relationships | Return owner dashboard data, eligible local groups, partner companies, member lists and invitations. |
| POST /relationships | Send partnerId, memberIds and optional groups. An empty groups array creates only the relationship. |
| POST /relationships/:id | Owner actions include accept, reject, cancel and members. |
| POST /relationships/:id/projects/:linkId | Accept, reject or cancel an invitation. Manage members, rename or disconnect an active group. Also used for groups without a project. |
| POST /messaging/socket-ticket | Issue a single-use connection ticket valid for 30 seconds. |

### Live events

Every open tab connects to `ws://localhost:4000/ws/messaging` and sends its ticket within five seconds. The server checks the origin, consumes the ticket and sends `ready`. Heartbeats run every 20 seconds. Closing a connection triggers retries with increasing delays.

- `direct.created`, `group.created` and `group.changed` refresh the inbox.
- `direct.message`, `group.message` and `project_team.message` update the thread and preview.
- `message.changed` updates a message in place, for example when it is resolved.
- `invitation.changed` tells both owners about a change to their connection, invitations or groups.
- `conversation.read` synchronizes the same employee’s read position across tabs.

## 08 / Verification and next steps

### Checks performed during development

These are results from development sessions using local browsers, HTTP requests and isolated test databases. They describe tested behavior and do not constitute a continuous automated test suite.

| Scenario | Observed result |
| --- | --- |
| Concurrent direct chat creation | Twelve simultaneous requests for the same pair returned one conversation. |
| Company and project permissions | Nonparticipants could not open or send to protected chats. An extra shared member did not receive private project access. |
| Owner approvals | Duplicate approvals created one group. Employees could not use management routes. |
| Group selection | Overlapping groups selected each employee once. Owners could adjust selections and create a relationship without a group. |
| Unread badges | Counts survived a reload, cleared across the reader’s tabs and stayed independent for other employees. Scrolling up and a simulated hidden tab preserved counts. |

### Historical performance measurements

An earlier local benchmark compared WebSocket delivery against three-second HTTP polling using 24 messages per test. Times measure the median delay from the start of sending to receipt. Network and production capacity were outside this test.

| Scenario | HTTP polling | WebSocket |
| --- | --- | --- |
| Direct chat | 1.42 s | 11 ms |
| Three-person group | 1.44 s | 10.5 ms |
| Thirty-person group | 1.49 s | 12.3 ms |

### Troubleshooting

- **npm is missing.** Reopen VS Code after installing Node.js. Verify `node -v` and `npm.cmd -v`. Use npm.cmd if PowerShell blocks npm.ps1.
- **Port already in use.** Check the running app before launching another instance. Stop a previous development server in its terminal with Ctrl+C if needed.
- **The page loads but chats fail.** Check MySQL on port 3306, the server environment file, the database name and which migrations have already run.
- **A chat or control is missing.** Verify the selected user, company, owner flag and chat membership. Check the other owner’s approval and refresh Relationships.

### Before public deployment

Replace the demo selector and trusted member header with verified Office OS sessions. Enforce session expiry for sockets and test isolation across companies. The current ticket and connection maps live in one Express process. Multiple instances need shared delivery and ticket coordination.

Private file uploads, editing, typing indicators, presence, message-body search and sender-facing read receipts remain future work. The current badge tells the reader how many messages are unread.
