import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { request, RETRY_DELAY_MS } from '@/lib/api';
import { isForMe } from '@/lib/mentions';
import { useMessagingEvents } from '@/lib/useMessagingEvents';

// A message in one line, as the server sends it for the list: its text or, without any, the names of its files.
const oneLine = ({ body, files, folder }) =>
  body || [...files.map(({ name }) => name), folder?.name].filter(Boolean).join(', ') || 'Deleted file';

function updatePreview(list, conversationId, message, me) {
  const chat = list.find(({ id }) => id === conversationId);
  if (!chat || (chat.last_message_id && BigInt(chat.last_message_id) >= BigInt(message.id))) return list;
  return [{
    ...chat,
    unread_count: (chat.unread_count ?? 0) + (message.mine || message.kind === 'note' ? 0 : 1),
    first_alert_id: chat.first_alert_id ?? (isForMe(message, me) ? message.id : null),
    preview: oneLine(message),
    preview_name: message.kind === 'note' ? null : message.sender_name,
    preview_mine: message.mine,
    last_message_at: message.created_at,
    last_message_id: message.id,
  }, ...list.filter(({ id }) => id !== conversationId)];
}

// One member's conversations with unread counts and alerts, kept current by live events.
export function useInbox(memberId) {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [shownFor, setShownFor] = useState(memberId);
  const revision = useRef(0);
  const [messagingEvents] = useState(() => new EventTarget());

  // Never show one person's chats to the next while theirs load.
  if (shownFor !== memberId) {
    setShownFor(memberId);
    setConversations([]);
    setLoading(true);
    setError('');
  }

  useMessagingEvents(memberId, messagingEvents);

  const lookUp = useCallback(() => {
    setLoading(true);
    messagingEvents.dispatchEvent(new Event('lookup'));
  }, [messagingEvents]);

  const applyLivePreview = useEffectEvent(({ conversationId, message }) => {
    if (!conversations.some(({ id }) => id === conversationId)) return false;

    revision.current += 1;
    setConversations((list) => updatePreview(list, conversationId, message, memberId));
    return true;
  });

  // The files of the newest message can be deleted later.
  const applyChange = useEffectEvent(({ conversationId, message }) => {
    revision.current += 1;
    setConversations((list) => list.map((chat) => (
      chat.id === conversationId && chat.last_message_id === message.id ? { ...chat, preview: oneLine(message) } : chat
    )));
  });

  const applyRead = useEffectEvent(({ conversationId, messageId }) => {
    const chat = conversations.find((item) => item.id === conversationId);
    if (!chat || BigInt(chat.last_read_message_id ?? 0) >= BigInt(messageId)) return true;
    // When a newer message raced the acknowledgement, get the exact remaining count.
    if (BigInt(chat.last_message_id ?? 0) > BigInt(messageId)) return false;
    revision.current += 1;
    setConversations((list) => list.map((item) => {
      if (item.id !== conversationId || BigInt(item.last_read_message_id ?? 0) >= BigInt(messageId)) return item;
      return { ...item, last_read_message_id: messageId, unread_count: 0, first_alert_id: null };
    }));
    return true;
  });

  useEffect(() => {
    if (!memberId) return;
    const controller = new AbortController();
    let timer;
    let refreshing = false;
    let outdated = false; // Something changed while the last reply was on its way.

    async function refresh() {
      if (refreshing) {
        outdated = true;
        return;
      }
      clearTimeout(timer);
      refreshing = true;
      outdated = false;
      const currentRevision = revision.current;
      let failed = false;
      try {
        const rows = await request(memberId, '/conversations', { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (currentRevision === revision.current) setConversations(rows);
        else outdated = true;
        setError('');
      } catch (err) {
        if (!controller.signal.aborted) {
          failed = true;
          setError(err.message);
        }
      } finally {
        refreshing = false;
        if (!controller.signal.aborted) {
          if (failed || !outdated) setLoading(false);
          if (failed || outdated) timer = setTimeout(refresh, failed ? RETRY_DELAY_MS : 0);
        }
      }
    }

    function onMessage({ detail }) {
      if (!applyLivePreview(detail)) refresh();
    }

    const listeners = [
      ['ready', refresh],
      ['lookup', refresh],
      ['direct.created', refresh],
      ['group.created', refresh],
      ['group.changed', refresh],
      ['conversation.read', ({ detail }) => {
        if (!applyRead(detail)) refresh();
      }],
      ['direct.message', onMessage],
      ['group.message', onMessage],
      ['project_team.message', onMessage],
      ['message.changed', ({ detail }) => applyChange(detail)],
    ];
    for (const [event, handler] of listeners) messagingEvents.addEventListener(event, handler);
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
      for (const [event, handler] of listeners) messagingEvents.removeEventListener(event, handler);
    };
  }, [messagingEvents, memberId]);

  function addConversation(conversation) {
    revision.current += 1;
    setConversations((list) => (
      list.some((item) => item.id === conversation.id) ? list : [
        { ...conversation, created_at: new Date().toISOString() }, ...list,
      ]
    ));
  }

  return { conversations, loading, error, messagingEvents, addConversation, lookUp };
}
