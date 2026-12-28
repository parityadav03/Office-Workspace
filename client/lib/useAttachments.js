import { useContext, useRef, useState } from 'react';
import { DemoMemberContext } from './api';
import { forgetUploads, NOTHING, readDrop, uploadAll, withFiles, withFolder, without } from './files';

// What is attached to the next message in this chat. Nothing is uploaded before the message is sent.
export function useAttachments(chatId) {
  const me = useContext(DemoMemberContext);
  const [attached, setAttached] = useState(NOTHING);
  const [progress, setProgress] = useState(null); // From 0 to 1 while files are being uploaded.
  const uploading = useRef(null);

  async function drop(dataTransfer) {
    const { files, folders } = await readDrop(dataTransfer);
    setAttached((current) => {
      let next = files.length ? withFiles(current, files) : { ...current, problems: [] };
      for (const entries of folders) {
        const { problems } = next;
        next = withFolder(next, entries);
        next = { ...next, problems: [...problems, ...next.problems] };
      }
      return next;
    });
  }

  // Gives the list for the message.
  async function upload() {
    if (!attached.files.length && !attached.folder) return [];
    uploading.current = new AbortController();
    setProgress(0);
    try {
      return await uploadAll(me, chatId, attached, { signal: uploading.current.signal, onProgress: setProgress });
    } finally {
      setProgress(null);
    }
  }

  return {
    attached,
    progress,
    some: attached.files.length > 0 || Boolean(attached.folder),
    addFiles: (files) => setAttached((current) => withFiles(current, files)),
    // From a folder input, where every file has the path from the chosen folder on.
    addFolder: (files) => setAttached((current) => withFolder(
      current, files.map((file) => ({ path: file.webkitRelativePath, file }))
    )),
    drop,
    remove: (key) => setAttached((current) => without(current, key)),
    upload,
    cancel: () => uploading.current?.abort(),
    // After sending. What was added in the meantime waits for the next message.
    clear: () => setAttached(({ files, folder }) => ({
      files: files.filter((file) => !attached.files.includes(file)),
      folder: folder === attached.folder ? null : folder,
      problems: [],
    })),
    forget: () => forgetUploads(attached),
  };
}
