'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useContext, useEffect, useState } from 'react';
import { InboxContext, useApi } from '@/lib/api';
import { avatarColor, initials, shortTime } from '@/lib/format';
import { chatPath } from '@/lib/paths';
import { SECTIONS, sectionOf } from '@/lib/sections';
import { useLiveData } from '@/lib/useLiveData';
import { useMemberSearch } from '@/lib/useMemberSearch';
import { IconSearch } from '../messages/icons';
import RelationshipBadge from '../messages/RelationshipBadge';
import NavIcon from './NavIcon';

// `section` is the one whose chats are listed beside the page. Home has all of them.
const PAGES = [
  { href: '/', title: 'Home', hint: 'Your starting page' },
  { href: '/projects', title: 'Projects', hint: 'Your projects and their details', section: 'projects' },
  { href: '/relationships', title: 'Relationships', hint: 'Work you share with other companies', section: 'relationships',
    ownerOnly: true },
];

const INVITATION_EVENTS = ['ready', 'invitation.changed'];

// The page at an address, or nothing in Messages.
const pageAt = (pathname) => (
  pathname === '/messages' ? undefined : PAGES.findLast(({ href }) => pathname.startsWith(href))
);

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

  let place = pageAt(pathname) ?? { title: 'Messages', hint: chatId ? '' : 'Choose a chat on the left' };
  if (creating) place = { title: 'New group' };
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

export function NavLink({ href, onGo, ...props }) {
  const { go } = useContext(InboxContext);
  return <Link href={href} onNavigate={(event) => { event.preventDefault(); onGo?.(); go(href); }} {...props} />;
}

