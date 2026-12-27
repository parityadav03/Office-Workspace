const WORD = '[\\p{L}\\p{N}_]';
const TYPING = new RegExp(`(?<!${WORD})@((?!\\s)[^@]*)$`, 'u');

// Whether a message mentions this person or replies to one of theirs.
export function isForMe({ mine, mentions, reply_to }, me) {
  return !mine && (reply_to?.sender_id === me || mentions.some(({ id }) => id === me));
}

// Splits a text at the people it mentions. Every second part is an @ with a name.
// The server decides who is mentioned, in services/mentions.js. This only finds the same names again.
export function splitMentions(text, people) {
  if (!people.length) return [text];
  const names = people
    .map(({ name }) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);
  return text.split(new RegExp(`(?<!${WORD})(@(?:${names.join('|')}))(?!${WORD})`, 'iu'));
}

// What has been typed after an @, up to the caret, and where that @ is. Names can contain spaces.
export function typedMention(text, caret) {
  const match = text.slice(0, caret).match(TYPING);
  return match && { start: match.index, query: match[1] };
}

// People whose name contains what was typed, those starting with it first.
// Nobody once the only match is written in full.
export function suggestPeople(people, query) {
  const text = query.toLowerCase();
  const found = people.filter(({ name }) => name.toLowerCase().includes(text));
  if (found.length === 1 && found[0].name.length === text.length) return [];
  const starts = ({ name }) => name.toLowerCase().startsWith(text);
  return found.sort((a, b) => starts(b) - starts(a));
}
