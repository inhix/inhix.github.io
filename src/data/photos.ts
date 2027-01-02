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
  /** The name is only its number. */
  isUntitled: boolean;
  /** Alone in its row, large or small, or one of two */
  size: Size;
  /** Shown with the photo when it is opened. */
  description?: string;
}

type Size = 'large' | 'small' | 'pair';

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

/**
 * Where each photo goes in Modern. The rows say how many photos each has: 1 for
 * a large one, 1s for a smaller one, 2 for a pair. They start over at the end.
 * A photo that is left without its partner gets a row to itself.
 */
function arrange(count: number, rows: string) {
  const pattern = rows.match(/1s|1|2/g) ?? ['1', '2', '1s', '2'];
  const sizes: Size[] = [];
  for (let row = 0; sizes.length < count; row++) {
    const kind = pattern[row % pattern.length];
    if (kind === '2' && count - sizes.length > 1) sizes.push('pair', 'pair');
    else sizes.push(kind === '1' ? 'large' : 'small');
  }
  return sizes;
}

const projects = (await getCollection('projects')).sort(
  (a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name),
);

/** The projects from src/content/projects, without those that have no photos yet. */
export const albums: Album[] = await Promise.all(
  projects
    .filter(({ data }) => data.photos.length > 0)
    .map(async ({ id, data: { name, description, rows, photos } }) => ({
      id,
      name,
      description,
      photos: await Promise.all(
        photos.map(async ({ src, title, description }, index) => ({
          name: title || `Photo ${index + 1}`,
          isUntitled: !title,
          size: arrange(photos.length, String(rows ?? ''))[index],
          description,
          width: src.width,
          height: src.height,
          thumbnail: await resized(src, sizes.thumbnail),
          full: await resized(src, sizes.full),
        })),
      ),
    })),
);
