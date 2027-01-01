/** Drawn stand-ins, to be replaced by real photos. */
export interface PlaceholderScene {
  name: string;
  sky: [string, string];
  sun: [number, number];
  far: string;
  near: string;
}

export const photos: PlaceholderScene[] = [
  { name: 'Morning', sky: ['#2f6fa8', '#f3d9b1'], sun: [220, 62], far: '#5b7f95', near: '#2c4a52' },
  { name: 'Dusk', sky: ['#40325f', '#f08a5d'], sun: [92, 84], far: '#6d4563', near: '#2b2138' },
  { name: 'Valley', sky: ['#7fb7d6', '#e9f3f2'], sun: [60, 46], far: '#84a98c', near: '#3f6b4f' },
  { name: 'Fog', sky: ['#8d99a6', '#dfe3e6'], sun: [170, 48], far: '#a3adb6', near: '#59646e' },
  { name: 'Night', sky: ['#14213d', '#41608f'], sun: [236, 42], far: '#24365c', near: '#0c1428' },
  { name: 'Dunes', sky: ['#e2a03f', '#fbe8b8'], sun: [132, 54], far: '#bd6b3c', near: '#6e3423' },
];
