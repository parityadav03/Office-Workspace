'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import { DemoMemberContext, requestFile } from '@/lib/api';
import { countFiles, extensionOf, formatSize, readText, saveFile } from '@/lib/files';
import { useFile } from '@/lib/useFile';
import { useLiveData } from '@/lib/useLiveData';
import { useSave } from '@/lib/useSave';
import { describeFile, describeFolder, FileSign } from './Attachments';
import { IconBack, IconChat, IconDownload } from './icons';
import { AskFirst } from './RelationshipTools';
import styles from './messages.module.css';

const EVENTS = ['ready', 'group.changed', 'message.changed'];
const PROSE = ['txt', 'md', 'markdown'];
const GONE = 'This file has been deleted.';

const when = (date) => new Date(date).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

// Notes wrap like any text. Everything else keeps its lines, with their numbers.
function Text({ blob, name }) {
  const [content, setContent] = useState(null);
  useEffect(() => {
    let current = true;
    readText(blob).then((result) => { if (current) setContent(result); });
    return () => { current = false; };
  }, [blob]);
  if (!content) return null;

  const { text, cut } = content;
  const prose = PROSE.includes(extensionOf(name));
  const lines = prose ? 0 : text.replace(/\n$/, '').split('\n').length;
  return (
    <div className={styles.textFile} data-prose={prose} tabIndex={0} role="region" aria-label={name}>
      {!text && <p className={styles.emptyText}>This file is empty.</p>}
      {!prose && text && <pre aria-hidden="true">{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>}
      <pre>{text}</pre>
      {cut && <p className={styles.emptyText}>This is only the first part. Download the file to see all of it.</p>}
    </div>
  );
}

function Preview({ chatId, file }) {
  const { type, name } = file;
  const picture = type.startsWith('image/');
  const shown = picture || type === 'application/pdf' || type === 'text/plain';
  const { blob, url, error } = useFile(chatId, shown ? file : null);
  if (!shown) {
    return (
      <div className={styles.noPreview}>
        <FileSign name={name} />
        <p>A browser can’t show this kind of file. Download it to open it.</p>
      </div>
    );
  }
  if (error) return <p className={styles.errorText} role="alert">{error}</p>;
  if (!url) return <p className={styles.emptyText} role="status">Loading…</p>;
  if (picture) return <div className={styles.pictureFile}><img src={url} alt={name} /></div>;
  if (type === 'text/plain') return <Text blob={blob} name={name} />;
  return <iframe className={styles.pdfFile} src={`${url}#navpanes=0`} title={name} />; // Without the list of pages.
}

function FolderList({ files, onOpen }) {
  return (
    <ul className={styles.folderFiles}>
      {files.map((file) => {
        const place = file.folder.split('/').slice(1).join('/');
        return (
          <li key={file.id}>
            <button type="button" className={styles.fileRow} onClick={() => onOpen(file.id)}>
              <FileSign name={file.name} />
              <span>
                {place && <small>{place}/</small>}
                <strong>{file.name}</strong>
              </span>
              <small>{formatSize(file.size)}</small>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// A file or a whole folder that came with a message, in place of the chat. `fileId` is "all" for the folder.
// `onOpen` goes to another file of the same message.
export default function FileView({ chatId, shared, messageId, fileId, onBack, onOpen, onShowInChat }) {
  const me = useContext(DemoMemberContext);
  const base = `/conversations/${chatId}`;
  const { data, error } = useLiveData(`${base}/messages/${messageId}/files`, EVENTS, ({ message }) => (
    !message || message.id === messageId
  ));
  const { save, ...deleting } = useSave();
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState('');
  const back = useRef(null);
  useEffect(() => { back.current.focus({ preventScroll: true }); }, [fileId]);

  const whole = fileId === 'all';
  const inFolder = data?.files.filter(({ folder }) => folder !== null) ?? [];
  const file = data?.files.find(({ id }) => id === fileId);
  const found = whole ? inFolder.length > 0 : Boolean(file);
  const root = (whole ? inFolder[0] : file)?.folder?.split('/')[0];
  const name = whole ? root : file?.name;
  const size = inFolder.reduce((sum, item) => sum + item.size, 0);

  async function download() {
    setLoading(true);
    setProblem('');
    try {
      if (whole) saveFile(await requestFile(me, `${base}/messages/${messageId}/folder.zip`, { cache: 'no-store' }), `${name}.zip`);
      else saveFile(await requestFile(me, `${base}/files/${fileId}`), name);
    } catch (err) {
      setProblem(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className={styles.fileView} aria-label={name ?? 'Shared file'}
      onKeyDown={(event) => { if (event.key === 'Escape') onBack(); }}>
      <header className={styles.fileHeader}>
        <button ref={back} type="button" className={styles.ghostBtn}
          onClick={() => (!whole && root ? onOpen('all') : onBack())}>
          <IconBack size={14} />{!whole && root ? `Back to ${root}` : 'Back to chat'}
        </button>
        {found && (
          <>
            <FileSign kind={whole ? 'folder' : 'file'} name={name} />
            <div className={styles.fileTitle}>
              <h2 title={name}>{name}</h2>
              <p>
                {whole ? describeFolder({ files: inFolder.length, size }) : describeFile(file)}
                {' · '}{data.sender_id === me ? 'You' : data.sender_name}
                {shared && data.sender_company && `, ${data.sender_company}`}{' · '}{when(data.created_at)}
              </p>
            </div>
          </>
        )}
      </header>
      {found && (
        <div className={styles.fileActions}>
          <button type="button" className={styles.ghostBtn} disabled={loading} onClick={download}>
            <IconDownload size={14} />{loading ? 'Downloading…' : `Download${whole ? ' all as .zip' : ''}`}
          </button>
          <button type="button" className={styles.ghostBtn} data-guide="show-in-chat" onClick={onShowInChat}>
            <IconChat size={14} />Show in chat
          </button>
          {data.can_delete && (
            <AskFirst key={fileId} label="Delete" name={name} confirm="Delete" {...deleting}
              question={`Delete ${whole ? `this folder with ${countFiles(inFolder.length)}` : 'this file'} for everyone in the chat? This can’t be undone.`}
              onConfirm={() => save(`${base}/files/delete`, { messageId, ...(!whole && { fileId }) },
                () => (!whole && root && inFolder.length > 1 ? onOpen('all') : onBack()))} />
          )}
          {problem && <p className={styles.errorText} role="alert">{problem}</p>}
        </div>
      )}
      <div className={styles.fileBody}>
        {!data && !error && <p className={styles.emptyText} role="status">Loading…</p>}
        {error && <p className={styles.errorText} role="alert">{error}</p>}
        {data && !found && <p className={styles.emptyText}>{GONE}</p>}
        {found && (whole ? <FolderList files={inFolder} onOpen={onOpen} /> : <Preview key={fileId} chatId={chatId} file={file} />)}
      </div>
    </section>
  );
}
