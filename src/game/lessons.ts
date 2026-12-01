import { Ball, makeBall, SimEvent } from '../core/physics';
import type { Lesson } from './data';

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
  message: string;
}

/** Judge a lesson attempt from the same physics events used by real racks. */
export function judgeLesson(l: Lesson, events: SimEvent[], post: Ball[]): LessonOutcome {
  const g = l.goal;
  const pks = events.filter((e) => e.t === 'pk') as Extract<SimEvent, { t: 'pk' }>[];
  const scratched = pks.some((e) => e.a === 0) || !post[0].on;
  const first = events.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
  const firstBall = first ? (first.a === 0 ? first.b : first.a) : -1;
  if (scratched) return { success: false, message: 'The cue ball dropped. Try a softer stroke.' };
  const want = g.kind === 'combo' ? g.first : g.ball;
  if (firstBall < 0) return { success: false, message: `No contact. Aim at the ${want}.` };
  if (firstBall !== want) return { success: false, message: `Hit the ${want} first.` };
  const potIn = (n: number, p: number) => pks.some((e) => e.a === n && e.p === p);
  switch (g.kind) {
    case 'pot':
      if (potIn(g.ball, g.pocket)) return { success: true, message: 'Clean pot. Lesson cleared.' };
      return { success: false, message: pks.some((e) => e.a === g.ball) ? 'Right ball, wrong pocket.' : 'Close. Adjust the aim and try again.' };
    case 'pot-zone': {
      if (!potIn(g.ball, g.pocket)) return { success: false, message: 'Pot the ball first, then worry about position.' };
      const c = post[0];
      if (Math.hypot(c.x - g.zone.x, c.y - g.zone.y) <= g.zone.r) return { success: true, message: 'Pot and position. Lesson cleared.' };
      return { success: false, message: 'Potted, but the cue ball missed the ring. Adjust spin or power.' };
    }
    case 'bank': {
      const pe = pks.find((e) => e.a === g.ball);
      const touch = events.find((e) => e.t === 'bb' && (e.a === g.ball || e.b === g.ball));
      const rail = !!pe && !!touch && events.some((e) => e.t === 'cu' && e.a === g.ball && !e.j && e.k > touch.k && e.k < pe.k);
      if (pe && pe.p === g.pocket && rail) return { success: true, message: 'Banked it. Lesson cleared.' };
      if (pe && !rail) return { success: false, message: 'It dropped without a rail. Banks need a rail first.' };
      return { success: false, message: 'Watch where the 5 meets the rail and adjust.' };
    }
    case 'safety': {
      if (pks.length) return { success: false, message: 'Something dropped. A safety pots nothing.' };
      const railAfter = events.some((e) => e.t === 'cu' && first && e.k > first.k);
      if (!railAfter) return { success: false, message: 'Foul: a ball must reach a cushion after contact.' };
      const c = post[0];
      if (Math.hypot(c.x - g.zone.x, c.y - g.zone.y) <= g.zone.r) return { success: true, message: 'Locked up. Lesson cleared.' };
      return { success: false, message: 'Legal, but the cue ball is not hidden. Aim for the ring.' };
    }
    case 'kick': {
      const railFirst = events.some((e) => e.t === 'cu' && e.a === 0 && first && e.k < first.k);
      const railAfter = pks.length > 0 || events.some((e) => e.t === 'cu' && first && e.k > first.k);
      if (railFirst && railAfter) return { success: true, message: 'Great kick. Lesson cleared.' };
      return { success: false, message: railFirst ? 'Contact, but nothing reached a rail.' : 'Go off a rail before the 7.' };
    }
    case 'combo':
      if (potIn(g.ball, g.pocket)) return { success: true, message: 'Combination made. Lesson cleared.' };
      return { success: false, message: 'Line the two balls up with the pocket.' };
  }
}
