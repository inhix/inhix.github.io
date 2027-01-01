import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: ({ image }) => z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    /** Shown under Featured next to the blog: the newest three. */
    featured: z.boolean().default(false),
    category: z.string().trim().min(1).optional(),
    /** A photo above the text. */
    cover: image().optional(),
    /** What the cover shows, for people who can't see it. */
    coverAlt: z.string().default(''),
  }),
});

export const collections = { blog };
