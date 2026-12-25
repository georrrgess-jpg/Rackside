/**
 * V23 Ranked arena: what makes a Ranked rack look and feel like its own mode.
 *
 * - The arena: the table is re-lit as a rank-coloured arena (render/venue-theme 'arena-<rank>', baked once with the
 *   table) on the Arena cloth (render/look arenaLook, applied by the controller at mount), in a dark hall with a spotlight and a vignette (CSS only). The
 *   room the rival normally plays in is replaced for the rack; the saved rack (s.live.venueId) is untouched.
 * - The HUD skin: rank crests on both avatars, a stakes chip (+win / −loss, hidden through placement) and a Ranked
 *   frame on the scoreboard.
 * - The shot clock ring around the player's avatar (rkClock, called by the controller a few times a second, never
 *   per frame: a CSS transition carries the ring between writes) and the match point moment (rkTurn).
 * - The versus strip on the rival intro card: both crests, both ratings and the stakes.
 *
 * Every number tied to the rating stays hidden while ranksHidden() holds (placement, or before the reveal).
 */
import { registerHook, type PluginHost } from '../ui/plugins';
import type { LiveMatch, SaveData } from '../game/save';
import { rankInfo, tierOf, stakes, rankFloor, RATING } from '../game/rating';
import { RANKED_CLOCK, RANKED_CLOCK_WARN, profile } from '../game/ranked';
import { rival } from '../game/data';
import { shieldedLoss } from '../game/v12';
import { rankEmblem } from './rank-emblem';
import { arenaKey, ranksHidden } from './ranked-state';
import { esc } from '../ui/screens';
import { sfx } from '../audio/engine';
import { paintClock } from './hud-polish';

const HIDDEN = { c: '#9d8cc4', a: '#e6dcff' };

const ARENA_RULES = `<div class="rk-rules-arena"><b>Ranked · Arena rules</b><span>${RANKED_CLOCK} second shot clock after the break (it turns red at ${RANKED_CLOCK_WARN}; running out is a foul, ball in hand to your opponent). Short guide at most. Arena cloth for everyone.</span></div>`;

/** the stakes of the committed pairing, as shown on the ladder (cushion, floor and shield already applied) */
export function rackStakes(s: SaveData, oppRating: number): { win: number; lose: number } | null {
  if (ranksHidden(s)) return null;
  const rk = s.ranked;
  const st = stakes(rk.rating, oppRating, rk.games, rk.history.map((h) => h.r), { floor: rankFloor(rk.tiers) });
  return { win: st.win, lose: Math.abs(shieldedLoss(s, rk.rating, st.lose)) };
}

const stakesHtml = (st: { win: number; lose: number } | null, cls: string): string =>
  st
    ? `<span class="${cls}" role="img" aria-label="Ranked: win plus ${st.win}, loss minus ${st.lose}"><i class="rk-stk-k">Ranked</i><b class="up tnum">+${st.win}</b><b class="down tnum">${st.lose ? '−' + st.lose : '0'}</b></span>`
    : `<span class="${cls} hid" role="img" aria-label="Ranked placement rack: stakes hidden"><i class="rk-stk-k">Ranked</i><b>Placement</b></span>`;

/** both sides of a Ranked rack: crest ids, labels and ratings (null while hidden) */
function sides(s: SaveData, live: LiveMatch): { me: { id: string; label: string; rating: number | null }; opp: { id: string; label: string; rating: number | null; name: string } } {
  const hide = ranksHidden(s);
  const opp = live.ranked!.oppRating;
  const mi = rankInfo(s.ranked.rating);
  const oi = rankInfo(opp);
  const pr = profile(live.ranked!.profileId);
  return {
    me: { id: hide ? '?' : mi.rank.id, label: hide ? 'Unranked' : mi.label, rating: hide ? null : s.ranked.rating },
    opp: { id: hide ? '?' : oi.rank.id, label: hide ? 'Rated rival' : oi.label, rating: hide ? null : opp, name: pr ? rival(pr.rival).name : rival(live.rivalId).name },
  };
}

