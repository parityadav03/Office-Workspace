const WORD = '[\\p{L}\\p{N}_]';
const TYPING = new RegExp(`(?<!${WORD})@((?!\\s)[^@]*)$`, 'u');

// Mentions all the others in a chat at once. The message then lists each of them.
export const EVERYONE = 'Everyone';

// Whether a message mentions this person or replies to one of theirs.
export function isForMe({ mine, mentions, reply_to }, me) {
  return !mine && (reply_to?.sender_id === me || mentions.some(({ id }) => id === me));
}

// What someone who was mentioned can be called in the text. Company names only count in a shared chat.
export const namesFor = ({ name, company }, shared) => [name, EVERYONE, ...(shared ? [company] : [])];

// Splits a text at the `names` it mentions. Every second part is an @ with a name.
// The server decides who is mentioned, in services/mentions.js. This only finds the same names again.
export function splitMentions(text, names) {
  if (!names.length) return [text];
  const found = [...new Set(names)]
    .map((name) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);
  return text.split(new RegExp(`(?<!${WORD})(@(?:${found.join('|')}))(?!${WORD})`, 'iu'));
}

// What has been typed after an @, up to the caret, and where that @ is. Names can contain spaces.
export function typedMention(text, caret) {
  const match = text.slice(0, caret).match(TYPING);
  return match && { start: match.index, query: match[1] };
}

// Those whose name contains what was typed, the ones starting with it first.
// Nothing once the only match is written in full.
export function suggest(options, query) {
  const text = query.toLowerCase();
  const found = options.filter(({ name }) => name.toLowerCase().includes(text));
  if (found.length === 1 && found[0].name.length === text.length) return [];
  const starts = ({ name }) => name.toLowerCase().startsWith(text);
  return found.sort((a, b) => starts(b) - starts(a));
}
