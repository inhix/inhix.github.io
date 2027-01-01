import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    /** Shown under Featured next to the blog: the newest three. */
    featured: z.boolean().default(false),
    category: z.string().trim().min(1).optional(),
  }),
});

export const collections = { blog };
