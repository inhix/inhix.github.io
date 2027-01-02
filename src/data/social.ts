import { site } from './site';

/** In the order that every theme shows them */
const networks = [
  { id: 'github', label: 'GitHub', url: 'https://github.com/*' },
  { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/*/' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/*/' },
] as const;

/** From "name", "@name" or the whole address of the profile */
const userName = (text = '') => text.trim().replace(/[?#].*$/, '').split('/').filter(Boolean).at(-1)?.replace(/^@/, '');

/** Profile links, shown on the home page, in the footer and, in the phone themes, in About me. */
export const social = networks.flatMap(({ id, label, url }) => {
  const name = userName(site[id]);
  return name ? [{ id, label, name, href: url.replace('*', encodeURI(decodeURI(name))) }] : [];
});

const email = site.email ? [{ id: 'email' as const, label: 'Email me', href: `mailto:${site.email}` }] : [];
const isLast = ({ id }: { id: string }) => id === 'instagram';

/** The same with the email address before Instagram, for the home page of the phone themes */
export const contacts = [...social.filter((link) => !isLast(link)), ...email, ...social.filter(isLast)];
