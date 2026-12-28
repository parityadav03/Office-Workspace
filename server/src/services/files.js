import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { parseId, pool } from '../db.js';
import { check } from './checks.js';
import { cloud, disk, eachOf, removeFile, report, storage } from './storage.js';

// The message box has the same limits, in client/lib/files.js.
const MB = 1024 * 1024;
const LARGEST_FILE = 25 * MB;
const MOST_FILES = 10;
const MOST_IN_FOLDER = 200;
const LARGEST_FOLDER = 100 * MB;
const PROGRAMS = new Set([
  'exe', 'msi', 'msix', 'msixbundle', 'appx', 'appxbundle', 'com', 'scr', 'pif', 'cpl', 'hta', 'lnk', 'jar',
  'apk', 'dmg', 'pkg', 'deb', 'rpm',
]);

const HEAD = 4096; // How much of a file is looked at to tell what it is.
const SIGNATURES = [
  ['image/png', '89504e470d0a1a0a'],
  ['image/jpeg', 'ffd8ff'],
  ['image/gif', '47494638'],
  ['application/pdf', '255044462d'],
];

// What a file is by its content. Its name can say anything, and only what can be shown safely is told apart.
function typeOf(head) {
  const hex = head.toString('hex', 0, 16);
  const known = SIGNATURES.find(([, start]) => hex.startsWith(start));
  if (known) return known[0];
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  // Text has no control characters, except in UTF-16. Windows marks that with these two bytes.
  const utf16 = hex.startsWith('fffe') || hex.startsWith('feff');
  const control = head.some((byte) => byte < 9 || (byte > 13 && byte < 32 && byte !== 27));
  return utf16 || !control ? 'text/plain' : 'application/octet-stream';
}

// Tells the person to try again, and the terminal why.
function notNow(error, message) {
  report(error);
  check(false, message, 503);
}

