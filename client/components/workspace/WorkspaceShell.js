'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { DemoMemberContext, InboxContext, OwnerContext, request } from '@/lib/api';
import NewGroupPage from '../messages/NewGroupPage';
import { useInbox } from '../messages/useInbox';
import Guide from './Guide';
import NavIcon from './NavIcon';
import { WithProjects } from './Projects';
import { NavLink, PageTitle, Sidebar, TotalUnread } from './Sidebar';
import ThemeToggle from './ThemeToggle';

// Roles are labels only: an owner, the lead of a team, or a position. The server decides what each may do.
const DEMO_MEMBERS = [
  { id: '1', name: 'C1E1', role: 'Owner' },
  { id: '2', name: 'C1E2', role: 'Engineering lead' },
  { id: '3', name: 'C1E3', role: 'Developer' },
  { id: '4', name: 'C1E4', role: 'Developer' },
  { id: '5', name: 'C1E5', role: 'Design lead' },
  { id: '23', name: 'C1E7', role: 'Developer' },
  { id: '24', name: 'C1E8', role: 'Designer' },
  { id: '25', name: 'C1E9', role: 'Designer' },
  { id: '6', name: 'C2E1', role: 'Owner' },
  { id: '7', name: 'C2E2', role: 'Product lead' },
  { id: '9', name: 'C2E3', role: 'Designer' },
  { id: '10', name: 'C2E4', role: 'Platform lead' },
  { id: '11', name: 'C2E5', role: 'Developer' },
  { id: '12', name: 'C2E6', role: 'Designer' },
  { id: '13', name: 'C2E7', role: 'Developer' },
  { id: '14', name: 'C2E8', role: 'Developer' },
  { id: '15', name: 'C3E1', role: 'Owner' },
  { id: '16', name: 'C3E2', role: 'Analytics lead' },
  { id: '17', name: 'C3E3', role: 'Designer' },
  { id: '18', name: 'C3E4', role: 'Developer' },
  { id: '19', name: 'C3E5', role: 'Mobile lead' },
  { id: '20', name: 'C3E6', role: 'Designer' },
  { id: '21', name: 'C3E7', role: 'Developer' },
  { id: '22', name: 'C3E8', role: 'Developer' },
  { id: '26', name: 'C4E1', role: 'Owner' },
  { id: '27', name: 'C4E2', role: 'Video lead' },
  { id: '28', name: 'C4E3', role: 'Developer' },
  { id: '29', name: 'C4E4', role: 'Video Editor' },
  { id: '30', name: 'C4E5', role: 'Developer' },
];

const DEMO_KEY = 'office-chat-v2-demo-member';

// A file that is dropped beside a chat would make the browser leave the app and show it. A chat takes its own drops.
function ignoreDrop(event) {
  if (event.defaultPrevented || !event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'none';
}

export default function WorkspaceShell({ children }) {
  const [memberId, setMemberId] = useState(null);

  useEffect(() => {
    const saved = sessionStorage.getItem(DEMO_KEY);
    setMemberId(DEMO_MEMBERS.some((member) => member.id === saved) ? saved : '3');
  }, []);

  const [profile, setProfile] = useState(null);
  const me = profile?.id === memberId ? profile : null; // Not the person chosen before.
  const owner = Boolean(me?.is_owner);
  useEffect(() => {
    if (!memberId) return;
    const controller = new AbortController();
    request(memberId, '/me', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setProfile(data); })
      .catch(() => { if (!controller.signal.aborted) setProfile(null); });
    return () => controller.abort();
  }, [memberId]);

  const inbox = useInbox(memberId);
  const [drawer, setDrawer] = useState(false);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false); // True, or what New group starts with: "section", "id", "project".
  const [inProjects, setInProjects] = useState(false); // The projects stay beside the chats that are opened from there.
  const searchRef = useRef(null);
  const router = useRouter();
  const current = DEMO_MEMBERS.find(member => member.id === memberId);

  // The New group page closes once the address changes, or here when it stays the same.
  function go(href) {
    setQuery('');
    setDrawer(false);
    const { pathname, search } = window.location;
    if (href === pathname + search) setCreating(false);
    // Within Messages only the query string changes, so no server round trip is needed.
    else if (pathname === '/messages' && href.startsWith('/messages')) window.history.pushState(null, '', href);
    else router.push(href);
  }

  function openNewGroup() {
    setQuery('');
    setDrawer(false);
    setCreating(true);
  }

  function findCoworker() {
    flushSync(() => setDrawer(true)); // On narrow screens the search box sits in the closed menu.
    searchRef.current?.focus();
  }

  function selectMember(event) {
    const id = event.target.value;
    sessionStorage.setItem(DEMO_KEY, id);
    setMemberId(id);
    setQuery('');
    setCreating(false);
    setDrawer(false);
  }

  return (
    <DemoMemberContext.Provider value={memberId}>
    <InboxContext.Provider value={{
      ...inbox, query, setQuery, creating, setCreating, inProjects, setInProjects, searchRef, go, findCoworker,
    }}>
    <div className="workspace" onDragOver={ignoreDrop} onDrop={ignoreDrop} onKeyDown={event => {
      if (event.key === 'Escape') setDrawer(false);
    }}>
      <div className="workspace-brand">
        <NavLink href="/messages">
          <span className="os-mark">OS<TotalUnread owner={owner} /></span>
          <span className="brand-label">Office OS<strong>Messages</strong></span>
          <NavIcon name="next" />
        </NavLink>
      </div>
      <header className="workspace-header">
        <button type="button" className="menu-toggle" aria-label="Toggle navigation"
          aria-controls="workspace-nav" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
          <NavIcon name={drawer ? 'close' : 'menu'} />
        </button>
        <Suspense><PageTitle /></Suspense>
        <div className="workspace-tools">
          <ThemeToggle />
          <Guide key={memberId} memberId={memberId} isNew={me?.has_sent_message === false} />
          <label className="workspace-demo">
            <span>Demo user</span>
            <select aria-label="Demo user" disabled={!memberId} value={memberId ?? '3'} onChange={selectMember}>
              {DEMO_MEMBERS.map(member => (
                <option key={member.id} value={member.id}>{member.name} · {member.role}</option>
              ))}
            </select>
            <span className="demo-avatar" aria-hidden="true">{current?.name.slice(2) || 'OS'}</span>
          </label>
        </div>
      </header>
      {drawer && <button className="menu-scrim" aria-label="Close menu" onClick={() => setDrawer(false)} />}
      <Suspense fallback={<div className="workspace-side" />}>
        <Sidebar key={memberId} open={drawer} owner={owner} onNewGroup={openNewGroup} />
      </Suspense>
      <main className="workspace-main" key={memberId}>
        <OwnerContext.Provider value={owner}>
          <WithProjects>
            {creating && memberId
              ? <NewGroupPage start={creating} owner={owner} onClose={() => setCreating(false)}
                onCreated={group => go(`/messages?conversation=${encodeURIComponent(group.id)}`)} />
              : children}
          </WithProjects>
        </OwnerContext.Provider>
      </main>
    </div>
    </InboxContext.Provider>
    </DemoMemberContext.Provider>
  );
}
