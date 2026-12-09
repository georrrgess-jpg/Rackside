/** V12 venue expansion: Monorail Lounge, Sapphire Vault, Caldera Lounge and The Pinnacle (levels 31-38). */
import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { newSave } from '../src/game/save';
import { buy, grantEarned, isVenueOpen, venueLedger, levelOf, MAX_LEVEL } from '../src/game/economy';
import { VENUES, RIVALS, ITEMS, LESSONS, CUPS, CUP_BALLS, TOURS, LEVELS, DECOR_SETS, DEFAULT_OWNED, GOALS, item, rival, venue, cup, tour, lesson, lessonSteps, type Lesson } from '../src/game/data';
import { V10_VENUE_IDS } from '../src/game/chapters10';
import { V8_DRILL_CHECKS, type DrillCheck } from '../src/game/drills8';
import { V10_DRILL_CHECKS } from '../src/game/drills10';
import { V12_LESSONS, V12_DRILL_CHECKS } from '../src/game/drills12';
import { V12_VENUE_IDS, V12_VENUES, V12_RIVALS, V12_VENUE_ITEMS, V12_CUPS, V12_TOURS, V12_LEVELS, V12_ROOM, V12_FIRST_LEVEL } from '../src/game/chapters-v12-venues';
import { RIVAL_TAGS } from '../src/features/rivalfiles';
import { pendingArrivals } from '../src/features/arrival';
import { BEATS } from '../src/game/story';
import { lessonBalls, judgeLesson } from '../src/game/lessons';
import { applyStrike, strikeVec, run, canPlace, cloneBalls, inPlayArea, type Ball } from '../src/core/physics';

const IDS: readonly string[] = V12_VENUE_IDS;
const ownRivals = RIVALS.filter((r) => IDS.includes(r.venue));
const ownItems = ITEMS.filter((i) => IDS.includes(i.venue) || V12_VENUE_ITEMS.includes(i));

