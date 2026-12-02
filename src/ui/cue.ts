import type { Item } from '../game/data';
import { cueMarkup, cueTier } from '../render/cuemodel';

/**
 * Finished cue artwork for the Cue Locker, from the same model the match renders:
 * bumper, butt cap, sleeve, rings, linen wrap, forearm inlays, joint collar, maple shaft, ferrule and tip.
 * The material tier (plain, standard, premium, legendary) follows the item's price or how it is earned.
 * Butt at the left, tip at the right; the cue is drawn a little thicker than life so inlays read at thumbnail size.
 */
export function cueSvg(it: Item, cls = 'cue-art'): string {
  const c = it.colors ?? { butt: '#5a3420', wrap: '#2a1810', shaft: '#e9c98f', accent: '#c48a4a' };
  const uid = `q${it.id.replace(/[^a-z0-9]/gi, '')}`;
  const { body, h } = cueMarkup({ butt: c.butt, wrap: c.wrap, shaft: c.shaft, accent: c.accent, accent2: c.accent2 }, it.pattern, { len: 400, tipHalf: 3.6, buttHalf: 11, pad: 3 }, uid, cueTier(it));
  // keep the 400 x 40 frame the locker layout expects
  const dy = (40 - h) / 2;
  return `<svg class="${cls}" viewBox="0 0 400 40" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><g transform="translate(0 ${dy})">${body}</g></svg>`;
}
