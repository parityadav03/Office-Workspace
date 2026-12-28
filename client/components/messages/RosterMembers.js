'use client';

import { useContext, useState } from 'react';
import { DemoMemberContext, post, useApi } from '@/lib/api';
import { useLiveData } from '@/lib/useLiveData';
import { IconShield } from './icons';
import styles from './messages.module.css';

// Teams and projects have one chat each, and two companies can share several groups.
// A roster here is any of these: a chat together with the people who can be in it.
export const ROSTERS = {
  teams: {
    path: '/teams', noun: 'team', lead: 'Team lead', none: 'You’re not in a team yet.',
    purpose: (name) => `Discussion for the ${name} team.`,
  },
  projects: {
    path: '/projects', noun: 'project', lead: 'Project leader', none: 'You’re not on a project yet.',
    purpose: (name) => `Discussion for ${name}.`,
  },
  relationships: { path: '/shared-groups' },
};
const ROSTER_EVENTS = ['ready', 'group.created', 'group.changed', 'invitation.changed'];

const joined = (roster) => roster.members.filter((member) => member.in_chat).length;
export const inChat = (roster) => joined(roster) + (roster.partners?.length ?? 0);

// What can be done with a team or project, and whether anything can.
export function describeRoster(roster, noun) {
  if (roster.in_chat) return { text: `${inChat(roster)} in chat · View details`, enabled: true };
  if (roster.has_chat) return { text: 'You’re not in this chat' };
  if (!roster.is_member) return { text: `No chat yet · A ${noun} member can create it` };
  if (roster.members.length < 3) return { text: 'Needs at least three members' };
  return { text: 'No chat yet · Create', enabled: true };
}

// The caller's rosters of one kind with their chats, kept current. Any other kind loads nothing.
export function useRosters(kind) {
  const { data, error, update, reload } = useLiveData(ROSTERS[kind] ? `${ROSTERS[kind].path}/chats` : null, ROSTER_EVENTS);
  const replaceRoster = (next) => update((list) => list.map((item) => (item.id === next.id ? next : item)));
  return { rosters: data, error, replaceRoster, reload };
}

const people = (count) => `${count} ${count === 1 ? 'person' : 'people'}`;

function heading(roster, noun, canManage) {
  const { members, partners, company } = roster;
  if (!partners) return `${joined(roster)} of ${members.length} ${noun} members in chat`;
  return canManage
    ? `${joined(roster)} of ${people(members.length)} from ${company} in chat`
    : `${people(joined(roster))} from ${company}`;
}

function Person({ member, lead, absent, children }) {
  const me = useContext(DemoMemberContext);
  const { id, name, position, is_admin, is_leader, is_owner, in_chat } = member;
  const role = [is_owner && 'Owner', is_leader && lead].filter(Boolean).join(' · ') || position || 'Member';
  return (
    <li>
      <span>
        {name}{id === me && ' (you)'}
        {is_admin && !is_leader && !is_owner && <span className={styles.adminBadge}><IconShield size={11} />Admin</span>}
        <small>{in_chat ? role : `${role} · ${absent}`}</small>
      </span>
      {children}
    </li>
  );
}

// Who is in the chat, read-only without `onChange`. In a shared group each side changes only its own people,
// and can add anyone from the company, so there is a search and only managers see who isn't in it.
// The partner's people are left out while managing, because the panel beside the chat lists them itself.
export function MembersPanel({ kind, roster, onChange }) {
  const api = useApi();
  const me = useContext(DemoMemberContext);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { path, noun, lead } = ROSTERS[kind];
  const { partners, partner } = roster;
  const canManage = Boolean(onChange) && roster.can_manage;
  const canAppoint = Boolean(onChange) && roster.can_appoint;
  const text = query.trim().toLowerCase();
  const listed = roster.members.filter((member) => (
    (!partners || canManage || member.in_chat) &&
    [member.name, member.position].some((value) => value?.toLowerCase().includes(text))
  ));

  async function save(action, body) {
    setBusy(true);
    setError('');
    try {
      onChange(await api(`${path}/${roster.id}/${action}`, post(body)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className={styles.membersPanel} id="roster-members" aria-label={`Members of ${roster.name}`}>
      <h3>{heading(roster, noun, canManage)}</h3>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {partners && canManage && (
        <input type="search" className={styles.textInput} aria-label="Search your people" placeholder="Search your people"
          value={query} onChange={(event) => setQuery(event.target.value)} />
      )}
      <ul>
        {listed.map((member) => {
          const { id, name, is_admin, is_leader, is_owner, in_chat } = member;
          const others = id !== me && !is_leader && !is_owner;
          return (
            <Person key={id} member={member} lead={lead} absent={partners ? 'Not in chat' : 'Excluded'}>
              {canAppoint && in_chat && others && (
                <button type="button" className={styles.ghostBtn} disabled={busy}
                  aria-label={is_admin ? `Remove ${name} as admin` : `Make ${name} an admin`}
                  onClick={() => save('admins', { memberId: id, is_admin: !is_admin })}>
                  {is_admin ? 'Remove admin' : 'Make admin'}
                </button>
              )}
              {canManage && in_chat && others && (
                <button type="button" className={styles.ghostBtn} disabled={busy || inChat(roster) <= 2}
                  aria-label={`Remove ${name} from chat`}
                  onClick={() => save('members', { memberId: id, in_chat: false })}>Remove</button>
              )}
              {canManage && !in_chat && (
                <button type="button" className={styles.ghostBtn} disabled={busy}
                  aria-label={`Add ${name} to chat`}
                  onClick={() => save('members', { memberId: id, in_chat: true })}>Add</button>
              )}
            </Person>
          );
        })}
      </ul>
      {!listed.length && <p className={styles.formHint}>No one matches “{query.trim()}”.</p>}
      {partners && !onChange && (
        <>
          <h3 className={styles.partnerTitle}>{people(partners.length)} from {partner}</h3>
          <ul>{partners.map((member) => <Person key={member.id} member={member} />)}</ul>
        </>
      )}
    </aside>
  );
}
