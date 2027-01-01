import beach from '../assets/wallpapers/beach.webp';
import clownfish from '../assets/wallpapers/clownfish.webp';
import earth from '../assets/wallpapers/earth.webp';
import grass from '../assets/wallpapers/grass.webp';
import ripples from '../assets/wallpapers/ripples.webp';
import waterDrops from '../assets/wallpapers/water-drops.webp';

/**
 * The best-known wallpapers of iOS 1 to 6, for the iOS 6 theme: Apple's own
 * files from the system software of the iPhone, in their original size. The
 * clownfish was on the iPhone Apple presented in 2007, but came out with iOS 16.
 * They belong to Apple, or to the photographers it licensed them from.
 */
export const wallpapers = [
  { id: 'ripples', name: 'Ripples', image: ripples },
  { id: 'water-drops', name: 'Water Drops', image: waterDrops },
  { id: 'earth', name: 'Earth', image: earth },
  { id: 'clownfish', name: 'Clownfish', image: clownfish },
  { id: 'beach', name: 'Beach', image: beach },
  { id: 'grass', name: 'Grass', image: grass },
];

/** What iOS 6 came with; ios6.css has it too. */
export const defaultWallpaper = 'ripples';
export const wallpaperStorageKey = 'wallpaper';
