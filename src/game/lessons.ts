import { Ball, makeBall, SimEvent } from '../core/physics';
import { pathClear } from '../core/geometry';
import { lessonTarget, type Lesson, type Zone } from './data';

export function lessonBalls(l: Lesson): Ball[] {
  const B: Ball[] = [];
  for (let n = 0; n <= 15; n++) {
    const b = makeBall(n, -100, -100);
    b.on = false;
    B[n] = b;
  }
  for (const [n, x, y] of l.balls) B[n] = makeBall(n, x, y);
  return B;
}

export interface LessonOutcome {
  success: boolean;
  /** the drill continues with another shot (multi-shot patterns) */
  next?: boolean;
  message: string;
}

export interface LessonCtx {
  /** shot index within the drill */
  step: number;
  /** called pocket for the 8 (-1 when none) */
  call: number;
}

const WALLS = ['top', 'bottom', 'left', 'right'];
const inZone = (b: Ball, z: Zone) => b.on && Math.hypot(b.x - z.x, b.y - z.y) <= z.r;

/**
 * Judge a drill attempt from the same physics events used by real racks.
 * Pure: the same events and table always produce the same verdict.
 */
export function judgeLesson(l: Lesson, events: SimEvent[], post: Ball[], ctx: LessonCtx = { step: 0, call: -1 }): LessonOutcome {
  const g = l.goal;
  if (g.kind === 'free') return { success: true, message: 'Shot played.' };
  const pks = events.filter((e) => e.t === 'pk') as Extract<SimEvent, { t: 'pk' }>[];
  const cus = events.filter((e) => e.t === 'cu') as Extract<SimEvent, { t: 'cu' }>[];
  const scratched = pks.some((e) => e.a === 0) || !post[0].on;
  const first = events.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
  const firstBall = first ? (first.a === 0 ? first.b : first.a) : -1;
  const want = lessonTarget(l, ctx.step);
  if (scratched) return { success: false, message: 'Scratch. The cue ball dropped: try a softer stroke.' };
  if (firstBall < 0) return { success: false, message: `No contact. Aim at the ${want}.` };
  if (firstBall !== want) return { success: false, message: `Hit the ${want} first.` };
  const potIn = (n: number, p: number) => pks.some((e) => e.a === n && e.p === p);
  const railAfter = pks.length > 0 || cus.some((e) => first && e.k > first.k);
  const cueRailAfter = cus.some((e) => e.a === 0 && !e.j && first && e.k > first.k);
  const eightResult = (fixed?: number): LessonOutcome => {
    const pe = pks.find((e) => e.a === 8);
    if (ctx.call < 0) return { success: false, message: 'Call a pocket first: tap the pocket you want.' };
    if (fixed !== undefined && ctx.call !== fixed) return { success: false, message: 'Wrong call. This drill wants the marked pocket.' };
    if (!pe) return { success: false, message: 'The 8 stayed up. Check the angle into your called pocket.' };
    if (pe.p !== ctx.call) return { success: false, message: 'The 8 dropped in the wrong pocket. In a rack that loses.' };
    if (pks.some((e) => e.a !== 8)) return { success: false, message: 'Pot only the 8 on this shot.' };
    return { success: true, message: 'Called and potted. Cleared.' };
  };
  switch (g.kind) {
    case 'pot':
      if (!potIn(g.ball, g.pocket)) return { success: false, message: pks.some((e) => e.a === g.ball) ? 'Right ball, wrong pocket.' : 'Close. Adjust the aim and try again.' };
      if (g.avoid && inZone(post[0], g.avoid)) return { success: false, message: 'Potted, but the cue ball ran into the red ring. Add a little draw.' };
      return { success: true, message: 'Clean pot. Cleared.' };
    case 'pot-zone': {
      if (!potIn(g.ball, g.pocket)) return { success: false, message: 'Pot the ball first, then worry about position.' };
      if (g.cueRail && !cueRailAfter) return { success: false, message: 'Potted, but the cue ball must use a cushion first.' };
      if (inZone(post[0], g.zone)) return { success: true, message: 'Pot and position. Cleared.' };
      return { success: false, message: 'Potted, but the cue ball missed the ring. Adjust spin or power.' };
    }
    case 'route': {
      if (!potIn(g.ball, g.pocket)) return { success: false, message: 'Pot the ball first.' };
      const walls = new Set(cus.filter((e) => e.a === 0 && !e.j && first && e.k > first.k).map((e) => e.w));
      if (walls.size < g.rails) return { success: false, message: `The cue ball touched ${walls.size} cushion${walls.size === 1 ? '' : 's'}. It needs ${g.rails} different ones.` };
      if (!inZone(post[0], g.zone)) return { success: false, message: 'Good route, but it stopped outside the ring.' };
      return { success: true, message: 'Two-rail route. Cleared.' };
    }
    case 'bank': {
      const pe = pks.find((e) => e.a === g.ball);
      const touch = events.find((e) => e.t === 'bb' && (e.a === g.ball || e.b === g.ball));
      const rail = !!pe && !!touch && cus.some((e) => e.a === g.ball && !e.j && e.k > touch.k && e.k < pe.k);
      if (pe && pe.p === g.pocket && rail) {
        if (g.zone && !inZone(post[0], g.zone)) return { success: false, message: 'Banked, but the cue ball finished outside the ring.' };
        return { success: true, message: 'Banked it. Cleared.' };
      }
      if (pe && !rail) return { success: false, message: 'It dropped without a real rail. Jaws do not count.' };
      return { success: false, message: `Watch where the ${g.ball} meets the cushion and adjust.` };
    }
    case 'safety': {
      if (pks.length) return { success: false, message: 'Something dropped. A safety pots nothing.' };
      if (!railAfter) return { success: false, message: 'Foul: a ball must reach a cushion after contact.' };
      if (!inZone(post[0], g.zone)) return { success: false, message: 'Legal, but the cue ball is not hidden. Aim for the ring.' };
      if (g.hideFrom !== undefined) {
        const h = post[g.hideFrom];
        if (h.on && pathClear(post, post[0].x, post[0].y, h.x, h.y, [0, g.hideFrom])) return { success: false, message: `In the ring, but there is still a straight line to the ${g.hideFrom}.` };
      }
      return { success: true, message: 'Locked up. Cleared.' };
    }
    case 'kick': {
      const firstCue = cus.find((e) => e.a === 0 && first && e.k < first.k);
      if (!firstCue) return { success: false, message: `Go off a cushion before the ${g.ball}.` };
      if (g.wall && WALLS[firstCue.w] !== g.wall) return { success: false, message: `Use the ${g.wall} cushion first.` };
      if (g.rails) {
        const before = new Set(cus.filter((e) => e.a === 0 && !e.j && first && e.k < first.k).map((e) => e.w));
        if (before.size < g.rails) return { success: false, message: `The cue ball touched ${before.size} cushion${before.size === 1 ? '' : 's'} before the ${g.ball}. It needs ${g.rails} different ones.` };
      }
      if (!railAfter) return { success: false, message: 'Contact, but nothing reached a cushion after it.' };
      if (g.zone && !inZone(post[0], g.zone)) return { success: false, message: 'Legal kick, but the cue ball finished outside the ring.' };
      return { success: true, message: 'Great kick. Cleared.' };
    }
    case 'combo': {
      const transfer = events.some((e) => e.t === 'bb' && ((e.a === g.first && e.b === g.ball) || (e.b === g.first && e.a === g.ball)));
      if (potIn(g.ball, g.pocket) && transfer) return { success: true, message: 'Combination made. Cleared.' };
      return { success: false, message: 'Line the two balls up with the pocket.' };
    }
    case 'breakout': {
      if (!potIn(g.ball, g.pocket)) return { success: false, message: `Pot the ${g.ball} in the marked pocket first.` };
      const hitPack = events.some((e) => e.t === 'bb' && first && e.k > first.k && ((e.a === 0 && [...g.cluster, g.open].includes(e.b)) || (e.b === 0 && [...g.cluster, g.open].includes(e.a))));
      if (!hitPack) return { success: false, message: 'Potted, but the cue ball never reached the cluster.' };
      const o = post[g.open];
      if (!o.on) return { success: false, message: `The ${g.open} dropped. Open it up, do not pot it.` };
      const gap = Math.min(...post.filter((b) => b.on && b.n !== g.open && b.n !== 0).map((b) => Math.hypot(b.x - o.x, b.y - o.y)));
      if (gap < 36) return { success: false, message: `The ${g.open} is still tied up. Hit the pack a little firmer.` };
      return { success: true, message: 'Pack opened. Cleared.' };
    }
    case 'sequence': {
      if (ctx.step < g.balls.length) {
        const n = g.balls[ctx.step];
        if (pks.some((e) => e.a === 8)) return { success: false, message: 'The 8 went down early. That loses a rack.' };
        if (!pks.some((e) => e.a === n)) return { success: false, message: `The ${n} stayed up.` };
        const last = ctx.step === g.balls.length - 1 && !g.eight;
        if (last && g.zone && !inZone(post[0], g.zone)) return { success: false, message: 'Potted, but the leave missed the ring.' };
        if (last) return { success: true, message: 'Sequence complete. Cleared.' };
        const nx = ctx.step + 1 < g.balls.length ? `the ${g.balls[ctx.step + 1]}` : 'the 8: call a pocket';
        return { success: true, next: true, message: `Good. Next: ${nx}.` };
      }
      return eightResult();
    }
    case 'call8':
      return eightResult(g.pocket);
    case 'pattern':
      if (ctx.step === 0) {
        if (pks.some((e) => e.a === 8)) return { success: false, message: 'The 8 went down early. That loses a rack.' };
        if (!pks.some((e) => e.a === g.ball)) return { success: false, message: `Pot the ${g.ball} first.` };
        return { success: true, next: true, message: `Nice. Now call a pocket and pot the 8.` };
      }
      return eightResult();
  }
  return { success: false, message: 'Try again.' };
}
