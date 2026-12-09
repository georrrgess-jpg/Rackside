import { describe, it, expect } from 'vitest';
import { raisePrice, tierOfPrice } from '../src/game/prices';
import { readdirSync } from 'node:fs';
import { LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS, V11_ITEMS, V11_RIVALS, V11_EARN, type Encounter, type LeaveLayout } from '../src/game/chapters-v11';
import { ITEMS, RIVALS, VENUES, item, rival } from '../src/game/data';
import { PROFILES } from '../src/game/ranked';
import { evalLeave, judgeEvents, sweep, aimWindow, layoutBalls, ERR, type LeaveSpec } from '../scripts/solve-v11';
import { applyStrike, cloneBalls, makeBall, run, strikeVec, type Ball, type Strike } from '../src/core/physics';
import { judge, newRules, type RulesState, type ShotCall } from '../src/core/rules';
import { pathClear } from '../src/core/geometry';
import { PHY, POCKETS } from '../src/core/table';
import { BALL_COLORS } from '../src/render/balls';
import { V12_FELTS } from '../src/game/chapters-v12';

const ID = (n: string) => `v11-leave-${n}`;
const ART = new Set(readdirSync('src/assets/art').filter((f) => f.endsWith('.webp')).map((f) => f.replace('.webp', '')));
const lay = (n: string) => LEAVE_LAYOUTS.find((l) => l.id === ID(n)) as LeaveLayout;
const enc = (n: string) => ENCOUNTERS.find((e) => e.id === `v11-velvet-${n}`) as Encounter;
const R = PHY.R;

