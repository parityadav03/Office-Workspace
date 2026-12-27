import { useEffect } from 'react';
import { request } from './api';

function socketAddress() {
  const configured = process.env.NEXT_PUBLIC_MESSAGING_WS_URL;
  if (configured) return configured;
  const url = new URL('/ws/messaging', window.location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  if (url.protocol === 'ws:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.port = '4000';
  }
  return url.href;
}

export function useMessagingEvents(memberId, events) {
  useEffect(() => {
    if (!memberId) return;

    const controller = new AbortController();
    let socket;
    let retryTimer;
    let watchdog;
    let retryDelay = 500;

    function retry() {
      clearTimeout(watchdog);
      if (controller.signal.aborted) return;
      retryTimer = setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 8000);
    }

    async function connect() {
      try {
        const { ticket } = await request(memberId, '/messaging/socket-ticket', {
          method: 'POST',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (controller.signal.aborted) return;
        socket = new WebSocket(socketAddress());
        const connection = socket;
        watchdog = setTimeout(() => connection.close(), 10000);

        connection.addEventListener('open', () => connection.send(ticket));
        connection.addEventListener('message', ({ data }) => {
          const event = JSON.parse(data);
          clearTimeout(watchdog);
          watchdog = setTimeout(() => connection.close(), 45000);
          if (event.type === 'ready') retryDelay = 500;
          if (event.type !== 'heartbeat') events.dispatchEvent(new CustomEvent(event.type, { detail: event }));
        });
        connection.addEventListener('close', retry);
      } catch {
        retry();
      }
    }

    connect();
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
      clearTimeout(watchdog);
      socket?.close();
    };
  }, [events, memberId]);
}
