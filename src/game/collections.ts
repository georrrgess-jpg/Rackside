/**
 * Shop collections (owner: Shop/Catalog): the V12, V13 and V17 coin cosmetics grouped into themed outfits, so the
 * shop can show them as sets, with completion progress ("2 of 4 owned"). A collection is a list of item ids;
 * it adds nothing to the economy and an item belongs to at most one collection. (Item.set is a different
 * thing: the Club's pinned decor ledgers.)
 */
import { ITEMS, item, type Item } from './data';
import { V12_ITEMS } from './chapters-v12';
import { V13_SHOP_ITEMS } from './chapters-v13-items';
import { V17_ITEMS } from './chapters-v17-items';
import { V20_ITEMS } from './chapters-v20-items';

export interface Collection {
  id: string;
  name: string;
  blurb: string;
  /** ids in display order: cues first, then cloth, then balls */
  ids: string[];
}

const c = (id: string, name: string, blurb: string, ids: string[]): Collection => ({ id, name, blurb, ids });

export const COLLECTIONS: Collection[] = [
  // V20 outfits (coin-bought pieces only; trims follow the balls)
  c('koi-garden', 'Koi Garden', 'Vermilion koi, gold-mended seams, jade shippo cloth and scaled balls, framed in mirror lacquer.', ['v20-cue-koi-pond', 'v20-cue-golden-seam', 'v20-cue-vermilion-fan', 'v20-felt-shippo-jade', 'v20-balls-koi-scale', 'v20-balls-golden-mend', 'v20-trim-vermilion-lacquer']),
  c('velvet-hour', 'Velvet Hour', 'A supper club: champagne deco fans, an emerald skyline, oxblood leather and chrome rings.', ['v20-cue-skyline-club', 'v20-cue-fanfare', 'v20-cue-champagne-damask', 'v20-felt-emerald-fan', 'v20-felt-oxblood-waffle', 'v20-balls-champagne-chrome', 'v20-trim-oxblood-tufted']),
  c('mesa-bloom', 'Mesa Bloom', 'Terracotta flame stitch, sunset mesas, turquoise stone and cut geodes.', ['v20-cue-flame-stitch', 'v20-cue-mesa-dusk', 'v20-cue-turquoise-trail', 'v20-felt-sage-waffle', 'v20-felt-rust-bargello', 'v20-balls-desert-geode', 'v20-balls-amethyst-geode', 'v20-trim-rattan-cane', 'v20-trim-turquoise-mosaic']),
  c('deep-orbit', 'Deep Orbit', 'Meteorite iron, a pink nova, starfield cloth, comet smoke and chrome satellites.', ['v20-cue-iron-meteor', 'v20-cue-nova', 'v20-cue-event-horizon', 'v20-felt-navy-starfield', 'v20-felt-plum-nebula', 'v20-balls-comet-smoke', 'v20-balls-satellite', 'v20-trim-launch-stripe']),
  c('tide-pool', 'Tide Pool', 'A coral nautilus, a Damascus current, lagoon cloth, pearl flakes and sea foam.', ['v20-cue-coral-shell', 'v20-cue-rip-current', 'v20-felt-lagoon-ripstop', 'v20-felt-tidewater-stitch', 'v20-balls-pearl-diver', 'v20-balls-sea-foam', 'v20-trim-sea-copper']),
  // V17 outfits (coin-bought pieces only; the level-earned V17 gear is not for sale)
  c('indigo-tide', 'Indigo Tide', 'Water rings, a silver crane plume, hand-stitched indigo and wave-arc cloth with opal-shell balls.', ['v17-cue-tideline', 'v17-cue-crane-feather', 'v17-felt-sashiko-indigo', 'v17-felt-wave-crest', 'v17-balls-opaline-tide']),
  c('naturalist', 'Naturalist', 'Scaled python, cut bamboo canes, tortoiseshell resin and contour-line trail maps.', ['v17-cue-rattler', 'v17-felt-bamboo-grove', 'v17-balls-tortoise-brass', 'v17-balls-topo-trail']),
  c('gilded-age', 'Gilded Age', 'Honey amber scrollwork, a deco sunburst, a Greek key and gold-quilted balls.', ['v17-cue-honey-scroll', 'v17-cue-sunrise-deco', 'v17-felt-meander-teal', 'v17-felt-claret-herringbone', 'v17-balls-gilt-lattice']),
  c('night-sky', 'Night Sky', 'A star chart on lapis, oil-slick watered silk and northern lights on every ball.', ['v17-cue-night-atlas', 'v17-felt-petrol-moire', 'v17-balls-aurora-veil']),
  c('sunday-market', 'Sunday Market', 'A lilac knot, beeswax cells, poured terrazzo and pressed-vinyl balls.', ['v17-cue-heather-knot', 'v17-felt-wax-cell', 'v17-balls-terrazzo-plaza', 'v17-balls-record-shop']),
  // V13 outfits
  c('leadlight', 'Leadlight', 'Cathedral glass: a rose-window cue, indigo damask and jewel-pane balls.', ['v13-cue-rose-window', 'v13-felt-vestry-brocade', 'v13-balls-leadlight-glass']),
  c('foundry', 'Foundry', 'Steel links, charcoal scales and balls cracked with molten glow.', ['v13-cue-link-chain', 'v13-felt-cinder-scallop', 'v13-balls-magma-core']),
  c('ragtime', 'Ragtime', 'Ivory keys, puckered seersucker and bold deco zigzag.', ['v13-cue-ragtime-keys', 'v13-felt-parlor-seersucker', 'v13-balls-deco-zigzag']),
  c('cartographer', 'Cartographer', 'A compass-rose cue, trellis cloth and mosaic-tile balls.', ['v13-cue-compass-rose', 'v13-felt-chart-trellis', 'v13-balls-tessera-atlas']),
  // V12 outfits
  c('arcade-night', 'Arcade Night', 'Eight-bit sprites, graphite gingham and a neon halo on every number.', ['v12-cue-pixel-run', 'v12-cue-arcade-glass', 'v12-felt-graphite-check', 'v12-balls-neon-edge']),
  c('tailor-shop', 'Tailor Shop', 'Rungs, pinstripes and tartan ribbons, cut to measure.', ['v12-cue-ladder-back', 'v12-felt-fir-pinstripe', 'v12-balls-plaid-parlor']),
  c('trailhead', 'Trailhead', 'Tiger maple, corduroy wales and camouflage blotches.', ['v12-cue-tiger-maple', 'v12-felt-cocoa-cord', 'v12-balls-camo-hustle']),
  c('pop-art', 'Pop Art', 'A scanned bar code, steel houndstooth and comic halftone dots.', ['v12-cue-bar-code', 'v12-felt-steel-houndstooth', 'v12-balls-halftone-pop']),
  c('carnival', 'Harlequin Carnival', 'Harlequin diamonds, aubergine argyle and candy ribbons.', ['v12-cue-joker-lattice', 'v12-cue-flame-harlequin', 'v12-felt-aubergine-argyle', 'v12-balls-candy-twist']),
  c('greenhouse', 'Greenhouse', 'Fish-scale teal, moss basketweave and checkerboard cells.', ['v12-cue-scale-model', 'v12-felt-moss-basket', 'v12-balls-checker-break']),
  c('storm-front', 'Storm Front', 'A yellow bolt, stepped pewter chevrons and split lit-and-deep balls.', ['v12-cue-bolt-line', 'v12-felt-pewter-chevron', 'v12-balls-split-decision']),
  c('hearth', 'Hearth and Home', 'Braided copper, forest tartan and amber-stitched football panels.', ['v12-cue-copper-braid', 'v12-felt-hearth-tartan', 'v12-balls-football-panel']),
  c('observatory', 'Observatory', 'Crossing orbits, quilted ink and spiral galaxies.', ['v12-cue-rosewood-orbit', 'v12-cue-twin-orbit', 'v12-felt-ink-quilt', 'v12-balls-deep-field']),
  c('iron-works', 'Iron Works', 'Gunmetal plate scales, raw denim and satin carbon twill.', ['v12-cue-scale-armor', 'v12-felt-denim-slub', 'v12-balls-carbon-weave']),
  c('auction-house', 'Auction House', 'A gold-tagged burl lot, mulberry velour and polished marble.', ['v12-cue-auction-lot', 'v12-felt-mulberry-velour', 'v12-balls-carrara-hall']),
  c('deep-current', 'Deep Current', 'Electric bolts and double helixes over watered silk, with hair-fine pin lines.', ['v12-cue-voltage', 'v12-cue-obsidian-helix', 'v12-felt-lagoon-moire', 'v12-balls-pin-meridian']),
];

