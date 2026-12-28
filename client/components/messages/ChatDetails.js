'use client';

import Link from 'next/link';
import { useCallback, useContext, useEffect, useState } from 'react';
import { DemoMemberContext, InboxContext, OwnerContext, useApi } from '@/lib/api';
import { avatarColor, initials } from '@/lib/format';
import { sectionOf } from '@/lib/sections';
import { IconBack, IconShield } from './icons';
import { MembersPanel, ROSTERS, useRosters } from './RosterMembers';
import styles from './messages.module.css';

const FIRST_MEMBERS = 4;
const FIRST_PER_COMPANY = 3;

const FILTERS = [
  { key: 'all', label: 'All messages' },
  { key: 'issue', label: 'Issues', dot: 'var(--issue-text)' },
  { key: 'error', label: 'Errors', dot: 'var(--error-text)' },
  { key: 'suggestion', label: 'Suggestions', dot: 'var(--suggest-text)' },
  { key: 'resolved', label: 'Resolved', dot: 'var(--resolved-text)' },
];

// How a filter reads in a sentence, and what to say when it finds nothing.
// Where they can be resolved, Issues and Errors are the ones still open.
export function describeFilter(show, canResolve) {
  if (show === 'all') return { none: 'No messages yet.' };
  if (show === 'resolved') return { name: 'resolved issues and errors', none: 'Nothing is marked as resolved.' };
  const label = FILTERS.find(({ key }) => key === show).label.toLowerCase();
  if (canResolve && show !== 'suggestion') return { name: `open ${label}`, none: `No open ${label}.` };
  return { name: label, none: `No ${label} yet.` };
}

// Reloads on every new or changed message, to keep the counts right, and whenever the group changes.
export function useDetails({ id, last_message_id }) {
  const api = useApi();
  const { messagingEvents } = useContext(InboxContext);
  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    api(`/conversations/${id}`, { signal: controller.signal })
      .then((next) => { if (!controller.signal.aborted) { setDetails(next); setError(''); } })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [api, id, last_message_id, version]);

  useEffect(() => {
    const onEvent = ({ detail }) => { if (!detail?.conversationId || detail.conversationId === id) reload(); };
    const events = ['ready', 'group.changed', 'message.changed'];
    for (const event of events) messagingEvents.addEventListener(event, onEvent);
    return () => { for (const event of events) messagingEvents.removeEventListener(event, onEvent); };
  }, [id, messagingEvents, reload]);

  return { details, error, reload };
}

function About({ conversation, section, details }) {
  const owner = useContext(OwnerContext);
  const { purpose, partner, project_id } = details ?? {};
  let text = 'Only people in this chat can see it.';
  if (section === 'projects') text = 'Team discussion for this project. Only project members can see it.';
  else if (conversation.type === 'direct') text = 'One-to-one chat. Only the two of you can see it.';
  else if (partner) text = `Group shared with ${partner}. ${text}`;

  return (
    <section className={styles.infoSection}>
      <h3 className={styles.infoLabel}>About</h3>
      <p className={styles.infoTitle}>{conversation.name}</p>
      {purpose && <p className={styles.infoText}>{purpose}</p>}
      <p className={styles.infoText}>{text}</p>
      {project_id && <Link className={styles.infoLink} href={`/projects/${project_id}`}>Open project</Link>}
      {owner && partner && <Link className={styles.infoLink} href="/relationships">Manage relationship</Link>}
    </section>
  );
}

function Member({ member, section }) {
  const me = useContext(DemoMemberContext);
  const { id, name, position, is_owner, is_leader, is_admin } = member;
  const role = [
    position,
    is_leader && ROSTERS[section]?.lead,
    is_owner && 'Owner',
  ].filter(Boolean).join(' · ') || 'Member';
  return (
    <li className={styles.memberRow}>
      <span className={`${styles.avatar} ${styles.round}`} style={{ background: avatarColor(id) }} aria-hidden="true">
        {initials(name)}
      </span>
      <span className={styles.memberText}>
        <span className={styles.memberName}>{id === me ? 'You' : name}</span>
        {is_admin && !is_leader && !is_owner && <span className={styles.adminBadge}><IconShield size={11} />Admin</span>}
        <small>{role}</small>
      </span>
    </li>
  );
}

