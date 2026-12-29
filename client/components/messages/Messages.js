'use client';

import { useSearchParams } from 'next/navigation';
import { useContext, useEffectEvent, useLayoutEffect, useState } from 'react';
import { InboxContext } from '@/lib/api';
import ChatWindow from './ChatWindow';
import { NO_SEARCH } from './SharedFiles';
import styles from './messages.module.css';

// The open chat. The chats themselves are listed in the left panel.
export default function Messages() {
  const activeId = useSearchParams().get('conversation');
  const { conversations, loading, error, lookUp, go, findCoworker } = useContext(InboxContext);
  const active = conversations.find(({ id }) => id === activeId);
  // A search for files in one chat ends there. One in all chats goes on when a result opens another chat.
  const [search, setSearch] = useState(NO_SEARCH);
  const [searchedIn, setSearchedIn] = useState(activeId);
  if (searchedIn !== activeId) {
    setSearchedIn(activeId);
    if (!search.everywhere) setSearch(NO_SEARCH);
  }

  // A link can be newer than the inbox, so look once more before calling the chat unavailable.
  const lookUpUnknown = useEffectEvent(() => { if (activeId && !active && !loading) lookUp(); });
  useLayoutEffect(() => { lookUpUnknown(); }, [activeId]);

  if (active) return <ChatWindow key={active.id} conversation={active} search={search} onSearch={setSearch} />;

  return (
    <div className={styles.shell}>
      <section className={`${styles.main} ${styles.empty}`} data-guide={activeId ? undefined : 'home'}>
        {activeId && loading ? <p role="status">Loading chat…</p> : (
          <>
            <svg width="68" height="68" viewBox="0 0 68 68" fill="none" aria-hidden="true">
              <circle cx="34" cy="34" r="34" fill="var(--selected)" />
              <path d="M30 38v4a4 4 0 0 0 4 4h11l6 5V32a4 4 0 0 0-4-4h-4" fill="var(--surface)" stroke="#079edc" strokeWidth="2" strokeLinejoin="round" />
              <path d="M17 25a5 5 0 0 1 5-5h17a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5H25l-8 6Z" fill="#0aa7eb" />
              <path d="M24 28h13m-13 5h8" stroke="white" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            <h2>{activeId ? 'This conversation is unavailable' : 'Select a conversation'}</h2>
            {error && <p className={styles.errorText} role="alert">{error}</p>}
            {activeId ? <button className={styles.ghostBtn} onClick={() => go('/messages')}>Back to messages</button> : <>
              <p>Choose a chat on the left or find a coworker.</p>
              <button className={styles.ghostBtn} onClick={findCoworker}>Find a coworker</button>
            </>}
          </>
        )}
      </section>
    </div>
  );
}
