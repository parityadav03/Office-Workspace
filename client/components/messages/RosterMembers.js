'use client';

import { useContext, useState } from 'react';
import { DemoMemberContext } from '@/lib/api';
import { useLiveData } from '@/lib/useLiveData';
import { useSave } from '@/lib/useSave';
import { IconShield } from './icons';
import styles from './messages.module.css';

// Teams, projects and relationships have one chat each.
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
  relationships: { path: '/relationships' },
};
const ROSTER_EVENTS = ['ready', 'group.created', 'group.changed', 'invitation.changed'];

// How many of these people are in the chat. In a relationship they are only the reader's own.
export const inChat = ({ members }) => members.filter((member) => member.in_chat).length;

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

// Who is in the chat, read-only without `onChange`. In a relationship each company changes only its own people,
// and can add anyone from the company, so there is a search and no smallest number.
export function MembersPanel({ kind, roster, onChange }) {
  const me = useContext(DemoMemberContext);
  const [query, setQuery] = useState('');
  const { save, busy, error } = useSave();
  const { path, noun, lead } = ROSTERS[kind];
  const { members } = roster;
  const shared = kind === 'relationships';
  const canManage = Boolean(onChange) && roster.can_manage;
  const canAppoint = Boolean(onChange) && roster.can_appoint;
  const text = query.trim().toLowerCase();
  const listed = members.filter(({ name, position }) => [name, position].some((value) => value?.toLowerCase().includes(text)));
  const change = (action, body) => save(`${path}/${roster.id}/${action}`, body, onChange);

  return (
    <aside className={styles.membersPanel} id="roster-members" aria-label={`Members of ${roster.name}`}>
      <h3>{inChat(roster)} of {members.length} {shared ? `people from ${members[0].company}` : `${noun} members`} in chat</h3>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {shared && (
        <input type="search" className={styles.textInput} aria-label="Search your people" placeholder="Search your people"
          value={query} onChange={(event) => setQuery(event.target.value)} />
      )}
      <ul>
        {listed.map((member) => {
          const { id, name, is_admin, is_leader, is_owner, in_chat } = member;
          const others = id !== me && !is_leader && !is_owner;
          return (
            <Person key={id} member={member} lead={lead} absent={shared ? 'Not in chat' : 'Excluded'}>
              {canAppoint && in_chat && others && (
                <button type="button" className={styles.ghostBtn} disabled={busy}
                  aria-label={is_admin ? `Remove ${name} as admin` : `Make ${name} an admin`}
                  onClick={() => change('admins', { memberId: id, is_admin: !is_admin })}>
                  {is_admin ? 'Remove admin' : 'Make admin'}
                </button>
              )}
              {canManage && in_chat && others && (
                <button type="button" className={styles.ghostBtn} disabled={busy || (!shared && inChat(roster) <= 2)}
                  aria-label={`Remove ${name} from chat`}
                  onClick={() => change('members', { memberId: id, in_chat: false })}>Remove</button>
              )}
              {canManage && !in_chat && (
                <button type="button" className={styles.ghostBtn} disabled={busy}
                  aria-label={`Add ${name} to chat`}
                  onClick={() => change('members', { memberId: id, in_chat: true })}>Add</button>
              )}
            </Person>
          );
        })}
      </ul>
      {!listed.length && <p className={styles.formHint}>No one matches “{query.trim()}”.</p>}
    </aside>
  );
}
