import { getCollection } from 'astro:content';

/** All posts but the drafts, newest first. Drafts show while developing. */
export async function getPosts() {
  const posts = await getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const slugify = (name: string) =>
  name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

/** The categories in use, by name, with how many posts each has. */
export async function getCategories() {
  const categories = new Map<string, { name: string; slug: string; count: number }>();
  for (const { data } of await getPosts()) {
    if (!data.category) continue;
    const slug = slugify(data.category);
    const category = categories.get(slug) ?? { name: data.category, slug, count: 0 };
    category.count += 1;
    categories.set(slug, category);
  }
  return [...categories.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Up to 3 featured posts and the 5 newest others, without the one being read. */
export async function columnPosts(current?: string) {
  const posts = (await getPosts()).filter(({ id }) => id !== current);
  const featured = posts.filter(({ data }) => data.featured).slice(0, 3);
  const latest = posts.filter((post) => !featured.includes(post)).slice(0, 5);
  return { featured, latest };
}

export const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export const formatDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
