'use client';

import { useContext, useState } from 'react';
import { InboxContext, OwnerContext } from '@/lib/api';
import { chatPath } from '@/lib/paths';
import { Status } from '../messages/groupForms';
import RelationshipBadge from '../messages/RelationshipBadge';
import { describe, Details } from '../messages/RelationshipSection';
import { describeRoster } from '../messages/RosterMembers';
import { RosterDetails } from '../messages/RosterSection';
import { AddButton, TickBar, TickList } from '../messages/TickList';
import styles from '../messages/messages.module.css';

// Chats with check boxes, as in New group. Ticking one shows its details first. `add` is the button for making something new.
function Box({ id, title, rows, add, children }) {
  const { go } = useContext(InboxContext);
  const [chosen, setChosen] = useState(null);
  const picked = rows.find((row) => row.id === chosen && row.details);

  return (
    <section className={`workspace-card ${styles.optionBody}`} aria-labelledby={id} data-guide={id}>
      <h3 id={id}>{title}</h3>
      {picked && (
        <>
          <TickBar name={picked.name} onUntick={() => setChosen(null)}>
            <button type="button" className={styles.primaryBtn} onClick={() => go(chatPath(picked.id))}>Open chat</button>
          </TickBar>
          {picked.details}
        </>
      )}
      {!picked && rows.length > 0 && <TickList label={title} rows={rows} onPick={setChosen} />}
      {!picked && add && <AddButton {...add} />}
      {children}
    </section>
  );
}

// The company's own chat, or a way to start it, which steps back when there is a relationship chat (`related`).
function CompanyChat({ projectId, related, rosters, error }) {
  const { setCreating } = useContext(InboxContext);
  const project = rosters?.find(({ id }) => id === projectId);

  const rows = [];
  let add;
  if (project) {
    const { text, enabled } = describeRoster(project, 'project');
    if (project.in_chat) {
      const details = <RosterDetails kind="projects" roster={project} />;
      rows.push({ id: project.conversation_id, name: project.chat.name || project.name, text, enabled, details });
    } else if (project.has_chat) rows.push({ id: 'chat', name: project.name, text });
    else if (!enabled) add = { label: 'Create chat', hint: text };
    else {
      add = {
        label: 'Create chat', faded: related, hint: related ? '' : 'This project has no chat yet',
        start: () => setCreating({ section: 'project', id: projectId }),
      };
    }
  }
  return (
    <Box id="company-chat" title="Company chat" rows={rows} add={add}>
      {!rosters && <Status loading={!error} error={error} />}
      {rosters && !project && <p className={styles.formHint}>You’re not on this project.</p>}
    </Box>
  );
}

// The project's relationship chats that this person is in. Only owners can start another one.
function RelationshipChats({ projectId, chats, rosters, error }) {
  const owner = useContext(OwnerContext);
  const { setCreating } = useContext(InboxContext);

  const rows = [];
  for (const { id, name } of chats) {
    const relationship = rosters?.find(({ conversation_id }) => conversation_id === id);
    if (!relationship) continue;
    rows.push({
      id, name: <>{name || relationship.name} <RelationshipBadge /></>,
      text: describe(relationship), enabled: true, details: <Details relationship={relationship} />,
    });
  }
  const add = rosters && owner && {
    label: rows.length ? 'New relationship' : 'Start a relationship',
    start: () => setCreating({ section: 'relationship', id: 'new', project: projectId }),
  };
  return (
    <Box id="project-relationships" title="Relationships" rows={rows} add={add}>
      {!rosters && <Status loading={!error} error={error} />}
      {rosters && !add && !rows.length && <p className={styles.formHint}>You’re not in a relationship chat of this project.</p>}
    </Box>
  );
}

// `companyChats` and `relationships` come from useRosters.
export default function ProjectChats({ projectId, chats, companyChats, relationships }) {
  const related = chats.filter((chat) => chat.relationship);
  return (
    <div className={`discussions ${styles.projectChats}`}>
      <CompanyChat projectId={projectId} related={related.length > 0} rosters={companyChats.rosters} error={companyChats.error} />
      <RelationshipChats projectId={projectId} chats={related} rosters={relationships.rosters} error={relationships.error} />
    </div>
  );
}
