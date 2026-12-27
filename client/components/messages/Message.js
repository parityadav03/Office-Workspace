'use client';

import { useContext } from 'react';
import { DemoMemberContext } from '@/lib/api';
import { avatarColor, clockTime, initials } from '@/lib/format';
import { EVERYONE, isForMe, splitMentions } from '@/lib/mentions';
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

// Colours the people who were mentioned, and more strongly what mentions this person.
function Body({ text, mentions, me }) {
  const mine = mentions.find(({ id }) => id === me);
  const meansMe = mine ? [mine, EVERYONE].map(({ name }) => name.toLowerCase()) : [];
  return splitMentions(text, mentions).map((part, i) => (
    i % 2 === 0 ? part : (
      <span key={i} className={`${styles.mention} ${meansMe.includes(part.slice(1).toLowerCase()) ? styles.mentionMe : ''}`}>
        {part}
      </span>
    )
  ));
}

// The message this one replies to. Clicking it goes there.
function Quote({ original, me, onOpen }) {
  const author = original.sender_id === me ? 'You' : original.sender_name;
  return (
    <button type="button" className={styles.quote} title="Go to this message"
      aria-label={`In reply to ${author}: ${original.body}`} onClick={() => onOpen(original.id)}>
      <strong>{author}</strong>
      <span>{original.body}</span>
    </button>
  );
}

// `markerRef` goes on the last message, to tell when it has been on screen.
export default function Message({ message, shared, canResolve, markerRef, onReply, onOpenQuote, onResolve }) {
  const me = useContext(DemoMemberContext);
  const {
    id, mine, kind, body, mentions, reply_to, sender_id, sender_name, sender_company, created_at, resolved_at,
  } = message;
  const tagClass = resolved_at ? styles.tagSettled : TAG_CLASS[kind];
  const tone = (mine && styles.bubbleMine) || (isForMe(message, me) && styles.bubbleForMe) || '';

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
          <Body text={body} mentions={mentions} me={me} />
          {markerRef && <span aria-hidden="true" ref={markerRef} className={styles.readMarker} />}
        </div>
      </div>

      <button type="button" className={styles.replyBtn} title="Reply"
        aria-label={`Reply to ${mine ? 'yourself' : sender_name}`} onClick={onReply}>
        <IconReply size={15} />
      </button>
    </div>
  );
}
