'use client';

import { useContext, useState } from 'react';
import { flushSync } from 'react-dom';
import { DemoMemberContext } from '@/lib/api';
import { byCompany } from '@/lib/companies';
import { readPaste, summaryOf } from '@/lib/files';
import { avatarColor, initials } from '@/lib/format';
import { EVERYONE, suggest, typedMention } from '@/lib/mentions';
import { AttachedFiles, PickButton } from './Attachments';
import { IconChevronDown, IconFolder, IconPaperclip, IconSend } from './icons';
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

const optionId = ({ key }) => `mention-${key}`;

// Who to mention. The keyboard stays in the message box, which moves `active` and picks it.
function Suggestions({ options, active, onPick }) {
  return (
    <ul className={styles.suggestions} id="mention-suggestions" role="listbox" aria-label="People in this chat">
      {options.map((option) => (
        <li key={option.key} id={optionId(option)} className={styles.suggestion} role="option" aria-selected={option === active}
          ref={option === active ? (row) => { row?.scrollIntoView({ block: 'nearest' }); } : null}
          onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(option)}>
          <span className={`${styles.avatar} ${styles.avatarSm} ${option.person ? styles.round : ''}`}
            style={{ background: avatarColor(option.color) }} aria-hidden="true">{initials(option.name)}</span>
          {option.name}
          <small>{option.detail}</small>
        </li>
      ))}
    </ul>
  );
}

const alerts = (count, which) => `Alerts ${which} ${count} ${count === 1 ? 'person' : 'people'}`;

// Who can be mentioned: everyone when there is more than one other person, each company in a shared chat, and each person.
function mentionable(people, me, shared) {
  const others = people.filter(({ id }) => id !== me);
  const options = others.map(({ id, name, position, company }) => ({
    key: id, color: id, name, person: true, detail: [position, shared && company].filter(Boolean).join(' · '),
  }));
  if (others.length < 2) return options;

  const own = people.find(({ id }) => id === me)?.company_id;
  return [
    { key: 'everyone', color: 0, name: EVERYONE, detail: alerts(others.length, 'the other') },
    ...(shared ? byCompany(others) : []).map(({ id, name, people: { length } }) => ({
      key: `company-${id}`, color: id, name, detail: alerts(length, id === own ? 'the other' : 'its'),
    })),
    ...options,
  ];
}

// `replyTo` is the message being answered, if any, and `attachments` what goes with the new one, from useAttachments.
// `onSend` rejects when the message couldn't be sent, which keeps the text here.
export default function Composer({
  inputRef, people, shared, placeholder, replyTo, attachments, disabled, onCancelReply, onSend,
}) {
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
    ? suggest(mentionable(people, me, shared), typed.query) : [];
  const active = suggestions[Math.min(activeIndex, suggestions.length - 1)];
  const empty = !text.trim() && !attachments.some;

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

  function onPaste(event) {
    const files = readPaste(event.clipboardData);
    if (!files.length) return;
    event.preventDefault();
    attachments.addFiles(files);
  }

  async function submit(event) {
    event.preventDefault();
    if (empty || disabled || sending) return;
    setSending(true);
    setError('');
    try {
      await onSend({ body: text.trim(), kind });
      setText('');
      setCaret(0);
      setClosedAt(null);
      setKind('normal');
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message); // Cancelled by the person.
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
            <span>{summaryOf(replyTo)}</span>
          </div>
          <button type="button" className={styles.toolBtn} title="Cancel reply" aria-label="Cancel reply"
            disabled={sending} onClick={onCancelReply}>×</button>
        </div>
      )}
      <div className={styles.toolbar}>
        <label className={styles.styleBtn} data-guide="kind">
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
        <div className={styles.pickButtons} data-guide="attach">
          <PickButton label="Files" hint="Attach files" icon={IconPaperclip} disabled={sending} onPick={attachments.addFiles} />
          <PickButton label="Folder" hint="Attach a folder" icon={IconFolder} folder disabled={sending} onPick={attachments.addFolder} />
        </div>
      </div>
      <AttachedFiles attachments={attachments} disabled={sending} />
      {active && <Suggestions options={suggestions} active={active} onPick={pick} />}

      <form className={styles.composerRow} data-guide={disabled ? undefined : 'write'} onSubmit={submit}>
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
          onPaste={onPaste}
          maxLength={4000}
          readOnly={sending}
        />
        <button type="submit" className={styles.sendBtn} aria-label="Send" title="Send" disabled={disabled || sending || empty}>
          <IconSend size={16} />
        </button>
      </form>
    </div>
  );
}
