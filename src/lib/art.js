const files = import.meta.glob('../assets/art/*.webp', { eager: true, query: '?url', import: 'default' });
export const art = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.match(/([\w-]+)\.webp$/)[1], url]));

// The Yarnery logo, cut out of the owner's own artwork.
const logos = import.meta.glob('../assets/logo/*.webp', { eager: true, query: '?url', import: 'default' });
export const logo = Object.fromEntries(Object.entries(logos).map(([path, url]) => [path.match(/([\w-]+)\.webp$/)[1], url]));