// ---------------------------------------------------------------- arena + HUD skin
function decorate(app: PluginHost, live: LiveMatch): void {
  const match = app.root.querySelector<HTMLElement>('.match');
  const s = app.data;
  if (!match || !live.ranked || match.classList.contains('rk-match')) return;
  const key = arenaKey(s);
  const r = key === 'hidden' ? null : tierOf(s.ranked.rating);
  match.classList.add('rk-match');
  match.style.setProperty('--rc', r ? r.color : HIDDEN.c);
  match.style.setProperty('--ra', r ? r.accent : HIDDEN.a);
  // the arena replaces the rival's room for this rack (the venue layers check their dataset and stop filling in)
  match.querySelectorAll('.vstage, .vfx').forEach((e) => e.remove());
  delete match.dataset.stage;
  delete match.dataset.venue;
  match.classList.remove('vs-on');
  match.style.background = '#05060c';
  match.insertAdjacentHTML('afterbegin', `<div class="rk-arena-bg${app.reducedMotion() ? ' still' : ''}" aria-hidden="true"><i class="rk-ab-spot"></i><i class="rk-ab-floor"></i><i class="rk-ab-vig"></i></div><div class="rk-mp-vig" aria-hidden="true"></div>`);
  // the Arena cloth itself is set by the controller at mount (render/look arenaLook)
  (app.ctl as { scene?: { setVenue?(id: string): void } } | null)?.scene?.setVenue?.(`arena-${key}`);

  const sd = sides(s, live);
  // the rack banner reads this for its Ranked variant (hud-polish rackBanner: the player's crest on the plate)
  match.dataset.rk = sd.me.id;
  const me = match.querySelector('.sb-side.me .avatar');
  const them = match.querySelector('.sb-side.them .avatar');
  me?.insertAdjacentHTML('beforeend', `<span class="rk-clk-ring" aria-hidden="true"><svg viewBox="0 0 40 40"><circle class="t" cx="20" cy="20" r="18.5" pathLength="100"/><circle class="f" cx="20" cy="20" r="18.5" pathLength="100"/></svg></span><span class="rk-hud-badge" title="${esc(sd.me.label)}">${rankEmblem(sd.me.id, 22, { label: sd.me.label })}</span>`);
  them?.insertAdjacentHTML('beforeend', `<span class="rk-hud-badge" title="${esc(sd.opp.label)}">${rankEmblem(sd.opp.id, 22, { label: sd.opp.label })}</span>`);
  const mid = match.querySelector('.sb-mid');
  const st = rackStakes(s, live.ranked.oppRating);
  // the shot clock readout: a seconds pill in the turn badge's place while it runs (the ring alone was too thin to read,
  // and a number on the avatar sat on the face under the crest)
  mid?.querySelector('.turn-badge')?.insertAdjacentHTML('afterend', '<b class="rk-clk-pill tnum" aria-hidden="true"></b>');
  mid?.insertAdjacentHTML('beforeend', stakesHtml(st, 'rk-stakes'));
  match.querySelector('.scoreboard')?.insertAdjacentHTML('beforeend', '<span class="rk-frame-tag" aria-hidden="true">Ranked</span>');
  // the in-match rules sheet (opened by the controller from this same click, from the HUD or from Pause) gets the Arena rules on top
  match.addEventListener('click', (e) => {
    if (!(e.target as Element | null)?.closest?.('[data-act="rules"], [data-act="pause-rules"]')) return;
    const ol = match.querySelector('[data-sheet="rules"] .sheet h2');
    if (ol && !match.querySelector('.rk-rules-arena')) ol.insertAdjacentHTML('afterend', ARENA_RULES);
  });
  versus(app, live);
}

/** the rival intro card gets a versus strip: both crests, ratings and the stakes */
function versus(app: PluginHost, live: LiveMatch): void {
  const card = app.root.querySelector<HTMLElement>('.cast-intro');
  if (!card || card.classList.contains('rk-vs')) return;
  const s = app.data;
  const sd = sides(s, live);
  const st = rackStakes(s, live.ranked!.oppRating);
  const n = Math.min(s.ranked.placement + 1, RATING.placementRacks);
  const side = (x: { id: string; label: string; rating: number | null }, name: string, cls: string) =>
    `<span class="rk-vs-side ${cls}"><span class="rk-vs-emb">${rankEmblem(x.id, 56, { label: '', shine: cls === 'me' && x.id !== '?' })}</span><b>${esc(name)}</b><small class="tnum">${x.rating === null ? esc(x.label) : `${esc(x.label)} · ${x.rating}`}</small></span>`;
  card.classList.add('rk-vs');
  const me = s.onboarding.name || 'You';
  card.querySelector('.ci-go')?.insertAdjacentHTML(
    'beforebegin',
    `<div class="rk-vs-strip" aria-label="Ranked rack">${side(sd.me, me, 'me')}<span class="rk-vs-x" aria-hidden="true">VS</span>${side(sd.opp, sd.opp.name, 'opp')}
      <div class="rk-vs-stakes">${st ? `<span>Win <b class="up tnum">+${st.win}</b></span><span>Loss <b class="down tnum">${st.lose ? '−' + st.lose : '0'}</b></span>` : `<span>Placement rack <b class="tnum">${n} of ${RATING.placementRacks}</b></span>`}<span class="rk-vs-rules">45s shot clock · Short guide</span></div></div>`,
  );
}

