const WORD = '[\\p{L}\\p{N}_]';
const EVERYONE = 'Everyone';

// Which of the `people` in a chat the `sender` alerts: those whose name follows an @ in the text, everyone from a
// company named that way when the chat has more than one, or all of them after "@Everyone". Upper and lower case don't
// matter, but it must be the whole name, and a longer name wins, so "@Ann Lee" doesn't mention Ann. An @ inside a word,
// as in an email address, is ignored.
export function findMentions(text, people, sender) {
  const others = people.filter(({ id }) => id !== sender);
  const companies = [...new Set(people.map(({ company }) => company))];
  const shared = companies.length > 1;
  const names = [EVERYONE, ...(shared ? companies : []), ...others.map(({ name }) => name)]
    .map((name) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
    .sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(?<!${WORD})@(${names.join('|')})(?!${WORD})`, 'giu');
  const found = new Set(Array.from(text.matchAll(pattern), ([, name]) => name.toLowerCase()));
  const named = (name) => found.has(name.toLowerCase());
  if (named(EVERYONE)) return others;
  return others.filter(({ name, company }) => named(name) || (shared && named(company)));
}
