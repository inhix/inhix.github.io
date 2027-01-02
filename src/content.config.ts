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
    /** Kept off the site until it is ready. */
    draft: z.boolean().default(false),
    /** A photo above the text. */
    cover: image().optional(),
    /** What the cover shows, for people who can't see it. */
    coverAlt: z.string().default(''),
  }),
});

/** The photography projects. A file's name is the project's address. */
const projects = defineCollection({
  loader: glob({ pattern: '**/*.yml', base: './src/content/projects' }),
  schema: ({ image }) => z.object({
    name: z.string(),
    description: z.string().optional(),
    /** Lowest first. */
    order: z.number().default(0),
    /** The rows in Modern, from the top; see arrange in data/photos.ts. */
    rows: z.array(z.enum(['large', 'small', 'pair'])).nullish(),
    /** The first photo is the cover. */
    photos: z
      .array(z.object({ src: image(), title: z.string().optional(), description: z.string().optional() }))
      .default([]),
  }),
});

/** A single file: settings for the whole site. */
const site = defineCollection({
  loader: glob({ pattern: '*.yml', base: './src/content/site' }),
  schema: ({ image }) => z.object({
    name: z.string(),
    greeting: z.string(),
    /** User names. Without one, its link is left out. */
    instagram: z.string().optional(),
    github: z.string().optional(),
    linkedin: z.string().optional(),
    /** For the Email me app of the phone themes, which is left out without one */
    email: z.string().trim().optional(),
    /** Behind the home page of Modern, and About me in Windows Phone */
    background: image(),
    /** The same, upright */
    backgroundPhone: image().optional(),
    /** For the contact card in iOS 6 */
    portrait: image().optional(),
    /** For search engines */
    description: z.string(),
    blogDescription: z.string(),
    aboutDescription: z.string(),
  }),
});

export const collections = { blog, projects, site };
