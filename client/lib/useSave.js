import { useState } from 'react';
import { post, useApi } from './api';

// Sends one change at a time and keeps its error to show. `done` gets the reply.
export function useSave() {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(path, body, done) {
    setBusy(true);
    setError('');
    try {
      await done(await api(path, post(body)));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return { save, busy, error };
}
