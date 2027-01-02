/** What people may write, and how it is cleaned up. */
export const maxName = 30;
export const maxBody = 2000;

/** Invisible characters, and those that turn the reading direction around */
const hidden = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;

export function cleanBody(value: unknown) {
  if (typeof value !== 'string') return;
  const body = value
    .replace(/\r\n?/g, '\n')
    .replace(hidden, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (body && body.length <= maxBody) return body;
}

export function cleanName(value: unknown) {
  if (typeof value !== 'string') return;
  const name = value.normalize('NFKC').replace(/\s+/g, ' ').trim();
  // Letters of any alphabet; starts with a letter or a number, and may end with a dot, like Jonas K.
  if (name.length <= maxName && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]*[\p{L}\p{M}\p{N}.]$/u.test(name)) return name;
}

/** Letters that look alike in Latin and Cyrillic, and numbers used as letters */
const lookalikes: Record<string, string> = {
  а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', і: 'l', ј: 'j', к: 'k', м: 'm', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x',
  i: 'l', '1': 'l', '0': 'o', '3': 'e', '4': 'a', '5': 's', '7': 't', ı: 'l',
};

/** The same for names that look the same, so nobody can pass as somebody else. */
export function nameKey(name: string) {
  return [...name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')]
    .map((letter) => lookalikes[letter] ?? letter)
    .join('');
}

const reserved = ['admin', 'administrator', 'author', 'moderator', 'owner'];

export function isReserved(name: string, author: string) {
  const key = nameKey(name);
  const [first = author] = author.split(' ');
  return key.includes(nameKey(author)) || [first, ...reserved].some((other) => nameKey(other) === key);
}
