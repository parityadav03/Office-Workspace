'use client';

import Link from 'next/link';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DemoMemberContext, InboxContext, useApi } from '@/lib/api';
import { byCompany } from '@/lib/companies';
import { extensionOf } from '@/lib/files';
import { avatarColor, initials } from '@/lib/format';
import { sectionOf } from '@/lib/sections';
import { FileSign } from './Attachments';
import { IconBack, IconChevronDown, IconPaperclip, IconShield, IconUsers } from './icons';
import RelationshipBadge from './RelationshipBadge';
import { CompanyActions, EditDetails, EndRelationship, InviteCompany, Waiting } from './RelationshipTools';
import { MembersPanel, ROSTERS, useRosters } from './RosterMembers';
import styles from './messages.module.css';

const FIRST_MEMBERS = 4;
const FIRST_PER_COMPANY = 3;
const HINTS = 3; // Faces or file signs on a button
const ROOM = 300; // What a button spreads shows at least this much of itself.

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
            <p className={styles.infoTitle}>{conversation.name} {conversation.relationship && <RelationshipBadge />}</p>
            {purpose && <p className={styles.infoText}>{purpose}</p>}
          </>
        )}
      <p className={styles.infoText}>{text}</p>
      {project_id && <Link className={styles.infoLink} href={`/projects/${project_id}`}>Open project</Link>}
    </section>
  );
}

const Face = ({ member: { id, name } }) => (
  <span className={`${styles.avatar} ${styles.round}`} style={{ background: avatarColor(id) }} aria-hidden="true">
    {initials(name)}
  </span>
);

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
      <Face member={member} />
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

// Each of the `groups` has its own list.
function Members({ section, groups, roster, error, onChange }) {
  const [managing, setManaging] = useState(false);
  const editing = managing && roster?.can_manage;

  return (
    <section className={styles.infoSection} aria-label="Members">
      {error && !roster && <p className={styles.errorText} role="alert">{error}</p>}
      {groups.map(({ id, name, people }, i) => {
        const company = roster?.companies?.find((item) => item.id === id);
        return (
          <People key={id ?? 0} name={name} people={people} section={section}
            note={company?.older_hidden && `Can’t read messages from before ${shortDate(company.joined_at)}`}
            panel={i === 0 && editing && <MembersPanel kind={section} roster={roster} onChange={onChange} />}>
            {i === 0 && roster?.can_manage && (
              <button type="button" className={styles.infoLink} aria-expanded={editing} data-guide="manage-members"
                onClick={() => setManaging(!editing)}>
                {editing ? 'Done' : 'Manage members'}
              </button>
            )}
            {company && (
              <CompanyActions relationship={roster} company={company} guide={i === 1 ? 'permissions' : undefined} onChange={onChange} />
            )}
          </People>
        );
      })}
    </section>
  );
}

// Spreads more about the chat below it. `hints` show some of what is inside, `count` how much there is,
// and `note` what waits there.
function PanelButton({ title, icon, count, hints, note, open, ...button }) {
  return (
    <h3>
      <button type="button" className={styles.panelButton} aria-expanded={open} {...button}>
        <span className={styles.panelButtonTop}>
          <span className={styles.panelIcon}>{icon}</span>
          <span>{count}</span>
          <IconChevronDown size={20} />
        </span>
        <strong>{title}</strong>
        <span className={styles.hints} aria-hidden="true">
          {hints}
          {count > hints.length && `+${count - hints.length}`}
          {count === 0 && 'Nothing yet'}
        </span>
        {note && <small>{note}</small>}
      </button>
    </h3>
  );
}

// Beside the chat: what it is, which messages to show and two buttons, for who is in it and, as `children`, what is
// shared in it. `details`, `error` and `reload` come from useDetails, `newest` from useNewest.
export default function ChatDetails({
  conversation, details, error, reload, newest, show, startWithFiles, onShow, onClose, children,
}) {
  const me = useContext(DemoMemberContext);
  const section = sectionOf(conversation);
  const { rosters, error: rosterError, replaceRoster } = useRosters(section);
  const roster = rosters?.find((item) => item.conversation_id === conversation.id);
  const onChange = (next) => { replaceRoster(next); reload(); };
  const [opened, setOpened] = useState(startWithFiles ? 'files' : null);
  const box = useRef(null);
  const toggle = (name) => setOpened(opened === name ? null : name);

  // Begins at the start of what was opened, with enough of it in view. Only the panel moves.
  useLayoutEffect(() => {
    if (!opened) return;
    const { parentElement: panel, offsetTop: start, firstElementChild: buttons } = box.current;
    const lowest = start + buttons.offsetHeight + ROOM - panel.clientHeight;
    panel.scrollTo({ top: Math.min(Math.max(panel.scrollTop, lowest), start) });
  }, [opened]);

  const members = details?.members ?? [];
  const relationship = section === 'relationships' ? roster : null;
  const waiting = relationship?.companies.filter(({ status }) => status !== 'joined') ?? [];
  // In a relationship each company has its own list, the reader's company first.
  const groups = section === 'relationships'
    ? byCompany(members, members.find(({ id }) => id === me)?.company_id) : [{ people: members }];
  const faces = groups.flatMap(({ people }) => people).slice(0, HINTS).map((member) => <Face key={member.id} member={member} />);
  // One sign for each format among the newest.
  const formats = new Map(newest.data?.items.map((item) => [item.kind === 'file' ? extensionOf(item.name) : item.kind, item]));
  const signs = [...formats].slice(0, HINTS).map(([key, { kind, name }]) => <FileSign key={key} kind={kind} name={name} />);
  // Resolved joins the list once there is something to show.
  const filters = FILTERS.filter(({ key }) => key !== 'resolved' || show === key || details?.counts.resolved > 0);

  return (
    <aside className={styles.details} id="chat-details" aria-label={`About ${conversation.name}`}>
      <button type="button" className={`${styles.ghostBtn} ${styles.backToChat}`} onClick={onClose}>
        <IconBack size={14} />Back to chat
      </button>
      <About conversation={conversation} section={section} details={details} roster={roster} onChange={onChange} />
      <section className={styles.infoSection} data-guide="show">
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
      <div ref={box}>
        <div className={styles.panelButtons} data-guide="panel-buttons">
          <PanelButton title="Members" icon={<IconUsers size={16} />} count={details?.members.length} hints={faces}
            note={waiting.length > 0 && `${waiting.length} waiting`} disabled={!details}
            open={opened === 'members'} onClick={() => toggle('members')} />
          <PanelButton title="Files and links" icon={<IconPaperclip size={16} />} count={newest.data?.total} hints={signs}
            open={opened === 'files'} onClick={() => toggle('files')} />
        </div>
        {opened && (
          <div key={opened} className={styles.spread}>
            {opened === 'files' ? children : (
              <>
                {waiting.length > 0 && <Waiting relationship={relationship} companies={waiting} onChange={onChange} />}
                <Members section={section} groups={groups} roster={roster} error={rosterError} onChange={onChange} />
                {relationship?.can_appoint && <InviteCompany relationship={relationship} onChange={onChange} />}
                {relationship?.can_appoint && <EndRelationship relationship={relationship} />}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
