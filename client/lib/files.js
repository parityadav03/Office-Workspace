// What can be shared in a message. The server checks the same limits, in services/files.js.
const MB = 1024 * 1024;
const LARGEST_FILE = 25 * MB;
const MOST_FILES = 10;
const MOST_IN_FOLDER = 200;
const LARGEST_FOLDER = 100 * MB;
const PROGRAMS = new Set([
  'exe', 'msi', 'msix', 'msixbundle', 'appx', 'appxbundle', 'com', 'scr', 'pif', 'cpl', 'hta', 'lnk', 'jar',
  'apk', 'dmg', 'pkg', 'deb', 'rpm',
]);

// Downloaded packages, generated files and version history. They are huge, and nobody needs them from a chat.
const HEAVY = new Set([
  'node_modules', 'vendor', '.git', '.svn', '.hg', '.next', '.nuxt', '.cache', '.venv', 'venv', '__pycache__',
]);
const CLUTTER = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
// Files with passwords, but not the examples of them.
const isSecret = (name) => /^\.env(\.|$)/i.test(name) && !/\.(example|sample|template|dist)$/i.test(name);

export function extensionOf(name) {
  return name.replace(/[. ]+$/, '').split('.').slice(1).at(-1)?.toLowerCase() ?? '';
}

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const inKB = bytes < 1024 * 1000;
  const size = bytes / (inKB ? 1024 : MB);
  return `${size < 10 ? Math.round(size * 10) / 10 : Math.round(size)} ${inKB ? 'KB' : 'MB'}`;
}

export const countFiles = (count) => `${count} ${count === 1 ? 'file' : 'files'}`;

// What stands for a message: its text or, without any, the names of what it shares.
export function summaryOf({ body, files, folder }) {
  if (body) return body;
  const names = [...files, ...(folder ? [folder] : [])].map(({ name }) => name).filter(Boolean);
  return names.join(', ') || 'Deleted file';
}

// What waits to be sent with the next message. `problems` says why something can't be shared.
export const NOTHING = { files: [], folder: null, problems: [] };

let lastKey = 0;

export function withFiles(attached, picked) {
  const files = [...attached.files];
  const problems = [];
  for (const file of picked) {
    if (PROGRAMS.has(extensionOf(file.name))) problems.push(`${file.name} is a program. Programs can’t be shared.`);
    else if (file.size > LARGEST_FILE) problems.push(`${file.name} is larger than 25 MB.`);
    else if (files.length < MOST_FILES) files.push({ key: lastKey += 1, name: file.name, file });
    else {
      problems.push(`A message can have up to ${MOST_FILES} files. For more, share a folder.`);
      break;
    }
  }
  return { ...attached, files, problems };
}

// `entries` are the files in a folder, each with its `path` from that folder's name on. One without a `file`
// is a folder that wasn't read.
export function withFolder(attached, entries) {
  const refuse = (problem) => ({ ...attached, problems: [problem] });
  if (attached.folder) return refuse('A message can have one folder. Take out the other one first.');
  const leftOut = new Set();
  const files = [];
  for (const { path, file } of entries) {
    const folders = path.split('/');
    const name = folders.pop();
    const heavy = [...folders.slice(1), ...(file ? [] : [name])].find((folder) => HEAVY.has(folder));
    if (heavy) leftOut.add(heavy);
    else if (isSecret(name) || PROGRAMS.has(extensionOf(name))) leftOut.add(name);
    else if (file.size > LARGEST_FILE) leftOut.add(`${name} (larger than 25 MB)`);
    else if (!CLUTTER.has(name)) files.push({ name, folder: folders.join('/'), file });
  }
  const size = files.reduce((sum, { file }) => sum + file.size, 0);
  if (!files.length) return refuse('This folder has no files to share.');
  if (files.length > MOST_IN_FOLDER) return refuse(`This folder has too many files. A folder can have up to ${MOST_IN_FOLDER}.`);
  if (size > LARGEST_FOLDER) return refuse(`This folder has ${formatSize(size)}. A folder can have up to 100 MB.`);
  return { ...attached, folder: { name: files[0].folder.split('/')[0], files, size, leftOut: [...leftOut] }, problems: [] };
}

export function without(attached, key) {
  return {
    files: attached.files.filter((file) => file.key !== key),
    folder: key === 'folder' ? null : attached.folder,
    problems: [],
  };
}

