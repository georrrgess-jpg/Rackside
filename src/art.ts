/** Art registry. Hosted builds emit hashed files; the artifact build inlines them. */
const files = import.meta.glob('./assets/art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const ART: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace('.webp', '');
  ART[name] = url;
}

export function art(name: string): string {
  return ART[name] ?? '';
}

/** CSS background with a gradient fallback when an image is missing or still loading. */
export function bg(name: string, fallback = 'linear-gradient(160deg,#4f3b72,#171127)'): string {
  const u = art(name);
  return u ? `url('${u}') center/cover no-repeat, ${fallback}` : fallback;
}
