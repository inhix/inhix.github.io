import { getEntry } from 'astro:content';
import { getImage } from 'astro:assets';

/** Settings for the whole site, from src/content/site/settings.yml. The admin page edits them. */
const entry = await getEntry('site', 'settings');
if (!entry) throw new Error('src/content/site/settings.yml is missing.');

export const site = entry.data;

const url = (src: string) => `url("${src}")`;
const portrait =
  site.portrait && (await getImage({ src: site.portrait, width: 256, height: 256, fit: 'cover', format: 'webp', layout: 'none' }));

/** What the themes' CSS needs of it, for <html> */
export const siteStyle = {
  '--site-name': JSON.stringify(site.name),
  '--background-photo': url(site.background.src),
  '--background-photo-phone': url((site.backgroundPhone ?? site.background).src),
  '--portrait': portrait && url(portrait.src),
};
