'use client';

import { useEffect, useRef, useState } from 'react';
import { countFiles, extensionOf, formatSize } from '@/lib/files';
import { useFile } from '@/lib/useFile';
import { IconFolder, IconImage, IconLink, IconPaperclip } from './icons';
import styles from './messages.module.css';

const COLORS = {
  pdf: 'red',
  doc: 'blue', docx: 'blue', odt: 'blue', rtf: 'blue',
  xls: 'green', xlsx: 'green', csv: 'green', ods: 'green',
  ppt: 'orange', pptx: 'orange', odp: 'orange',
  png: 'purple', jpg: 'purple', jpeg: 'purple', gif: 'purple', webp: 'purple', svg: 'purple',
};

// A small sign for a file's format, or for a folder or a link.
export function FileSign({ kind = 'file', name = '' }) {
  const extension = extensionOf(name);
  const known = kind === 'file' && extension && extension.length <= 4;
  return (
    <span className={styles.fileSign} data-color={kind === 'file' ? COLORS[extension] : kind} aria-hidden="true">
      {kind === 'folder' && <IconFolder size={17} />}
      {kind === 'link' && <IconLink size={16} />}
      {kind === 'file' && (known ? extension : <IconPaperclip size={15} />)}
    </span>
  );
}

// "PDF · 1.2 MB"
export const describeFile = ({ name, size }) => (
  [extensionOf(name).toUpperCase() || 'File', formatSize(size)].join(' · ')
);

export const describeFolder = ({ files, size }) => `${countFiles(files)} · ${formatSize(size)}`;

// Loads once it is on screen. Its box always has the same size, so the messages around it don't move.
function Picture({ chatId, file, onOpen }) {
  const button = useRef(null);
  const [seen, setSeen] = useState(false);
  const [broken, setBroken] = useState(false);
  const { url } = useFile(chatId, seen ? file : null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setSeen(true); });
    observer.observe(button.current);
    return () => observer.disconnect();
  }, []);

  return (
    <button ref={button} type="button" className={styles.picture} title={file.name} aria-label={`Open ${file.name}`} onClick={onOpen}>
      {/* The address only exists in this tab, so there is nothing for Next.js to optimize. */}
      {url && !broken ? <img src={url} alt="" onError={() => setBroken(true)} /> : <><IconImage size={20} />{file.name}</>}
    </button>
  );
}

function Card({ sign, name, detail, onOpen }) {
  return (
    <button type="button" className={styles.fileCard} title={name} onClick={onOpen}>
      {sign}
      <span>
        <strong>{name}</strong>
        <small>{detail}</small>
      </span>
    </button>
  );
}

const Deleted = ({ what, by }) => <p className={styles.deletedFile}>{what} deleted by {by}</p>;

// The files and the folder that came with a message. `onOpen` gets a file's ID, or "all" for the folder.
export default function Attachments({ chatId, message: { files, folder }, onOpen }) {
  if (!files.length && !folder) return null;
  const there = files.filter(({ deleted_by }) => !deleted_by);
  const isPicture = ({ type }) => type.startsWith('image/');
  const pictures = there.filter(isPicture);
  return (
    <div className={styles.attachments}>
      {pictures.length > 0 && (
        <div className={styles.pictures}>
          {pictures.map((file) => <Picture key={file.id} chatId={chatId} file={file} onOpen={() => onOpen(file.id)} />)}
        </div>
      )}
      {there.filter((file) => !isPicture(file)).map((file) => (
        <Card key={file.id} sign={<FileSign name={file.name} />} name={file.name} detail={describeFile(file)}
          onOpen={() => onOpen(file.id)} />
      ))}
      {folder?.files > 0 && (
        <Card sign={<FileSign kind="folder" />} name={folder.name} detail={describeFolder(folder)} onOpen={() => onOpen('all')} />
      )}
      {files.filter(({ deleted_by }) => deleted_by).map(({ id, deleted_by }) => <Deleted key={id} what="File" by={deleted_by} />)}
      {folder?.deleted_by && <Deleted what="Folder" by={folder.deleted_by} />}
    </div>
  );
}

// A button that opens the browser's own window for choosing files, or a whole folder.
export function PickButton({ label, hint, icon: Icon, folder, disabled, onPick }) {
  const input = useRef(null);
  function pick({ target }) {
    if (target.files.length) onPick([...target.files]);
    target.value = ''; // The same choice can be made again after it was taken out.
  }
  return (
    <>
      <button type="button" className={styles.pickBtn} title={hint} aria-label={hint} disabled={disabled}
        onClick={() => input.current.click()}><Icon size={15} />{label}</button>
      <input ref={input} type="file" hidden multiple webkitdirectory={folder ? '' : undefined} onChange={pick} />
    </>
  );
}

function Waiting({ sign, name, detail, disabled, onRemove }) {
  return (
    <li className={styles.waitingFile}>
      {sign}
      <span title={name}>{name}</span>
      <small>{detail}</small>
      <button type="button" title="Take out" aria-label={`Take out ${name}`} disabled={disabled} onClick={onRemove}>×</button>
    </li>
  );
}

// What will be sent with the next message, above the text box.
export function AttachedFiles({ attachments, disabled }) {
  const { attached: { files, folder, problems }, progress, remove, cancel } = attachments;
  if (!files.length && !folder && !problems.length) return null;
  return (
    <div className={styles.attachedFiles}>
      {problems.length > 0 && <div className={styles.errorText} role="alert">{problems.map((text) => <div key={text}>{text}</div>)}</div>}
      {(files.length > 0 || folder) && (
        <ul aria-label="Attached">
          {files.map(({ key, name, file }) => (
            <Waiting key={key} sign={<FileSign name={name} />} name={name} detail={formatSize(file.size)}
              disabled={disabled} onRemove={() => remove(key)} />
          ))}
          {folder && (
            <Waiting sign={<FileSign kind="folder" />} name={folder.name} disabled={disabled}
              detail={describeFolder({ files: folder.files.length, size: folder.size })} onRemove={() => remove('folder')} />
          )}
        </ul>
      )}
      {folder?.leftOut.length > 0 && <p className={styles.leftOut}>Left out: {folder.leftOut.join(', ')}</p>}
      {progress !== null && (
        <div className={styles.uploading}>
          <progress value={progress} aria-label="Sending files" />
          <span>{progress < 1 ? `Sending ${Math.floor(progress * 100)}%` : 'Saving…'}</span>
          <button type="button" className={styles.linkBtn} onClick={cancel}>Cancel</button>
        </div>
      )}
    </div>
  );
}
