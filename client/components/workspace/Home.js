'use client';

import Link from 'next/link';
import { useContext, useEffect, useState } from 'react';
import { DemoMemberContext, useApi } from '@/lib/api';
import NewUserHome from './NewUserHome';

function RegularHome() {
  return (
    <div className="workspace-page" data-guide="home">
      <header className="workspace-page-header">
        <h1>Office OS Messages</h1>
        <p>Open a project discussion or pick up a conversation.</p>
      </header>
      <div className="workspace-grid" data-guide="cards">
        <section className="workspace-card">
          <h2>Projects</h2>
          <p>Open your projects and their chats.</p>
          <Link className="workspace-action" href="/projects">Browse projects</Link>
        </section>
        <section className="workspace-card">
          <h2>Messages</h2>
          <p>Find coworkers and continue your direct and group chats.</p>
          <Link className="workspace-action" href="/messages">Open messages</Link>
        </section>
      </div>
    </div>
  );
}

// Someone is new until they have sent their first message.
export default function Home() {
  const api = useApi();
  const memberId = useContext(DemoMemberContext);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!memberId) return;
    const controller = new AbortController();
    api('/me', { signal: controller.signal })
      .then((me) => { if (!controller.signal.aborted) setResult({ me }); })
      .catch(() => { if (!controller.signal.aborted) setResult({}); });
    return () => controller.abort();
  }, [api, memberId]);

  if (!result) return <div className="workspace-page"><p role="status">Loading home…</p></div>;
  // If the profile cannot load, the regular page still offers working links.
  return result.me && !result.me.has_sent_message ? <NewUserHome me={result.me} /> : <RegularHome />;
}