describe('V12 venues: identity and order', () => {
  it('adds four venues, twelve rivals, four cups, eight drills and two Tours with unique IDs', () => {
    expect(V12_VENUES.length).toBe(4);
    expect(V12_RIVALS.length).toBe(12);
    expect(V12_CUPS.length).toBe(4);
    expect(V12_LESSONS.length).toBe(8);
    expect(V12_TOURS.length).toBe(2);
    for (const list of [VENUES, RIVALS, ITEMS, LESSONS, CUPS, GOALS, TOURS] as { id: string }[][]) expect(new Set(list.map((x) => x.id)).size, 'unique ids').toBe(list.length);
    for (const v of V12_VENUES) expect(VENUES).toContain(v);
    for (const r of V12_RIVALS) expect(RIVALS).toContain(r);
    for (const i of V12_VENUE_ITEMS) expect(item(i.id)).toBe(i);
  });

  it('extends the level table 31-38 past the V10 curve and opens one venue per odd level', () => {
    expect(LEVELS.slice(30)).toEqual(V12_LEVELS);
    expect(MAX_LEVEL).toBe(38);
    expect(V12_FIRST_LEVEL).toBe(31);
    // the V10 rule continues: delta(n) = 500 + 25 (n - 17), and deltas never shrink
    for (let n = 31; n <= 38; n++) expect(LEVELS[n - 1] - LEVELS[n - 2], `level ${n}`).toBe(500 + 25 * (n - 17));
    expect(V12_VENUES.map((v) => LEVELS.indexOf(v.xp) + 1)).toEqual([31, 33, 35, 37]);
    expect(V12_VENUES.map((v) => v.id)).toEqual([...V12_VENUE_IDS]);
  });

  it('is in XP order after The Grand Arena, with every gate on a level threshold and none shared', () => {
    const order = [...VENUES].sort((a, b) => a.xp - b.xp);
    expect(order.slice(-4).map((v) => v.id)).toEqual([...V12_VENUE_IDS]);
    expect(VENUES.slice(-4).map((v) => v.id), 'VENUES stays sorted by xp').toEqual([...V12_VENUE_IDS]);
    expect(V12_VENUES[0].xp).toBeGreaterThan(venue('grand-arena').xp);
    for (let i = 1; i < V12_VENUES.length; i++) expect(V12_VENUES[i].xp).toBeGreaterThan(V12_VENUES[i - 1].xp);
    for (const v of V12_VENUES) {
      expect(LEVELS).toContain(v.xp);
      expect(VENUES.filter((x) => x.xp === v.xp).length, v.id).toBe(1);
    }
  });

  it('opens each venue exactly at its gate through normal play', () => {
    for (const v of V12_VENUES) {
      const s = newSave(0);
      s.xp = v.xp - 1;
      expect(isVenueOpen(s, v.id), `${v.id} locked below its gate`).toBe(false);
      s.xp = v.xp;
      expect(isVenueOpen(s, v.id), `${v.id} open at its gate`).toBe(true);
      expect(pendingArrivals(s).map((x) => x.id), `${v.id} arrival card`).toContain(v.id);
      expect(levelOf(v.xp)).toBe(LEVELS.indexOf(v.xp) + 1);
    }
  });

  it('gives every venue a room palette, art, three rivals, a cup and a tag line', () => {
    for (const v of V12_VENUES) {
      expect(V12_ROOM[v.id], v.id).toBeTruthy();
      for (const k of ['bg', 'ink', 'accent', 'glow'] as const) expect(V12_ROOM[v.id][k]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(v.rivals.length).toBe(3);
      expect(v.cup).toBeTruthy();
      expect(v.blurb.length).toBeGreaterThan(20);
      expect(v.opens.length).toBeGreaterThan(20);
      for (const r of v.rivals) expect(rival(r).venue).toBe(v.id);
    }
  });
});

describe('V12 venues: every reward is grantable', () => {
  const maxed = newSave(0);
  maxed.xp = 40_000;
  for (const r of VENUES.flatMap((v) => v.rivals)) maxed.rivalWins[r] = 1;
  maxed.cupsWon = CUPS.map((c) => c.id);
  for (const t of TOURS) maxed.tours[t.id] = [3, 3, 3];
  for (const l of LESSONS) maxed.lessons[l.id] = { cleared: true, tries: 1, clears: 1 };
  grantEarned(maxed);

  it('shop items are sold at their own open venue, and only there', () => {
    for (const it of ownItems.filter((i) => i.price > 0)) {
      const v = venue(it.venue);
      const locked = { ...newSave(0), xp: v.xp - 1, coins: 99_999 };
      if (v.xp > 0) expect(buy(locked, it.id).ok, `${it.id} locked`).toBe(false);
      const open = { ...newSave(0), xp: v.xp, coins: 99_999 };
      expect(buy(open, it.id).ok, `${it.id} purchasable`).toBe(true);
    }
  });

  it('earned items name a real, reachable route and arrive once the fact is saved', () => {
    for (const it of ownItems.filter((i) => i.price < 0)) {
      const e = it.earn!;
      expect(e, `${it.id} has an earn route`).toBeTruthy();
      // rival signatures are granted by the rival win itself; every other route by saved facts
      if (e.kind !== 'rival') expect(maxed.owned, `${it.id} granted`).toContain(it.id);
      switch (e.kind) {
        case 'rival':
          expect(rival(e.id).reward, it.id).toBe(it.id);
          break;
        case 'cup':
          expect(cup(e.id)?.reward === it.id || CUP_BALLS[e.id] === it.id, it.id).toBe(true);
          break;
        case 'tour': {
          const [tid, k] = e.id.split(':');
          const t = tour(tid)!;
          expect(t, it.id).toBeTruthy();
          if (!['patch', 'silver', 'gold'].includes(k)) expect(t.stops[Number(k)].guest, `${it.id} guest stop`).toBe(false);
          break;
        }
        case 'level':
          expect(Number(e.id)).toBeGreaterThanOrEqual(V12_FIRST_LEVEL);
          expect(Number(e.id)).toBeLessThanOrEqual(MAX_LEVEL);
          break;
        default:
          expect(['rivals', 'drills', 'ledger'], it.id).toContain(e.kind);
      }
    }
    for (const it of ownItems.filter((i) => i.price === 0)) expect(DEFAULT_OWNED, it.id).toContain(it.id);
  });

  it('each rival cue, cup cue, cup ball set, earned felt and ledger trim has its own source', () => {
    for (const v of V12_VENUES) {
      const last = rival(v.rivals[2]);
      expect(last.reward, `${v.id} final rival cue`).toBeTruthy();
      expect(item(last.reward!)?.earn).toMatchObject({ kind: 'rival', id: last.id });
      const c = cup(v.cup!)!;
      expect(c.stages[c.stages.length - 1].rival).toBe(last.id);
      expect(item(c.reward!)?.earn).toMatchObject({ kind: 'cup', id: c.id });
      expect(item(CUP_BALLS[c.id])?.slot).toBe('balls');
      const felt = ITEMS.find((i) => i.slot === 'felt' && i.venue === v.id && i.earn?.kind === 'rivals')!;
      expect(felt, `${v.id} earned felt`).toBeTruthy();
      expect(ITEMS.find((i) => i.slot === 'trim' && i.venue === v.id)?.earn?.kind).toBe('ledger');
      // the shelf: three cues, one ball set, one felt
      expect(ITEMS.filter((i) => i.venue === v.id && i.price > 0 && !i.id.startsWith('v17-')).map((i) => i.slot).sort()).toEqual(['balls', 'cue', 'cue', 'cue', 'felt']);
    }
  });

  it('beating all three rivals grants the felt; a complete ledger grants the trim (and nothing earlier does)', () => {
    for (const v of V12_VENUES) {
      const felt = ITEMS.find((i) => i.slot === 'felt' && i.venue === v.id && i.earn?.kind === 'rivals')!;
      const trim = ITEMS.find((i) => i.slot === 'trim' && i.venue === v.id)!;
      const s = newSave(0);
      s.xp = 40_000;
      for (const r of v.rivals.slice(0, 2)) s.rivalWins[r] = 1;
      grantEarned(s);
      expect(s.owned, `${v.id} two wins`).not.toContain(felt.id);
      s.rivalWins[v.rivals[2]] = 1;
      grantEarned(s);
      expect(s.owned, `${v.id} three wins`).toContain(felt.id);
      expect(s.owned, `${v.id} trim not yet`).not.toContain(trim.id);
      s.cupsWon.push(v.cup!);
      for (const l of LESSONS.filter((x) => x.venue === v.id)) s.lessons[l.id] = { cleared: true, tries: 1, clears: 1 };
      grantEarned(s);
      expect(s.owned, `${v.id} full ledger`).toContain(trim.id);
    }
  });
});

describe('V12 venues: ledger completeness', () => {
  it('every ledger lists 3 rivals, the cup and 2 drills, each with a route that exists', () => {
    for (const v of V12_VENUES) {
      const led = venueLedger(newSave(0), v.id);
      expect(led.total, v.id).toBe(6);
      expect(led.items.map((i) => i.act.split(':')[0])).toEqual(['rival', 'rival', 'rival', 'cup', 'lesson', 'lesson']);
      for (const it of led.items) {
        const [kind, id] = it.act.split(':');
        if (kind === 'rival') expect(rival(id).venue).toBe(v.id);
        if (kind === 'cup') expect(cup(id)?.venue).toBe(v.id);
        if (kind === 'lesson') expect(lesson(id)?.venue).toBe(v.id);
      }
      expect(LESSONS.filter((l) => l.venue === v.id).length).toBe(2);
    }
  });
  it('a decor-less venue still has a complete trim for its ledger and no stray decor set', () => {
    for (const d of DECOR_SETS) expect(IDS).not.toContain(d.venue);
    for (const v of V12_VENUES) expect(ITEMS.filter((i) => i.slot === 'trim' && i.venue === v.id && !i.id.startsWith('v17-')).length).toBe(1);
  });
  it('every Tour stop uses a real venue and rival, two Tours open with the new venues and hold three stops', () => {
    for (const t of V12_TOURS) {
      expect(TOURS).toContain(t);
      expect(t.stops.length).toBe(3);
      for (const o of t.opensWith) expect(IDS).toContain(o);
      for (const st of t.stops) expect(rival(st.rival).venue).toBe(st.venue);
      expect(t.stops.filter((s) => !s.guest).length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('V12 rivals: calibrated difficulty and honest tags', () => {
  const order = V12_VENUES.flatMap((v) => v.rivals.map((r) => rival(r)));
  it('the aim error shrinks with every rival, starting below The Grand Arena final', () => {
    expect(order.length).toBe(12);
    const ezra = rival('ezra');
    expect(order[0].ai.aim).toBeLessThan(ezra.ai.aim);
    for (let i = 1; i < order.length; i++) expect(order[i].ai.aim, `${order[i].id} stronger than ${order[i - 1].id}`).toBeLessThan(order[i - 1].ai.aim);
  });
  it('is monotonic within each venue and never plays dumber than the Arena on any lever', () => {
    for (const v of V12_VENUES) {
      const [a, b, c] = v.rivals.map((r) => rival(r));
      expect(a.ai.aim).toBeGreaterThan(b.ai.aim);
      expect(b.ai.aim).toBeGreaterThan(c.ai.aim);
    }
    const ezra = rival('ezra').ai;
    for (const r of order) {
      expect(r.ai.look, r.id).toBeGreaterThanOrEqual(ezra.look);
      expect(r.ai.pos, r.id).toBeGreaterThanOrEqual(0.95);
      expect(r.ai.psig, r.id).toBeLessThanOrEqual(ezra.psig + 0.003);
    }
    // the world champion is the strongest overall
    const top = order[order.length - 1];
    expect(top.id).toBe('octavia');
    expect(top.ai.aim).toBeLessThanOrEqual(Math.min(...order.map((r) => r.ai.aim)));
    expect(top.ai.psig).toBeLessThanOrEqual(Math.min(...order.map((r) => r.ai.psig)));
  });
  it('every authored tag exists and agrees with the real profile, 1-3 per rival, and traits do not repeat', () => {
    for (const r of ownRivals) {
      expect(r.tags?.length, r.id).toBeGreaterThan(0);
      expect(r.tags!.length, r.id).toBeLessThanOrEqual(3);
      for (const t of r.tags!) {
        expect(RIVAL_TAGS[t], `${r.id}:${t}`).toBeDefined();
        expect(RIVAL_TAGS[t].agrees(r.ai), `${r.id}:${t}`).toBe(true);
      }
    }
    expect(new Set(ownRivals.map((r) => JSON.stringify(r.ai))).size).toBe(ownRivals.length);
    for (const v of V12_VENUES) expect(new Set(v.rivals.map((r) => JSON.stringify(rival(r).tags))).size, `${v.id} styles differ`).toBe(3);
  });
});

describe('V12 Academy drills', () => {
  type W = NonNullable<Lesson['witness']>[number];
  const D = Math.PI / 180;
  function shot(l: Lesson, base: Ball[], w: W, step: number) {
    const B = cloneBalls(base);
    applyStrike(B, strikeVec(w));
    const out = judgeLesson(l, run(B).events, B, { step, call: w.call ?? -1 });
    return { out, B };
  }
  function states(l: Lesson): Ball[][] {
    const out: Ball[][] = [];
    let B = lessonBalls(l);
    for (let s = 0; s < l.witness!.length; s++) {
      out.push(B);
      B = shot(l, B, l.witness![s], s).B;
    }
    return out;
  }

  it('has two drills per venue with checks declared, never looser than the last V10 tier', () => {
    for (const v of V12_VENUE_IDS) expect(V12_LESSONS.filter((l) => l.venue === v).length, v).toBe(2);
    let prev: DrillCheck = V10_DRILL_CHECKS[Object.keys(V10_DRILL_CHECKS).pop()!] ?? V8_DRILL_CHECKS['grand-closeout'];
    expect(prev.aim).toBeLessThanOrEqual(0.12);
    for (const l of V12_LESSONS) {
      const c = V12_DRILL_CHECKS[l.id];
      expect(c, l.id).toBeTruthy();
      expect(c.aim, l.id).toBeLessThanOrEqual(0.1);
      expect(c.pow, l.id).toBeLessThanOrEqual(0.05);
      expect(c.aim, l.id).toBeLessThanOrEqual(prev.aim);
      expect(c.pow, l.id).toBeLessThanOrEqual(prev.pow);
      prev = c;
    }
    expect(V10_VENUE_IDS.length).toBe(6);
  });

  it('every layout is legal: balls on the table and not touching', () => {
    for (const l of V12_LESSONS) {
      const B = lessonBalls(l);
      expect(B[0].on, l.id).toBe(true);
      for (const b of B) {
        if (!b.on) continue;
        expect(inPlayArea(b.x, b.y), `${l.id} ball ${b.n}`).toBe(true);
        expect(canPlace(B, b.x, b.y, false, b.n), `${l.id} ball ${b.n}`).toBe(true);
      }
    }
  });

  for (const l0 of V12_LESSONS) {
    const l = lesson(l0.id)!;
    const c = V12_DRILL_CHECKS[l.id];
    describe(`${l.name} (${l.venue})`, () => {
      it('replays its stored witness', () => {
        expect(l.witness, `${l.id}: run npx vite-node scripts/solve-drills.ts ${l.id}`).toBeTruthy();
        expect(l.witness!.length).toBe(lessonSteps(l));
        const S = states(l);
        l.witness!.forEach((w, step) => {
          const r = shot(l, S[step], w, step);
          expect(r.out.success, `${l.id} step ${step}: ${r.out.message}`).toBe(true);
          if (step < l.witness!.length - 1) expect(r.out.next).toBe(true);
        });
      });
      it(`succeeds within ±${c.aim}° aim and ±${Math.round(c.pow * 100)}% power of the witness`, () => {
        const S = states(l);
        l.witness!.forEach((w, step) => {
          for (const f of [-1, -0.5, 0.5, 1]) {
            const r = shot(l, S[step], { ...w, ang: w.ang + f * c.aim * D }, step);
            expect(r.out.success, `${l.id} step ${step} aim ${(f * c.aim).toFixed(2)}°: ${r.out.message}`).toBe(true);
          }
          for (const m of [1 - c.pow, 1 + c.pow]) {
            const r = shot(l, S[step], { ...w, pow: Math.min(1, w.pow * m) }, step);
            expect(r.out.success, `${l.id} step ${step} power x${m}: ${r.out.message}`).toBe(true);
          }
        });
      });
      it('fails its near misses', () => {
        const S = states(l);
        const last = l.witness!.length - 1;
        for (const nm of c.nearMiss) {
          for (let step = 0; step <= last; step++) {
            if (nm.step !== undefined && nm.step !== step) continue;
            if (nm.step === undefined && nm.pow !== undefined && step < last) continue;
            const w = l.witness![step];
            const r = shot(l, S[step], { ...w, ang: w.ang + (nm.aim ?? 0) * D, pow: Math.min(1, w.pow * (nm.pow ?? 1)) }, step);
            expect(r.out.success, `${l.id} step ${step} near miss ${JSON.stringify(nm)} should fail`).toBe(false);
          }
        }
      });
    });
  }
});

describe('V12 art and story', () => {
  const size = (n: string) => statSync(`src/assets/art/${n}.webp`).size;
  it('ships every venue image and portrait inside the size budget', () => {
    let total = 0;
    for (const v of V12_VENUES) {
      expect(size(v.art), v.art).toBeLessThanOrEqual(14 * 1024);
      total += size(v.art);
    }
    for (const r of V12_RIVALS) {
      expect(size(r.portrait), r.portrait).toBeLessThanOrEqual(9 * 1024);
      total += size(r.portrait);
    }
    expect(total).toBeLessThan(170 * 1024);
  });
  it('gives each venue an arrival scene and the final rival a win beat in the story', () => {
    for (const id of V12_VENUE_IDS) {
      expect(BEATS.some((b) => b.when.k === 'venue' && b.when.id === id), `arrival for ${id}`).toBe(true);
    }
    for (const id of ['ilse', 'halden', 'ysolde', 'octavia']) expect(BEATS.some((b) => b.when.k === 'win' && b.when.rival === id), `win beat for ${id}`).toBe(true);
    for (const b of BEATS) for (const ln of b.lines) expect(ln.text.length, b.id).toBeLessThanOrEqual(110);
  });
  it('wires the level-up copy to the real maximum level', () => {
    const src = readFileSync('src/features/levelup.ts', 'utf8');
    expect(src).not.toContain("'Past level 30'");
    expect(src).toContain('Past level ${MAX_LEVEL}');
  });
});
