'use client';

import Link from 'next/link';
import { useContext, useState } from 'react';
import { DemoMemberContext, post, useApi } from '@/lib/api';
import { useLiveData } from '@/lib/useLiveData';
import { Actions, alwaysIncluded, Checklist, Picker, RosterForm, Status, useData, youFirst } from './groupForms';
import { inChat, useRosters } from './RosterMembers';
import { RosterDetails } from './RosterSection';
import { Facts, madeBy, TickBar, TickList } from './TickList';
import styles from './messages.module.css';

const CONNECTED = 3;
const CONNECTION_EVENTS = ['ready', 'invitation.changed'];

// Invitations to answer come first, then the groups, then invitations the other company still has to answer.
const order = ({ status, outgoing }) => (status === 'active' ? 1 : outgoing ? 2 : 0);

function describeGroup(group) {
  const { status, outgoing, partner, in_chat } = group;
  if (status === 'pending') {
    return { text: outgoing ? `Waiting for ${partner} · View details` : `Invitation from ${partner} · Answer`, enabled: true };
  }
  if (in_chat) return { text: `${partner} · ${inChat(group)} in chat · View details`, enabled: true };
  return { text: `${partner} · You’re not in this chat` };
}

function describeCompany({ name }, connection) {
  if (connection?.status === CONNECTED) return { name: `New group with ${name}`, text: 'Create', enabled: true };
  if (!connection) return { name, text: 'Not connected yet' };
  return { name, text: connection.outgoing ? 'Connection invitation sent' : 'Wants to connect with you' };
}