// The files of a dropped folder. It stops once there are too many, and doesn't look into heavy folders.
async function readFolder(top) {
  const entries = [];
  const waiting = [[top, top.name]];
  while (waiting.length && entries.length <= MOST_IN_FOLDER) {
    const [entry, path] = waiting.pop();
    if (!entry.isDirectory) entries.push({ path, file: await new Promise((done, fail) => { entry.file(done, fail); }) });
    else if (entry !== top && HEAVY.has(entry.name)) entries.push({ path });
    else {
      const reader = entry.createReader();
      let part;
      do { // A folder is read in parts. An empty one is the end.
        part = await new Promise((done, fail) => { reader.readEntries(done, fail); });
        waiting.push(...part.map((item) => [item, `${path}/${item.name}`]));
      } while (part.length);
    }
  }
  return entries;
}

// What was dropped: single files, and folders with everything in them.
export async function readDrop({ items }) {
  // The browser only lists them while the drop is being handled, so take them all before waiting for anything.
  const entries = [...items].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
  const files = [];
  const folders = [];
  for (const entry of entries) {
    if (entry.isDirectory) folders.push(await readFolder(entry));
    else files.push(await new Promise((done, fail) => { entry.file(done, fail); }));
  }
  return { files, folders };
}

// Files that were pasted. Text comes first: cells from Excel, for example, arrive as text and as a picture of them.
export function readPaste({ files, types }) {
  if (types.includes('text/plain')) return [];
  const now = new Date().toLocaleString('sv').replaceAll(':', '.'); // Swedish dates sort well: 2026-12-31 18.30.05
  // The browser calls every copied picture "image.png".
  return [...files].map((file) => (file.name === 'image.png' ? new File([file], `Screenshot ${now}.png`, { type: file.type }) : file));
}

const uploads = new WeakMap(); // The upload ID of files that are on the server already, so that a second try is quicker.

// Sends the content of one file. Unlike fetch, this can tell how much of it is through.
function upload(memberId, chatId, file, { signal, onProgress }) {
  return new Promise((resolve, reject) => {
    const failed = (reason) => reject(new Error(reason || `${file.name} couldn’t be sent. Try again, or attach it once more.`));
    const request = new XMLHttpRequest();
    request.open('POST', `/api/conversations/${chatId}/files`);
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.setRequestHeader('x-member-id', memberId);
    request.responseType = 'json';
    request.upload.onprogress = ({ loaded }) => onProgress(loaded);
    request.onload = () => (request.status === 201 ? resolve(request.response.id) : failed(request.response?.error));
    request.onerror = () => failed();
    request.onabort = () => reject(signal.reason);
    signal.addEventListener('abort', () => request.abort(), { once: true });
    if (signal.aborted) reject(signal.reason);
    else request.send(file);
  });
}

// Sends everything that is attached, a few files at a time, and lists it for the message.
export async function uploadAll(memberId, chatId, { files, folder }, { signal, onProgress }) {
  const all = [...files, ...(folder?.files ?? [])];
  const total = all.reduce((sum, { file }) => sum + file.size, 0);
  const through = new Map();
  const failure = new AbortController(); // One that fails stops the others.
  const options = { signal: AbortSignal.any([signal, failure.signal]) };
  let next = 0;

  async function sendNext() {
    while (next < all.length) {
      const { file } = all[next];
      next += 1;
      const progress = (bytes) => {
        through.set(file, Math.min(bytes, file.size));
        onProgress(total ? [...through.values()].reduce((sum, value) => sum + value, 0) / total : 0);
      };
      if (!uploads.has(file)) uploads.set(file, await upload(memberId, chatId, file, { ...options, onProgress: progress }));
      progress(file.size);
    }
  }
  try {
    await Promise.all(Array.from({ length: 4 }, sendNext));
  } catch (error) {
    failure.abort();
    throw error;
  }
  return all.map(({ name, folder: place, file }) => ({ upload: uploads.get(file), name, folder: place }));
}

// After a message couldn't be sent, its uploads may be gone.
export function forgetUploads({ files, folder }) {
  for (const { file } of [...files, ...(folder?.files ?? [])]) uploads.delete(file);
}

// Saves something that is loaded already to the person's downloads.
export function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const LONGEST_TEXT = MB;

function decodeText(data, cut) {
  const decode = (encoding, options) => new TextDecoder(encoding, options).decode(data, { stream: cut });
  if (data[0] === 0xff && data[1] === 0xfe) return decode('utf-16le');
  if (data[0] === 0xfe && data[1] === 0xff) return decode('utf-16be');
  try {
    return decode('utf-8', { fatal: true });
  } catch {
    return decode('windows-1252'); // Older Windows programs.
  }
}

// A text file as it can be shown. `cut` tells that only its first part is.
export async function readText(blob) {
  const cut = blob.size > LONGEST_TEXT;
  const text = decodeText(new Uint8Array(await blob.slice(0, LONGEST_TEXT).arrayBuffer()), cut);
  return { text: text.replace(/\r\n?/g, '\n'), cut };
}
