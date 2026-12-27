const WORD = '[\\p{L}\\p{N}_]';

// The people whose name follows an @ in the text. Upper and lower case don't matter, but it must be the whole name,
// and a longer name wins, so "@Ann Lee" doesn't mention Ann. An @ inside a word, as in an email address, is ignored.
export function findMentions(text, people) {
  const names = people
    .map(({ name }) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(?<!${WORD})@(${names.join('|')})(?!${WORD})`, 'giu');
  const found = new Set(Array.from(text.matchAll(pattern), ([, name]) => name.toLowerCase()));
  return people.filter(({ name }) => found.has(name.toLowerCase()));
}
