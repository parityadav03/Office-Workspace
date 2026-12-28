'use client';

import { useContext } from 'react';
import { DemoMemberContext } from '@/lib/api';
import { avatarColor, clockTime, initials } from '@/lib/format';
import { linkAddress, splitLinks } from '@/lib/links';
import { isForMe, namesFor, splitMentions } from '@/lib/mentions';
import Attachments from './Attachments';
import { IconReply } from './icons';
import { KINDS } from './kinds';
import Resolution from './Resolution';
import styles from './messages.module.css';

// The tag shown after a sender's name. "normal" has no tag.
const TAG_CLASS = {
  issue: styles.tagIssue,
  error: styles.tagError,
  suggestion: styles.tagSuggestion,
};

// Colours the people and companies that were mentioned, and more strongly what mentions this person.
function Mentions({ text, mentions, shared, me }) {
  const mine = mentions.find(({ id }) => id === me);
  const meansMe = mine ? namesFor(mine, shared).map((name) => name.toLowerCase()) : [];
  return splitMentions(text, mentions.flatMap((person) => namesFor(person, shared))).map((part, i) => (
    i % 2 === 0 ? part : (
      <span key={i} className={`${styles.mention} ${meansMe.includes(part.slice(1).toLowerCase()) ? styles.mentionMe : ''}`}>
        {part}
      </span>
    )
  ));
}

function Body({ text, links, ...mentions }) {
  return splitLinks(text, links).map((part, i) => (
    i % 2 === 0 ? <Mentions key={i} text={part} {...mentions} /> : (
      <a key={i} className={styles.link} href={linkAddress(part)} target="_blank" rel="noopener noreferrer">{part}</a>
    )
  ));
}

// The message this one replies to. Clicking it goes there, unless it is hidden from this person.
function Quote({ original, me, onOpen }) {
  if (original.hidden) return <span className={styles.quote}>Reply to an older message</span>;
  const author = original.sender_id === me ? 'You' : original.sender_name;
  return (
    <button type="button" className={styles.quote} title="Go to this message"
      aria-label={`In reply to ${author}: ${original.body}`} onClick={() => onOpen(original.id)}>
      <strong>{author}</strong>
      <span>{original.body}</span>
    </button>
  );
}

// A line that nobody wrote, such as "Harbor Sports joined".
function Note({ message: { id, body, created_at }, children }) {
  return (
    <div className={styles.note} data-id={id} tabIndex={-1}>
      {body} <span className={styles.msgTime}>{clockTime(created_at)}</span>
      {children}
    </div>
  );
}

// `markerRef` goes on the last message, to tell when it has been on screen.
export default function Message({
  chatId, message, shared, canResolve, markerRef, onReply, onOpenQuote, onOpenFile, onResolve,
}) {
  const me = useContext(DemoMemberContext);
  const {
    id, mine, kind, body, links, mentions, reply_to, sender_id, sender_name, sender_company, created_at, resolved_at,
  } = message;
  const tagClass = resolved_at ? styles.tagSettled : TAG_CLASS[kind];
  const tone = (mine && styles.bubbleMine) || (isForMe(message, me) && styles.bubbleForMe) || '';
  const marker = markerRef && <span aria-hidden="true" ref={markerRef} className={styles.readMarker} />;
  if (kind === 'note') return <Note message={message}>{marker}</Note>;

  return (
    <div className={`${styles.msg} ${mine ? styles.msgMine : ''}`} data-id={id} tabIndex={-1}>
      {!mine && (
        <span className={`${styles.avatar} ${styles.avatarSm} ${styles.round}`} style={{ background: avatarColor(sender_id) }}>
          {initials(sender_name)}
        </span>
      )}

      <div className={styles.msgBody}>
        <div className={styles.msgMeta}>
          {!mine && <span className={styles.msgName}>{sender_name}</span>}
          {!mine && shared && sender_company && <span className={styles.msgCompany}>· {sender_company}</span>}
          {created_at && <span className={styles.msgTime}>{clockTime(created_at)}</span>}
          {mine && <span className={styles.msgName}>You</span>}
          {tagClass && <span className={tagClass}>{KINDS[kind].label}</span>}
          {canResolve && (kind === 'issue' || kind === 'error') && <Resolution message={message} onToggle={onResolve} />}
        </div>
        <div className={`${styles.bubble} ${tone}`}>
          {reply_to && <Quote original={reply_to} me={me} onOpen={onOpenQuote} />}
          {body && <div><Body text={body} links={links} mentions={mentions} shared={shared} me={me} /></div>}
          <Attachments chatId={chatId} message={message} onOpen={onOpenFile} />
          {marker}
        </div>
      </div>

      <button type="button" className={styles.replyBtn} title="Reply"
        aria-label={`Reply to ${mine ? 'yourself' : sender_name}`} onClick={onReply}>
        <IconReply size={15} />
      </button>
    </div>
  );
}
