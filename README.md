# Office Workspace | Messaging V2

Office Workspace is a local demo of company messaging inside a project portal. Employees can find coworkers, start private conversations, discuss projects and share files. Any number of companies can also work together in a relationship, with one shared chat, while their internal chats stay private.

**Current status** — The standalone demo runs on Next.js, Express and MySQL. It models Office OS membership and project concepts. Integration with Office OS sign-in and the Laravel application is still pending.

## 01 / Demo walkthrough

Start at [Home](http://localhost:3000) and use **Demo user** to switch identities. Open two tabs to play both sides of a conversation. Each tab remembers its own selection. The default is C1E3.

### Who is in the workspace?

| Company | Owner | Employees including owner | Active |
| --- | --- | --- | --- |
| C1 · Willow Labs | C1E1 | C1E1–C1E9 | 8 |
| C2 · Harbor Sports | C2E1 | C2E1–C2E8 | 8 |
| C3 · Summit Digital | C3E1 | C3E1–C3E8 | 8 |
| C4 · Cedar Media | C4E1 | C4E1–C4E5 | 5 |

The database has 30 members. C1E6 is inactive, so the selector shows 29. The first part of each code identifies the company. The second identifies the employee within that company. The selector also shows whether someone is an owner or leads a team. Everyone else is listed by position.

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
| C4 · Video | C4E2 | C4E1, C4E4, C4E5 | None |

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
| C4 · Match Highlights | C4E3 | C4E1, C4E2, C4E4 | None |

C2E6 has no team or project and shows how an empty account looks.

### A five-minute presentation

1. **Show a direct message.** In [Messages](http://localhost:3000/messages), choose C1E3 and search for C1E4. In another tab, choose C1E4 and leave the conversation closed. Send two messages from C1E3. If the chat started at zero, C1E4 sees a badge of 2 beside it in the left panel. Open the chat and view the latest message to clear the badge.
2. **Show a group.** Open Design review as C1E3. Send a Suggestion and view it as C1E5. Reply to it as C1E5, or mention @C1E3, and C1E3 gets an **@** beside the chat. Start with @Everyone instead to alert the whole chat. Switch to C1E2 to show that a coworker outside the group cannot find it.
3. **Show project context.** As C1E4, open [Projects](http://localhost:3000/projects) and enter Cricket API v3. Its internal chat is available to C1E4. Fantasy App is outside this employee’s seeded assignments.
4. **Show four companies working together.** Open Cricket Fan App as C1E1 in one tab and as C4E1 in another. Cedar Media joined last, so C4E1 can’t see what was written or shared before, such as the picture of the first screens. As C1E1, click **☰** at the right end of the chat’s header, then **Members**, and choose **Share older messages** below Cedar Media. C4E1 sees everything at once. This can’t be undone, so keep it for the presentation.
5. **Show files and links.** In the same chat as C1E1, click the picture, then **Back to chat**. **Files and links** in the right panel, which **☰** opens, shows everything that was shared. Search for `pdf`, or choose **Folders** and open live-scores-example. Then drag a file from the computer into the chat and send it.
6. **Show how a relationship starts.** As C1E1, move the mouse to the left edge of the window to open the bar. Choose New group, then Relationship and New relationship, and invite Harbor Sports. C2E1 gets a number on the OS logo and on [Relationships](http://localhost:3000/relationships) in that bar, chooses people and joins. Then suggest another company as C2E1 and approve it as C1E1.

## 02 / Who can talk to whom?

Company membership determines who appears in coworker search. Conversation participation determines who can open a thread, read its history and send messages. Owners are in every team and internal project chat of their company. They have additional management actions, but still need to be in any other conversation to read it.

### Conversation rules

| Conversation | Who can participate | Delivery |
| --- | --- | --- |
| Direct | Two active coworkers from the same company. Selecting a coworker opens or creates their one shared thread. | WebSocket |
| Internal group | The creator and at least two other active coworkers. A name and purpose are required. | WebSocket |
| Team or project chat | One for each team or project, made up of its members. Membership alone does not grant chat access, because people can be left out. | WebSocket |
| Relationship chat | One for each relationship, with people from any number of companies. Each owner chooses their own company’s people. | WebSocket |

### Membership in the local demo

| Conversation | Participants |
| --- | --- |
| Cricket API v3 · internal | C1E1, C1E2, C1E3, C1E4 |
| Fantasy App · internal | C1E1, C1E3, C1E5 |
| Design review · group | C1E3, C1E4, C1E5 |
| Design · team | C1E1, C1E3, C1E5, C1E8 |
| Cricket Integration · internal | C2E1–C2E5 |
| Sports Analytics · internal | C3E1, C3E2, C3E3 |
| Cricket Fan App · relationship | C1E1, C1E2, C1E4, C1E7, C2E1, C2E3 (admin), C2E4, C2E7, C3E1, C3E2, C3E4, C4E1, C4E2, C4E3 |

### What each role can do in a team or project chat

| | Team lead or project leader | Company owner | Chat admin |
| --- | --- | --- | --- |
| Always in the chat | Yes | Yes, in every team and project | No |
| Add and remove people | Yes | Yes, in the whole company | Yes, in that chat |
| Choose admins | Yes | Yes | No |

### Company boundaries

C3E4 can talk to C2E1 in Cricket Fan App. That does not make C2E1 searchable as a coworker or allow C3E4 to start a private conversation with C2E1.

### Everyday messaging

- **Home** welcomes anyone who has never sent a message with expandable boxes for Coworkers, Teams, Projects, Groups and Relationships. Owners can also answer an invitation there. The regular Home page appears after their first message.
- **The bar at the very left** has **New group**, **Home** and the four sections of chats: **Coworkers** (one-to-one chats and groups), **Teams**, **Projects** and **Relationships**. It is hidden, which leaves more room for the chat. Move the mouse to the left edge of the window, and it opens over the chat list. It closes right after a click. The number on the OS logo is everything that is unread or waits for an answer. On touch screens the bar is always visible, and in windows up to 1,024 pixels wide it is in the menu. Clicking a section lists only its chats, and **Home** lists all of them again. **Projects** also opens the projects and, for owners, **Relationships** the overview of relationships. The number on a section is how much is unread there. For owners, Relationships also counts the requests that wait for their answer. The option in use is solid blue.
- **The left panel** has only the search and one list of all chats, newest first, or of the chosen section. No other place lists the chats. Below its name, a chat shows its last message, or the names of the files when there is no text, and how much is unread. The open chat is solid blue. The title above the page explains the section of the open chat.
- **Search** stays at the top of the left panel. It looks through all accessible chat names, whichever section is chosen, and finds active coworkers by name or email after a 300 ms pause. The API excludes the caller and returns up to ten matches.
- **The right panel** describes the open chat. It is closed at first in every chat, so that the messages have all the space. **☰** at the right end of the chat’s header opens it beside the chat and closes it again. **About** says what it is for, who can see it and links to its project. **Show** counts the messages and can limit the chat to issues, errors or suggestions. In project and relationship chats, issues and errors count only what is still open, and **Resolved** lists the rest. Unread messages stay unread while a filter hides them. Below are two buttons, which hint at what is inside and open it one at a time. **Members** lists the people and their roles. A relationship has a short list for each company, the reader’s own first, and **Show all** opens the rest. Inviting a company and closing or leaving the relationship are there too, and the button says how many companies haven’t joined yet. **Files and links** lists what was shared. In a window up to 1,220 pixels wide, the panel takes the place of the chat until **Back to chat**.
- **Light and dark** switch with the moon or sun button at the top right. The browser remembers the choice for all its tabs. Until someone uses the button, the app follows the computer’s setting.
- **New group** sits at the top of the bar and opens in the message area with four options in a row. The chosen one expands below them. **Coworkers** creates a private group with at least two other people. Every member list has an **Everyone** box and a search for adding or excluding people. **Team** and **Project** show the details of an existing chat, with a button to open it in Messages, or create one. **Relationship** shows the relationships someone is in. Owners can also start one or answer an invitation there.
- **Team and project chats** follow the same rules, with one chat for each team or project. Any member can create it and leave people out, but the creator, the lead and the company owner are always included. The purpose starts as the project’s description. With **Manage members**, under **Members** in the right panel, the lead, the company owner and chat admins can remove people or add them back. This is the only place to change members. Only the lead and the owner choose admins, who carry a shield badge next to their name.
- **Relationship chats** show each sender’s company. A line in the chat says when a company joins or leaves. These lines are not unread and don’t count as messages. Section 03 explains who can do what.
- **Resolving** works in project and relationship chats. Anyone in the chat can mark an issue or error as resolved, which shows their name beside it, or reopen it.
- **A project’s page** opens its chat, or offers **Create chat** when there is none. At its right, a button for each project leads straight to another one. The buttons stay there when a chat is opened, until another option on the bar is chosen. **☰** in the chat puts the right panel in their place.
- **Mentions** alert people. Typing @ suggests the people in the chat, and anyone whose name follows an @ is told. **@Everyone** tells all the others at once. In a relationship, an @ with a company’s name, such as **@Harbor Sports**, tells all of its people in the chat. Anyone can use both, and they are suggested when a chat has at least three people. A yellow **@** appears beside the chat in the left panel and on its section in the bar, and stays until the chat is read. The chat opens at the first message that caused it, and messages meant for the reader are yellow. Only names from this chat are coloured, because only those people are told.
- **Replies** quote the message they answer. The arrow beside a message starts one, and clicking a quote goes to the original. The person replied to is alerted like someone who is mentioned.
- **Messages** support Normal, Issue, Error and Suggestion categories. Text is limited to 4,000 characters. The chat displays the latest 30 messages and offers earlier history.
- **Unread badges** count incoming messages separately for each participant. The count survives a reload and clears when the latest message is visible. Other members keep their own counts.

### Files, folders and links

- **Sharing** starts with **Files** or **Folder** above the message box. Files and folders can also be dragged into the chat, and a screenshot can be pasted. They wait above the text and leave the computer only with Send. A message can have text, files or both.
- **In the chat**, pictures show small. Other files and folders show their name, format and size. Links open in a new tab.
- **Opening** something puts it in place of the messages until **Back to chat**. Pictures, PDFs, text and code are shown. Other formats, such as Word, can be downloaded. A folder lists its files and can be downloaded as one .zip.
- **Files and links** in the right panel lists what was shared in this chat, newest first, or in **All my chats**. Its search finds names, formats such as `pdf`, people and files inside folders, and the address and message of a link. The buttons below it narrow the list to one format. **Show in chat** goes to the message.
- **Access** follows the messages. Only the people in a chat can open what was shared there, and whoever is removed loses it.
- **Deleting** is in the opened file or folder and can’t be undone. The chat then says who deleted it, without the name. Links are part of the text and can’t be deleted.

| Whose files | Who can delete them |
| --- | --- |
| Their own | Everyone, except where a relationship doesn’t allow it |
| Someone else’s in a team or project chat | Its lead, its admins and the company owner |
| Someone else’s in a relationship | The owner who started it, and owners and admins as far as their company’s [permissions](#permissions) go |
| Someone else’s in a chat between coworkers | Nobody |

| Limits | |
| --- | --- |
| One file | 25 MB |
| One message | 10 files and one folder |
| One folder | 200 files and 100 MB |
| Left out of a folder | Downloaded packages and version history, such as `node_modules`, `vendor` and `.git`, and `.env` files, because they hold passwords. The message box says what was left out. |
| Refused | Programs and installers, such as .exe and .msi |

## 03 / Relationships

A relationship is one shared place where any number of companies work on something together, such as a project. It has a name, a purpose and one chat. The owner who starts it decides which companies are in it and what they may do, and each company chooses its own people.

### Start one

1. As an owner, open **New group**, then **Relationship** and **New relationship**.
2. Enter a name and purpose, tick the companies to invite and choose your own people. A link to one of your projects is optional, and choosing it ticks the people in it. **Permissions** lists the ticked companies. You can change them later.
3. Click **Start relationship**. The chat opens straight away.
4. Each invited owner gets a number on the OS logo and on **Relationships** in the bar at the very left. They see the purpose and which companies are in it, then choose their own people and click **Join**, or **Decline**. Nobody waits for the other companies.

### Who can do what

| | Owner of the company that started it | Owners of the other companies |
| --- | --- | --- |
| Choose their own people and admins | Yes | Yes |
| Bring in another company | Invites it | Suggests it, and the starting owner approves. With the permission, invites it directly |
| Choose the permissions of the other companies | Yes | No |
| Share older messages with a newer company | Yes | Yes, if their company can read them |
| Remove a company | Yes | No |
| Change the name and purpose | Yes | No |
| End it | Closes it for every company | Leaves with their own people |

Owners are always in the chat. The admins they choose can add and remove people from their own company only. Employees read, write, mention and resolve, and see which companies are in it or invited.

Every change is made in the panel beside the chat: the name and purpose under **About**, and the rest under **Members**. The **Relationships** page gives owners an overview of all their relationships and lists what waits for their answer.

### Permissions

The owner who started the relationship chooses them for each of the other companies, in the form or later with **Permissions** beside the company under **Members**. A change counts at once, also for files that were shared before.

| Permission | What it allows |
| --- | --- |
| **Add companies directly**, off at first | The company’s owner invites others without suggesting them first, and can cancel their own invitations. An invited company still has to accept. |
| **Can delete: No files** | Nobody from the company deletes files, not even their own. |
| **Can delete: Own files**, chosen at first | People delete what they shared themselves. The company’s owner and admins delete everything their company shared. |
| **Can delete: All files** | The company’s owner and admins delete the files of every company. |

The owner who started it can always invite companies and delete every file. The admins of that company delete only what it shared. A company that leaves and is invited again starts with the first settings.

### Older messages

- Companies invited at the start can read everything, even if they join a few days later.
- A company added later reads from the moment it joins. Earlier messages and files stay hidden from it in the chat, in quotes, in searches and in all counts.
- **Share older messages** shows them to one company. One owner is enough, it covers the messages of every company, and it can’t be undone. A line in the chat says who shared them.
- When a company leaves or is removed, its people lose access and what they wrote and shared stays. If it is invited again, it starts like a new company.

### The ready-made example

Cricket Fan App joins all four companies. Willow Labs started it with Harbor Sports and Summit Digital, and Cedar Media joined last. Each company linked its own project: Live Scores Widget, Fan Engagement App, Player Stats Export and Match Highlights. The chat has a picture, a PDF, a Word file, a folder with code and two links.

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
2. In MySQL Workbench, run [schema.sql](database/schema.sql), then [seed.sql](database/seed.sql) once against a fresh database. The schema creates `office_chat_v2`. The seed supplies fictional data. To preserve existing chats, restore a backup of the database and the `storage` folder instead of reseeding.
3. In the OfficeWorkspace folder, run `robocopy database\sample-files storage\sample /E`. These are the files shared in Cricket Fan App. If files are kept in the cloud, follow the section below too.
4. Configure `server/.env` using the local database account. Replace both placeholders below and keep credentials private.

```dotenv
PORT=4000
DB_HOST=localhost
DB_USER=your_mysql_user
DB_PASSWORD=your_mysql_password
DB_NAME=office_chat_v2
```

5. Run `npm.cmd ci` once inside each of `server` and `client` to install from their lockfiles. Then follow Daily startup. Use `npm.cmd run build` inside client to check the frontend production build.

### Where shared files are kept

Without further settings, shared files are saved in the `storage` folder beside `client` and `server`. To keep that folder somewhere else, set `STORAGE_DIR` in `server/.env`.

To keep them in a private Backblaze B2 bucket instead, so that every computer and the public version can use the same files:

1. **Prepare the bucket.** On its page in Backblaze, open **Lifecycle Settings**, choose **Keep prior versions for this number of days** and enter 30. Deleted files then stay there as hidden copies for 30 days.
2. **Create a key.** Under **Application Keys**, add a key for this bucket only, with **Read and Write**. The master key doesn’t work.
3. **Add the settings** to `server/.env` and restart the backend. Its terminal shows where files are kept, or what is wrong with the settings.

```dotenv
FILE_STORAGE=cloud
B2_ENDPOINT=https://s3.your-region.backblazeb2.com
B2_BUCKET=your_bucket
B2_KEY_ID=your_key_id
B2_APPLICATION_KEY=your_application_key
```

4. **Copy the files that are there already.** Run `npm.cmd run copy-files` inside `server`. It copies what is missing in the place that is in use from the other one, deletes nothing and can be run again.

To go back, set `FILE_STORAGE=folder`, restart the backend and run the same command. Keep the other settings: deleting a file in the app then deletes both copies.

**Bring back a deleted file.** This works for 30 days, and only on the Backblaze website. Find the file’s place with this query. Then open **Browse Files**, the bucket and the folders in `file_path`, click the number beside the file’s name to see its versions, and download the older one. Rename it and share it again.

```sql
SELECT file_name, file_path, deleted_at
FROM office_chat_v2.message_attachments
WHERE deleted_at IS NOT NULL
ORDER BY deleted_at DESC;
```

A full backup needs both the database and the shared files. The database isn’t in the cloud.

### Upgrading an older demo

The current schema and seed include all fifteen updates. Do not replay migrations after a fresh installation. For an older database, back it up, inspect its existing tables and apply only missing, applicable migrations in order.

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
| [011_relationships.sql](database/migrations/011_relationships.sql) | Turns each group of two companies into a relationship that any number can join, and lets older messages be hidden from a newer company. Answer or cancel open invitations first, because only active groups are moved. |
| [012_demo_four_companies.sql](database/migrations/012_demo_four_companies.sql) | Demo data only. Adds Cedar Media and Cricket Fan App, a relationship of all four companies. Assumes the seeded IDs. |
| [013_files_and_links.sql](database/migrations/013_files_and_links.sql) | Lets messages have files, folders and links. Links in earlier messages can be clicked, but aren’t listed in the right panel. |
| [014_demo_files.sql](database/migrations/014_demo_files.sql) | Demo data only. Shares files and links in Cricket Fan App. Copy the sample files too, as in the installation above. Assumes the seeded IDs. |
| [015_company_permissions.sql](database/migrations/015_company_permissions.sql) | Adds the permissions of each company in a relationship. They start as before, so nothing changes until an owner chooses. |

## 05 / Architecture and data flow

The frontend uses Next.js, React and JavaScript. The Express server handles HTTP and WebSocket connections. MySQL stores durable conversations and membership. The browser keeps the selected demo employee in session storage for each tab.

### Where the code lives

| Location | Responsibility |
| --- | --- |
| [client/app](client/app) | Home, Projects, Messages and Relationships routes, layout and shared styling |
| [client/components/workspace](client/components/workspace) | Bar and left panel, search, light and dark button, demo identity, Home, projects and the overview of relationships |
| [client/components/messages](client/components/messages) | Live inbox, group and relationship forms, chat history, composer, shared files, filters and chat details |
| [client/lib](client/lib) | API client, uploads, search timing, WebSocket connection and display helpers |
| [server/src/routes](server/src/routes) | Member lookup, projects, conversations, files, relationships and membership changes |
| [server/src/services](server/src/services) | Conversation access checks, messages, mentions, file storage and WebSocket delivery |
| [server/src](server/src) | Server entry point, demo authentication middleware and MySQL connection pool |
| [database](database) | Schema, seed data, sample files and upgrade scripts |
| `storage` | The shared files, under random names, unless they are in the cloud. Not in git. |

### What happens when C1E3 sends a message to C1E4?

1. **Find the recipient.** Next.js forwards requests under `/api` to Express on port 4000. Middleware resolves the active member from the demo header. Search matches coworkers in that company.
2. **Open the thread.** Express locks both member rows in a consistent order while checking for an existing direct chat. For a new chat it inserts one conversation and two participant rows in a transaction.
3. **Save the message.** The browser sends an HTTP POST. Express validates participation, body and category, locks the conversation to order writes and commits the message to MySQL.
4. **Deliver it.** Express pushes the saved message to the active participants’ connected tabs. The client merges messages by ID so the sender sees one copy even when HTTP and WebSocket both deliver it.
5. **Update the badge.** Each recipient’s count excludes their own messages. When the latest message becomes visible, the client advances that employee’s read position. The server synchronizes their other connected tabs.

All chats use WebSockets for live messages and fetch missed messages over HTTP after reconnecting.

### What happens when someone shares a file?

1. **Upload it.** After Send, the browser uploads up to four files at a time. Express saves each one in `storage` and tells from its content whether it is a picture, a PDF or text. If the cloud is used, it moves the file there. Then it returns an ID.
2. **Send the message.** The message lists these IDs. Its text, files and links are saved in one transaction, so it never arrives without its files.
3. **Open it.** Each request checks again whether this person can see the message. Express then reads the file from the folder or the cloud. The bucket is private, and browsers never talk to it. The content always goes out as plain data, and web pages and SVG pictures are shown as code, so nothing shared can run inside the app.
4. **Clean up.** A file that is deleted in a chat can’t be opened from that moment on, and the server deletes it right after. Every hour, it also deletes uploads that were not sent within a day, and tries again what couldn’t be deleted.

## 06 / Database reference

The current `office_chat_v2` schema has **25 tables**. It started with 21 tables based on the Office OS migrations. Two more hold the relationships, and two hold links and unsent files.

### Tables used by messaging

| Table | What it controls |
| --- | --- |
| `companies`, `company_members`, `positions` | Organization, employee identity, active status, owner flag and directory role |
| `projects`, `project_members` | Local projects and assignments. Project descriptions are restricted to assigned employees. |
| `relationships` | The company that started each relationship, and when it was closed. The name and purpose are on its chat. |
| `relationship_companies` | Each company in a relationship: its status, who asked, whether it may invite others, which files it may delete, its own project, when it joined and which older messages are hidden from it |
| `conversations` | Chat type, name, purpose, project or relationship reference and creator |
| `conversation_participants` | Who may read and send, admins of a relationship, and each member’s last read and last hidden message ID |
| `messages` | Sender, conversation, body, category, body type, timestamps, the message it replies to, and who resolved it and when |
| `message_mentions` | Who is mentioned in a message |
| `message_attachments` | The files in a message: name, folder, size, format, place in the folder or the bucket, and who deleted it and when |
| `message_links` | The links in a message |
| `message_uploads` | Files that belong to no message: uploaded but not sent yet, or deleted in a chat and about to be deleted from the storage |

Other tables model users, sessions, passwords, teams, shifts and employee timings. Some exist for schema alignment only, such as `company_relationships` from Office OS.

### Codes and compatibility

- **Conversations** use type 1 for direct chats, 2 for groups and 4 for internal project chats. The chat of a team or a relationship uses type 2 and points to it. Legacy types 3 and 5 are excluded from the current inbox and access routes.
- **Message categories** use 1 Normal, 2 Issue, 3 Error and 4 Suggestion.
- **Body types** use 1 for messages and 5 for lines that nobody wrote, such as “Harbor Sports joined”.
- **A company in a relationship** is suggested, invited, joined or declined. Its row is deleted when it leaves or is removed.
- **Hidden messages** are those up to `hidden_to_message_id`. 0 hides nothing. It is empty for a company that was added later and hasn’t joined yet.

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
| GET /conversations | Return visible threads, last read IDs and unread counts. preview is the last message in one line, or the names of its files. first_alert_id is the first unread message that mentions the caller or replies to them. older_hidden tells that messages from before the caller’s company joined are hidden. |
| GET /conversations/:id | Return the purpose, linked project, members with roles and message counts by kind. |
| POST /conversations/direct | Pass memberId. Returns 200 for an existing chat or 201 for a new one. |
| POST /conversations/group | Pass name, purpose and memberIds for at least two coworkers. |
| GET /conversations/:id/messages | Fetch chronological history. Use limit from 1 to 100 and either before or after for pagination. Pass kind to get one message type. Issues and errors leave out resolved ones, which kind=resolved returns. Each message lists its mentions, files and links, and quotes the one it replies to. Lines that nobody wrote have the kind note. |
| POST /conversations/:id/messages | Send body with an optional kind and replyTo, the ID of a message in the same chat. Accepted kinds are normal, issue, error and suggestion. Pass files to share uploads, each with upload, its ID, and name. A file from a folder also has folder, the path it was in. The body can then be empty. |
| POST /conversations/:id/files | Upload one file as the body of the request and return its ID. |
| GET /conversations/:id/files/:fileId | Return the content of one file. |
| POST /conversations/:id/files/delete | Pass messageId and fileId, or only messageId for the whole folder. |
| GET /conversations/:id/messages/:messageId/files | List the files in a message and whether the caller may delete them. |
| GET /conversations/:id/messages/:messageId/folder.zip | Return its folder as one .zip. |
| GET /files | List what was shared, newest first, and count each format. Pass conversation for one chat, q to search, format for one kind, such as .pdf, images, folders or links, and limit from 1 to 200. |
| POST /conversations/:id/resolved | Pass messageId and resolved. For issues and errors in project and relationship chats. |
| POST /conversations/:id/read | Pass messageId. Read progress can only advance within this conversation. |
| GET /projects or /projects/:id | List accessible projects or fetch one project and its permitted chats. |
| GET /relationships/chats | List the relationships the caller is in, with their companies and people and what the caller may do. Owners also get invitations. |
| GET /relationships/companies | List the other companies. Owner only. |
| GET /relationships/waiting | Count the invitations and suggestions that wait for this owner’s answer. |
| POST /relationships | Start a relationship. Pass name, purpose, companyIds, memberIds and an optional projectId. permissions can hold can_invite and can_delete_files for each company ID. Owner only. |
| POST /relationships/:id/answer | Pass accept and, to join, memberIds and an optional projectId. |
| POST /relationships/:id/companies | Pass companyId and an action: invite, suggest, withdraw, remove, share or permit. With permit, also pass can_invite, can_delete_files (none, own or all) or both. |
| POST /relationships/:id/details | Pass name and purpose. Starting owner only. |
| POST /relationships/:id/leave or /close | Leave with the company’s people, or close it for every company. |
| POST /relationships/:id/members | Pass memberId and in_chat to add or remove someone from the caller’s company. |
| POST /relationships/:id/admins | Pass memberId and is_admin. Owner only. |
| POST /messaging/socket-ticket | Issue a single-use connection ticket valid for 30 seconds. |

### Live events

Every open tab connects to `ws://localhost:4000/ws/messaging` and sends its ticket within five seconds. The server checks the origin, consumes the ticket and sends `ready`. Heartbeats run every 20 seconds. Closing a connection triggers retries with increasing delays.

- `direct.created`, `group.created` and `group.changed` refresh the inbox.
- `direct.message`, `group.message` and `project_team.message` update the thread and preview.
- `message.changed` updates a message in place, for example when it is resolved or a file is deleted, and the preview if it is the last one.
- `invitation.changed` tells the owners in a relationship about an invitation or any other change to it.
- `conversation.read` synchronizes the same employee’s read position across tabs.

## 08 / Verification and next steps

### Checks performed during development

These are results from development sessions using local browsers, HTTP requests and isolated test databases. They describe tested behavior and do not constitute a continuous automated test suite.

| Scenario | Observed result |
| --- | --- |
| Concurrent direct chat creation | Twelve simultaneous requests for the same pair returned one conversation. |
| Company and project permissions | Nonparticipants could not open or send to protected chats. Someone in a relationship chat did not receive access to a linked private project. |
| Relationship rights | Every action was tried as each kind of owner, admin, employee and outsider. Two owners acting at the same moment left one consistent result. |
| Older messages | A company that joined later could not reach them through history, quotes, counts, replies or live events until an owner shared them. The same was true for older files, also by search and by direct address. |
| Files | Every action was tried as the sender, a lead, an admin, an owner, another company and an outsider. Files up to 25 MB and a folder of 200 files came back byte for byte. |
| Files in the cloud | With a stand-in for Backblaze that was busy, slow, unreachable or cut connections, messages kept working, nothing got lost from the message box, and a deleted file could never be opened again. |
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
- **A chat or control is missing.** Verify the selected user, company, owner flag and chat membership. A company’s people only see a relationship once their owner has joined it.
- **A file is missing on the server.** The database was copied without the `storage` folder, or `FILE_STORAGE` was changed. Run `npm.cmd run copy-files` inside server.
- **Files can’t be saved or opened right now.** Backblaze can’t be reached or doesn’t accept the key. The backend terminal shows the reason. Messages work in the meantime.

### Before public deployment

Replace the demo selector and trusted member header with verified Office OS sessions. Enforce session expiry for sockets and test isolation across companies. The current ticket and connection maps live in one Express process. Multiple instances need shared delivery and ticket coordination.

Shared files are not checked for viruses. Add that check before other companies use it. Also tell people that deleted files are kept in the cloud for 30 days, and check whether the bucket’s region suits every company, because a Backblaze account can’t change its region later.

Editing, file versions, typing indicators, presence, message-body search and sender-facing read receipts remain future work. The current badge tells the reader how many messages are unread.
