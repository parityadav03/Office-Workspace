import 'dotenv/config';
import { pool } from './db.js';
import { cloud, disk, eachOf, storage } from './services/storage.js';

// Copies shared files that are missing in the place that is in use from the other place. Needed after FILE_STORAGE was
// changed, or when files were put into the storage folder by hand. It deletes nothing and can be run again.
if (!cloud) {
  console.error('Fill in all B2_ settings in server/.env first.');
  process.exit(1);
}

try {
  await cloud.check();
  const from = storage === cloud ? disk : cloud;
  const [files] = await pool.query(
    `SELECT file_path, size_bytes FROM message_attachments WHERE deleted_at IS NULL
     UNION SELECT file_path, size_bytes FROM message_uploads WHERE created_at IS NOT NULL`
  );
  const lost = [];
  let copied = 0;
  await eachOf(files, async ({ file_path, size_bytes }) => {
    const complete = async (place) => (await place.size(file_path)) === Number(size_bytes);
    if (await complete(storage)) return;
    if (!(await complete(from))) lost.push(file_path);
    else {
      if (storage === cloud) await cloud.save(file_path);
      else await disk.write(file_path, (await cloud.open(file_path)).stream);
      copied += 1;
      console.log(`Copied ${file_path}`);
    }
  });
  console.log(`${files.length - lost.length} of ${files.length} shared files are in ${storage.name}. ${copied} of them were copied now.`);
  if (lost.length) console.log(`Not found in either place:\n${lost.join('\n')}`);
} catch (error) {
  console.error(error.message || error);
  process.exitCode = 1;
}
await pool.end();
