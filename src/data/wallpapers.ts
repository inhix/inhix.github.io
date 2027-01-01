import type { ImageMetadata } from 'astro';

/**
 * Wallpapers for the iOS 6 theme: Apple's own files from the system software
 * of the iPhone, in their original size. They belong to Apple, or to the
 * photographers it licensed them from.
 */
const files = import.meta.glob<ImageMetadata>('../assets/wallpapers/*.webp', { eager: true, import: 'default' });

const groups = {
  'iOS 6': {
    ripples: 'Ripples',
    beach: 'Beach',
    grass: 'Grass',
    'palm-fronds': 'Palm Fronds',
    'coral-triangles': 'Coral Triangles',
    'interlocking-circles': 'Interlocking Circles',
  },
  'iOS 4 and 5': {
    'water-drops': 'Water Drops',
    wave: 'Wave',
    mountains: 'Blue Mountains',
    'maple-leaves': 'Maple Leaves',
    'wood-rings': 'Wood Rings',
    denim: 'Denim',
    cobblestones: 'Cobblestones',
    slate: 'Black Slate',
    pinstripes: 'Pinstripes',
    blossoms: 'Blossoms',
    lights: 'Blue Lights',
    camouflage: 'Pink Camouflage',
  },
  'iPhone OS 1': {
    earth: 'Earth',
    'water-lily': 'Water Lily',
    'peacock-feather': 'Peacock Feather',
    carving: 'Māori Carving',
    pebbles: 'Pebbles',
    'tree-frog': 'Tree Frog',
    monarch: 'Monarch Butterfly',
    'starry-night': 'The Starry Night',
    'mona-lisa': 'Mona Lisa',
  },
};

export const wallpaperGroups = Object.entries(groups).map(([system, names]) => ({
  system,
  wallpapers: Object.entries(names).map(([id, name]) => ({
    id,
    name,
    image: files[`../assets/wallpapers/${id}.webp`],
  })),
}));

/** What iOS 6 came with; ios6.css has it too. */
export const defaultWallpaper = 'ripples';
export const wallpaperStorageKey = 'wallpaper';