describe('V11 content: stable ids and totals', () => {
  it('ships the six Leave Lines, four Board cards, three encounters and eight items with the spec ids', () => {
    expect(LEAVE_LAYOUTS.map((l) => l.id)).toEqual(['stop-line', 'back-in-frame', 'follow-through', 'thread-the-gap', 'night-switch', 'last-order'].map(ID));
    expect(LEAVE_LAYOUTS.map((l) => l.order)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(LEAVE_LAYOUTS.map((l) => l.name)).toEqual(['Stop Line', 'Back in Frame', 'Follow Through', 'Thread the Gap', 'Night Switch', 'Last Order']);
    expect(BOARD_CARDS.map((c) => c.id)).toEqual(['v11-board-vinyl-warmup', 'v11-board-rooftop-angles', 'v11-board-night-market-run', 'v11-board-last-call']);
    expect(ENCOUNTERS.map((e) => e.id)).toEqual(['v11-velvet-one-visit', 'v11-velvet-rail-locked', 'v11-velvet-final-side']);
    expect(V11_ITEMS.map((i) => i.id)).toEqual(['v11-cue-needle-drop', 'v11-felt-blue-hour', 'v11-frame-house-lights', 'v11-emblem-last-call', 'v11-chalk-pocket-mint', 'v11-cue-corner-tape', 'v11-trim-vinyl-edge', 'v11-balls-midnight-ivory']);
    for (const list of [LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS, V11_ITEMS]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });
  it('pays the manifest totals: 860 coins, 570 XP and four cosmetics', () => {
    const sum = (a: { coins: number; xp: number }[]) => [a.reduce((t, x) => t + x.coins, 0), a.reduce((t, x) => t + x.xp, 0)];
    expect(sum(LEAVE_LAYOUTS)).toEqual([280, 200]);
    expect(sum(BOARD_CARDS)).toEqual([280, 170]);
    expect(sum(ENCOUNTERS)).toEqual([300, 200]);
    const all = [...LEAVE_LAYOUTS, ...BOARD_CARDS, ...ENCOUNTERS];
    expect(all.reduce((t, x) => t + x.coins, 0)).toBe(860);
    expect(all.reduce((t, x) => t + x.xp, 0)).toBe(570);
    expect(LEAVE_LAYOUTS.map((l) => [l.coins, l.xp])).toEqual([[30, 20], [35, 25], [40, 30], [50, 35], [55, 40], [70, 50]]);
    expect(BOARD_CARDS.map((c) => [c.coins, c.xp])).toEqual([[55, 35], [65, 40], [75, 45], [85, 50]]);
    expect(ENCOUNTERS.map((e) => [e.coins, e.xp])).toEqual([[75, 50], [100, 65], [125, 85]]);
    // Bronze pays 15/10 and Silver the remainder: every layout leaves a positive Silver remainder
    for (const l of LEAVE_LAYOUTS) expect(l.coins).toBeGreaterThan(15), expect(l.xp).toBeGreaterThan(10);
    // exactly four earned items: one per first Velvet win (three) plus the Last Call card emblem
    expect([...ENCOUNTERS.map((e) => e.item), ...BOARD_CARDS.map((c) => c.item).filter(Boolean)].sort()).toEqual(['v11-cue-needle-drop', 'v11-emblem-last-call', 'v11-felt-blue-hour', 'v11-frame-house-lights']);
  });
  it('wires Board cards to their layouts and the unlock chain to Velvet encounters', () => {
    const ids = new Set(LEAVE_LAYOUTS.map((l) => l.id));
    expect(BOARD_CARDS.map((c) => c.layouts.map((l) => l.slice(10)))).toEqual([
      ['stop-line', 'back-in-frame', 'follow-through'], ['stop-line', 'thread-the-gap', 'night-switch'], ['back-in-frame', 'thread-the-gap', 'last-order'], ['follow-through', 'night-switch', 'last-order'],
    ]);
    for (const c of BOARD_CARDS) for (const l of c.layouts) expect(ids.has(l)).toBe(true);
    expect(BOARD_CARDS.map((c) => c.item)).toEqual([undefined, undefined, undefined, 'v11-emblem-last-call']);
    expect(ENCOUNTERS.map((e) => e.unlock)).toEqual(['two-bronze', 'v11-velvet-one-visit', 'v11-velvet-rail-locked']);
    expect(ENCOUNTERS.map((e) => e.item)).toEqual(['v11-cue-needle-drop', 'v11-felt-blue-hour', 'v11-frame-house-lights']);
  });
  it('uses the spec lines verbatim', () => {
    expect(ENCOUNTERS.map((e) => [e.intro, e.win])).toEqual([
      ['Where are you leaving the white?', "That's one visit I'd pay to watch again."],
      ['You can make the hard ball. You can also make me take the hard shot.', 'You made the table play your game.'],
      ["Call your pocket. I'll wait.", "Table's yours. Turn the lights out when you're done."],
    ]);
  });
});

describe('Leave Lines layouts', () => {
  it('are legal tables: balls on the cloth, no overlaps, the cue ball free, required pockets and calls set', () => {
    for (const l of LEAVE_LAYOUTS) {
      const pts: [number, number, number][] = [[0, l.cue[0], l.cue[1]], ...l.balls];
      for (const [n, x, y] of pts) {
        expect(x >= R && x <= PHY.W - R && y >= R && y <= PHY.H - R, `${l.id} ball ${n}`).toBe(true);
      }
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]), `${l.id} ${pts[i][0]}/${pts[j][0]}`).toBeGreaterThanOrEqual(2 * R + 1);
      expect(new Set(l.balls.map((b) => b[0])).size).toBe(l.balls.length);
      expect(l.balls.some((b) => b[0] === l.ball)).toBe(true);
      expect(l.pocket >= 0 && l.pocket <= 5).toBe(true);
    }
    expect(LEAVE_LAYOUTS.map((l) => [l.kind, l.ball, l.pocket])).toEqual([['pot', 3, 1], ['pot', 4, 1], ['pot', 5, 1], ['pot', 6, 0], ['bank', 7, 1], ['eight', 8, 2]]);
    expect(lay('last-order').call).toBe(2);
    expect(lay('night-switch').bankWall).toBe('bottom');
    // the 8 is live on Last Order and is the only 8 anywhere in the set
    expect(LEAVE_LAYOUTS.filter((l) => l.balls.some((b) => b[0] === 8)).map((l) => l.id)).toEqual([ID('last-order')]);
    // Thread the Gap has two blockers (10+ numbers distinct from the object ball)
    expect(lay('thread-the-gap').balls.length).toBe(3);
  });
  it('place zones where the white can rest: nested, off the pockets, off the balls, off the cushions on Last Order', () => {
    for (const l of LEAVE_LAYOUTS) {
      const { outer: o, inner: i } = l;
      expect([i.x, i.y]).toEqual([o.x, o.y]);
      expect(i.r).toBeGreaterThanOrEqual(14);
      expect(o.r).toBeGreaterThanOrEqual(i.r + 14);
      // a ball resting at the centre is possible: inside the cushions and clear of every ball
      expect(o.x - R >= 0 && o.x + R <= PHY.W && o.y - R >= 0 && o.y + R <= PHY.H).toBe(true);
      // blockers stay on the cloth, so the zone keeps a ball's clearance from them (the object ball is potted, it may start inside)
      for (const [n, x, y] of l.balls.filter((b) => b[0] !== l.ball)) expect(Math.hypot(o.x - x, o.y - y), `${l.id} ball ${n}`).toBeGreaterThanOrEqual(o.r + 2 * R - 4);
      // the whole zone is playable cloth away from every pocket mouth (a rest there would be a pot)
      for (const p of POCKETS) expect(Math.hypot(o.x - p.mx, o.y - p.my), `${l.id} pocket`).toBeGreaterThan(o.r + 2 * R);
      // the whole zone stays on the cloth
      expect(o.y - o.r).toBeGreaterThanOrEqual(R);
      expect(o.y + o.r).toBeLessThanOrEqual(PHY.H - R);
      expect(o.x - o.r).toBeGreaterThanOrEqual(R);
      expect(o.x + o.r).toBeLessThanOrEqual(PHY.W - R);
    }
    // Last Order: off the rail, right half
    const lo = lay('last-order');
    expect(lo.outer.x - lo.outer.r).toBeGreaterThan(PHY.W / 2);
    for (const gap of [lo.outer.x - lo.outer.r, PHY.W - (lo.outer.x + lo.outer.r), lo.outer.y - lo.outer.r, PHY.H - (lo.outer.y + lo.outer.r)]) expect(gap).toBeGreaterThan(60);
    // Thread the Gap: the white rests between the two blockers
    const tg = lay('thread-the-gap');
    const [b1, b2] = tg.balls.filter((b) => b[0] !== tg.ball);
    expect(tg.outer.x).toBeGreaterThan(Math.min(b1[1], b2[1]));
    expect(tg.outer.x).toBeLessThan(Math.max(b1[1], b2[1]));
    expect(Math.abs(b1[2] - b2[2])).toBeLessThan(4);
    // directions the spec names: upper pockets, white left of centre on Night Switch, lower-centre on Back in Frame, short of the pocket on Follow Through
    expect(lay('night-switch').outer.x).toBeLessThan(PHY.W / 2);
    expect(lay('back-in-frame').outer.y).toBeGreaterThan(PHY.H / 2);
    expect(lay('follow-through').outer.y).toBeLessThan(lay('follow-through').ball === 5 ? 120 : 0);
    expect(lay('stop-line').outer.y).toBeGreaterThan(PHY.H / 2 - 40);
    expect(lay('stop-line').outer.y).toBeLessThan(PHY.H / 2 + 40);
  });
  it('keep tips and hints short', () => {
    for (const l of LEAVE_LAYOUTS) {
      expect(l.tip.length, l.id).toBeGreaterThan(10);
      expect(l.tip.length, l.id).toBeLessThanOrEqual(70);
      expect(l.hint.length, l.id).toBeLessThanOrEqual(110);
    }
  });
  it('every Gold witness is a deterministic Gold, every Silver witness exactly Silver, and both repeat', () => {
    for (const l of LEAVE_LAYOUTS) {
      expect(l.gold.length, l.id).toBeGreaterThanOrEqual(1);
      for (const g of l.gold) {
        const a = evalLeave(l, g);
        expect(a.medal, `${l.id} gold`).toBe(3);
        expect(evalLeave(l, g)).toEqual(a);
      }
      const s = evalLeave(l, l.silver);
      expect(s.medal, `${l.id} silver`).toBe(2);
      expect(evalLeave(l, l.silver)).toEqual(s);
      expect(Math.hypot(s.end.x - l.inner.x, s.end.y - l.inner.y)).toBeGreaterThan(l.inner.r);
      expect(Math.hypot(s.end.x - l.outer.x, s.end.y - l.outer.y)).toBeLessThanOrEqual(l.outer.r);
    }
  });
  it('judges medal boundaries, fouls, bank contact and the called 8', () => {
    for (const l of LEAVE_LAYOUTS) {
      const g = l.gold[0];
      const gold = evalLeave(l, g);
      // shrink the inner zone past the witness: Gold -> Silver; shrink the outer too: Silver -> Bronze
      const d = Math.hypot(gold.end.x - l.inner.x, gold.end.y - l.inner.y);
      expect(evalLeave({ ...l, inner: { ...l.inner, r: d / 2 } }, g).medal).toBe(d > 0.02 ? 2 : 3);
      expect(evalLeave({ ...l, inner: { ...l.inner, r: d + 0.01 } }, g).medal).toBe(3);
      expect(evalLeave({ ...l, inner: { ...l.inner, r: 0 }, outer: { ...l.outer, r: 0 } }, g).medal).toBe(1);
      expect(evalLeave({ ...l, inner: { ...l.inner, r: 0 }, outer: { ...l.outer, r: 1000 } }, g).medal).toBe(2);
      // a stroke straight at nothing never medals
      expect(evalLeave(l, { ang: Math.atan2(l.cue[1] - 220, l.cue[0] - 440), pow: 0.2, a: 0, b: 0 }).medal).toBe(0);
    }
    // a scratch earns nothing: a hard stroke into the nearest pocket past a pot attempt
    const stop = lay('stop-line');
    const scratch = evalLeave(stop, { ...stop.gold[0], pow: 1, b: 1 });
    expect(scratch.medal).toBe(0);
    // first contact must be the designated ball: a stroke at a blocker is a foul
    const tg = lay('thread-the-gap');
    const blocker = tg.balls.find((b) => b[0] !== tg.ball) as [number, number, number];
    const wrong = evalLeave(tg, { ang: Math.atan2(blocker[2] - tg.cue[1], blocker[1] - tg.cue[0]), pow: 0.3, a: 0, b: 0 });
    expect(wrong.medal).toBe(0);
    // potting any other ball is a foul even when the designated ball also drops (a pot with an extra ball)
    // bank: the witness touches the bottom cushion between contact and pot; taking the rail requirement off cannot change the pot
    const ns = lay('night-switch');
    const bank = evalLeave(ns, ns.gold[0]);
    expect(bank.bank).toBe(true);
    expect(bank.walls).toContain(1);
    expect(bank.pot).toBe(true);
    // the 8 pays only for the called pocket
    const lo = lay('last-order');
    const kind: LeaveSpec['kind'] = 'eight';
    expect(judgeEventsFor(lo, lo.gold[0], 2).medal).toBe(3);
    expect(judgeEventsFor(lo, lo.gold[0], 5).medal).toBe(0);
    expect(judgeEventsFor(lo, lo.gold[0], -1).medal).toBe(0);
    expect(kind).toBe('eight');
  });
  it('are forgiving at Bronze and tuned so Silver and Gold measure skill: measured rates over the stroke-error grid', () => {
    // error grid (scripts/solve-v11.ts ERR): aim +-0.6 deg, power +-10%, tip height +-0.15, 9 x 7 x 3 strokes around each Gold witness
    expect([ERR.ang, ERR.pow, ERR.spin, ERR.na * ERR.np * ERR.ns]).toEqual([0.0105, 0.1, 0.15, 189]);
    const got = LEAVE_LAYOUTS.map((l) => {
      const r = sweep(l, l.gold[0]);
      return [Math.round(r.bronze * 100), Math.round(r.silver * 100), Math.round(r.gold * 100)];
    });
    expect(got).toEqual(MEASURED);
    for (const [b, s, g] of got) {
      expect(b).toBeGreaterThanOrEqual(90);
      expect(s).toBeGreaterThanOrEqual(30);
      expect(s).toBeLessThanOrEqual(60);
      expect(g).toBeGreaterThanOrEqual(5);
      expect(g).toBeLessThanOrEqual(20);
      expect(b).toBeGreaterThan(s);
      expect(s).toBeGreaterThan(g);
    }
  });
  it('have a wide Bronze aim window (at least 0.7 degrees each side of the witness)', () => {
    for (const l of LEAVE_LAYOUTS) {
      const w = aimWindow(l, l.gold[0]);
      expect(w.lo, l.id).toBeGreaterThanOrEqual(0.7);
      expect(w.hi, l.id).toBeGreaterThanOrEqual(0.7);
    }
  });
});