const OF = new Map<string, Collection>();
for (const col of COLLECTIONS) for (const id of col.ids) OF.set(id, col);

/** the collection an item belongs to, if any */
export function collectionOf(it: Pick<Item, 'id'>): Collection | undefined {
  return OF.get(it.id);
}

/** items of a collection, resolved (unknown ids are skipped) */
export function collectionItems(col: Collection): Item[] {
  return col.ids.map((id) => item(id)).filter((x): x is Item => !!x);
}

export interface Progress {
  owned: number;
  total: number;
  /** coins to buy every missing piece (all are for sale) */
  cost: number;
  done: boolean;
}
export function collectionProgress(col: Collection, owned: readonly string[]): Progress {
  const list = collectionItems(col);
  const have = list.filter((it) => owned.includes(it.id));
  const cost = list.filter((it) => !owned.includes(it.id)).reduce((a, it) => a + Math.max(0, it.price), 0);
  return { owned: have.length, total: list.length, cost, done: have.length === list.length };
}

const NEW_IDS = new Set<string>([...V12_ITEMS, ...V13_SHOP_ITEMS, ...V17_ITEMS, ...V20_ITEMS].map((i) => i.id));
const NEWEST_IDS = new Set<string>(V20_ITEMS.map((i) => i.id));
/** the "New" badge: the V12 catalog, the V13 outfits, the V17 and the V20 stock */
export function isNewStock(it: Pick<Item, 'id'>): boolean {
  return NEW_IDS.has(it.id);
}
/** the V20 stock gets the freshest badge (V12, V13 and V17 are only "New") */
export function isNewest(it: Pick<Item, 'id'>): boolean {
  return NEWEST_IDS.has(it.id);
}

/** every id in a collection must resolve (checked by the tests) */
export const ALL_COLLECTED = (): string[] => ITEMS.filter((i) => OF.has(i.id)).map((i) => i.id);
