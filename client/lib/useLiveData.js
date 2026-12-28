import { useCallback, useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import { InboxContext, useApi } from './api';

// Loads a path, and loads it again after any of these live events. A null path loads nothing.
// `events` must be a constant list. What is shown stays until the new reply arrives.
// `concerns` can tell from an event's details that nothing changed here.
export function useLiveData(path, events, concerns) {
  const api = useApi();
  const { messagingEvents } = useContext(InboxContext);
  const [result, setResult] = useState(null);
  const loader = useRef(null);
  const matters = useEffectEvent(({ detail }) => !concerns || concerns(detail ?? {}));

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let latest = 0;
    async function load() {
      const request = ++latest;
      const current = () => !controller.signal.aborted && request === latest;
      try {
        const data = await api(path, { signal: controller.signal });
        if (current()) setResult({ api, path, data });
      } catch (err) {
        if (current()) {
          setResult((old) => ({
            api, path, data: old?.api === api && old.path === path ? old.data : undefined, error: err.message,
          }));
        }
      }
    }
    function onEvent(event) {
      if (matters(event)) load();
    }
    loader.current = load;
    for (const event of events) messagingEvents.addEventListener(event, onEvent);
    load();
    return () => {
      controller.abort();
      for (const event of events) messagingEvents.removeEventListener(event, onEvent);
    };
  }, [api, events, messagingEvents, path]);

  // Never show one person's data to the next while theirs loads.
  const { data, error = '' } = result?.api === api && result.path === path ? result : {};
  const update = useCallback((change) => setResult((old) => ({ ...old, data: change(old.data) })), []);
  const reload = useCallback(() => loader.current?.(), []);
  return { data, error, update, reload };
}
