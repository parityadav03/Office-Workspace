import { Fragment } from 'react';
import styles from './messages.module.css';

function TickRow({ name, text, enabled, checked = false, onChange }) {
  return (
    <label className={styles.rosterRow}>
      <input type="checkbox" checked={checked} disabled={!checked && !enabled} onChange={onChange} />
      {name}
      {!checked && <small>{text}</small>}
    </label>
  );
}

// One row for each thing that can be looked at or started. Ticking one shows it below the options.
export function TickList({ label, rows, onPick }) {
  return (
    <ul className={styles.rosterList} aria-label={label}>
      {rows.map((row) => (
        <li key={row.id}><TickRow {...row} onChange={() => onPick(row.id)} /></li>
      ))}
    </ul>
  );
}

// The ticked row on its own, with room for a button. Unticking goes back to the list.
export function TickBar({ name, onUntick, children }) {
  return (
    <div className={styles.rosterBar}>
      <TickRow name={name} checked onChange={onUntick} />
      {children}
    </div>
  );
}

// Labels with their values. Empty values are left out.
export function Facts({ items }) {
  return (
    <dl className={styles.rosterDetails}>
      {items.filter(([, value]) => value).map(([label, value]) => (
        <Fragment key={label}><dt>{label}</dt><dd>{value}</dd></Fragment>
      ))}
    </dl>
  );
}

// For example "Dec 27, 2026 by C1E5"
export const madeBy = (date, person) => [
  date && new Date(date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }),
  person && `by ${person}`,
].filter(Boolean).join(' ');
