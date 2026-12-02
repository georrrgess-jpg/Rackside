import { describe, it, expect } from 'vitest';
import { validate, replay, encode, decode, verifyCode, readStore, toLesson, LIMITS, type WTable } from '../src/features/workshop/model';
import { STARTERS } from '../src/features/workshop/starters';
import { lessonSteps } from '../src/game/data';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const base = (): WTable => clone(STARTERS[0]);

/** flip one character of the base64 body to a different legal character */
function tamper(code: string, at: number): string {
  const i = 4 + at;
  const c = code[i] === 'A' ? 'B' : 'A';
  return code.slice(0, i) + c + code.slice(i + 1);
}

describe('workshop starters', () => {
  it('ships six starters covering every challenge type', () => {
    expect(STARTERS).toHaveLength(6);
    expect(new Set(STARTERS.map((s) => s.id)).size).toBe(6);
    expect(new Set(STARTERS.map((s) => s.kind))).toEqual(new Set(['pot', 'bank', 'leave', 'finish']));
  });
  for (const s of STARTERS) {
    it(`starter ${s.id} validates and its stored solution clears it`, () => {
      expect(validate(s)).toEqual([]);
      expect(s.sol.length).toBe(lessonSteps(toLesson(s)));
      expect(replay(s)).toMatchObject({ ok: true });
    });
    it(`starter ${s.id} survives a share-code round trip`, () => {
      const code = encode(s);
      expect(code.length).toBeLessThanOrEqual(LIMITS.codeMax);
      const r = verifyCode(code);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.table).toEqual({ name: s.name, kind: s.kind, target: s.target, pocket: s.pocket, balls: s.balls, zone: s.zone, sol: s.sol });
    });
  }
});

describe('workshop share codes', () => {
  it('create, solve, share, import, clear: the round trip holds', () => {
    // "create": a fresh layout; "solve": reuse the straight-in solution, which the replay proves
    const made = base();
    made.name = 'Friday Night';
    expect(validate(made)).toEqual([]);
    expect(replay(made).ok).toBe(true);
    const code = encode(made);
    expect(code.startsWith('RW1-')).toBe(true);
    const imported = verifyCode(`  ${code}\n`);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.table.name).toBe('Friday Night');
    // the importer can clear it with the same strokes
    expect(replay(imported.table).ok).toBe(true);
    // re-encoding the import gives the identical code (stable collection key)
    expect(encode(imported.table)).toBe(code);
  });

  it('rejects a tampered code via the checksum', () => {
    const code = encode(base());
    for (const at of [0, 5, 12, 30]) {
      const r = decode(tamper(code, at));
      expect(r.ok).toBe(false);
    }
  });

  it('rejects over-long, wrong-version, garbage and empty input with clear errors', () => {
    const code = encode(base());
    const long = decode(code + 'A'.repeat(LIMITS.codeMax));
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.error).toMatch(/too long/i);
    const ver = decode(code.replace(/^RW1-/, 'RW9-'));
    expect(ver.ok).toBe(false);
    if (!ver.ok) expect(ver.error).toMatch(/version/i);
    for (const junk of ['', 'hello', 'RW1-', 'RW1-!!!!', '<script>alert(1)</script>', 'RW1-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA']) {
      const r = decode(junk);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
  });

  it('a code whose solution does not clear the table fails verification', () => {
    const t = base();
    t.sol = [{ ...t.sol[0], ang: t.sol[0].ang + 0.6 }];
    expect(replay(t).ok).toBe(false);
    const r = verifyCode(encode(t));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/could not be verified/i);
  });

  it('names are cleaned to safe text', () => {
    const t = base();
    t.name = 'Ace';
    const r = decode(encode(t));
    expect(r.ok && r.table.name).toBe('Ace');
  });
});

describe('workshop validation', () => {
  it('catches overlaps, off-cloth balls and too few balls', () => {
    const t = base();
    t.balls[1] = [1, t.balls[0][1] + 5, t.balls[0][2]];
    expect(validate(t).join(' ')).toMatch(/overlaps/);
    const off = base();
    off.balls[2] = [9, 2000, 120];
    expect(validate(off).join(' ')).toMatch(/off the cloth/);
    const few = base();
    few.balls = few.balls.slice(0, 2);
    expect(validate(few).join(' ')).toMatch(/at least 2/);
  });
  it('caps object balls at six and rejects duplicates', () => {
    const t = base();
    t.balls = [[0, 200, 220], [1, 400, 100], [2, 400, 160], [3, 400, 220], [4, 400, 280], [5, 400, 340], [6, 500, 100], [7, 500, 160]];
    expect(validate(t).join(' ')).toMatch(/at most 6/);
    const d = base();
    d.balls.push([1, 700, 100]);
    expect(validate(d).join(' ')).toMatch(/only appear once/);
  });
  it('enforces goal rules: target present, not the 8, a pocket, a ring, a true last group ball', () => {
    const t = base();
    t.target = 7;
    expect(validate(t).join(' ')).toMatch(/target/i);
    const eight = base();
    eight.balls.push([8, 700, 100]);
    eight.target = 8;
    expect(validate(eight).join(' ')).toMatch(/not the 8/);
    const np = base();
    np.pocket = -1;
    expect(validate(np).join(' ')).toMatch(/pocket/);
    const lv = clone(STARTERS.find((s) => s.kind === 'leave')!);
    lv.zone = undefined;
    expect(validate(lv).join(' ')).toMatch(/ring/);
    const fin = clone(STARTERS.find((s) => s.kind === 'finish')!);
    fin.balls.push([2, 700, 100]);
    expect(validate(fin).join(' ')).toMatch(/last group ball/);
  });
});

describe('workshop collection store', () => {
  it('keeps valid entries and drops junk', () => {
    const good = encode(base());
    const s = readStore({
      items: [
        { id: 'a', code: good, source: 'imported', added: 1, clears: 2 },
        { id: 'b', code: 'nope', source: 'made', added: 1, clears: 0 },
        { id: 3, code: good },
        null,
        { id: 'c', code: good + 'x'.repeat(700) },
      ],
      starters: ['st-cut', 5, 'x'.repeat(99)],
      draft: { kind: 'evil', balls: [] },
    });
    expect(s.items.map((e) => e.id)).toEqual(['a']);
    expect(s.items[0].clears).toBe(2);
    expect(s.starters).toEqual(['st-cut']);
    expect(s.draft).toBeNull();
    expect(readStore('garbage').items).toEqual([]);
  });
});
