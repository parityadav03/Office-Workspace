'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useContext, useEffect, useState } from 'react';
import { InboxContext, useApi } from '@/lib/api';
import { avatarColor, initials } from '@/lib/format';
import { useMemberSearch } from '@/lib/useMemberSearch';
import { IconChevronDown, IconSearch } from '../messages/icons';
import RelationshipBadge from '../messages/RelationshipBadge';
import NavIcon from './NavIcon';
import styles from './home.module.css';

const PAGE_SIZE = 10; // The API returns at most ten coworkers.

// Pass a null path to skip the request.
function useData(path) {
  const api = useApi();
  const [result, setResult] = useState({ loading: Boolean(path) });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ data }); })
      .catch((err) => { if (!controller.signal.aborted) setResult({ error: err.message }); });
    return () => controller.abort();
  }, [api, path]);

  return result;
}

function useOpenChat() {
  const api = useApi();
  const router = useRouter();
  const [openingId, setOpeningId] = useState(null);
  const [error, setError] = useState('');

  async function open(member) {
    if (openingId) return;
    setOpeningId(member.id);
    setError('');
    try {
      const chat = await api('/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ memberId: member.id }),
      });
      router.push(`/messages?conversation=${encodeURIComponent(chat.id)}`);
    } catch (err) {
      setError(err.message);
      setOpeningId(null);
    }
  }

  return { open, openingId, error };
}

const count = (n, one, many) => (n ? `${n} ${n === 1 ? one : many}` : 'None yet');

// The content stays mounted while closed, so a search is still there on reopening.
function Box({ id, icon, title, summary, loading, error, children }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`workspace-card ${styles.box}`} data-open={open}>
      <h2>
        <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={`home-${id}`}
          onClick={() => setOpen(!open)}>
          <span className={styles.icon}><NavIcon name={icon} /></span>
          <span className={styles.heading}>
            {title}
            <small>{loading ? 'Loading…' : error ? 'Couldn’t load' : summary}</small>
          </span>
          <IconChevronDown size={18} />
        </button>
      </h2>
      <div id={`home-${id}`} className={styles.panel} hidden={!open}>
        {loading && <p role="status">Loading…</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {!loading && !error && children}
      </div>
    </section>
  );
}

function PersonRow({ member, chat }) {
  const details = [member.position || member.email, member.is_leader && 'Team lead', member.is_owner && 'Owner'];
  return (
    <li>
      <span className={styles.avatar} style={{ background: avatarColor(member.id) }} aria-hidden="true">
        {initials(member.name)}
      </span>
      <span className={styles.person}>
        <strong>{member.name}</strong>
        <span>{details.filter(Boolean).join(' · ')}</span>
      </span>
      <button type="button" className={styles.action} disabled={Boolean(chat.openingId)}
        aria-label={`Message ${member.name}`} onClick={() => chat.open(member)}>
        {chat.openingId === member.id ? 'Opening…' : 'Message'}
      </button>
    </li>
  );
}

function ChatRow({ chat }) {
  return (
    <li>
      <span className={styles.name}>{chat.name} {chat.relationship && <RelationshipBadge />}</span>
      <Link className={styles.action} href={`/messages?conversation=${chat.id}`}
        aria-label={`Open chat ${chat.name}`}>Open chat</Link>
    </li>
  );
}

function Coworkers({ chat }) {
  const { data = [], loading, error } = useData('/members');
  const [query, setQuery] = useState('');
  const search = useMemberSearch(query);
  const q = query.trim();
  const people = q ? search.results : data;
  const total = data.length === PAGE_SIZE ? `${PAGE_SIZE} or more people` : count(data.length, 'person', 'people');

  return (
    <Box id="coworkers" icon="person" title="Coworkers" summary={total} loading={loading} error={error}>
      {!data.length ? <p>You’re the only one here so far. Coworkers will appear here when they join.</p> : (
        <>
          <div className={styles.search}>
            <IconSearch size={15} />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name or email" aria-label="Search coworkers by name or email" />
          </div>
          {q && search.loading && <p role="status">Searching…</p>}
          {q && search.error && <p className={styles.error} role="alert">{search.error}</p>}
          {q && !search.loading && !search.error && !people.length && <p role="status">No coworkers match “{q}”.</p>}
          <ul className={styles.rows}>
            {people.map((member) => <PersonRow key={member.id} member={member} chat={chat} />)}
          </ul>
          {people.length === PAGE_SIZE && <p>Showing the first {PAGE_SIZE}. Search to find someone else.</p>}
        </>
      )}
    </Box>
  );
}