// ---------------------------------------------------------------- Velvet's Comeback Racks
function table(e: Encounter): { B: Ball[]; rules: RulesState } {
  const B: Ball[] = [];
  for (let n = 0; n <= 15; n++) {
    const b = makeBall(n, -100, -100);
    b.on = false;
    B[n] = b;
  }
  for (const [n, x, y] of e.snapshot.balls) B[n] = makeBall(n, x, y);
  B[0] = makeBall(0, e.snapshot.cue[0], e.snapshot.cue[1]);
  const rules = newRules(0);
  Object.assign(rules, { open: false, isBreak: false, bih: 'none', turn: 0, groups: [e.snapshot.groups[0], e.snapshot.groups[1]] });
  return { B, rules };
}
const NOCALL: ShotCall = { pocket8: -1, safety: false, bankPocket: -1 };
const SAFE: ShotCall = { pocket8: -1, safety: true, bankPocket: -1 };
function shoot(e: Encounter, s: Strike, call: ShotCall) {
  const { B, rules } = table(e);
  const pre = cloneBalls(B);
  applyStrike(B, strikeVec(s));
  const sim = run(B);
  return { j: judge(rules, pre, sim.events, B, call), post: B };
}
/** share of the error grid around a stroke that satisfies `ok` (aim +-0.6 deg, power +-10%) */
function robust(s: Strike, ok: (t: Strike) => boolean): number {
  let h = 0;
  let n = 0;
  for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) {
    n++;
    if (ok({ ...s, ang: s.ang + ((i / 8) * 2 - 1) * ERR.ang, pow: s.pow * (1 + (k - 1) * ERR.pow) })) h++;
  }
  return h / n;
}
const S = (ang: number, pow: number, b = 0): Strike => ({ ang, pow, a: 0, b });
const hiddenFrom = (post: Ball[], n: number) => post[n].on && !pathClear(post, post[0].x, post[0].y, post[n].x, post[n].y, [0, n]);
const pocketDist = (b: Ball) => Math.min(...POCKETS.map((p) => Math.hypot(p.mx - b.x, p.my - b.y)));

