import { getCollection } from 'astro:content';
import { getImage } from 'astro:assets';
import photography from './photography.json';

/** What draws a photo. See Photo.astro. */
export interface Picture {
  /** Small, for the grids. */
  thumbnail: string;
  /** Large, for the viewer. */
  full: string;
  width: number;
  height: number;
}

export interface Photo extends Picture {
  name: string;
  /** Shown with the photo when it is opened. */
  description?: string;
}

/** One project: a folder on the photography page, with a page of its own. */
export interface Album {
  /** Its file's name, used in the address: /photography/<id>/ */
  id: string;
  name: string;
  description?: string;
  /** The first photo is the cover. */
  photos: Photo[];
}

/** Shown above the projects on the photography page. Empty for none. */
export const photographyIntro = photography.intro ?? '';

/** How large a photo gets, counting its longer side. */
const sizes = { thumbnail: 720, full: 2000 };

async function resized(src: ImageMetadata, longest: number) {
  const scale = Math.min(1, longest / Math.max(src.width, src.height));
  const { src: url } = await getImage({
    src,
    width: Math.round(src.width * scale),
    height: Math.round(src.height * scale),
    format: 'webp',
    layout: 'none',
  });
  return url;
}

const projects = (await getCollection('projects')).sort(
  (a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name),
);

/** The projects from src/content/projects, without those that have no photos yet. */
export const albums: Album[] = await Promise.all(
  projects
    .filter(({ data }) => data.photos.length > 0)
    .map(async ({ id, data: { name, description, photos } }) => ({
      id,
      name,
      description,
      photos: await Promise.all(
        photos.map(async ({ src, title, description }, index) => ({
          name: title || `Photo ${index + 1}`,
          description,
          width: src.width,
          height: src.height,
          thumbnail: await resized(src, sizes.thumbnail),
          full: await resized(src, sizes.full),
        })),
      ),
    })),
);
