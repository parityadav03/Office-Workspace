const LONGEST = 2048; // What fits in message_links.
const START = String.raw`(?:https?:\/\/|www\.)`;
const LINK = new RegExp(String.raw`(?<![\p{L}\p{N}_@./-])${START}[^\s<>"“”„«»${'`'}]+`, 'giu');
const COMPLETE = new RegExp(String.raw`^${START}[\p{L}\p{N}[]`, 'iu');
const SENTENCE = '.,;:!?\'’…।';
const BRACKETS = { ')': '(', ']': '[', '}': '{' };

const count = (text, sign) => text.split(sign).length - 1;

// The end of a sentence isn't part of a link, and neither is a bracket that was opened before it.
function withoutEnding(text) {
  const extra = Object.fromEntries(Object.entries(BRACKETS).map(([close, open]) => [close, count(text, close) - count(text, open)]));
  let end = text.length;
  for (; end > 0; end -= 1) {
    const last = text[end - 1];
    if (extra[last] > 0) extra[last] -= 1;
    else if (!SENTENCE.includes(last)) break;
  }
  return text.slice(0, end);
}

export const linkAddress = (link) => (/^www\./i.test(link) ? `https://${link}` : link);

export const withoutLinks = (text) => (
  findLinks(text).sort((a, b) => b.length - a.length).reduce((rest, link) => rest.replaceAll(link, ' '), text)
);

// What a message says besides its links, as a short description of them.
export const textAround = (text) => (
  withoutLinks(text).replace(/\s+/g, ' ').replace(/[\s.,:;(–—-]+$/, '').trim().slice(0, 150)
);

// The links in a text, each as it is written there and only once.
export function findLinks(text) {
  const links = Array.from(text.matchAll(LINK), ([link]) => withoutEnding(link));
  return [...new Set(links)].filter((link) => (
    COMPLETE.test(link) && URL.canParse(linkAddress(link)) && linkAddress(link).length <= LONGEST
  ));
}
