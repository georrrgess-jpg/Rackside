/** Art registry. Hosted builds emit hashed files; the artifact build inlines them. */
const files = import.meta.glob('./assets/art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const ART: Record<string, string> = {};
for (const [path, url] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace('.webp', '');
  ART[name] = url;
}

/**
 * In the single-file build every image is a base64 data: URL of tens to hundreds of KB. Screens are
 * rendered as HTML strings, so each visit re-parsed megabytes of those strings (Club and Career carried
 * 1.2–1.6 MB of markup, up to 0.85 s per visit at 4x CPU throttle). Each image is turned into a short
 * blob: URL once, on first use; the browser then also keeps one decoded copy per image.
 */
const BLOB: Record<string, string> = {};
/** a base64 data: URL as a short blob: URL (falls back to the data URL itself) */
export function toBlobUrl(data: string): string {
  try {
    const comma = data.indexOf(',');
    const meta = data.slice(5, comma);
    if (!meta.endsWith(';base64') || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') return data;
    const bin = atob(data.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: meta.slice(0, -7) || 'image/webp' }));
  } catch {
    return data;
  }
}

export function art(name: string): string {
  const u = ART[name];
  if (!u) return '';
  if (!u.startsWith('data:')) return u;
  return (BLOB[name] ??= toBlobUrl(u));
}

/** CSS background with a gradient fallback when an image is missing or still loading. */
export function bg(name: string, fallback = 'linear-gradient(160deg,#4f3b72,#171127)'): string {
  const u = art(name);
  return u ? `url('${u}') center/cover no-repeat, ${fallback}` : fallback;
}
