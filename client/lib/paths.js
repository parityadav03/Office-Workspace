// The address of a chat, of a message in it, or of a file that came with that message. The file "all" is its folder.
export function chatPath(id, { message, file } = {}) {
  const query = new URLSearchParams({ conversation: id });
  if (message) query.set('message', message);
  if (file) query.set('file', file);
  return `/messages?${query}`;
}
