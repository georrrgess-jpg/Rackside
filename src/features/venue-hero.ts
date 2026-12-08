/**
 * V15 venue hero art: one sharper image per room (672x504 AVIF, cut from the full-size originals), used where a room
 * is shown big: the unlock reveal, the venue detail card and the match backdrop. The small 560x420 WebP stays for
 * thumbnails. Every use layers the WebP under the AVIF, so a browser that cannot decode AVIF simply shows the WebP.
 */
import { toBlobUrl, art } from '../art';
import { venue } from '../game/data';

const files = import.meta.glob('../assets/hero/*.avif', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const HERO: Record<string, string> = {};
for (const [p, u] of Object.entries(files)) HERO[p.split('/').pop()!.replace('.avif', '')] = u;

const BLOB: Record<string, string> = {};
/** the hero image url for a venue ('' when there is none); a short blob: url in the single-file build */
export function heroUrl(id: string): string {
  const name = venue(id).art.replace('venue_', 'hero_');
  const u = HERO[name];
  if (!u) return '';
  if (!u.startsWith('data:')) return u;
  return (BLOB[name] ??= toBlobUrl(u));
}

/** CSS background: hero, then the thumbnail WebP as the fallback, then a gradient */
export function heroBg(id: string, geom = 'center/cover no-repeat', fallback = 'linear-gradient(160deg,#4f3b72,#171127)'): string {
  const h = heroUrl(id);
  const t = art(venue(id).art);
  return `${h ? `url('${h}') ${geom},` : ''}${t ? `url('${t}') ${geom},` : ''}${fallback}`;
}

const READY = new Map<string, Promise<boolean>>();
/** fetch and decode a room's hero ahead of use; resolves false (never rejects) when it is missing or cannot decode */
export function preloadHero(id: string): Promise<boolean> {
  let p = READY.get(id);
  if (!p) {
    p = new Promise((resolve) => {
      const u = heroUrl(id) || art(venue(id).art);
      if (!u) return resolve(false);
      const im = new Image();
      im.decoding = 'async';
      im.src = u;
      const done = (ok: boolean) => resolve(ok);
      if (typeof im.decode === 'function') im.decode().then(() => done(true), () => done(false));
      else {
        im.onload = () => done(true);
        im.onerror = () => done(false);
      }
    });
    READY.set(id, p);
  }
  return p;
}

/** the hero as a loaded image for canvas work: the AVIF, else the WebP */
export function loadHeroImage(id: string): Promise<HTMLImageElement | null> {
  const tryUrl = (u: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      if (!u) return resolve(null);
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = u;
    });
  return tryUrl(heroUrl(id)).then((im) => im ?? tryUrl(art(venue(id).art)));
}
