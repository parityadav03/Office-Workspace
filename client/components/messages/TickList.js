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

// The guide points at the first row that can be used.
const guideFor = (name, row, rows) => (row === rows.find(({ enabled }) => enabled) ? name : undefined);

// One row for each thing that can be looked at. Ticking one shows it below the options.
export function TickList({ label, rows, onPick }) {
  return (
    <ul className={styles.rosterList} aria-label={label}>
      {rows.map((row) => (
        <li key={row.id} data-guide={guideFor('tick', row, rows)}><TickRow {...row} onChange={() => onPick(row.id)} /></li>
      ))}
    </ul>
  );
}

// What has no chat yet, below what has one. Each has a button for creating it, or says why that isn't possible.
// A click anywhere in the row counts, as with check boxes. The button's own click arrives there too.
export function CreateList({ rows, onCreate }) {
  return (
    <section className={styles.createList} aria-labelledby="no-chat-yet">
      <h3 id="no-chat-yet">No chat yet</h3>
      <ul className={styles.rosterList}>
        {rows.map((row) => (
          <li key={row.id} className={styles.rosterRow} data-disabled={!row.enabled} data-guide={guideFor('plus', row, rows)}
            onClick={row.enabled ? () => onCreate(row.id) : undefined}>
            <span className={styles.plusBox} aria-hidden="true" />
            {row.name}
            {row.enabled
              ? <button type="button" className={styles.dashed} aria-label={`Create chat for ${row.name}`}>+ Create chat</button>
              : <small>{row.text}</small>}
          </li>
        ))}
      </ul>
    </section>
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

// The button for making something new, below a list. Without `start` it can't be used now, and `hint` says why.
export function AddButton({ label, hint, faded, start }) {
  return (
    <div className={styles.addSomething}>
      {hint && <p className={styles.formHint}>{hint}.</p>}
      <button type="button" className={styles.dashed} data-faded={faded} data-guide={start && 'add'} disabled={!start}
        onClick={start}>+ {label}</button>
    </div>
  );
}

// Labels with their values. Empty values are left out.
export function Facts({ items }) {
  return (
    <dl className={styles.rosterDetails}>
      {items.filter(([, value]) => value).map(([label, value], i) => (
        <Fragment key={i}><dt>{label}</dt><dd>{value}</dd></Fragment>
      ))}
    </dl>
  );
}

// For example "Dec 27, 2026 by C1E5"
export const madeBy = (date, person) => [
  date && new Date(date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }),
  person && `by ${person}`,
].filter(Boolean).join(' ');