// Cancelling, declining and accepting all go to the same place.
function useInvitation(group) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function answer(body, done) {
    setBusy(true);
    setError('');
    try {
      await done(await api(`/relationships/${group.relationship_id}/projects/${group.id}`, post(body)));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return { answer, busy, error };
}

function SentInvitation({ group, onDone }) {
  const { answer, busy, error } = useInvitation(group);
  return (
    <>
      <Facts items={[
        ['Group name', group.name], ['Invited', group.partner], ['Purpose', group.purpose], ['Project', group.project],
        ['Sent', madeBy(group.sent_at, group.sent_by)], ['Your people', group.invited_names.join(', ')],
      ]} />
      <p className={styles.formHint}>The chat starts when {group.partner}’s owner accepts and chooses their people.</p>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <p className={styles.invitationActions}>
        <button type="button" className={styles.ghostBtn} disabled={busy}
          onClick={() => answer({ action: 'cancel' }, onDone)}>Cancel invitation</button>
      </p>
    </>
  );
}

function ReceivedInvitation({ group, people, defaults, projects, onAccepted, onDone }) {
  const me = useContext(DemoMemberContext);
  const { answer, busy, error } = useInvitation(group);
  const locked = alwaysIncluded(people, me);
  const [ids, setIds] = useState(() => [...new Set([...Object.keys(locked), ...defaults])]);
  const [projectId, setProjectId] = useState('');

  return (
    <>
      <Facts items={[
        ['Group name', group.name], ['From', group.partner], ['Purpose', group.purpose], ['Their project', group.project],
        ['Sent', madeBy(group.sent_at, group.sent_by)],
        ['Joining', group.invited > 0 && `${group.invited} from ${group.partner}`],
      ]} />
      {group.project && (projects.length
        ? <Picker label="Link it to one of your projects" items={projects} value={projectId} onChange={setProjectId} />
        : <p className={styles.formHint}>You have no free project to link, so this can only be declined.</p>)}
      <form className={styles.newGroup} aria-label="Answer invitation" onSubmit={(event) => {
        event.preventDefault();
        answer({ action: 'accept', memberIds: ids, projectId: projectId || undefined }, onAccepted);
      }}>
        <Checklist members={youFirst(people, me)} ids={ids} onChange={setIds} disabled={busy} locked={locked} />
        {error && <p className={styles.errorText} role="alert">{error}</p>}
        <Actions busy={busy} label={busy ? 'Saving…' : 'Accept'} disabled={Boolean(group.project) && !projectId}
          cancel="Decline" onCancel={() => answer({ action: 'reject' }, onDone)} />
      </form>
    </>
  );
}

// Groups shared with another company. Starting one sends an invitation, because the other company's owner
// has to agree and chooses their own people. Only owners start and answer.
export default function RelationshipSection({ owner, onOpen, onLeave }) {
  const api = useApi();
  const me = useContext(DemoMemberContext);
  const { rosters: groups, error, reload } = useRosters('relationships');
  const { data: book, error: bookError } = useLiveData(owner ? '/relationships' : null, CONNECTION_EVENTS);
  const { data: people, error: peopleError } = useData(owner ? '/members/all' : null);
  const [chosen, setChosen] = useState(null);

  const problem = error || bookError || peopleError;
  if (!groups || (owner && !(book && people))) return <Status loading={!problem} error={problem} />;

  const connection = (companyId) => book.relationships.find((item) => item.partner === companyId);
  const companies = owner ? book.companies : [];
  const rows = [
    ...[...groups].sort((a, b) => order(a) - order(b))
      .map((group) => ({ id: `group-${group.id}`, name: group.name, ...describeGroup(group) })),
    ...companies.map((company) => ({ id: `company-${company.id}`, ...describeCompany(company, connection(company.id)) }))
      .sort((a, b) => Boolean(b.enabled) - Boolean(a.enabled)),
  ];
  const failed = problem && <p className={styles.errorText} role="alert">{problem}</p>;
  // Live changes can leave the chosen row with nothing to show, such as after an invitation is withdrawn.
  const row = rows.find(({ id, enabled }) => id === chosen && enabled);
  if (!row) {
    return (
      <>
        {failed}
        {rows.length > 0 && <TickList label="Your shared groups" rows={rows} onPick={setChosen} />}
        {!owner && <p className={styles.formHint}>Only your company owner can start a group with another company.</p>}
        {companies.some(({ id }) => connection(id)?.status !== CONNECTED) && (
          <p className={styles.formHint}>
            To connect with another company, <Link className={styles.dialogLink} href="/relationships" onClick={onLeave}>open Relationships</Link>.
          </p>
        )}
      </>
    );
  }

  const back = () => setChosen(null);
  const group = groups.find(({ id }) => `group-${id}` === chosen);
  const company = companies.find(({ id }) => `company-${id}` === chosen);
  const defaults = (relationshipId) => book.relationships.find(({ id }) => id === relationshipId)?.memberIds ?? [];
  let content;
  if (company) {
    const { id: relationshipId } = connection(company.id);
    content = (
      <RosterForm key={company.id} members={people} initial={defaults(relationshipId)} minimum={1} defaultName="" defaultPurpose=""
        hint={`${company.name}’s owner gets an invitation and chooses their own people.`}
        label="Send invitation" busyLabel="Sending…"
        send={({ name, purpose, memberIds }) => api('/relationships', post({
          partnerId: company.id, memberIds: [me, ...memberIds], groups: [{ name, purpose }],
        }))}
        onCreated={async ({ id }) => {
          await reload();
          setChosen(`group-${id}`);
        }} onCancel={back} />
    );
  } else if (group.status === 'active') {
    content = <RosterDetails kind="relationships" roster={group} />;
  } else if (group.outgoing) {
    content = <SentInvitation key={group.id} group={group} onDone={back} />;
  } else {
    const taken = book.links.filter((link) => link.relationship_id === group.relationship_id).map((link) => link.local_project_id);
    content = (
      <ReceivedInvitation key={group.id} group={group} people={people} defaults={defaults(group.relationship_id)}
        projects={book.projects.filter(({ id }) => !taken.includes(id))}
        onAccepted={({ conversationId }) => onOpen({ id: conversationId })} onDone={back} />
    );
  }

  return (
    <>
      <TickBar name={row.name} onUntick={back}>
        {group?.in_chat && (
          <button type="button" className={styles.primaryBtn}
            onClick={() => onOpen({ id: group.conversation_id })}>Open chat</button>
        )}
      </TickBar>
      {failed}
      {content}
    </>
  );
}