function Teams({ chat }) {
  const { data = [], loading, error } = useData('/teams');
  return (
    <Box id="teams" icon="groups" title="Teams" summary={count(data.length, 'team', 'teams')}
      loading={loading} error={error}>
      {!data.length && <p>You’re not in a team yet. Teams you’re added to will appear here.</p>}
      {data.map((team) => (
        <div className={styles.team} key={team.id}>
          <h3>{team.name}</h3>
          {team.members.length ? (
            <ul className={styles.rows}>
              {team.members.map((member) => <PersonRow key={member.id} member={member} chat={chat} />)}
            </ul>
          ) : <p>You’re the only one in this team so far.</p>}
        </div>
      ))}
    </Box>
  );
}

function Projects() {
  const { data = [], loading, error } = useData('/projects');
  return (
    <Box id="projects" icon="folder" title="Projects" summary={count(data.length, 'project', 'projects')}
      loading={loading} error={error}>
      {!data.length && <p>No projects yet. Projects you’re added to will appear here.</p>}
      <ul className={styles.rows}>
        {data.map(({ id, name, chats }) => {
          const main = chats.find((item) => item.type === 'project_team') ?? chats[0];
          return (
            <li key={id}>
              <Link className={styles.name} href={`/projects/${id}`}>{name}</Link>
              {main && (
                <Link className={styles.action} href={`/messages?conversation=${main.id}`}
                  aria-label={`Open chat for ${name}`}>Open chat</Link>
              )}
            </li>
          );
        })}
      </ul>
    </Box>
  );
}

function Groups({ conversations }) {
  const { setCreating } = useContext(InboxContext);
  const groups = (conversations.data ?? []).filter((item) => item.type === 'group' && !item.relationship);

  return (
    <Box id="groups" icon="direct" title="Groups" summary={count(groups.length, 'group', 'groups')}
      loading={conversations.loading} error={conversations.error}>
      {!groups.length && <p>No groups yet. Create one to talk with several coworkers at once.</p>}
      <ul className={styles.rows}>{groups.map((item) => <ChatRow key={item.id} chat={item} />)}</ul>
      <button type="button" className={`${styles.action} ${styles.footer}`} onClick={() => setCreating(true)}>Create a group</button>
    </Box>
  );
}

// The ones this person is in and, for an owner, invitations to answer.
function Relationships({ owner }) {
  const { setCreating } = useContext(InboxContext);
  const { data = [], loading, error } = useData('/relationships/chats');
  const open = (id) => setCreating({ section: 'relationship', id });

  return (
    <Box id="relationships" icon="link" title="Relationships" summary={count(data.length, 'relationship', 'relationships')}
      loading={loading} error={error}>
      {!data.length && (
        <p>
          {owner ? 'None yet. Start one to work with other companies in one chat.'
            : 'None yet. When your company adds you to work it shares with others, it will appear here.'}
        </p>
      )}
      <ul className={styles.rows}>
        {data.map(({ id, name, status, conversation_id }) => (status === 'joined' ? (
          <ChatRow key={id} chat={{ id: conversation_id, name, relationship: true }} />
        ) : (
          <li key={id}>
            <span className={styles.name}>{name} <RelationshipBadge /></span>
            <button type="button" className={styles.action} aria-label={`Answer invitation to ${name}`}
              onClick={() => open(id)}>Answer invitation</button>
          </li>
        )))}
      </ul>
      {owner && (
        <button type="button" className={`${styles.action} ${styles.footer}`} onClick={() => open('new')}>
          New relationship
        </button>
      )}
    </Box>
  );
}

export default function NewUserHome({ me }) {
  const chat = useOpenChat();
  const conversations = useData('/conversations');
  return (
    <div className="workspace-page" data-guide="home">
      <header className="workspace-page-header">
        <h1>Welcome to {me.company}, {me.name}</h1>
        <p>Open a box to see who and what you can reach.</p>
        {chat.error && <p className={styles.error} role="alert">{chat.error}</p>}
      </header>
      {/* Separate columns, so opening a box only moves the ones below it. */}
      <div className={styles.columns} data-guide="boxes">
        <div>
          <Coworkers chat={chat} />
          <Projects />
          <Groups conversations={conversations} />
        </div>
        <div>
          <Teams chat={chat} />
          <Relationships owner={me.is_owner} />
        </div>
      </div>
    </div>
  );
}
