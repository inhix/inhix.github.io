import beach from '../assets/wallpapers/beach.webp';
import earth from '../assets/wallpapers/earth.webp';
import peacockFeather from '../assets/wallpapers/peacock-feather.webp';
import ripples from '../assets/wallpapers/ripples.webp';
import waterDrops from '../assets/wallpapers/water-drops.webp';
import waterLily from '../assets/wallpapers/water-lily.webp';

/**
 * The best-known wallpapers of iOS 1 to 6, for the iOS 6 theme: Apple's own
 * files from the system software of the iPhone, in their original size. They
 * belong to Apple, or to the photographers it licensed them from.
 */
export const wallpapers = [
  { id: 'ripples', name: 'Ripples', image: ripples },
  { id: 'water-drops', name: 'Water Drops', image: waterDrops },
  { id: 'earth', name: 'Earth', image: earth },
  { id: 'water-lily', name: 'Water Lily', image: waterLily },
  { id: 'beach', name: 'Beach', image: beach },
  { id: 'peacock-feather', name: 'Peacock', image: peacockFeather },
];

/** What iOS 6 came with; ios6.css has it too. */
export const defaultWallpaper = 'ripples';
export const wallpaperStorageKey = 'wallpaper';
