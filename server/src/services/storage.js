import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, open, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
} from '@aws-sdk/client-s3';

// The two places for shared files: the `storage` folder on this computer, and a private bucket at Backblaze. Both use
// the same names, such as "messages/2026-12/…". FILE_STORAGE in server/.env says which one is in use.
const { STORAGE_DIR, B2_ENDPOINT, B2_BUCKET, B2_KEY_ID, B2_APPLICATION_KEY } = process.env;
const inUse = process.env.FILE_STORAGE || 'folder';
if (!['folder', 'cloud'].includes(inUse)) throw new Error('FILE_STORAGE in server/.env has to be folder or cloud.');

// Outside the server's folder, so that saving a file doesn't restart the server during development.
const STORAGE = path.resolve(STORAGE_DIR || fileURLToPath(new URL('../../../storage', import.meta.url)));
const onDisk = (file) => path.join(STORAGE, file);

// Errors of the library are long, and the first line says it all.
export const report = ({ name, code = name, message }) => console.error(`Shared files: ${code} ${message}`);

export const disk = {
  name: `the folder ${STORAGE}`,
  async check() {}, // It is made when the first file is saved.

  // Saves what comes out of a stream, after the steps in between. Nothing is left of a file that isn't complete.
  async write(file, ...stream) {
    await mkdir(path.dirname(onDisk(file)), { recursive: true });
    try {
      await pipeline(...stream, createWriteStream(onDisk(file)));
    } catch (error) {
      await disk.remove(file);
      throw error;
    }
  },
  async open(file) {
    const handle = await open(onDisk(file));
    const { size } = await handle.stat();
    return { stream: handle.createReadStream(), size };
  },
  async size(file) {
    try {
      return (await stat(onDisk(file))).size;
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  },
  remove: (file) => rm(onDisk(file), { force: true }),
};

function connect() {
  const { origin, hostname } = new URL(B2_ENDPOINT.includes('://') ? B2_ENDPOINT : `https://${B2_ENDPOINT}`);
  const client = new S3Client({
    endpoint: origin,
    region: hostname.split('.')[1], // As in s3.us-east-005.backblazeb2.com
    forcePathStyle: true,
    credentials: { accessKeyId: B2_KEY_ID, secretAccessKey: B2_APPLICATION_KEY },
    // Backblaze speaks the same language as Amazon S3, but doesn't describe these newer checksums.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    // By default it asks before it sends a larger file. That needs a new connection each time and takes much longer.
    expectContinueHeader: false,
    requestHandler: { connectionTimeout: 5000, socketTimeout: 20_000 }, // Without them, it could wait forever.
  });
  const send = (Command, input, options) => client.send(new Command({ Bucket: B2_BUCKET, ...input }), options);
  const statusOf = (error) => error.$metadata?.httpStatusCode;

  return {
    name: `the Backblaze bucket ${B2_BUCKET}`,

    // Fails with what has to be done.
    async check() {
      try {
        await send(ListObjectsV2Command, { MaxKeys: 1 });
      } catch (error) {
        const status = statusOf(error);
        if (status === 404) throw new Error(`Backblaze has no bucket ${B2_BUCKET}. Check B2_BUCKET and B2_ENDPOINT in server/.env.`);
        if (status === 401 || status === 403) {
          throw new Error(`Backblaze doesn’t accept the key for ${B2_BUCKET}. Check B2_KEY_ID, B2_APPLICATION_KEY and B2_BUCKET in server/.env.`);
        }
        throw new Error(`Backblaze can’t be reached (${error.code ?? error.name}). Until it can, files can’t be shared or opened.`);
      }
    },

    // Copies a file from the disk. The library repeats other requests by itself, but it can’t start a file again.
    async save(file, signal) {
      const { size } = await stat(onDisk(file));
      for (let attempt = 1; ; attempt += 1) {
        const content = createReadStream(onDisk(file)).on('error', report);
        try {
          await send(PutObjectCommand, { Key: file, Body: content, ContentLength: size }, { abortSignal: signal });
          return;
        } catch (error) {
          const status = statusOf(error); // None when there was no answer.
          const temporary = !status || status === 408 || status === 429 || status >= 500;
          if (attempt === 3 || !temporary || signal?.aborted) throw error;
        } finally {
          content.destroy();
        }
        await sleep(attempt * 1000, null, { signal });
      }
    },
    async open(file) {
      try {
        const { Body, ContentLength } = await send(GetObjectCommand, { Key: file });
        return { stream: Body, size: ContentLength };
      } catch (error) {
        if (error.name === 'NoSuchKey') error.code = 'ENOENT'; // As on the disk.
        throw error;
      }
    },
    async size(file) {
      try {
        return (await send(HeadObjectCommand, { Key: file })).ContentLength;
      } catch (error) {
        if (statusOf(error) === 404) return null;
        throw error;
      }
    },
    // This only hides it. A rule of the bucket deletes hidden files for good after 30 days.
    remove: (file) => send(DeleteObjectCommand, { Key: file }),
  };
}

const settings = { B2_ENDPOINT, B2_BUCKET, B2_KEY_ID, B2_APPLICATION_KEY };
const missing = Object.keys(settings).filter((name) => !settings[name]);
if (inUse === 'cloud' && missing.length) {
  throw new Error(`FILE_STORAGE is cloud, but ${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} missing in server/.env.`);
}

export const cloud = missing.length ? null : connect();
export const storage = inUse === 'cloud' ? cloud : disk;

// Deletes a file wherever there is a copy of it.
export const removeFile = (file) => Promise.all([disk, cloud].map((place) => place?.remove(file)));

// Does something with each of a list, a few at a time.
export async function eachOf(list, work) {
  const waiting = [...list];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (waiting.length) await work(waiting.shift());
  }));
}
