import { createContext, useCallback, useContext } from 'react';

export const InboxContext = createContext(null);
export const OwnerContext = createContext(false);
export const DemoMemberContext = createContext(null);
export const RETRY_DELAY_MS = 3000;

async function send(memberId, path, options) {
  const res = await fetch(`/api${path}`, { ...options, headers: { 'x-member-id': memberId, ...options.headers } });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Request failed');
  }
  return res;
}

export async function request(memberId, path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  return (await send(memberId, path, { cache: 'no-store', ...options, headers })).json();
}

// A file. The browser may keep a copy, but always asks the server whether this person can still have it.
export async function requestFile(memberId, path, options = {}) {
  try {
    return await (await send(memberId, path, options)).blob();
  } catch (error) {
    throw error instanceof TypeError ? new Error('The connection broke off. Try again.') : error;
  }
}

export const post = (body) => ({ method: 'POST', body: JSON.stringify(body) });

export function useApi() {
  const memberId = useContext(DemoMemberContext);
  return useCallback((path, options) => request(memberId, path, options), [memberId]);
}