registerHook('match-start', (p: { mode: string; live: LiveMatch | null; app: PluginHost }) => {
  if (p.mode !== 'ranked' || !p.live?.ranked) return;
  const live = p.live;
  // after the room and intro hooks of this same event (they register later), before the first frame bakes the table
  queueMicrotask(() => decorate(p.app, live));
});

// ---------------------------------------------------------------- shot clock ring and match point (called by the controller)
interface ClockState {
  low: boolean;
  on: boolean;
  warned: boolean;
}
const clocks = new WeakMap<Element, ClockState>();

/**
 * Show the shot clock on the player's avatar ring and in the seconds pill in the scoreboard's middle. `left` < 0 or
 * `shown` false hides it; `running` false holds it where it is (paused). Called a few times a second and on each new
 * second. V24: the ring drains with one linear CSS animation per turn (resynced only when held or jumped), the
 * seconds pop as they change, the colour ramps teal to gold to red, and the last five seconds tick (hud-polish).
 */
export function rkClock(root: HTMLElement | null | undefined, left: number, total: number, running: boolean, shown = running, still = false): void {
  const side = root?.querySelector<HTMLElement>('.sb-side.me');
  if (!side) return;
  let c = clocks.get(side);
  const m = side.closest<HTMLElement>('.match');
  if (!c) {
    clocks.set(side, (c = { low: false, on: false, warned: false }));
    // a fresh scoreboard: no state left on the match from an earlier rack
    m?.classList.remove('rk-clk-on', 'rk-clk-low');
  }
  const on = shown && left > 0;
  if (on !== c.on) {
    c.on = on;
    side.classList.toggle('rk-clk', on);
    m?.classList.toggle('rk-clk-on', on);
    if (!on) c.warned = false;
  }
  if (!on) {
    paintClock(side, null, null, -1, total, false, RANKED_CLOCK_WARN, true);
    return;
  }
  const pill = m?.querySelector<HTMLElement>('.rk-clk-pill') ?? null;
  paintClock(side, side.querySelector('.rk-clk-ring .f'), pill, left, total, running, RANKED_CLOCK_WARN, still);
  // the pill sits outside the avatar: it reads the same ramp colour
  const cc = side.style.getPropertyValue('--cc');
  if (m && cc && m.style.getPropertyValue('--rkc') !== cc) m.style.setProperty('--rkc', cc);
  if (pill && pill.dataset.lvl !== side.dataset.lvl) pill.dataset.lvl = side.dataset.lvl ?? '';
  const low = left <= RANKED_CLOCK_WARN;
  if (low !== c.low) {
    c.low = low;
    side.classList.toggle('rk-low', low);
    m?.classList.toggle('rk-clk-low', low);
    if (low && !c.warned) {
      c.warned = true;
      sfx.clock();
    }
  }
}

/** a new turn in a Ranked rack: the match point moment when the player is on the 8 (banner once per turn, a heartbeat vignette) */
export function rkTurn(root: HTMLElement | null | undefined, mine: boolean, on8: boolean, still: boolean): void {
  // the controller's root is the .match element; the arena may still be decorating it (first turn of a resumed rack)
  const m = root?.classList.contains('match') ? root : root?.querySelector<HTMLElement>('.match');
  if (!m) return;
  const mp = mine && on8;
  m.classList.toggle('rk-mp', mp);
  m.querySelector('.rk-mp-banner')?.remove();
  if (!mp) return;
  m.insertAdjacentHTML('beforeend', `<div class="rk-mp-banner${still ? ' still' : ''}" role="status"><b>Match point</b><small>Call the 8 and win the rack</small></div>`);
  const banner = m.lastElementChild;
  // Reduced Motion shows the banner without its fly-through (a fade at the end), then it goes the same way
  window.setTimeout(() => banner?.remove(), 2600);
}
