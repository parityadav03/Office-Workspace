// Splits a text at its `links`. Every second part is one of them.
// The server finds the links, in services/links.js. This only finds the same ones again.
export function splitLinks(text, links) {
  if (!links.length) return [text];
  const found = links.map((link) => link.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')).sort((a, b) => b.length - a.length);
  return text.split(new RegExp(`(${found.join('|')})`));
}

export const linkAddress = (link) => (/^www\./i.test(link) ? `https://${link}` : link);

// An address without the parts that say nothing about where it goes.
export const shortLink = (url) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
