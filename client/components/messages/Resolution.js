'use client';

import { useContext, useState } from 'react';
import { DemoMemberContext } from '@/lib/api';
import { IconCheck } from './icons';
import styles from './messages.module.css';

// Anyone in a project or relationship chat can mark an issue or error as resolved, or reopen it.
export default function Resolution({ message, onToggle }) {
  const me = useContext(DemoMemberContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { kind, mine, sender_name, resolved_at, resolved_by, resolved_by_name } = message;
  const what = `${kind} from ${mine ? 'you' : sender_name}`;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      await onToggle();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {resolved_at && (
        <span className={styles.tagResolved} title={new Date(resolved_at).toLocaleString()}>
          <IconCheck size={11} />Resolved by {resolved_by === me ? 'you' : resolved_by_name ?? 'a former member'}
        </span>
      )}
      <button type="button" className={styles.resolveBtn} disabled={busy} data-guide={resolved_at ? undefined : 'resolve'} onClick={toggle}
        aria-label={resolved_at ? `Reopen ${what}` : `Mark ${what} as resolved`}>
        {resolved_at ? 'Reopen' : 'Mark as resolved'}
      </button>
      {error && <span className={styles.errorText} role="alert">{error}</span>}
    </>
  );
}
