// Stand-in photographs from Unsplash. The first twelve start on the drive, the rest can be saved to it.
export const STORED = ['santorini', 'canoe', 'bruges', 'canyon', 'camp', 'falls', 'lake', 'valley', 'summit', 'coast', 'walrus', 'gorge'];
export const EXTRA = ['jellyfish', 'strawberries', 'puppy', 'cow', 'camera', 'lighthouse', 'pug', 'shingle'];
export const PHOTOS = [...STORED, ...EXTRA];
export const src = (id) => `${import.meta.env?.BASE_URL ?? '/'}img/${id}.webp`;
export const fileName = (id) => `${id}.jpg`;
