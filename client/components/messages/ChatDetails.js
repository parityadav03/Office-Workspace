'use client';

import Link from 'next/link';
import { useCallback, useContext, useEffect, useState } from 'react';
import { DemoMemberContext, InboxContext, useApi } from '@/lib/api';
import { byCompany } from '@/lib/companies';
import { avatarColor, initials } from '@/lib/format';
import { sectionOf } from '@/lib/sections';
import { IconBack, IconShield } from './icons';
import RelationshipTools, { CompanyActions, EditDetails, EndRelationship } from './RelationshipTools';
import { MembersPanel, ROSTERS, useRosters } from './RosterMembers';
import styles from './messages.module.css';

const FIRST_MEMBERS = 4;
const FIRST_PER_COMPANY = 3;

const shortDate = (date) => new Date(date).toLocaleDateString([], { day: 'numeric', month: 'short' });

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

function sharedBy({ companies, started_by }) {
  const joined = companies.filter(({ status }) => status === 'joined').length;
  return `${joined > 1 ? `Shared by ${joined} companies` : 'No other company has joined yet'} · Started by ${started_by}`;
}

// Only the owner who started a relationship can change its name and purpose here.
function About({ conversation, section, details, roster, onChange }) {
  const [editing, setEditing] = useState(false);
  const { purpose, project_id } = details ?? {};
  let text = 'Only people in this chat can see it.';
  if (section === 'projects') text = 'Team discussion for this project. Only project members can see it.';
  else if (section === 'relationships') text = roster && sharedBy(roster);
  else if (conversation.type === 'direct') text = 'One-to-one chat. Only the two of you can see it.';

  return (
    <section className={styles.infoSection}>
      <h3 className={styles.infoLabel}>
        About
        {roster?.can_run && !editing && (
          <button type="button" className={styles.infoLink} aria-label="Edit name and purpose" onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </h3>
      {editing && roster?.can_run
        ? <EditDetails relationship={roster} onChange={onChange} onDone={() => setEditing(false)} />
        : (
          <>
            <p className={styles.infoTitle}>{conversation.name}</p>
            {purpose && <p className={styles.infoText}>{purpose}</p>}
          </>
        )}
      <p className={styles.infoText}>{text}</p>
      {project_id && <Link className={styles.infoLink} href={`/projects/${project_id}`}>Open project</Link>}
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

// The first few people, with a button for the rest. In a relationship they are from the company with this `name`.
// While members are managed, `panel` takes the place of the list. `children` are more buttons.
function People({ name, people, section, panel, note, children }) {
  const [all, setAll] = useState(false);
  const first = name ? FIRST_PER_COMPANY : FIRST_MEMBERS;
  const label = all ? 'Show fewer' : `Show all ${people.length}`;

  return (
    <div className={name && styles.company}>
      {panel || (
        <>
          {name && <h4 className={styles.companyName}>{name}<span>{people.length}</span></h4>}
          <ul className={styles.memberList}>
            {(all ? people : people.slice(0, first)).map((member) => (
              <Member key={member.id} member={member} section={section} />
            ))}
          </ul>
        </>
      )}
      {note && <p className={styles.companyNote}>{note}</p>}
      <div className={styles.infoActions}>
        {!panel && people.length > first && (
          <button type="button" className={styles.infoLink} aria-expanded={all}
            aria-label={name && `${label} from ${name}`} onClick={() => setAll(!all)}>
            {label}
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

// In a relationship each company has its own list, the reader's company first.
function Members({ section, members, roster, error, onChange }) {
  const me = useContext(DemoMemberContext);
  const [managing, setManaging] = useState(false);
  const editing = managing && roster?.can_manage;
  const groups = section === 'relationships'
    ? byCompany(members, members.find(({ id }) => id === me).company_id) : [{ people: members }];

  return (
    <section className={styles.infoSection}>
      <h3 className={styles.infoLabel}>Members · {members.length}</h3>
      {error && !roster && <p className={styles.errorText} role="alert">{error}</p>}
      {groups.map(({ id, name, people }, i) => {
        const company = roster?.companies?.find((item) => item.id === id);
        return (
          <People key={id ?? 0} name={name} people={people} section={section}
            note={company?.older_hidden && `Can’t read messages from before ${shortDate(company.joined_at)}`}
            panel={i === 0 && editing && <MembersPanel kind={section} roster={roster} onChange={onChange} />}>
            {i === 0 && roster?.can_manage && (
              <button type="button" className={styles.infoLink} aria-expanded={editing} onClick={() => setManaging(!editing)}>
                {editing ? 'Done' : 'Manage members'}
              </button>
            )}
            {company && <CompanyActions relationship={roster} company={company} onChange={onChange} />}
          </People>
        );
      })}
    </section>
  );
}

// Beside the chat: what it is, which messages to show, who is in it and, as `children`, what is shared in it.
// `details`, `error` and `reload` come from useDetails.
export default function ChatDetails({ conversation, details, error, reload, show, onShow, onClose, children }) {
  const section = sectionOf(conversation);
  const { rosters, error: rosterError, replaceRoster } = useRosters(section);
  const roster = rosters?.find((item) => item.conversation_id === conversation.id);
  const onChange = (next) => { replaceRoster(next); reload(); };
  // Resolved joins the list once there is something to show.
  const filters = FILTERS.filter(({ key }) => key !== 'resolved' || show === key || details?.counts.resolved > 0);

  return (
    <aside className={styles.details} id="chat-details" aria-label={`About ${conversation.name}`}>
      <button type="button" className={`${styles.ghostBtn} ${styles.backToChat}`} onClick={onClose}>
        <IconBack size={14} />Back to chat
      </button>
      <About conversation={conversation} section={section} details={details} roster={roster} onChange={onChange} />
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
      {details && (
        <Members section={section} members={details.members} roster={roster} error={rosterError} onChange={onChange} />
      )}
      {section === 'relationships' && roster && <RelationshipTools relationship={roster} onChange={onChange} />}
      {(details || error) && children}
      {roster?.can_appoint && section === 'relationships' && <EndRelationship relationship={roster} />}
    </aside>
  );
}
