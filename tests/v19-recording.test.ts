import { describe, it, expect, vi } from 'vitest';
import {
  pickMime, extFor, capReached, REC_CAP_MS, MIME_ORDER, REC_MODES, recFilename, fmtDuration, fmtMB, recSize, parseCamera, cropRect,
  saveRecording, releaseRecording, recordingSupported, type Recording,
  recGap, recWants, recPlayMs, recCardShown, REC_STARVE_MS, recDue, REC_SLOW_FPS, REC_MAX_FPS, REC_FAST_AFTER, REC_SLOW_AFTER,
} from '../src/features/recording';
import { ACTIONS, slot } from '../src/ui/plugins';
import { newSave } from '../src/game/save';

const mk = (over: Partial<Recording> = {}): Recording => ({
  blob: new Blob([new Uint8Array(4000)], { type: 'video/webm' }),
  mime: 'video/webm;codecs=vp9',
  ext: 'webm',
  ms: 61_000,
  capped: false,
  label: 'Neighborhood',
  when: new Date(2026, 11, 3, 9, 7),
  resultId: 'r1',
  url: null,
  ...over,
});

describe('V19 recording: formats and limits', () => {
  it('prefers mp4, then vp9, vp8, plain webm', () => {
    expect(MIME_ORDER).toEqual(['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']);
    const only = (set: string[]) => ({ isTypeSupported: (t: string) => set.includes(t) });
    expect(pickMime(only(MIME_ORDER))).toBe('video/mp4');
    expect(pickMime(only(['video/webm;codecs=vp9', 'video/webm']))).toBe('video/webm;codecs=vp9');
    expect(pickMime(only(['video/webm;codecs=vp8', 'video/webm']))).toBe('video/webm;codecs=vp8');
    expect(pickMime(only(['video/webm']))).toBe('video/webm');
    expect(pickMime(only([]))).toBeNull();
    expect(pickMime(undefined)).toBeNull();
    expect(pickMime({ isTypeSupported: () => { throw new Error('x'); } })).toBeNull();
  });
  it('maps a mime to an allowed extension', () => {
    expect(extFor('video/mp4')).toBe('mp4');
    expect(extFor('video/webm;codecs=vp9')).toBe('webm');
  });
  it('stops at exactly eight minutes', () => {
    expect(REC_CAP_MS).toBe(8 * 60 * 1000);
    expect(capReached(REC_CAP_MS - 1)).toBe(false);
    expect(capReached(REC_CAP_MS)).toBe(true);
    expect(capReached(REC_CAP_MS * 3)).toBe(true);
  });
  it('records only the modes that end on the Results screen', () => {
    expect(REC_MODES).toEqual(['career', 'quick', 'cup', 'ranked', 'tour']);
    for (const m of ['practice', 'academy', 'tutorial', 'sandbox', 'breaklab', 'night', 'versus']) expect(REC_MODES).not.toContain(m);
  });
  it('keeps the video small: long side 540 (V26), aspect kept, even sizes', () => {
    expect(recSize(390, 844)).toEqual({ w: 250, h: 540 });
    expect(recSize(1200, 800)).toEqual({ w: 540, h: 360 });
    const s = recSize(333, 777);
    expect(Math.max(s.w, s.h)).toBe(540);
    expect(s.w % 2 + s.h % 2).toBe(0);
    expect(recSize(0, 10)).toEqual({ w: 0, h: 0 });
  });
  it('V26: captures at 15 fps until the device check passes, and never fights a slow device', () => {
    const fps = (g: number) => Math.round(1000 / (g + 2));
    expect(fps(recGap(0, 0))).toBe(REC_SLOW_FPS);
    expect(fps(recGap(REC_FAST_AFTER - 1, 0))).toBe(REC_SLOW_FPS);
    expect(fps(recGap(REC_FAST_AFTER, 0))).toBe(REC_MAX_FPS);
    expect(fps(recGap(REC_FAST_AFTER * 5, REC_SLOW_AFTER))).toBe(REC_SLOW_FPS);
  });
  it('V26: skips frames where only the cue breathes, or the game itself was busy', () => {
    expect(recWants(2, false)).toBe(true);
    expect(recWants(2, true)).toBe(false);
    expect(recWants(9, false)).toBe(false);
    expect(recWants(8, false)).toBe(true);
    // a heavy frame is still taken once the clip has gone REC_STARVE_MS without a picture (the break stays watchable)
    expect(recWants(12, false, REC_STARVE_MS - 1)).toBe(false);
    expect(recWants(12, false, REC_STARVE_MS)).toBe(true);
    expect(recWants(12, true, 500)).toBe(false);
  });
  it('paces captures on a due time so 40 ms frames still record at ~15 fps', () => {
    const gap = 1000 / REC_SLOW_FPS - 2;
    let due = 0;
    let n = 0;
    for (let t = 0; t < 4000; t += 40) {
      const d = recDue(t, due, gap);
      due = d.due;
      if (d.take) n++;
    }
    // 100 frames over 4 s: about 60 captures (15 fps), never every frame
    expect(n).toBeGreaterThanOrEqual(55);
    expect(n).toBeLessThan(75);
    // 16.7 ms frames at the 30 fps gap: about every other frame (the average is 1000 / gap, ~32 fps)
    const g30 = 1000 / REC_MAX_FPS - 2;
    due = 0;
    n = 0;
    for (let i = 0; i < 120; i++) {
      const d = recDue(i * (1000 / 60), due, g30);
      due = d.due;
      if (d.take) n++;
    }
    expect(n).toBeGreaterThanOrEqual(58);
    expect(n).toBeLessThanOrEqual(Math.ceil(2000 / g30) + 1);
    // far behind (back from the background): the schedule restarts from now, no burst
    const late = recDue(10_000, 100, gap);
    expect(late.take).toBe(true);
    expect(late.due).toBeCloseTo(10_000 + gap, 5);
    expect(recDue(10_000 + 10, late.due, gap).take).toBe(false);
  });
  it('V26: no recording card on the first Results', () => {
    expect(recCardShown(1)).toBe(false);
    expect(recCardShown(2)).toBe(true);
  });
  it('V26: the clip length leaves out time in the background', () => {
    expect(recPlayMs(30_000, 0, 20_000, 0)).toBe(10_000);
    // still hidden: the hidden stretch so far is left out too
    expect(recPlayMs(30_000, 0, 0, 12_000)).toBe(12_000);
    expect(recPlayMs(5, 10, 0, 0)).toBe(0);
  });
  it('reads the scene camera transform and crops to the table', () => {
    expect(parseCamera('')).toEqual({ x: 0, y: 0, s: 1 });
    expect(parseCamera('translate(3.0px,-2.5px) scale(1.0040)')).toEqual({ x: 3, y: -2.5, s: 1.004 });
    expect(parseCamera('translate(-1.2px,0.0px)')).toEqual({ x: -1.2, y: 0, s: 1 });
    expect(cropRect(null, 390, 844)).toEqual({ x: 0, y: 0, w: 390, h: 844 });
    const c = cropRect({ x: 10, y: 100, w: 370, h: 640 }, 390, 844, 22);
    expect(c.x).toBe(0);
    expect(c.w).toBe(390);
    expect(c.y).toBe(78);
    expect(c.h).toBe(684);
  });
  it('formats the card numbers', () => {
    expect(fmtDuration(0)).toBe('0:00');
    expect(fmtDuration(61_400)).toBe('1:01');
    expect(fmtDuration(480_000)).toBe('8:00');
    expect(fmtMB(2_345_000)).toBe('2.3 MB');
    expect(fmtMB(72_000_000)).toBe('72 MB');
  });
  it('names files rackside-<venue-or-mode>-<date>-<HHMM>.<ext>', () => {
    const d = new Date(2026, 11, 3, 9, 7);
    expect(recFilename('neighborhood', d, 'mp4')).toBe('rackside-neighborhood-2026-12-03-0907.mp4');
    expect(recFilename('Chicago Heights!!', d, 'webm')).toBe('rackside-chicago-heights-2026-12-03-0907.webm');
    expect(recFilename('', d, 'mov')).toBe('rackside-match-2026-12-03-0907.webm');
  });
});

