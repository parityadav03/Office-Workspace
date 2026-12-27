'use client';

import { useContext, useState } from 'react';
import { flushSync } from 'react-dom';
import { DemoMemberContext } from '@/lib/api';
import { avatarColor, initials } from '@/lib/format';
import { EVERYONE, suggestPeople, typedMention } from '@/lib/mentions';
import { IconChevronDown, IconSend } from './icons';
import { KINDS } from './kinds';
import styles from './messages.module.css';

// Makes the native dropdown look like plain text inside the "Normal" button
const selectStyle = {
  border: 0,
  background: 'transparent',
  color: 'inherit',
  font: 'inherit',
  outline: 'none',
  cursor: 'pointer',
  appearance: 'none',
};

const optionId = ({ id }) => `mention-${id}`;

// People to mention. The keyboard stays in the message box, which moves `active` and picks it.
function Suggestions({ people, active, shared, onPick }) {
  return (
    <ul className={styles.suggestions} id="mention-suggestions" role="listbox" aria-label="People in this chat">
      {people.map((person) => (
        <li key={person.id} id={optionId(person)} className={styles.suggestion} role="option" aria-selected={person === active}
          ref={person === active ? (row) => { row?.scrollIntoView({ block: 'nearest' }); } : null}
          onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(person)}>
          <span className={`${styles.avatar} ${styles.avatarSm} ${styles.round}`} style={{ background: avatarColor(person.id) }}
            aria-hidden="true">{initials(person.name)}</span>
          {person.name}
          <small>{[person.position, shared && person.company].filter(Boolean).join(' · ')}</small>
        </li>
      ))}
    </ul>
  );
}

// Who can be mentioned. Everyone comes first when there is more than one other person.
function mentionable(people, me) {
  const others = people.filter(({ id }) => id !== me);
  if (others.length < 2) return others;
  return [{ ...EVERYONE, position: `Alerts the other ${others.length} people`, company: 'Both companies' }, ...others];
}

// `replyTo` is the message being answered, if any. `onSend` rejects when the message couldn't be sent,
// which keeps the text here.
export default function Composer({ inputRef, people, shared, placeholder, replyTo, disabled, onCancelReply, onSend }) {
  const me = useContext(DemoMemberContext);
  const [text, setText] = useState('');
  const [caret, setCaret] = useState(0);
  const [kind, setKind] = useState('normal');
  const [activeIndex, setActiveIndex] = useState(0);
  const [closedAt, setClosedAt] = useState(null); // The @ whose suggestions were closed with Escape.
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const typed = typedMention(text, caret);
  const suggestions = typed && typed.start !== closedAt
    ? suggestPeople(mentionable(people, me), typed.query) : [];
  const active = suggestions[Math.min(activeIndex, suggestions.length - 1)];

  function change({ target }) {
    setText(target.value);
    setCaret(target.selectionStart);
    setActiveIndex(0);
    if (!typedMention(target.value, target.selectionStart)) setClosedAt(null);
  }

  function pick({ name }) {
    const before = `${text.slice(0, typed.start)}@${name} `;
    flushSync(() => {
      setText(before + text.slice(caret).replace(/^ /, ''));
      setCaret(before.length);
    });
    inputRef.current.setSelectionRange(before.length, before.length);
  }

  function onKeyDown(event) {
    const { key } = event;
    if (event.nativeEvent.isComposing) return;
    if (!active) {
      if (key === 'Escape' && replyTo) onCancelReply();
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      const step = key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((suggestions.indexOf(active) + step + suggestions.length) % suggestions.length);
    } else if (key === 'Enter' || (key === 'Tab' && !event.shiftKey)) {
      event.preventDefault();
      pick(active);
    } else if (key === 'Escape') {
      setClosedAt(typed.start);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const body = text.trim();
    if (!body || disabled || sending) return;
    setSending(true);
    setError('');
    try {
      await onSend({ body, kind });
      setText('');
      setCaret(0);
      setClosedAt(null);
      setKind('normal');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={styles.composer}>
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {replyTo && (
        <div className={styles.replyBar}>
          <div className={styles.quote}>
            <strong>Replying to {replyTo.mine ? 'yourself' : replyTo.sender_name}</strong>
            <span>{replyTo.body}</span>
          </div>
          <button type="button" className={styles.toolBtn} title="Cancel reply" aria-label="Cancel reply"
            disabled={sending} onClick={onCancelReply}>×</button>
        </div>
      )}
      <div className={styles.toolbar}>
        <label className={styles.styleBtn}>
          <span className={styles.dot} style={{ background: KINDS[kind].dot }} />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            style={selectStyle}
            aria-label="Message type"
            disabled={sending}
          >
            {Object.entries(KINDS).map(([key, k]) => (
              <option key={key} value={key}>{k.label}</option>
            ))}
          </select>
          <IconChevronDown size={14} />
        </label>
      </div>
      {active && <Suggestions people={suggestions} active={active} shared={shared} onPick={pick} />}

      <form className={styles.composerRow} onSubmit={submit}>
        <input
          ref={inputRef}
          className={styles.composerInput}
          placeholder={placeholder}
          aria-label="Write a message"
          aria-autocomplete="list"
          aria-controls={active && 'mention-suggestions'}
          aria-activedescendant={active && optionId(active)}
          autoComplete="off"
          value={text}
          onChange={change}
          onSelect={({ target }) => setCaret(target.selectionStart === target.selectionEnd ? target.selectionStart : 0)}
          onBlur={() => setCaret(0)}
          onKeyDown={onKeyDown}
          maxLength={4000}
          readOnly={sending}
        />
        <button type="submit" className={styles.sendBtn} aria-label="Send" title="Send" disabled={disabled || sending || !text.trim()}>
          <IconSend size={16} />
        </button>
      </form>
    </div>
  );
}
