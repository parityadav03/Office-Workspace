'use client';

import { useContext, useEffect, useState } from 'react';
import { DemoMemberContext, useApi } from '@/lib/api';
import styles from './messages.module.css';

// Pass a null path to skip the request.
export function useData(path) {
  const api = useApi();
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult({ path, data }); })
      .catch((err) => { if (!controller.signal.aborted) setResult({ path, error: err.message }); });
    return () => controller.abort();
  }, [api, path]);

  if (!path) return {};
  return result?.path === path ? result : { loading: true };
}

export function Status({ loading, error }) {
  if (loading) return <p className={styles.formHint} role="status">Loading…</p>;
  if (error) return <p className={styles.errorText} role="alert">{error}</p>;
  return null;
}

export const PEOPLE = {
  title: 'Members', all: 'Everyone', unit: 'people', search: 'Search people to add or exclude', none: 'No one matches',
};

// `locked` maps the ID of anyone who can’t be unticked to the reason. `words` are for listing something else than people.
// `guide` is what the guide calls this list.
export function Checklist({ members, ids, onChange, disabled, guide, locked = {}, words = PEOPLE }) {
  const [query, setQuery] = useState('');
  const all = ids.length === members.length;
  // Starting from everyone, the chips name who is left out. Otherwise they name who is in.
  const [excluding, setExcluding] = useState(all);
  const always = members.filter(({ id }) => locked[id]).map(({ id }) => id);
  const chips = members.filter(({ id }) => !locked[id] && ids.includes(id) !== excluding);
  const text = query.trim().toLowerCase();
  const found = members.filter(({ name, position, email }) => (
    [name, position, email].some((value) => value?.toLowerCase().includes(text))
  ));

  function toggle(id) {
    onChange(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
    setQuery('');
  }

  function toggleEveryone() {
    onChange(all ? always : members.map(({ id }) => id));
    setExcluding(!all);
  }

  return (
    <fieldset className={styles.checklist} disabled={disabled}>
      <legend>{words.title} · {ids.length} of {members.length} selected</legend>
      <label className={styles.everyone} data-guide={guide}>
        <input type="checkbox" checked={all} disabled={always.length === members.length} onChange={toggleEveryone}
          ref={(input) => { if (input) input.indeterminate = !all && ids.length > always.length; }} />
        {words.all}
        <small>{members.length} {words.unit}</small>
      </label>
      <input type="search" className={styles.textInput} aria-label={words.search} placeholder={words.search}
        value={query} onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
      {chips.length > 0 && (
        <div className={styles.chips}>
          <span>{excluding ? 'Excluded' : 'Selected'}</span>
          {chips.map(({ id, name }) => (
            <button type="button" key={id} className={`${styles.chip} ${excluding ? styles.chipOut : ''}`}
              aria-label={`${excluding ? 'Include' : 'Remove'} ${name}`} onClick={() => toggle(id)}>{name} ×</button>
          ))}
        </div>
      )}
      <div className={styles.people}>
        {found.map((member) => (
          <label key={member.id} className={locked[member.id] && styles.locked}>
            <input type="checkbox" checked={ids.includes(member.id)} disabled={Boolean(locked[member.id])}
              onChange={() => toggle(member.id)} />
            {member.name}
            {(member.position || locked[member.id]) && (
              <small>{[member.position, locked[member.id]].filter(Boolean).join(' · ')}</small>
            )}
          </label>
        ))}
        {!found.length && <p className={styles.formHint}>{words.none} “{query.trim()}”.</p>}
      </div>
    </fieldset>
  );
}

export function Actions({ busy, disabled, label, cancel = 'Cancel', guide, onCancel }) {
  return (
    <div className={styles.formActions}>
      <button type="button" className={styles.ghostBtn} onClick={onCancel} disabled={busy}>{cancel}</button>
      <button type="submit" className={styles.primaryBtn} data-guide={guide} disabled={busy || disabled}>{label}</button>
    </div>
  );
}

// Who can’t be unticked, and why. With `pick` that is only you.
export function alwaysIncluded(members, me, lead, pick = false) {
  const locked = {};
  for (const { id, is_leader, is_owner } of members) {
    const role = (is_leader && lead) || (is_owner && 'Owner');
    const who = (!pick && role) || (id === me && 'You');
    if (who) locked[id] = `${who}, always included`;
  }
  return locked;
}

export const youFirst = (members, me) => members
  .map((member) => (member.id === me ? { ...member, name: `${member.name} (you)` } : member))
  .sort((a, b) => (b.id === me) - (a.id === me));

// Starts with everyone on a team or project, where the owner and the `lead` stay ticked.
// With `initial` it starts with those people. With `pick` it starts with only you, and everyone else is optional.
// `send` gets the details and returns what `onCreated` needs.
export function RosterForm({
  members, lead, defaultName, defaultPurpose, send, onCreated, onCancel,
  pick = false, initial, minimum = 3, hint, label = 'Create group', busyLabel = 'Creating…',
}) {
  const me = useContext(DemoMemberContext);
  const locked = alwaysIncluded(members, me, lead, pick);
  const [name, setName] = useState(defaultName);
  const [purpose, setPurpose] = useState(defaultPurpose);
  const [ids, setIds] = useState(() => {
    if (pick) return [me];
    return initial ? [...new Set([...Object.keys(locked), ...initial])] : members.map((member) => member.id);
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (members.length < minimum) {
    return <p className={styles.formHint}>A group needs at least two other people. This one doesn’t have enough yet.</p>;
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onCreated(await send({ name: name.trim(), purpose: purpose.trim(), memberIds: ids.filter((id) => id !== me) }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className={styles.newGroup} onSubmit={submit} aria-label="New group">
      <input className={styles.textInput} aria-label="Group name" placeholder="Group name"
        value={name} onChange={(event) => setName(event.target.value)} maxLength={255} required disabled={busy} />
      <textarea className={`${styles.textInput} ${styles.purposeInput}`} aria-label="Group purpose"
        placeholder="Group purpose" value={purpose} onChange={(event) => setPurpose(event.target.value)}
        maxLength={2000} required disabled={busy} />
      <Checklist members={youFirst(members, me)} ids={ids} onChange={setIds} disabled={busy} locked={locked} guide="people" />
      {ids.length < minimum && <p className={styles.formHint}>Select at least two other people.</p>}
      {hint && <p className={styles.formHint}>{hint}</p>}
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      <Actions busy={busy} onCancel={onCancel} label={busy ? busyLabel : label} guide="create"
        disabled={!name.trim() || !purpose.trim() || ids.length < minimum} />
    </form>
  );
}

export function Picker({ label, none, items, value, onChange, ...props }) {
  return (
    <label className={styles.picker}>
      {label}
      <select className={styles.textInput} value={value} onChange={(event) => onChange(event.target.value)} {...props}>
        <option value="">{none}</option>
        {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
  );
}