describe('V19 recording: memory', () => {
  it('revokes the object URL and forgets it', () => {
    const r = mk({ url: 'blob:abc' });
    const revoke = vi.fn();
    expect(releaseRecording(r, { revokeObjectURL: revoke })).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:abc');
    expect(r.url).toBeNull();
    expect(releaseRecording(null, { revokeObjectURL: revoke })).toBeNull();
    expect(revoke).toHaveBeenCalledTimes(1);
  });
});

function fakeDoc() {
  const a = { href: '', download: '', rel: '', style: {} as Record<string, string>, click: vi.fn(), remove: vi.fn() };
  const doc = { createElement: vi.fn(() => a), body: { appendChild: vi.fn() } } as unknown as Document;
  return { a, doc };
}

describe('V19 recording: saving', () => {
  it('uses claude.use("downloads") when present and passes a mp4/webm filename and the blob', async () => {
    const save = vi.fn().mockResolvedValue({ status: 'saved' });
    const use = vi.fn().mockResolvedValue({ save });
    const { a, doc } = fakeDoc();
    const r = mk();
    const out = await saveRecording(r, { claude: { use }, doc });
    expect(use).toHaveBeenCalledWith('downloads');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].filename).toBe('rackside-neighborhood-2026-12-03-0907.webm');
    expect(save.mock.calls[0][0].data).toBe(r.blob);
    expect(out.kind).toBe('saved');
    expect(a.click).not.toHaveBeenCalled();
  });
  it('treats a declined save quietly and never retries', async () => {
    const save = vi.fn().mockRejectedValue({ code: 'declined', message: 'no' });
    const out = await saveRecording(mk(), { claude: { use: async () => ({ save }) }, doc: fakeDoc().doc });
    expect(out).toEqual({ kind: 'declined', msg: '' });
    expect(save).toHaveBeenCalledTimes(1);
  });
  it('shows a short note for other errors, once', async () => {
    const save = vi.fn().mockRejectedValue({ code: 'unavailable', message: 'x' });
    const out = await saveRecording(mk(), { claude: { use: async () => ({ save }) }, doc: fakeDoc().doc });
    expect(out.kind).toBe('error');
    expect(out.msg.length).toBeGreaterThan(5);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it('falls back to <a download> when downloads is null or claude is absent', async () => {
    const url = { createObjectURL: vi.fn(() => 'blob:xyz'), revokeObjectURL: vi.fn() };
    for (const claude of [undefined, { use: async () => null }, {}]) {
      const { a, doc } = fakeDoc();
      const r = mk({ ext: 'mp4', mime: 'video/mp4' });
      const out = await saveRecording(r, { claude: claude as never, doc, url, touch: false, nav: {} as never });
      expect(out.kind).toBe('saved');
      expect(a.download).toBe('rackside-neighborhood-2026-12-03-0907.mp4');
      expect(a.href).toBe('blob:xyz');
      expect(a.click).toHaveBeenCalledTimes(1);
      expect(r.url).toBe('blob:xyz');
    }
  });
  it('offers the share sheet on touch devices that can share the file', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const nav = { canShare: vi.fn(() => true), share };
    const { a, doc } = fakeDoc();
    const out = await saveRecording(mk(), { doc, nav: nav as never, touch: true });
    expect(out.kind).toBe('shared');
    expect(share).toHaveBeenCalledTimes(1);
    expect(a.click).not.toHaveBeenCalled();
  });
  it('a cancelled share is quiet; a failing share falls back to a download', async () => {
    const cancel = { canShare: () => true, share: vi.fn().mockRejectedValue({ name: 'AbortError' }) };
    expect((await saveRecording(mk(), { doc: fakeDoc().doc, nav: cancel as never, touch: true })).kind).toBe('declined');
    const broken = { canShare: () => true, share: vi.fn().mockRejectedValue(new Error('x')) };
    const { a, doc } = fakeDoc();
    const url = { createObjectURL: () => 'blob:q', revokeObjectURL: () => undefined };
    expect((await saveRecording(mk(), { doc, nav: broken as never, touch: true, url })).kind).toBe('saved');
    expect(a.click).toHaveBeenCalled();
  });
  it('never throws', async () => {
    const doc = { createElement: () => { throw new Error('boom'); }, body: {} } as unknown as Document;
    const out = await saveRecording(mk(), { doc, nav: {} as never, touch: false, url: { createObjectURL: () => 'blob:z', revokeObjectURL: () => undefined } });
    expect(out.kind).toBe('error');
  });
});

describe('V19 recording: inert without MediaRecorder', () => {
  it('reports unsupported and registers nothing in this environment', () => {
    expect(recordingSupported({})).toBe(false);
    expect(recordingSupported({ MediaRecorder: function () { /* no isTypeSupported */ } })).toBe(false);
    expect(recordingSupported()).toBe(false);
    expect(ACTIONS['rec-save']).toBeUndefined();
    const s = newSave(1);
    expect(slot('settings-display', s)).toBe('');
    expect(slot('results-detail', s)).toBe('');
  });
  it('is supported when MediaRecorder, captureStream and a mime exist', () => {
    const MR = Object.assign(function () { /* ctor */ }, { isTypeSupported: (t: string) => t === 'video/webm' });
    expect(recordingSupported({ MediaRecorder: MR, HTMLCanvasElement: { prototype: { captureStream() { /* stub */ } } } })).toBe(true);
    expect(recordingSupported({ MediaRecorder: MR, HTMLCanvasElement: { prototype: {} } })).toBe(false);
  });
  it('defaults the setting on and survives a save without it', () => {
    expect(newSave(1).settings.recordMatches).toBe(true);
  });
});
