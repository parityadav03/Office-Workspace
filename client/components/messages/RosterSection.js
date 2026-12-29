'use client';

import { useState } from 'react';
import { post, useApi } from '@/lib/api';
import { RosterForm, Status } from './groupForms';
import { describeRoster, MembersPanel, ROSTERS, useRosters } from './RosterMembers';
import { CreateList, Facts, madeBy, TickBar, TickList } from './TickList';
import styles from './messages.module.css';

const PURPOSE_LIMIT = 2000;

export function RosterDetails({ kind, roster }) {
  const { name, purpose, created_at, created_by } = roster.chat;
  return (
    <>
      <Facts items={[['Group name', name], ['Purpose', purpose], ['Created', madeBy(created_at, created_by)]]} />
      <MembersPanel kind={kind} roster={roster} />
      {roster.can_manage && <p className={styles.formHint}>To add or remove people, open the chat and choose Manage members.</p>}
    </>
  );
}

// Shows an existing chat's details or creates a new one. Chatting and changing members happen in Messages.
// `start` is the team or project to begin with.
export default function RosterSection({ kind, start, onOpen }) {
  const api = useApi();
  const { path, noun, lead, none, purpose } = ROSTERS[kind];
  const { rosters, error } = useRosters(kind);
  const [chosen, setChosen] = useState(start);

  if (!rosters) return <Status loading={!error} error={error} />;
  if (!rosters.length) return <p className={styles.formHint}>{none}</p>;

  const failed = error && <p className={styles.errorText} role="alert">{error}</p>;
  const rows = rosters.map((roster) => ({
    id: roster.id, name: roster.name, hasChat: roster.has_chat, ...describeRoster(roster, noun),
  }));
  // Live changes can leave the chosen one with nothing to show, such as after being removed from its chat.
  const picked = rosters.find(({ id }) => id === chosen && rows.find((row) => row.id === id).enabled);
  if (!picked) {
    const existing = rows.filter(({ hasChat }) => hasChat);
    const missing = rows.filter(({ hasChat }) => !hasChat);
    return (
      <>
        {failed}
        {existing.length > 0 && <TickList label={`Your ${kind}`} rows={existing} onPick={setChosen} />}
        {missing.length > 0 && <CreateList rows={missing} onCreate={setChosen} />}
      </>
    );
  }

  return (
    <>
      <TickBar name={picked.name} onUntick={() => setChosen(null)}>
        {picked.in_chat && (
          <button type="button" className={styles.primaryBtn}
            onClick={() => onOpen({ id: picked.conversation_id })}>Open chat</button>
        )}
      </TickBar>
      {failed}
      {picked.in_chat ? <RosterDetails kind={kind} roster={picked} /> : (
        <RosterForm key={picked.id} members={picked.members} lead={lead} defaultName={picked.name}
          defaultPurpose={picked.description?.slice(0, PURPOSE_LIMIT) || purpose(picked.name)}
          send={(details) => api(`${path}/${picked.id}/chat`, post(details))}
          onCreated={onOpen} onCancel={() => setChosen(null)} />
      )}
    </>
  );
}
