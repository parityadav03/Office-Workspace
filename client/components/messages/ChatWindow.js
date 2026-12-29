'use client';
import { useSearchParams } from 'next/navigation';
import { Fragment, useContext, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { InboxContext, post, RETRY_DELAY_MS, useApi } from '@/lib/api';
import { avatarColor, initials } from '@/lib/format';
import { chatPath } from '@/lib/paths';
import { useAttachments } from '@/lib/useAttachments';
import NavIcon from '../workspace/NavIcon';
import ChatDetails, { describeFilter, useDetails } from './ChatDetails';
import Composer from './Composer';
import FileView from './FileView';
import Message from './Message';
import RelationshipBadge from './RelationshipBadge';
import SharedFiles, { useNewest } from './SharedFiles';
import styles from './messages.module.css';

const PAGE = 30;
const LARGEST_PAGE = 100;
const EMPTY = { messages: [], hasMore: false };
const GAP = 12; // Left above a message that is scrolled to.

function mergeMessages(existing, incoming) {
  const byId = new Map(existing.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}

// Resolved issues and errors have a filter of their own, so the other filters leave them out.
function covers(show, { kind, resolved_at }) {
  if (show === 'all') return true;
  if (show === 'resolved') return Boolean(resolved_at);
  return kind === show && !resolved_at;
}

// Puts a new or changed message in its place, or takes it out when the filter doesn't cover it.
// One that is older than the loaded part waits for "Load earlier messages".
function place(history, message, { show, oldestId }) {
  const rest = history.messages.filter(({ id }) => id !== message.id);
  const inRange = !oldestId || BigInt(message.id) >= BigInt(oldestId);
  return { ...history, messages: inRange && covers(show, message) ? mergeMessages(rest, [message]) : rest };
}

// The newest messages, or the ones just before `before`. When `until` gives the ID of an older message,
// it goes on until that one is included.
async function loadBack(fetchPage, before, until) {
  const messages = [];
  let size = PAGE;
  let hasMore;
  let goal;
  do {
    const rows = await fetchPage(`limit=${size + 1}${before ? `&before=${before}` : ''}`);
    hasMore = rows.length > size; // One extra row tells whether there are older ones.
    messages.unshift(...rows.slice(-size));
    before = messages[0]?.id;
    size = LARGEST_PAGE - 1;
    goal = until();
  } while (hasMore && goal && BigInt(goal) < BigInt(before));
  return { messages, hasMore };
}

const isAtEnd = (list) => list.scrollHeight - list.clientHeight - list.scrollTop < 48;

// In a narrow window the details take the place of the chat. messages.module.css has the same width.
const isNarrow = () => window.matchMedia('(max-width: 1220px)').matches;

const SUBTITLE = {
  project_team: 'Project chat',
  group: 'Group chat',
  direct: 'Direct message',
};

// Two dates are on the same day when their date strings match
const dayKey = (value) => new Date(value).toDateString();

function dayLabel(value) {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (dayKey(value) === dayKey(new Date())) return 'Today';
  if (dayKey(value) === dayKey(yesterday)) return 'Yesterday';
  return new Date(value).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

// The address can name a message to go to, or a file that came with it and is open in place of the chat.
function useAddress() {
  const params = useSearchParams();
  const messageId = params.get('message');
  const fileId = params.get('file');
  if (!/^\d+$/.test(messageId)) return {};
  return /^(\d+|all)$/.test(fileId) ? { file: { messageId, fileId } } : { goal: messageId };
}

// `search` is what the person looks for among the shared files. The page keeps it.
export default function ChatWindow({ conversation, search, onSearch }) {
  const api = useApi();
  const { messagingEvents, go } = useContext(InboxContext);
  const { goal, file } = useAddress();
  const fileOpen = Boolean(file);
  const [fromSearch] = useState(search.everywhere && Boolean(goal || file)); // Something found in another chat opened this one.
  const attachments = useAttachments(conversation.id);
  const [dropping, setDropping] = useState(false);
  const { details, error: detailsError, reload } = useDetails(conversation);
  const newest = useNewest(conversation.id);
  const [{ messages, hasMore }, setHistory] = useState(EMPTY);
  const [replyTo, setReplyTo] = useState(null);
  const [sentId, setSentId] = useState(null); // Sending a message goes to the end, wherever the reader was.
  const [show, setShow] = useState('all');
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  // Closed at first in every chat, except that a search goes on beside what it found.
  const [showDetails, setShowDetails] = useState(() => fromSearch && !isNarrow());
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const readMarker = useRef(null);
  const followLatest = useRef(true);
  const lastScroll = useRef(0);
  const passedAlert = useRef(null); // An alert this person has answered, so it no longer holds the list.
  const quoted = useRef(null); // The original of a quote to go to, once it is loaded.
  const openedFrom = useRef(null); // What was clicked to open a file. It gets the keyboard back.
  const loadScope = useRef(null); // What is loaded for the current filter. Aborted when the filter changes.
  const { id, type, older_hidden: olderHidden } = conversation;
  const shared = conversation.relationship;
  const canResolve = type === 'project_team' || shared;
  const liveMessageEvent = `${type}.message`;
  const firstId = messages[0]?.id;
  const lastId = messages[messages.length - 1]?.id;
  const filterQuery = show === 'all' ? '' : `&kind=${show}`;
  // The first unread message that mentions this person or replies to them.
  const alertId = show === 'all' ? conversation.first_alert_id : null;

  // A message the first page has to reach, even when it is older.
  const mustReach = useEffectEvent(() => quoted.current ?? alertId);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const fetchPage = (query) => api(`/conversations/${id}/messages?${query}${filterQuery}`, { signal });
    // oldestId is empty once everything from the first message on is loaded.
    // The log keeps what arrives live, so a reply that was already on its way can't undo it.
    const scope = { show, signal, fetchPage, log: [], loaded: false, oldestId: null };
    loadScope.current = scope;
    let timer;
    let refreshing = false;
    let again = false;

    // The newest page at first. After a reconnect, everything from the oldest loaded message on,
    // because any of it may have changed.
    async function refresh() {
      if (refreshing) {
        again = true;
        return;
      }
      clearTimeout(timer);
      refreshing = true;
      again = false;
      const seen = scope.log.length;
      let failed = false;
      try {
        let update;
        if (scope.loaded) {
          const start = BigInt(scope.oldestId ?? 1);
          const rows = [];
          let page;
          do {
            page = await fetchPage(`limit=${LARGEST_PAGE}&after=${rows.at(-1)?.id ?? start - 1n}`);
            rows.push(...page);
          } while (page.length === LARGEST_PAGE);
          update = (previous) => ({
            ...previous, messages: [...previous.messages.filter((message) => BigInt(message.id) < start), ...rows],
          });
        } else {
          const newest = await loadBack(fetchPage, null, () => mustReach());
          scope.loaded = true;
          scope.oldestId = newest.hasMore ? newest.messages[0].id : null;
          update = () => newest;
          if (!signal.aborted) setLoadingOlder(false); // Starting over can interrupt it.
        }
        if (signal.aborted) return;
        const late = scope.log.slice(seen);
        setHistory((previous) => late.reduce((history, message) => place(history, message, scope), update(previous)));
        setRefreshError('');
      } catch (err) {
        if (!signal.aborted) {
          setRefreshError(err.message);
          failed = true;
        }
      } finally {
        refreshing = false;
        if (!signal.aborted) {
          setLoading(false);
          if (failed || again) timer = setTimeout(refresh, failed ? RETRY_DELAY_MS : 0);
        }
      }
    }

    function receive({ detail: { conversationId, message } }) {
      if (conversationId !== id) return;
      scope.log.push(message);
      if (scope.loaded) setHistory((previous) => place(previous, message, scope));
    }

    const listeners = [[liveMessageEvent, receive], ['message.changed', receive], ['ready', refresh]];
    for (const [event, handler] of listeners) messagingEvents.addEventListener(event, handler);
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
      for (const [event, handler] of listeners) messagingEvents.removeEventListener(event, handler);
    };
  }, [id, api, liveMessageEvent, messagingEvents, show, filterQuery, olderHidden]);

  const findMessage = (messageId) => listRef.current.querySelector(`[data-id="${messageId}"]`);

  // Moves only the list. scrollIntoView could move the page around it as well.
  function scrollToMessage(message, gap = GAP) {
    const list = listRef.current;
    list.scrollTop += message.getBoundingClientRect().top - list.getBoundingClientRect().top - gap;
  }

  // Keeps the newest message in view, but stops at an unread one for this person that would leave the top.
  // Otherwise it could be marked as read without ever having been on screen.
  const keepUp = useEffectEvent(() => {
    const list = listRef.current;
    if (!followLatest.current) return;
    list.scrollTop = list.scrollHeight;
    const alert = alertId && alertId !== passedAlert.current && findMessage(alertId);
    if (alert && alert.getBoundingClientRect().top < list.getBoundingClientRect().top) {
      scrollToMessage(alert);
      followLatest.current = isAtEnd(list);
    }
  });

  // Before paint, so quick arrivals aren't mistaken for the reader scrolling up.
  useLayoutEffect(() => { keepUp(); }, [firstId, lastId, alertId, sentId]);

  // The list gets shorter when the composer grows, for example to show who can be mentioned.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => keepUp());
    observer.observe(listRef.current);
    return () => observer.disconnect();
  }, []);

  // Only scrolling up stops following. The list can also be away from its end because it just got shorter.
  function onScroll({ currentTarget: list }) {
    const up = list.scrollTop < lastScroll.current;
    lastScroll.current = list.scrollTop;
    if (up || isAtEnd(list)) followLatest.current = isAtEnd(list);
  }

  function goToQuoted() {
    const original = quoted.current && findMessage(quoted.current);
    if (!original) return;
    const list = listRef.current;
    quoted.current = null;
    scrollToMessage(original, Math.max(GAP, (list.clientHeight - original.offsetHeight) / 2));
    followLatest.current = isAtEnd(list);
    original.focus({ preventScroll: true });
    original.animate({ backgroundColor: ['var(--selected)', 'transparent'] }, 1800);
  }
  useLayoutEffect(goToQuoted, [messages]);

  // A filter hides messages and a file covers them, so only the full list can mark them as read.
  const hasUnread = conversation.unread_count > 0 && show === 'all' && !fileOpen;
  const latest = conversation.last_message_id;
  useEffect(() => {
    const marker = readMarker.current;
    if (!marker || !hasUnread || loading || lastId !== latest) return;
    let visible = false;
    let pending = false;
    let disposed = false;
    let retry;

    async function markRead() {
      if (disposed || pending || !visible || document.visibilityState !== 'visible') return;
      pending = true;
      try {
        const detail = await api(`/conversations/${id}/read`, {
          method: 'POST',
          body: JSON.stringify({ messageId: lastId }),
        });
        // The HTTP response also covers tabs temporarily disconnected from the socket.
        messagingEvents.dispatchEvent(new CustomEvent('conversation.read', { detail }));
      } catch {
        pending = false;
        if (!disposed) retry = setTimeout(markRead, RETRY_DELAY_MS);
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      markRead();
    });
    observer.observe(marker);
    document.addEventListener('visibilitychange', markRead);
    return () => {
      disposed = true;
      clearTimeout(retry);
      observer.disconnect();
      document.removeEventListener('visibilitychange', markRead);
    };
  }, [api, id, hasUnread, lastId, latest, loading, messagingEvents]);

  // Shows the chat again after a click in the details that took its place.
  const makeWay = () => { if (isNarrow()) setShowDetails(false); };

  function filterBy(next) {
    makeWay();
    if (next === show) return;
    setShow(next);
    setHistory(EMPTY);
    setLoading(true);
    setLoadingOlder(false);
    setHistoryError('');
    setRefreshError('');
    followLatest.current = true;
    quoted.current = null;
  }

  async function loadOlder() {
    if (loadingOlder || !hasMore) return;
    const scope = loadScope.current;
    const seen = scope.log.length;
    setLoadingOlder(true);
    setHistoryError('');
    try {
      const older = await loadBack(scope.fetchPage, scope.oldestId, () => quoted.current);
      if (scope.signal.aborted) return;
      const late = scope.log.slice(seen);
      scope.oldestId = older.hasMore ? older.messages[0].id : null;
      followLatest.current = false; // The reader wants to see the older ones now.
      setHistory((previous) => late.reduce((history, message) => place(history, message, scope), {
        messages: [...older.messages, ...previous.messages], hasMore: older.hasMore,
      }));
    } catch (err) {
      if (!scope.signal.aborted) {
        setHistoryError(err.message);
        if (quoted.current) listRef.current.scrollTop = 0; // Where the error is shown.
        quoted.current = null;
      }
    } finally {
      if (!scope.signal.aborted) setLoadingOlder(false);
    }
  }

  // The original can be hidden by a filter, or be older than what is loaded.
  function openQuote(messageId) {
    const loaded = messages.some((message) => message.id === messageId);
    if (!loaded) filterBy('all');
    quoted.current = messageId;
    if (loaded) goToQuoted();
    else if (show === 'all') loadOlder();
  }

  const goTo = useEffectEvent((messageId) => {
    window.history.replaceState(null, '', chatPath(id)); // Coming back to this address later shouldn't scroll again.
    openQuote(messageId);
  });
  useEffect(() => { if (goal) goTo(goal); }, [goal]);

  useEffect(() => {
    if (!fileOpen) return;
    return () => (openedFrom.current?.isConnected ? openedFrom : inputRef).current?.focus({ preventScroll: true });
  }, [fileOpen]);

  function openFile(chatId, messageId, fileId) {
    openedFrom.current = document.activeElement;
    makeWay();
    go(chatPath(chatId, { message: messageId, file: fileId }));
  }

  function showInChat(chatId, messageId) {
    if (chatId !== id || file) return go(chatPath(chatId, { message: messageId }));
    flushSync(makeWay); // The list has to be on screen to scroll it.
    openQuote(messageId);
  }

  const canDrop = ({ dataTransfer }) => !fileOpen && dataTransfer.types.includes('Files');

  function onDragOver(event) {
    if (!canDrop(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDropping(true);
  }

  function onDrop(event) {
    if (!canDrop(event)) return;
    event.preventDefault();
    setDropping(false);
    attachments.drop(event.dataTransfer);
    inputRef.current.focus();
  }

  function startReply(message) {
    setReplyTo(message);
    inputRef.current.focus();
  }

  // An HTTP response shows its result even in a tab that is temporarily disconnected from the socket.
  function announce(event, message) {
    messagingEvents.dispatchEvent(new CustomEvent(event, { detail: { conversationId: id, message } }));
  }

  async function send(draft) {
    const files = await attachments.upload();
    let message;
    try {
      message = await api(`/conversations/${id}/messages`, post({ ...draft, files, replyTo: replyTo?.id }));
    } catch (err) {
      attachments.forget(); // The next try uploads them again, in case the server doesn't have them any more.
      throw err;
    }
    attachments.clear();
    setReplyTo((current) => (current === replyTo ? null : current));
    followLatest.current = true;
    passedAlert.current = alertId;
    setSentId(message.id);
    announce(liveMessageEvent, message);
    // Never hide what was just sent.
    if (!covers(show, message)) filterBy('all');
  }

  async function setResolved(messageId, resolved) {
    const { log } = loadScope.current;
    const seen = log.length;
    const message = await api(`/conversations/${id}/resolved`, post({ messageId, resolved }));
    // The socket usually delivers this first, and may already hold a newer change to the same message.
    if (!log.slice(seen).some((item) => item.id === messageId)) announce('message.changed', message);
  }

  const subtitle = (conversation.team && 'Team chat') || (shared && 'Relationship chat') || SUBTITLE[type] || 'Conversation';
  const filter = describeFilter(show, canResolve);

  return (
    <div className={styles.shell} data-details={showDetails}>
      <section className={styles.main} data-dropping={dropping} onDragOver={onDragOver} onDrop={onDrop}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDropping(false); }}>
        <div className={styles.chat} inert={fileOpen}>
          <header className={styles.chatHeader}>
            <span
              className={`${styles.avatar} ${type === 'direct' ? styles.round : ''}`}
              style={{ background: avatarColor(conversation.other_member_id ?? id) }}
            >
              {initials(conversation.name)}
            </span>
            <div className={styles.headerText}>
              <div className={styles.titleRow}>
                <div className={styles.chatTitle}>{conversation.name}</div>
                {shared && <RelationshipBadge />}
              </div>
              <div className={styles.chatSub}>{subtitle}</div>
            </div>
            <span className={shared ? styles.external : styles.internal}>{shared ? 'External' : 'Internal'}</span>
            <button type="button" className={`${styles.ghostBtn} ${styles.detailsToggle}`} title="Details" aria-label="Details"
              aria-expanded={showDetails} aria-controls="chat-details" data-guide="details"
              onClick={() => setShowDetails(!showDetails)}>
              <NavIcon name="menu" />
            </button>
          </header>

          {show !== 'all' && (
            <p className={styles.filterNote}>
              Showing {filter.name} only
              <button type="button" className={styles.linkBtn} onClick={() => filterBy('all')}>Show all messages</button>
            </p>
          )}

          <div className={styles.messages} ref={listRef} data-guide={messages.length ? 'messages' : undefined}
            onScroll={onScroll}>
            {loading && <p className={styles.emptyText} role="status">Loading messages…</p>}
            {historyError && <p className={styles.errorText} role="alert">{historyError}</p>}
            {refreshError && <p className={styles.errorText} role="alert">{refreshError}</p>}
            {!loading && !historyError && !refreshError && !hasMore && messages.length === 0 && (
              <p className={styles.emptyText}>{filter.none}</p>
            )}
            {olderHidden && !loading && !hasMore && (
              <p className={styles.note}>
                Messages from before your company joined are hidden. Another company’s owner can share them.
              </p>
            )}
            {hasMore && (
              <button className={styles.linkBtn} onClick={loadOlder} disabled={loadingOlder}>
                {loadingOlder ? 'Loading…' : 'Load earlier messages'}
              </button>
            )}

            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const startsNewDay = m.created_at && (!prev?.created_at || dayKey(prev.created_at) !== dayKey(m.created_at));
              return (
                <Fragment key={m.id}>
                  {startsNewDay && <div className={styles.dateDivider}>{dayLabel(m.created_at)}</div>}
                  <Message chatId={id} message={m} shared={shared} canResolve={canResolve}
                    markerRef={m.id === lastId ? readMarker : null} onReply={() => startReply(m)}
                    onOpenQuote={openQuote} onOpenFile={(fileId) => openFile(id, m.id, fileId)}
                    onResolve={() => setResolved(m.id, !m.resolved_at)} />
                </Fragment>
              );
            })}
          </div>

          <Composer inputRef={inputRef} people={details?.members ?? []} shared={shared} disabled={loading}
            placeholder={type === 'direct' ? 'Write a message' : 'Write a message, or @ to mention someone'}
            replyTo={replyTo} onCancelReply={() => setReplyTo(null)} attachments={attachments} onSend={send} />
        </div>
        {file && (
          <FileView key={file.messageId} chatId={id} shared={shared} {...file} onBack={() => go(chatPath(id))}
            onOpen={(fileId) => go(chatPath(id, { message: file.messageId, file: fileId }))}
            onShowInChat={() => showInChat(id, file.messageId)} />
        )}
      </section>
      <ChatDetails conversation={conversation} details={details} error={detailsError} reload={reload} newest={newest}
        show={show} startWithFiles={fromSearch}
        onShow={(next) => { if (file) go(chatPath(id)); filterBy(next); }} onClose={() => setShowDetails(false)}>
        <SharedFiles chatId={id} newest={newest} search={search} onSearch={onSearch} scrollHere={fromSearch}
          onOpen={({ kind, id: fileId, message_id, conversation_id }) => (
            openFile(conversation_id, message_id, kind === 'folder' ? 'all' : fileId)
          )}
          onShowInChat={({ conversation_id, message_id }) => showInChat(conversation_id, message_id)} />
      </ChatDetails>
    </div>
  );
}
