'use client';

import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DemoMemberContext, InboxContext } from '@/lib/api';
import { countFiles, formatSize } from '@/lib/files';
import { shortLink } from '@/lib/links';
import { useLiveData } from '@/lib/useLiveData';
import { FileSign } from './Attachments';
import { IconChat, IconSearch } from './icons';
import RelationshipBadge from './RelationshipBadge';
import styles from './messages.module.css';

const EVENTS = [
  'ready', 'group.created', 'group.changed', 'message.changed', 'direct.message', 'group.message', 'project_team.message',
];
const FIRST = 5;
const MORE = 50;
const MOST = 200;
const FIRST_FORMATS = 6;
const LABELS = { folders: 'Folders', links: 'Links', images: 'Images' };

export const NO_SEARCH = { text: '', format: null, everywhere: false };

const shortDate = (date) => new Date(date).toLocaleDateString([], { day: 'numeric', month: 'short' });

// Most messages share nothing, so they are no reason to load files again. Without a chat, all chats count.
const concerns = (chatId) => ({ conversationId, message }) => (
  (!conversationId || !chatId || conversationId === chatId)
  && (!message || message.files.length > 0 || Boolean(message.folder) || message.links.length > 0)
);

// The newest things shared in a chat. The button that opens the list hints at them, and the list begins with them.
export const useNewest = (chatId) => useLiveData(`/files?limit=${FIRST}&conversation=${chatId}`, EVENTS, concerns(chatId));

// Waits until someone has stopped typing for a moment.
function useSettled(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

function Item({ item, chat, onOpen, onShowInChat }) {
  const me = useContext(DemoMemberContext);
  const { kind, name, folder, text, size, files, sender_id, sender_name, created_at } = item;
  const link = kind === 'link';
  const label = link ? shortLink(name) : name;
  const facts = [
    kind === 'folder' && countFiles(files), kind === 'file' && formatSize(size),
    sender_id === me ? 'You' : sender_name ?? 'Former member', shortDate(created_at),
  ].filter(Boolean).join(' · ');
  const content = (
    <>
      <FileSign kind={kind} name={name} />
      <span>
        <strong>{label}</strong>
        {text && <small>{text}</small>}
        {folder && <small>in {folder}</small>}
        <small>{facts}</small>
        {chat && (
          <small className={styles.inChat}><span>in {chat.name}</span>{chat.relationship && <RelationshipBadge short />}</small>
        )}
      </span>
    </>
  );
  return (
    <li className={styles.sharedItem}>
      {link
        ? <a className={styles.fileRow} href={name} target="_blank" rel="noopener noreferrer" title={name}>{content}</a>
        : <button type="button" className={styles.fileRow} title={name} onClick={onOpen}>{content}</button>}
      <button type="button" className={styles.toolBtn} title="Show in chat" aria-label={`Show ${label} in chat`} onClick={onShowInChat}>
        <IconChat size={15} />
      </button>
    </li>
  );
}

// Everything shared in this chat, or in all of the person's chats, with its own search. `search` is kept by the page,
// so that it is still there after a result opened another chat. `scrollHere` then keeps this in view.
export default function SharedFiles({ chatId, newest, search, scrollHere, onSearch, onOpen, onShowInChat }) {
  const { conversations } = useContext(InboxContext);
  const section = useRef(null);
  const { text, format, everywhere } = search;
  const q = useSettled(text.trim());
  const [limit, setLimit] = useState(FIRST);
  const [allFormats, setAllFormats] = useState(false);

  const query = new URLSearchParams({ limit });
  if (!everywhere) query.set('conversation', chatId);
  if (q) query.set('q', q);
  if (format) query.set('format', format);
  const more = everywhere || q || format || limit > FIRST;
  const found = useLiveData(more ? `/files?${query}` : null, EVENTS, concerns(everywhere ? null : chatId));
  const { data, error } = more ? found : newest;
  // What was found stays until the next search has its answer.
  const [shown, setShown] = useState(null);
  if (data && data !== shown) setShown(data);
  const loaded = Boolean(shown); // The list makes the panel longer, so only then can this get to its top.
  useLayoutEffect(() => { if (scrollHere) section.current.scrollIntoView({ behavior: 'instant' }); }, [scrollHere, loaded]);

  function change(next) {
    setLimit(FIRST);
    onSearch({ ...search, ...next });
  }

  const { items, total } = shown ?? { items: [], total: 0 };
  const formats = shown?.formats ?? [];
  const listed = format && !formats.some(({ key }) => key === format) ? [...formats, { key: format, total: 0 }] : formats;
  const visible = allFormats ? listed : listed.filter(({ key }, i) => i < FIRST_FORMATS || key === format);
  const searching = Boolean(text.trim() || format);

  return (
    <section ref={section} className={styles.infoSection} aria-label="Files and links" aria-busy={!data && !error}>
      <div className={styles.scope} role="group" aria-label="Where to look" data-guide="files-scope">
        <button type="button" aria-pressed={!everywhere} onClick={() => change({ everywhere: false })}>This chat</button>
        <button type="button" aria-pressed={everywhere} onClick={() => change({ everywhere: true })}>All my chats</button>
      </div>
      <form className={styles.fileSearch} role="search" data-guide="files-search" onSubmit={(event) => event.preventDefault()}>
        <IconSearch size={14} />
        <input type="search" value={text} placeholder="Search name, format or person" maxLength={100}
          aria-label="Search files, folders and links" onChange={({ target }) => change({ text: target.value })} />
      </form>
      {listed.length > 0 && (
        <div className={styles.formats} role="group" aria-label="Format">
          <button type="button" aria-pressed={!format} onClick={() => change({ format: null })}>All</button>
          {visible.map(({ key, total: count }) => (
            <button type="button" key={key} aria-pressed={format === key} onClick={() => change({ format: format === key ? null : key })}>
              {LABELS[key] ?? key} <span>{count}</span>
            </button>
          ))}
          {visible.length < listed.length && <button type="button" onClick={() => setAllFormats(true)}>More</button>}
        </div>
      )}
      {error && <p className={styles.errorText} role="alert">{error}</p>}
      {!shown && !error && <p className={styles.infoText} role="status">Loading…</p>}
      {shown && !total && (
        <p className={styles.infoText} role="status">
          {searching ? 'Nothing found.' : `Nothing shared yet.${everywhere ? '' : ' Use Files or Folder above the message box.'}`}
        </p>
      )}
      <ul className={styles.sharedList}>
        {items.map((item) => (
          <Item key={`${item.kind}-${item.id}`} item={item}
            chat={everywhere && conversations.find(({ id }) => id === item.conversation_id)}
            onOpen={() => onOpen(item)} onShowInChat={() => onShowInChat(item)} />
        ))}
      </ul>
      {total > items.length && limit < MOST && (
        <button type="button" className={styles.infoLink}
          onClick={() => setLimit(limit === FIRST ? MORE : Math.min(limit + MORE, MOST))}>
          {total <= MORE ? `Show all ${total}` : `Show more of ${total}`}
        </button>
      )}
      {limit > FIRST && total > FIRST && (
        <button type="button" className={styles.infoLink} onClick={() => setLimit(FIRST)}>Show fewer</button>
      )}
    </section>
  );
}