function Avatar({ id, name, person }) {
  return (
    <span className="nav-avatar" data-person={person} style={{ background: avatarColor(id) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

const amount = (count, what) => count > 0 && `${count} ${what}${count === 1 ? '' : 's'}`;

// How much is unread in these chats, and an @ when some of it mentions this person or replies to them.
// `waiting` are requests of other companies, which count too.
function Unread({ chats, waiting = 0 }) {
  const alert = 'Someone mentioned you or replied to you';
  const unread = chats.reduce((sum, chat) => sum + (chat.unread_count ?? 0), 0);
  const what = [amount(unread, 'unread message'), amount(waiting, 'waiting request')].filter(Boolean).join(', ');
  return (
    <>
      {chats.some((chat) => chat.first_alert_id) && (
        <span className="nav-badge nav-alert" title={alert} aria-label={alert}>@</span>
      )}
      {what && <span className="nav-badge" title={what} aria-label={what}>{unread + waiting}</span>}
    </>
  );
}

// Invitations and suggestions that wait for this owner's answer.
function useWaiting(owner) {
  const { data } = useLiveData(owner ? '/relationships/waiting' : null, INVITATION_EVENTS);
  return data?.count;
}

// Everything that is new, for the logo, because the bar with a number for each section can be hidden.
export function TotalUnread({ owner }) {
  const { conversations } = useContext(InboxContext);
  return <Unread chats={conversations} waiting={useWaiting(owner)} />;
}

// Which section's chats are listed, or null for all of them. The options on the bar choose it, and so does a page that
// belongs to one. A chat that is opened in any other way is never missing in the list.
function useSection(chatId, chat) {
  const pathname = usePathname();
  const place = `${pathname}?${chatId ?? ''}`;
  const [section, setSection] = useState(pageAt(pathname)?.section ?? null);
  const [shownAt, setShownAt] = useState(place);
  const [besideId, setBesideId] = useState(null); // The chat that was open when an option was clicked. It stays open.

  if (shownAt !== place) {
    setShownAt(place);
    setBesideId(null);
    if (!chatId) setSection(pageAt(pathname)?.section ?? null);
  } else if (section && chat && chatId !== besideId && sectionOf(chat) !== section) setSection(null);

  function choose(next) {
    setSection(next);
    setBesideId(chatId);
  }
  return [section, choose];
}

// An option on the bar: a link if it also opens a page. `children` is what waits there.
function Option({ label, icon, href, current, onChoose, children }) {
  const props = { className: 'rail-item', 'aria-current': current || undefined };
  const content = (
    <>
      <span className="rail-icon"><NavIcon name={icon} /></span>{label}
      <span className="rail-unread">{children}</span>
    </>
  );
  return href
    ? <NavLink href={href} onGo={onChoose} {...props}>{content}</NavLink>
    : <button type="button" onClick={onChoose} {...props}>{content}</button>;
}

// The bar at the very left: New group, Home with all chats, and an option for each section of them.
function Rail({ owner, section, onChoose, onNewGroup }) {
  const { conversations, creating } = useContext(InboxContext);
  const [tabbed, setTabbed] = useState(false); // Someone is in the bar with the Tab key, so it opens as for the mouse.
  const [clicked, setClicked] = useState(false); // It closes right after a click, although the mouse is still there.
  const waiting = useWaiting(owner);
  const pageOf = (key) => PAGES.find((page) => page.section === key && (owner || !page.ownerOnly));

  function onFocus({ target }) {
    setTabbed(target.matches(':focus-visible'));
    setClicked(false);
  }

  return (
    <nav className="workspace-rail" aria-label="Workspace" data-open={tabbed} data-clicked={clicked}
      onFocus={onFocus} onBlur={() => setTabbed(false)}
      onClick={() => setClicked(true)} onMouseEnter={() => setClicked(false)}>
      <div className="rail-card">
        <button type="button" className="rail-item rail-new" aria-current={creating ? 'page' : undefined}
          data-guide="new-group" onClick={onNewGroup}>
          <span className="rail-icon"><NavIcon name="plus" /></span>New group
        </button>
        <Option label="Home" icon="home" href="/" current={!creating && !section} onChoose={() => onChoose(null)} />
        <div data-guide="sections">
          {SECTIONS.map(({ key, label, icon }) => (
            <Option key={key} label={label} icon={icon} href={pageOf(key)?.href} current={!creating && section === key}
              onChoose={() => onChoose(key)}>
              <Unread chats={conversations.filter((chat) => sectionOf(chat) === key)}
                waiting={key === 'relationships' ? waiting : 0} />
            </Option>
          ))}
        </div>
      </div>
    </nav>
  );
}

// The two lines beside a picture. `end` follows the name and `children` the second line.
function Lines({ name, end, line, children }) {
  return (
    <span className="nav-lines">
      <span className="nav-line"><span className="nav-name">{name}</span>{end}</span>
      <span className="nav-line"><span className="nav-last">{line}</span>{children}</span>
    </span>
  );
}

// Who wrote last, and what. In a one-to-one chat, the name above already tells who the other one is.
function lastMessage({ type, preview, preview_name, preview_mine }) {
  if (!preview) return 'No messages yet';
  const author = preview_mine ? 'You' : type !== 'direct' && preview_name;
  return author ? `${author}: ${preview}` : preview;
}

function ChatLink({ chat, current }) {
  const lastAt = chat.last_message_at;
  return (
    <NavLink href={chatPath(chat.id)} prefetch={false} className="nav-chat" data-unread={chat.unread_count > 0}
      aria-current={current ? 'page' : undefined}>
      <Avatar id={chat.other_member_id ?? chat.id} name={chat.name} person={chat.type === 'direct'} />
      <Lines name={chat.name} line={lastMessage(chat)} end={(
        <>
          {chat.relationship && <RelationshipBadge short />}
          {lastAt && <time className="nav-time" dateTime={lastAt}>{shortTime(lastAt)}</time>}
        </>
      )}>
        <Unread chats={[chat]} />
      </Lines>
    </NavLink>
  );
}

// The bar and, beside it, the search and one list of chats, newest first.
export function Sidebar({ open, owner, onNewGroup }) {
  const api = useApi();
  const {
    conversations, loading, error, addConversation, query, setQuery, searchRef, creating, setCreating, setInProjects, go,
  } = useContext(InboxContext);
  const pathname = usePathname();
  const address = `${pathname}?${useSearchParams()}`;
  const chatId = useOpenChatId();
  const [section, choose] = useSection(chatId, conversations.find(({ id }) => id === chatId));
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');

  useEffect(() => { setCreating(false); }, [address, setCreating]);
  // Opening a chat keeps the projects beside it. Any other page ends that, and so does another option on the bar.
  useEffect(() => {
    if (!chatId) setInProjects(pageAt(pathname)?.section === 'projects');
  }, [chatId, pathname, setInProjects]);

  function chooseSection(next) {
    choose(next);
    setQuery('');
    setCreating(false);
    if (next !== 'projects') setInProjects(false);
  }

  // A search looks through all chats, whichever option is chosen.
  const q = query.trim().toLowerCase();
  const chats = conversations.filter((chat) => (
    q ? chat.name.toLowerCase().includes(q) : !section || sectionOf(chat) === section
  ));
  const search = useMemberSearch(query);
  const listed = new Set(chats.map((chat) => chat.other_member_id));
  const people = search.results.filter(({ id }) => !listed.has(id));
  const where = section ? ` in ${SECTIONS.find(({ key }) => key === section).label}` : '';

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
    <div id="workspace-nav" className="workspace-side" data-open={open}>
      <Rail owner={owner} section={section} onNewGroup={onNewGroup} onChoose={chooseSection} />
      <nav className="workspace-nav" aria-label="Chats">
        <form className="workspace-search" role="search" data-guide="search" onSubmit={(event) => event.preventDefault()}>
          <IconSearch size={15} />
          <input ref={searchRef} type="search" value={query} placeholder="Search chats and people"
            aria-label="Search chats and coworkers" onChange={(event) => setQuery(event.target.value)} />
        </form>

        {error && <p className="nav-note" role="alert">{error}</p>}
        {openError && <p className="nav-note" role="alert">{openError}</p>}
        <div className="nav-list" data-guide="chats">
          {chats.map((chat) => <ChatLink key={chat.id} chat={chat} current={!creating && chat.id === chatId} />)}
          {!q && !chats.length && <p className="nav-note">{loading ? 'Loading…' : `No chats${where} yet`}</p>}
          {people.length > 0 && <p className="nav-note">Start a chat</p>}
          {people.map(({ id, name, position, email }) => (
            <button type="button" key={id} className="nav-chat" disabled={opening} onClick={() => openDirect({ id })}>
              <Avatar id={id} name={name} person />
              <Lines name={name} line={position || email} />
            </button>
          ))}
        </div>
        {q && search.loading && <p className="nav-note" role="status">Searching coworkers…</p>}
        {q && search.error && <p className="nav-note" role="alert">{search.error}</p>}
        {q && !search.loading && !search.error && !chats.length && !people.length && (
          <p className="nav-note" role="status">No matches.</p>
        )}
      </nav>
    </div>
  );
}