// Saves a request's body as a file that belongs to no message yet, and returns its ID. `signal` stops it halfway.
export async function saveUpload(request, { memberId, signal }) {
  const tooLarge = 'A file can have up to 25 MB.';
  check(!(Number(request.headers['content-length']) > LARGEST_FILE), tooLarge, 413);

  const file_path = `messages/${new Date().toISOString().slice(0, 7)}/${randomUUID()}`;
  let size_bytes = 0;
  let head = Buffer.alloc(0);
  await disk.write(file_path, request, async function* look(chunks) {
    for await (const chunk of chunks) {
      size_bytes += chunk.length;
      check(size_bytes <= LARGEST_FILE, tooLarge, 413);
      if (head.length < HEAD) head = Buffer.concat([head, chunk.subarray(0, HEAD - head.length)]);
      yield chunk;
    }
  });
  // From here on, the clean-up below takes care of the file, even if the rest goes wrong.
  const now = new Date();
  const [{ insertId }] = await pool.query(
    'INSERT INTO message_uploads (member_id, file_path, mime_type, size_bytes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    [memberId, file_path, typeOf(head), size_bytes, now, now]
  );
  if (storage === cloud) {
    try {
      await cloud.save(file_path, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      notNow(error, 'Files can’t be saved right now. Try again in a moment.');
    } finally {
      await disk.remove(file_path).catch(report);
    }
  }
  return String(insertId);
}

// The content of a shared file as { stream, size }.
export async function openFile(file_path) {
  try {
    return await storage.open(file_path);
  } catch (error) {
    check(error.code !== 'ENOENT', 'This file is missing on the server.', 404);
    notNow(error, 'This file can’t be opened right now. Try again in a moment.');
  }
}

const HOUR = 60 * 60 * 1000;

// Deletes files that belong to no message: those deleted in a chat, which have no `created_at` here, and uploads that
// weren't sent within a day. The extra hour keeps it away from an upload that is just being sent.
export async function clearUploads() {
  const [files] = await pool.query(
    'SELECT id, file_path FROM message_uploads WHERE created_at IS NULL OR created_at < ?', [new Date(Date.now() - 25 * HOUR)]
  );
  await eachOf(files, async ({ id, file_path }) => {
    try {
      await removeFile(file_path);
      await pool.query('DELETE FROM message_uploads WHERE id = CAST(? AS UNSIGNED)', [id]);
    } catch (error) {
      report(error); // The file stays in the list for the next time.
    }
  });
}

// These characters can make a name look like it has another ending.
const cleanName = (name) => (typeof name === 'string' ? name.replace(/[\u202a-\u202e\u2066-\u2069]/g, '') : '');
const isName = (name) => name.trim() !== '' && name.length <= 255 && !/^\.{1,2}$|[\p{Cc}/\\]/u.test(name);
// Windows ignores dots and spaces at the end of a name.
const extensionOf = (name) => name.replace(/[. ]+$/, '').split('.').slice(1).at(-1)?.toLowerCase();

// The files listed for a new message: { upload, name } or, from a folder, also `folder`, the path it was in.
export function checkFiles(list = []) {
  check(Array.isArray(list), 'Invalid list of files');
  const files = list.map((file) => ({
    upload: parseId(file?.upload),
    name: cleanName(file?.name),
    folder: file?.folder == null ? null : cleanName(file.folder),
  }));
  const inFolder = files.filter(({ folder }) => folder !== null);
  check(files.length - inFolder.length <= MOST_FILES, `A message can have up to ${MOST_FILES} files.`);
  check(inFolder.length <= MOST_IN_FOLDER, `A folder can have up to ${MOST_IN_FOLDER} files.`);
  check(new Set(inFolder.map(({ folder }) => folder.split('/')[0])).size <= 1, 'Send one folder at a time.');
  check(new Set(files.map(({ upload }) => upload)).size === files.length, 'Invalid list of files');
  for (const { upload, name, folder } of files) {
    check(upload, 'Invalid list of files');
    check(isName(name) && (folder === null || (folder.length <= 1000 && folder.split('/').every(isName))),
      'A file has a name that can’t be used.');
    check(!PROGRAMS.has(extensionOf(name)), `${name} is a program. Programs can’t be shared.`);
  }
  return files;
}

// Moves uploads of this person into their new message. The files stay where they are.
export async function attachFiles(db, files, { conversationId, messageId, memberId, now }) {
  if (!files.length) return;
  const ids = files.map(({ upload }) => upload);
  const [rows] = await db.query(
    `SELECT id, file_path, mime_type, size_bytes FROM message_uploads
     WHERE id IN (${ids.map(() => 'CAST(? AS UNSIGNED)').join(', ')}) AND member_id = CAST(? AS UNSIGNED)
       AND created_at > ? FOR UPDATE`,
    [...ids, memberId, new Date(now - 24 * HOUR)]
  );
  const uploads = new Map(rows.map((row) => [row.id, row]));
  check(uploads.size === ids.length, 'A file is no longer on the server. Attach it again.', 409);
  const folderSize = files.reduce((sum, { upload, folder }) => (
    folder === null ? sum : sum + Number(uploads.get(upload).size_bytes)
  ), 0);
  check(folderSize <= LARGEST_FOLDER, 'A folder can have up to 100 MB.');

  await db.query(
    `INSERT INTO message_attachments
     (conversation_id, message_id, file_name, folder, file_path, mime_type, size_bytes, created_at, updated_at) VALUES ?`,
    [files.map(({ upload, name, folder }) => {
      const { file_path, mime_type, size_bytes } = uploads.get(upload);
      return [conversationId, messageId, name, folder, file_path, mime_type, size_bytes, now, now];
    })]
  );
  await db.query('DELETE FROM message_uploads WHERE id IN (?)', [ids]);
}

const AT_ONCE = 12;
const MOST_AHEAD = 30 * MB;

// The whole content of a file. One that breaks off halfway is fetched again.
async function contentOf(file_path, attempt = 1) {
  const { stream } = await storage.open(file_path);
  try {
    return await buffer(stream);
  } catch (error) {
    if (attempt === 3) throw error;
    return contentOf(file_path, attempt + 1);
  }
}

// Gives the files in their order, with their content as `data`. The next ones are on their way already, because in the
// cloud each of them takes a moment. A file that has just been deleted has no data.
async function* readAhead(files) {
  const waiting = [...files];
  const coming = [];
  let bytes = 0;
  while (waiting.length || coming.length) {
    while (waiting.length && coming.length < AT_ONCE && (!coming.length || bytes + waiting[0].size <= MOST_AHEAD)) {
      const file = waiting.shift();
      const data = contentOf(file.file_path);
      data.catch(() => {}); // It matters when it is this file's turn.
      coming.push({ file, data });
      bytes += file.size;
    }
    const { file, data } = coming.shift();
    yield { ...file, data: await data.catch((error) => { if (error.code !== 'ENOENT') throw error; }) };
    bytes -= file.size;
  }
}

const deflate = promisify(zlib.deflateRaw);

function zipDate(date) {
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  return { day, time };
}

// The parts of a .zip with these files, one after the other. A file that has just been deleted is left out.
// Each has a `name` that includes its folder, a `file_path` and a `size`. The format is described in PKWARE's APPNOTE, sections 4.3.7 to 4.3.16.
async function* zip(files, date) {
  const { day, time } = zipDate(date);
  const list = [];
  let offset = 0;
  for await (const { name, data } of readAhead(files)) {
    if (!data) continue;
    const packed = await deflate(data);
    const label = Buffer.from(name.replace(/[<>:"|?*]/g, '_')); // Windows can't unpack these characters.

    // Both headers share this part, from the version to the length of the name.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x0800, 2); // The name is in UTF-8.
    common.writeUInt16LE(8, 4);
    common.writeUInt16LE(time, 6);
    common.writeUInt16LE(day, 8);
    common.writeUInt32LE(zlib.crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(label.length, 22);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    common.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    list.push(entry, label);

    yield Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), common, label]);
    yield packed;
    offset += 30 + label.length + packed.length;
  }

  const entries = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(list.length / 2, 8);
  end.writeUInt16LE(list.length / 2, 10);
  end.writeUInt32LE(entries.length, 12);
  end.writeUInt32LE(offset, 16);
  yield Buffer.concat([entries, end]);
}

// A .zip with these files as a stream. Its first part is ready then, so if nothing can be read, it can still be told.
export async function openFolder(files, date) {
  const parts = zip(files, date);
  try {
    const { value } = await parts.next();
    return Readable.from((async function* all() {
      yield value;
      yield* parts;
    })());
  } catch (error) {
    notNow(error, 'This folder can’t be downloaded right now. Try again in a moment.');
  }
}