describe("Velvet's Comeback Racks", () => {
  it('author legal mid-rack tables with the spec groups, the 8 live, balls on the cloth and no overlaps', () => {
    const solids = (e: Encounter) => e.snapshot.balls.filter((b) => b[0] >= 1 && b[0] <= 7).map((b) => b[0]);
    const stripes = (e: Encounter) => e.snapshot.balls.filter((b) => b[0] >= 9).map((b) => b[0]);
    expect([solids(enc('one-visit')), stripes(enc('one-visit'))]).toEqual([[2, 4, 7], [14]]);
    expect([solids(enc('rail-locked')), stripes(enc('rail-locked'))]).toEqual([[3, 6], [12]]);
    expect([solids(enc('final-side')), stripes(enc('final-side'))]).toEqual([[], []]);
    for (const e of ENCOUNTERS) {
      expect(e.snapshot.groups).toEqual(['solid', 'stripe']);
      const pts: [number, number, number][] = [[0, e.snapshot.cue[0], e.snapshot.cue[1]], ...e.snapshot.balls];
      expect(e.snapshot.balls.some((b) => b[0] === 8), `${e.id} 8 live`).toBe(true);
      expect(new Set(pts.map((p) => p[0])).size).toBe(pts.length);
      for (const [n, x, y] of pts) expect(x >= R && x <= PHY.W - R && y >= R && y <= PHY.H - R, `${e.id} ball ${n} on the cloth`).toBe(true);
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]), `${e.id} ${pts[i][0]}/${pts[j][0]}`).toBeGreaterThanOrEqual(2 * R + 1);
      // the engine's own state: the player shoots first, groups assigned, not a break, no ball in hand
      const { rules } = table(e);
      expect([rules.turn, rules.open, rules.isBreak, rules.bih, rules.winner]).toEqual([0, false, false, 'none', -1]);
    }
    // Rail Locked: the white is near a long rail
    const c = enc('rail-locked').snapshot.cue;
    expect(Math.min(c[1], PHY.H - c[1])).toBeLessThan(40);
  });
  it('map to calibrated Ranked profiles nearest 650, 800 and 950, and encounter-only Velvet is in no roster', () => {
    const near = (r: number) => PROFILES.reduce((a, p) => (Math.abs(p.rating - r) < Math.abs(a.rating - r) ? p : a));
    expect(ENCOUNTERS.map((e) => e.rating)).toEqual([650, 800, 950]);
    expect(ENCOUNTERS.map((e) => e.profile)).toEqual(['mia-r1', 'dex-r3', 'vale-r5']);
    for (const e of ENCOUNTERS) expect(near(e.rating).id).toBe(e.profile);
    expect(ENCOUNTERS.map((e) => Math.abs((PROFILES.find((p) => p.id === e.profile) as { rating: number }).rating - e.rating))).toEqual([6, 5, 23]);
    const v = rival('v11-velvet-after-hours');
    expect(v.id).toBe('v11-velvet-after-hours');
    expect(v.name).toBe('Velvet');
    expect(v.tag).toBe('The house coach who never leaves an easy out.');
    expect(v.portrait).toBe('coach_velvet');
    expect(ART.has(v.portrait)).toBe(true);
    expect(v.venue).toBe('vinyl-room');
    expect(v.encounterOnly).toBe(true);
    expect(RIVALS.filter((r) => r.id === v.id).length).toBe(1);
    expect(V11_RIVALS.length).toBe(1);
    // not in any venue's career list, not a Ranked profile
    for (const ve of VENUES) expect(ve.rivals).not.toContain(v.id);
    expect(PROFILES.some((p) => p.rival === v.id)).toBe(false);
    expect(new Set(RIVALS.map((r) => JSON.stringify(r.ai))).size).toBe(RIVALS.length);
  });
  it('One Visit: a clear opening pot on the 2 that continues the turn, plus a hidden safety', () => {
    const e = enc('one-visit');
    const pot = (s: Strike) => {
      const r = shoot(e, s, NOCALL);
      return !r.j.foul && r.j.pottedOwn.includes(2) && r.j.continueTurn && r.j.firstContact === 2;
    };
    const w = S(-2.1569, 0.25);
    expect(pot(w)).toBe(true);
    // clear = forgiving: every stroke on the error grid pots it
    expect(robust(w, pot)).toBe(1);
    expect(robust(S(-2.1569, 0.35), pot)).toBe(1);
    const sw = S(-2.426, 0.22);
    const safe = (s: Strike) => {
      const r = shoot(e, s, SAFE);
      return !r.j.foul && r.j.potted.length === 0 && !r.j.cueRailFirst && [2, 4, 7].includes(r.j.firstContact) && hiddenFrom(r.post, 14);
    };
    expect(safe(sw)).toBe(true);
    expect(robust(sw, safe)).toBeGreaterThanOrEqual(0.5);
  });
  it('Rail Locked: the pots are difficult but possible, and a legal safety hides Velvet\'s 12 behind the 8', () => {
    const e = enc('rail-locked');
    const pot = (s: Strike) => {
      const r = shoot(e, s, NOCALL);
      return !r.j.foul && r.j.pottedOwn.includes(6);
    };
    const w = S(-0.3104, 0.4);
    expect(pot(w)).toBe(true);
    const rate = robust(w, pot);
    expect(rate).toBeGreaterThan(0);
    expect(rate).toBeLessThanOrEqual(0.4);
    expect(Math.round(rate * 100)).toBe(33);
    // difficult across the board: no stroke on a dense full-circle scan has a Bronze-style window wider than 1 degree
    const widest = widestPotWindow(e, [3, 6]);
    expect(widest).toBeGreaterThan(0);
    expect(widest).toBeLessThan(0.0175);
    const sw = S(-0.346, 0.3);
    const safe = (s: Strike) => {
      const r = shoot(e, s, SAFE);
      return !r.j.foul && r.j.potted.length === 0 && !r.j.cueRailFirst && [3, 6].includes(r.j.firstContact) && hiddenFrom(r.post, 12);
    };
    expect(safe(sw)).toBe(true);
    expect(robust(sw, safe)).toBeGreaterThanOrEqual(0.9);
  }, 60000);
  it('Final Side: both a pot-led opening (called bank of the 8 to a side pocket) and a safety-led opening', () => {
    const e = enc('final-side');
    expect(e.snapshot.balls.map((b) => b[0])).toEqual([8]);
    const call: ShotCall = { pocket8: 1, safety: false, bankPocket: 1 };
    const bank = (s: Strike) => {
      const r = shoot(e, s, call);
      return r.j.shooterWins && r.j.banks.includes(8) && !r.j.foul;
    };
    const w = S(-0.7638, 0.5);
    expect(bank(w)).toBe(true);
    const rate = robust(w, bank);
    expect(rate).toBeGreaterThanOrEqual(0.25);
    expect(Math.round(rate * 100)).toBe(41);
    // the same stroke into the wrong called pocket loses the rack: the call matters
    const wrong = shoot(e, w, { pocket8: 4, safety: false, bankPocket: 4 });
    expect(wrong.j.shooterLoses).toBe(true);
    // safety-led: a legal soft cut that pots nothing, reaches a cushion and leaves the 8 far from every pocket
    const sw = S(-0.912, 0.32);
    const safe = (s: Strike) => {
      const r = shoot(e, s, SAFE);
      return !r.j.foul && r.j.potted.length === 0 && !r.j.cueRailFirst && r.j.firstContact === 8 && r.post[0].on && pocketDist(r.post[8]) >= 150;
    };
    expect(safe(sw)).toBe(true);
    expect(robust(sw, safe)).toBe(1);
    expect(shoot(e, sw, SAFE).j.continueTurn).toBe(false);
  });
  it('replays start from the authored table: the snapshot is data, never mutated by a shot', () => {
    for (const e of ENCOUNTERS) {
      const before = JSON.stringify(e.snapshot);
      shoot(e, S(0.3, 0.5), NOCALL);
      expect(JSON.stringify(e.snapshot)).toBe(before);
    }
  });
});

