'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useContext, useEffect, useState } from 'react';
import { InboxContext, useApi } from '@/lib/api';
import { avatarColor, initials } from '@/lib/format';
import { chatPath } from '@/lib/paths';
import { SECTIONS, sectionOf } from '@/lib/sections';
import { useLiveData } from '@/lib/useLiveData';
import { useMemberSearch } from '@/lib/useMemberSearch';
import { IconChevronDown, IconSearch } from '../messages/icons';
import RelationshipBadge from '../messages/RelationshipBadge';
import NavIcon from './NavIcon';

const PAGES = [
  { href: '/', title: 'Home', link: 'Home', icon: 'home', hint: 'Your starting page' },
  { href: '/projects', title: 'Projects', link: 'Browse projects', icon: 'folder', hint: 'Your projects and their details' },
  { href: '/relationships', title: 'Relationships', link: 'Manage relationships', icon: 'link',
    hint: 'Work you share with other companies', ownerOnly: true },
];

const INVITATION_EVENTS = ['ready', 'invitation.changed'];

function useOpenChatId() {
  const pathname = usePathname();
  const id = useSearchParams().get('conversation');
  return pathname === '/messages' ? id : null;
}

// The current page or, in Messages, the section the open chat belongs to.
export function PageTitle() {
  const pathname = usePathname();
  const chatId = useOpenChatId();
  const { conversations, creating } = useContext(InboxContext);
  const chat = conversations.find(({ id }) => id === chatId);

  let place = { title: 'Messages', hint: chatId ? '' : 'Choose a chat on the left' };
  if (creating) place = { title: 'New group' };
  else if (pathname !== '/messages') place = PAGES.findLast(({ href }) => pathname.startsWith(href));
  else if (chat) {
    const { label, hint } = SECTIONS.find(({ key }) => key === sectionOf(chat));
    place = { title: label, hint };
  }
  return (
    <div className="workspace-heading">
      <strong className="workspace-title">{place.title}</strong>
      {place.hint && <span className="workspace-hint">{place.hint}</span>}
    </div>
  );
}

export function NavLink({ href, ...props }) {
  const { go } = useContext(InboxContext);
  return <Link href={href} onNavigate={(event) => { event.preventDefault(); go(href); }} {...props} />;
}

