import { useEffect, useState } from 'react';
import { useApi } from './api';

export function useMemberSearch(query) {
  const api = useApi();
  const q = query.trim();
  const [search, setSearch] = useState(null);

  useEffect(() => {
    if (!q) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const results = await api(`/members/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!controller.signal.aborted) setSearch({ query: q, results });
      } catch (err) {
        if (!controller.signal.aborted) setSearch({ query: q, results: [], error: err.message });
      }
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [q, api]);

  return search?.query === q ? search : { results: [], loading: Boolean(q) };
}