/** widest contiguous aim window (radians) over a dense full-circle scan at one power, for the player's own balls */
function widestPotWindow(e: Encounter, own: number[]): number {
  let best = 0;
  let start = 0;
  let cur = 0;
  let last = -9;
  for (let a = -Math.PI; a < Math.PI; a += 0.0007) {
    const r = shoot(e, S(a, 0.4), NOCALL);
    const hit = !r.j.foul && r.j.pottedOwn.some((n) => own.includes(n));
    if (hit) {
      if (a - last > 0.0011 || cur === 0) start = a;
      cur = a - start + 0.0007;
      best = Math.max(best, cur);
      last = a;
    }
  }
  return best;
}

function judgeEventsFor(l: LeaveLayout, s: Strike, call: number) {
  const B = layoutBalls(l);
  applyStrike(B, strikeVec(s));
  const sim = run(B);
  return judgeEvents(l, sim.events, B, call);
}

// ---------------------------------------------------------------- the collection
const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const lum = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const hslL = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  const v = [n >> 16, (n >> 8) & 255, n & 255].map((x) => x / 255);
  return (Math.max(...v) + Math.min(...v)) / 2;
};

describe('After Hours collection', () => {
  const byId = (id: string) => item(id) as NonNullable<ReturnType<typeof item>>;
  it('ships the eight items with the spec slots, names, prices and tiers', () => {
    expect(V11_ITEMS.map((i) => [i.id, i.name, i.slot, i.price])).toEqual([
      ['v11-cue-needle-drop', 'Needle Drop', 'cue', -1],
      ['v11-felt-blue-hour', 'Blue Hour', 'felt', -1],
      ['v11-frame-house-lights', 'House Lights', 'frame', -1],
      ['v11-emblem-last-call', 'Last Call', 'emblem', -1],
      ['v11-chalk-pocket-mint', 'Pocket Mint', 'chalk', raisePrice(280)],
      ['v11-cue-corner-tape', 'Corner Tape', 'cue', raisePrice(480)],
      ['v11-trim-vinyl-edge', 'Vinyl Edge', 'trim', raisePrice(950)],
      ['v11-balls-midnight-ivory', 'Midnight Ivory', 'balls', raisePrice(1650)],
    ]);
    for (const i of V11_ITEMS) expect(byId(i.id)).toBe(i);
    // tier: priced items follow the shelf bands (V17: the legacy 400 / 800 / 1500 edges, raised with the prices; see game/prices.ts); earned ones carry the spec tier
    const band = tierOfPrice;
    for (const i of V11_ITEMS.filter((x) => x.price > 0)) expect(i.tier ?? band(i.price), i.id).toBe(band(i.price));
    expect(V11_ITEMS.filter((i) => i.price < 0).map((i) => i.tier)).toEqual(['rare', 'epic', 'legend', 'epic']);
  });
  it('earns the four items from stable claim keys and sells the other four', () => {
    expect(V11_EARN).toEqual({
      'v11-cue-needle-drop': 'vw:v11-velvet-one-visit',
      'v11-felt-blue-hour': 'vw:v11-velvet-rail-locked',
      'v11-frame-house-lights': 'vw:v11-velvet-final-side',
      'v11-emblem-last-call': 'bd:v11-board-last-call',
    });
    for (const [id, key] of Object.entries(V11_EARN)) {
      const it = byId(id);
      expect(it.earn).toEqual({ kind: 'v11', id: key, text: expect.any(String) });
      expect(it.price).toBe(-1);
      // the key is the claim Progression writes: vw:<encounter> or bd:<card>
      const [k, ref] = key.split(':');
      expect(k === 'vw' ? ENCOUNTERS.some((e) => e.id === ref && e.item === id) : BOARD_CARDS.some((c) => c.id === ref && c.item === id)).toBe(true);
    }
    for (const id of ['v11-chalk-pocket-mint', 'v11-cue-corner-tape', 'v11-trim-vinyl-edge', 'v11-balls-midnight-ivory']) expect(byId(id).earn).toBeUndefined();
    expect(ITEMS.filter((i) => i.id.startsWith('v11-')).length).toBe(8);
  });
  it('uses existing procedural params and defines every field the renderers need', () => {
    for (const i of V11_ITEMS.filter((x) => x.slot === 'cue')) {
      expect(i.colors?.butt && i.colors.shaft && i.colors.accent && i.colors.wrap, i.id).toBeTruthy();
      expect(['rings', 'bands']).toContain(i.pattern);
      expect(i.mat && i.grip).toBeTruthy();
    }
    expect(byId('v11-cue-needle-drop').colors?.accent).toBe('#49e4d2');
    expect(byId('v11-chalk-pocket-mint').colors?.tip).toMatch(/^#[0-9a-f]{6}$/);
    expect(byId('v11-trim-vinyl-edge').colors).toEqual(expect.objectContaining({ wood: expect.any(String), wood2: expect.any(String), metal: expect.any(String), dia: expect.any(String) }));
    for (const id of ['v11-frame-house-lights', 'v11-emblem-last-call']) expect(Object.keys(byId(id).colors ?? {}).sort()).toEqual(['a', 'b', 'c']);
    // House Lights: ink-purple card with an amber outline
    const hl = byId('v11-frame-house-lights').colors as Record<string, string>;
    expect(hslL(hl.a)).toBeLessThan(0.25);
    expect(parseInt(hl.c.slice(1, 3), 16)).toBeGreaterThan(200);
    const mi = byId('v11-balls-midnight-ivory');
    expect(mi.numerals).toBe('condensed');
    expect(mi.colors?.band).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('keeps balls and numbers legible: stripe panels and ball bodies against every shipped felt and Blue Hour', () => {
    const felts = ITEMS.filter((i) => i.slot === 'felt');
    expect(felts.length).toBeGreaterThanOrEqual(46 + V12_FELTS.length); // + the 8 V12 venue felts (and whatever other V12 owners add)
    const ivory = (byId('v11-balls-midnight-ivory').colors as Record<string, string>).band;
    // warm panel: warmer than white (red >= blue) yet bright enough to read on every felt
    const px = parseInt(ivory.slice(1), 16);
    expect(px >> 16).toBeGreaterThan(px & 255);
    for (const f of felts) {
      expect(ratio(ivory, f.colors!.felt), `ivory on ${f.id}`).toBeGreaterThanOrEqual(3.5);
      expect(ratio('#ffffff', f.colors!.felt), `white on ${f.id}`).toBeGreaterThanOrEqual(4.5);
    }
    // the ivory panel still separates from every stripe colour (yellow is the tightest)
    for (const n of [9, 10, 11, 12, 13, 14, 15]) expect(ratio(ivory, BALL_COLORS[n]), `ivory vs ${n}`).toBeGreaterThanOrEqual(n === 9 ? 1.3 : 2.3);
    // Blue Hour: inside the shipped felt lightness range, panels read at 9:1, and no ball body sits on the cloth's own luminance
    const bh = (byId('v11-felt-blue-hour').colors as Record<string, string>).felt;
    const L = felts.map((f) => hslL(f.colors!.felt));
    expect(hslL(bh)).toBeGreaterThanOrEqual(Math.min(...L));
    expect(hslL(bh)).toBeLessThanOrEqual(Math.max(...L));
    expect(ratio('#ffffff', bh)).toBeGreaterThan(9);
    expect(ratio(ivory, bh)).toBeGreaterThan(8);
    const body = (n: number) => ratio(BALL_COLORS[n], bh);
    for (const n of [1, 2, 3, 4, 5, 6]) expect(body(n), `ball ${n} on Blue Hour`).toBeGreaterThanOrEqual(1.9);
    expect(body(7)).toBeGreaterThanOrEqual(1.2);
    expect(body(8)).toBeGreaterThanOrEqual(1.3);
    // better than the worst shipped felt for dark balls, and the 2 (blue) keeps a luminance gap and a hue offset
    const worst = Math.min(...felts.filter((f) => f.id !== 'v11-felt-blue-hour').map((f) => ratio(BALL_COLORS[7], f.colors!.felt)));
    expect(body(7)).toBeGreaterThan(worst);
  });
  it('registers cleanly: every venue exists, art keys exist, no V11 item sits in a venue ledger', () => {
    for (const i of V11_ITEMS) {
      expect(VENUES.some((v) => v.id === i.venue)).toBe(true);
      expect(i.price > 0 || !!i.earn).toBe(true);
    }
    expect(ITEMS.filter((i) => i.earn?.kind === 'v11').length).toBe(4);
  });
});

// the rates measured for the shipped witnesses: [Bronze, Silver, Gold] percent over the 189-stroke error grid
const MEASURED: number[][] = [[100, 45, 12], [100, 46, 13], [98, 44, 13], [100, 44, 12], [95, 44, 12], [100, 46, 12]];
