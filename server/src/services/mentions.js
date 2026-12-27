const WORD = '[\\p{L}\\p{N}_]';
const EVERYONE = 'Everyone';

// The people whose name follows an @ in the text, or all of them after "@Everyone". Upper and lower case don't matter,
// but it must be the whole name, and a longer name wins, so "@Ann Lee" doesn't mention Ann. An @ inside a word, as in
// an email address, is ignored.
export function findMentions(text, people) {
  const names = [EVERYONE, ...people.map(({ name }) => name)]
    .map((name) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(?<!${WORD})@(${names.join('|')})(?!${WORD})`, 'giu');
  const found = new Set(Array.from(text.matchAll(pattern), ([, name]) => name.toLowerCase()));
  if (found.has(EVERYONE.toLowerCase())) return people;
  return people.filter(({ name }) => found.has(name.toLowerCase()));
}