// The first few people, with a button for the rest. In a shared group they are from one `company`.
// While members are managed, `panel` takes the place of the list. `manage` is the button for that.
function People({ company, people, section, panel, manage }) {
  const [all, setAll] = useState(false);
  const first = company ? FIRST_PER_COMPANY : FIRST_MEMBERS;
  const label = all ? 'Show fewer' : `Show all ${people.length}`;

  return (
    <div className={company && styles.company}>
      {panel || (
        <>
          {company && <h4 className={styles.companyName}>{company}<span>{people.length}</span></h4>}
          <ul className={styles.memberList}>
            {(all ? people : people.slice(0, first)).map((member) => (
              <Member key={member.id} member={member} section={section} />
            ))}
          </ul>
        </>
      )}
      <div className={styles.infoActions}>
        {!panel && people.length > first && (
          <button type="button" className={styles.infoLink} aria-expanded={all}
            aria-label={company && `${label} from ${company}`} onClick={() => setAll(!all)}>
            {label}
          </button>
        )}
        {manage}
      </div>
    </div>
  );
}

// The people of each company in a shared group, the reader's own company first.
function byCompany(members, me) {
  const own = members.find(({ id }) => id === me)?.company;
  const names = [...new Set(members.map(({ company }) => company))]
    .sort((a, b) => (b === own) - (a === own) || a.localeCompare(b));
  return names.map((company) => ({ company, people: members.filter((member) => member.company === company) }));
}

function Members({ conversation, section, members, reload }) {
  const me = useContext(DemoMemberContext);
  const { rosters, error, replaceRoster } = useRosters(section);
  const roster = rosters?.find((item) => item.conversation_id === conversation.id);
  const [managing, setManaging] = useState(false);
  const editing = managing && roster?.can_manage;
  const [own, ...others] = section === 'relationships' ? byCompany(members, me) : [{ people: members }];

  return (
    <section className={styles.infoSection}>
      <h3 className={styles.infoLabel}>Members · {members.length}</h3>
      <People {...own} section={section}
        panel={editing && (
          <MembersPanel kind={section} roster={roster} onChange={(next) => { replaceRoster(next); reload(); }} />
        )}
        manage={roster?.can_manage && (
          <button type="button" className={styles.infoLink} aria-expanded={editing} onClick={() => setManaging(!editing)}>
            {editing ? 'Done' : 'Manage members'}
          </button>
        )} />
      {error && !roster && <p className={styles.errorText} role="alert">{error}</p>}
      {others.map((group) => <People key={group.company} {...group} section={section} />)}
    </section>
  );
}

// Beside the chat: what it is, which messages to show and who is in it.
// `details`, `error` and `reload` come from useDetails.
export default function ChatDetails({ conversation, details, error, reload, show, onShow, onClose }) {
  const section = sectionOf(conversation);
  // Resolved joins the list once there is something to show.
  const filters = FILTERS.filter(({ key }) => key !== 'resolved' || show === key || details?.counts.resolved > 0);

  return (
    <aside className={styles.details} id="chat-details" aria-label={`About ${conversation.name}`}>
      <button type="button" className={`${styles.ghostBtn} ${styles.backToChat}`} onClick={onClose}>
        <IconBack size={14} />Back to chat
      </button>
      <About conversation={conversation} section={section} details={details} />
      <section className={styles.infoSection}>
        <h3 className={styles.infoLabel}>Show</h3>
        {filters.map(({ key, label, dot }) => (
          <button type="button" key={key} className={styles.showRow} aria-pressed={show === key} onClick={() => onShow(key)}>
            {dot && <span className={styles.dot} style={{ background: dot }} />}
            {label}
            {details && <span className={styles.count}>{details.counts[key]}</span>}
          </button>
        ))}
      </section>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {details && <Members conversation={conversation} section={section} members={details.members} reload={reload} />}
    </aside>
  );
}