function Avatar({ id, name, person }) {
  return (
    <span className="nav-avatar" data-person={person} style={{ background: avatarColor(id) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function Badge({ count, what }) {
  if (!count) return null;
  return <span className="nav-badge" aria-label={`${count} ${what}${count === 1 ? '' : 's'}`}>{count}</span>;
}

// What is unread in these chats, and an @ when some of it mentions this person or replies to them.
function Unread({ chats }) {
  const alert = 'Someone mentioned you or replied to you';
  return (
    <>
      {chats.some((chat) => chat.first_alert_id) && (
        <span className="nav-badge nav-alert" title={alert} aria-label={alert}>@</span>
      )}
      <Badge count={chats.reduce((sum, chat) => sum + (chat.unread_count ?? 0), 0)} what="unread message" />
    </>
  );
}

function ChatLink({ chat, current }) {
  return (
    <NavLink href={chatPath(chat.id)} prefetch={false} className="nav-chat" data-unread={chat.unread_count > 0}
      aria-current={current ? 'page' : undefined}>
      <Avatar id={chat.other_member_id ?? chat.id} name={chat.name} person={chat.type === 'direct'} />
      <span className="nav-name">{chat.name}</span>
      {chat.relationship && <RelationshipBadge short />}
      <Unread chats={[chat]} />
    </NavLink>
  );
}

// `children` are extra search results. A search opens every section that has a match.
function Section({ label, icon, chats, openId, searching, empty, children }) {
  const [choice, setChoice] = useState(null); // Open while it has chats, until someone decides otherwise.
  if (searching && !chats.length && !children) return null;
  const open = searching || (choice ?? chats.length > 0);
  return (
    <section className="nav-section">
      <button type="button" className="nav-heading" aria-expanded={open}
        data-current={!open && chats.some(({ id }) => id === openId)} onClick={() => setChoice(!open)}>
        <span className="nav-icon"><NavIcon name={icon} /></span>
        <span className="nav-name">{label}</span>
        {!open && <Unread chats={chats} />}
        <span className="nav-count" aria-label={`${chats.length} ${chats.length === 1 ? 'chat' : 'chats'}`}>{chats.length}</span>
        <IconChevronDown size={16} />
      </button>
      {open && chats.map((chat) => <ChatLink key={chat.id} chat={chat} current={chat.id === openId} />)}
      {open && !searching && !chats.length && <p className="nav-note">{empty}</p>}
      {children}
    </section>
  );
}

export function Sidebar({ open, owner, onNewGroup }) {
  const api = useApi();
  const {
    conversations, loading, error, addConversation, query, setQuery, searchRef, creating, setCreating, go,
  } = useContext(InboxContext);
  const pathname = usePathname();
  const address = `${pathname}?${useSearchParams()}`;
  const chatId = useOpenChatId();
  // Invitations and suggestions that wait for this owner's answer.
  const { data: waiting } = useLiveData(owner ? '/relationships/waiting' : null, INVITATION_EVENTS);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');

  useEffect(() => { setCreating(false); }, [address, setCreating]);

  const q = query.trim().toLowerCase();
  const chats = conversations.filter(({ name }) => name.toLowerCase().includes(q));
  const search = useMemberSearch(query);
  const listed = new Set(chats.map((chat) => chat.other_member_id));
  const people = search.results.filter(({ id }) => !listed.has(id));

  async function openDirect(member) {
    if (opening) return;
    setOpening(true);
    setOpenError('');
    try {
      const chat = conversations.find((item) => item.other_member_id === member.id) ??
        await api('/conversations/direct', { method: 'POST', body: JSON.stringify({ memberId: member.id }) });
      addConversation(chat);
      go(chatPath(chat.id));
    } catch (err) {
      setOpenError(err.message);
    } finally {
      setOpening(false);
    }
  }

  return (
    <nav id="workspace-nav" className="workspace-nav" aria-label="Workspace" data-open={open}>
      <button className="workspace-new" type="button" aria-current={creating ? 'page' : undefined} data-guide="new-group"
        onClick={onNewGroup}>
        <NavIcon name="plus" />New group
      </button>
      <form className="workspace-search" role="search" data-guide="search" onSubmit={(event) => event.preventDefault()}>
        <IconSearch size={15} />
        <input ref={searchRef} type="search" value={query} placeholder="Search chats and people"
          aria-label="Search chats and coworkers" onChange={(event) => setQuery(event.target.value)} />
      </form>

      <div className="nav-pages">
        {PAGES.filter((page) => !page.ownerOnly || owner).map(({ href, link, icon }) => (
          <NavLink key={href} href={href} data-guide={href} aria-current={
            !creating && (pathname === href || pathname.startsWith(`${href}/`)) ? 'page' : undefined
          }>
            <NavIcon name={icon} />{link}
            {href === '/relationships' && <Badge count={waiting?.count} what="waiting request" />}
          </NavLink>
        ))}
      </div>

      {error && <p className="nav-note" role="alert">{error}</p>}
      {openError && <p className="nav-note" role="alert">{openError}</p>}
      <div data-guide="chats">
        {SECTIONS.map(({ key, label, icon }) => (
          <Section key={key} label={label} icon={icon} chats={chats.filter((chat) => sectionOf(chat) === key)}
            openId={creating ? null : chatId} searching={Boolean(q)} empty={loading ? 'Loading…' : 'No chats yet'}>
            {key === 'coworkers' && people.length > 0 && (
              <>
                <p className="nav-note">Start a chat</p>
                {people.map(({ id, name, position, email }) => (
                  <button type="button" key={id} className="nav-chat" disabled={opening} onClick={() => openDirect({ id })}>
                    <Avatar id={id} name={name} person />
                    <span className="nav-name">{name} <small>{position || email}</small></span>
                  </button>
                ))}
              </>
            )}
          </Section>
        ))}
      </div>
      {q && search.loading && <p className="nav-note" role="status">Searching coworkers…</p>}
      {q && search.error && <p className="nav-note" role="alert">{search.error}</p>}
      {q && !search.loading && !search.error && !chats.length && !people.length && (
        <p className="nav-note" role="status">No matches.</p>
      )}
    </nav>
  );
}
