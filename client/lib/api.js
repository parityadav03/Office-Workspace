import { createContext, useCallback, useContext } from 'react';

export const InboxContext = createContext(null);
export const OwnerContext = createContext(false);
export const DemoMemberContext = createContext(null);
export const RETRY_DELAY_MS = 3000;

export async function request(memberId, path, options = {}) {
  const res = await fetch(`/api${path}`, {
    cache: 'no-store',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-member-id': memberId,
      ...options.headers,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Request failed');
  }
  return res.json();
}

export const post = (body) => ({ method: 'POST', body: JSON.stringify(body) });

export function useApi() {
  const memberId = useContext(DemoMemberContext);
  return useCallback((path, options) => request(memberId, path, options), [memberId]);
}
