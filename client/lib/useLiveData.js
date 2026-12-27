import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { InboxContext, useApi } from './api';

// Loads a path, and loads it again after any of these live events. A null path loads nothing.
// `events` must be a constant list. What is shown stays until the new reply arrives.
export function useLiveData(path, events) {
  const api = useApi();
  const { messagingEvents } = useContext(InboxContext);
  const [result, setResult] = useState(null);
  const loader = useRef(null);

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
    loader.current = load;
    for (const event of events) messagingEvents.addEventListener(event, load);
    load();
    return () => {
      controller.abort();
      for (const event of events) messagingEvents.removeEventListener(event, load);
    };
  }, [api, events, messagingEvents, path]);

  // Never show one person's data to the next while theirs loads.
  const { data, error = '' } = result?.api === api && result.path === path ? result : {};
  const update = useCallback((change) => setResult((old) => ({ ...old, data: change(old.data) })), []);
  const reload = useCallback(() => loader.current?.(), []);
  return { data, error, update, reload };
}
