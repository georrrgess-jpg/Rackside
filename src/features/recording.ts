/**
 * V19 Match Recording: a small video of the match, offered on the Results screen.
 *
 * The table canvas and the transparent match canvas are composited into one small offscreen canvas that is only
 * captured (captureStream(0) + requestFrame) when the scene really painted a new frame, at most ~30 per second.
 * The game's final mix is tapped for audio while recording. Everything is wrapped so a failure never touches play;
 * with no MediaRecorder/captureStream the feature stays invisible. See docs/V19_RECORDING.md.
 */
import './recording.css';
import { registerAction, registerHook, registerSlot, type PluginHost } from '../ui/plugins';
import { frameTap } from '../render/frame-tap';
import { audio } from '../audio/engine';
import type { ResultSummary, SaveData } from '../game/save';

// ---------------------------------------------------------------- constants
/** V26: the video's long side; small enough that a capture costs little on a phone */
export const REC_LONG_SIDE = 540;
export const REC_BITRATE = 1_200_000;
export const REC_AUDIO_BITRATE = 64_000;
export const REC_MAX_FPS = 30;
export const REC_CAP_MS = 8 * 60 * 1000;
export const REC_SLICE_MS = 2000;
/** modes whose racks end on the Results screen */
export const REC_MODES = ['career', 'quick', 'cup', 'ranked', 'tour'];
const MIN_GAP_MS = 1000 / REC_MAX_FPS - 2;
/**
 * V26: captures start at this rate; a device that proves it has room (a run of quick paints and cheap captures)
 * is promoted to REC_MAX_FPS. A weak device (paints slower than ~35 fps) drops back here so recording never fights
 * the game.
 */
export const REC_SLOW_FPS = 15;
const SLOW_GAP_MS = 1000 / REC_SLOW_FPS - 2;
export const REC_SLOW_AFTER = 12;
/** V26: a frame whose own draw took longer than this is not captured (the game needs the time more) */
export const REC_WORK_SKIP_MS = 8;
/** V26: clean painted frames before captures may go to REC_MAX_FPS */
export const REC_FAST_AFTER = 90;

/**
 * V26: the capture gap for a session, from its device check. Pure (unit tested): `clean` counts consecutive painted
 * frames that were quick to paint and cheap to capture, `slow` counts slow paints; a slow device never promotes.
 */
export function recGap(clean: number, slow: number): number {
  if (slow >= REC_SLOW_AFTER) return SLOW_GAP_MS;
  return clean >= REC_FAST_AFTER ? MIN_GAP_MS : SLOW_GAP_MS;
}
/**
 * V26 fix: a heavy frame is still captured once the clip has gone this long without a picture, so the busiest moments
 * (the break) keep at least ~10 fps instead of stuttering down to a few
 */
export const REC_STARVE_MS = 100;
/**
 * V26: whether a painted frame is captured: never when only the cue breathes; not while the game is busy (its own
 * draw took more than 8 ms) unless the last capture was REC_STARVE_MS or more ago
 */
export function recWants(work: number, minor: boolean, sinceLast = 0): boolean {
  return !minor && (!(work > REC_WORK_SKIP_MS) || sinceLast >= REC_STARVE_MS);
}
/** V26 (ONB-7): the recording card shows from the second finished rack on (the first Results stays simple) */
export function recCardShown(racks: number): boolean {
  return racks >= 2;
}
/**
 * V26 fix: capture pacing on a due time, not on the gap since the last capture. Frames land on a vsync grid, so
 * "gap >= 1/15 s" alone takes only every third 40 ms frame (~8 fps); a due time that advances by one gap per capture
 * (with a little slack) keeps the average at the target rate. Pure (unit tested): whether to take this frame, and
 * the next due time. A clip more than one gap behind restarts its schedule from now (no burst to catch up).
 */
export const REC_SLACK_MS = 8;
export function recDue(now: number, due: number, gap: number): { take: boolean; due: number } {
  if (now + REC_SLACK_MS < due) return { take: false, due };
  return { take: true, due: (now - due > gap ? now : due) + gap };
}
/** V26: the clip's real length, without the time the app spent in the background */
export function recPlayMs(now: number, t0: number, hiddenMs: number, hiddenAt: number): number {
  return Math.max(0, now - t0 - hiddenMs - (hiddenAt > 0 ? now - hiddenAt : 0));
}
export const MIME_ORDER = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

// ---------------------------------------------------------------- pure helpers (unit tested)
export interface MimeProbe {
  isTypeSupported(t: string): boolean;
}
/** the first supported container, or null */
export function pickMime(mr: MimeProbe | undefined | null): string | null {
  if (!mr || typeof mr.isTypeSupported !== 'function') return null;
  for (const t of MIME_ORDER) {
    try {
      if (mr.isTypeSupported(t)) return t;
    } catch {
      /* try the next */
    }
  }
  return null;
}
export function extFor(mime: string): 'mp4' | 'webm' {
  return mime.startsWith('video/mp4') ? 'mp4' : 'webm';
}
export function capReached(elapsedMs: number): boolean {
  return elapsedMs >= REC_CAP_MS;
}
export function fmtDuration(ms: number): string {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
export function fmtMB(bytes: number): string {
  const mb = bytes / 1_000_000;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}
function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'match';
}
/** rackside-<venue-or-mode>-<YYYY-MM-DD-HHMM>.<ext> (local time) */
export function recFilename(label: string, when: Date, ext: string): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())}-${p(when.getHours())}${p(when.getMinutes())}`;
  return `rackside-${slug(label)}-${stamp}.${ext === 'mp4' ? 'mp4' : 'webm'}`;
}
/** longest side capped, aspect kept, both even (encoders need it) */
export function recSize(w: number, h: number, long = REC_LONG_SIDE): { w: number; h: number } {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const k = long / Math.max(w, h);
  const ev = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { w: ev(w * k), h: ev(h * k) };
}
/** "translate(3.0px,-2.0px) scale(1.0040)" as written by Scene.draw */
export function parseCamera(tr: string): { x: number; y: number; s: number } {
  const t = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(tr);
  const k = /scale\(\s*(-?[\d.]+)\s*\)/.exec(tr);
  return { x: t ? parseFloat(t[1]) : 0, y: t ? parseFloat(t[2]) : 0, s: k ? parseFloat(k[1]) : 1 };
}

// ---------------------------------------------------------------- download contract shim
interface DownloadsApi {
  save(req: { filename: string; data: Blob }): Promise<{ status: 'saved' | 'delivered' }>;
}
interface ClaudeRuntime {
  use?: (name: string) => Promise<unknown>;
}
export interface SaveEnv {
  claude?: ClaudeRuntime;
  nav?: Pick<Navigator, 'canShare' | 'share'> & { maxTouchPoints?: number };
  touch?: boolean;
  doc?: Document;
  url?: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;
}
export interface Recording {
  blob: Blob;
  mime: string;
  ext: 'mp4' | 'webm';
  ms: number;
  capped: boolean;
  label: string;
  when: Date;
  resultId: string;
  url: string | null;
}
export type SaveOutcome = { kind: 'saved' | 'declined' | 'shared' | 'error'; msg: string };

/** where a recording goes: the artifact's downloads capability, else the share sheet on touch, else <a download> */
export async function saveRecording(rec: Recording, env: SaveEnv = {}): Promise<SaveOutcome> {
  const filename = recFilename(rec.label, rec.when, rec.ext);
  const claude = env.claude ?? (globalThis as { claude?: ClaudeRuntime }).claude;
  try {
    if (claude && typeof claude.use === 'function') {
      const d = (await claude.use('downloads')) as DownloadsApi | null;
      if (d && typeof d.save === 'function') {
        try {
          await d.save({ filename, data: rec.blob });
          return { kind: 'saved', msg: 'Saved' };
        } catch (e) {
          const code = (e as { code?: string } | null)?.code;
          if (code === 'declined') return { kind: 'declined', msg: '' };
          return { kind: 'error', msg: code === 'too_large' ? 'That video is too large to save here.' : code === 'rate_limited' ? 'One save at a time. Try again in a moment.' : 'Could not save the video here.' };
        }
      }
    }
    const nav = env.nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
    const touch = env.touch ?? (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
    if (touch && nav && typeof nav.canShare === 'function' && typeof nav.share === 'function' && typeof File === 'function') {
      const file = new File([rec.blob], filename, { type: rec.blob.type || rec.mime });
      let ok = false;
      try {
        ok = nav.canShare({ files: [file] });
      } catch {
        ok = false;
      }
      if (ok) {
        try {
          await nav.share({ files: [file] });
          return { kind: 'shared', msg: 'Shared' };
        } catch (e) {
          if ((e as { name?: string } | null)?.name === 'AbortError') return { kind: 'declined', msg: '' };
          /* fall through to a plain download */
        }
      }
    }
    const doc = env.doc ?? document;
    const U = env.url ?? URL;
    rec.url ??= U.createObjectURL(rec.blob);
    const a = doc.createElement('a');
    a.href = rec.url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    doc.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 0);
    return { kind: 'saved', msg: 'Saved to your downloads' };
  } catch {
    return { kind: 'error', msg: 'Could not save the video.' };
  }
}

/** drop the blob and its object URL so nothing stays in memory */
export function releaseRecording(rec: Recording | null, url: Pick<typeof URL, 'revokeObjectURL'> = URL): null {
  if (rec?.url) {
    try {
      url.revokeObjectURL(rec.url);
    } catch {
      /* ignore */
    }
    rec.url = null;
  }
  return null;
}

export function recordingSupported(w: { MediaRecorder?: unknown; HTMLCanvasElement?: { prototype: object } } = typeof window !== 'undefined' ? window : {}): boolean {
  try {
    return typeof w.MediaRecorder === 'function' && !!w.HTMLCanvasElement && typeof (w.HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream === 'function' && !!pickMime(w.MediaRecorder as unknown as MimeProbe);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- the live session
interface Session {
  mr: MediaRecorder;
  stream: MediaStream;
  track: CanvasCaptureMediaStreamTrack | null;
  cv: HTMLCanvasElement;
  cx: CanvasRenderingContext2D;
  mime: string;
  chunks: Blob[];
  t0: number;
  last: number;
  /** V26: when the next capture is due (performance.now ms) */
  due: number;
  trail: number;
  capTimer: number;
  capped: boolean;
  stopped: boolean;
  settled: boolean;
  dead: boolean;
  audio: boolean;
  root: HTMLElement;
  table: HTMLCanvasElement | null;
  live: HTMLCanvasElement | null;
  label: string;
  resultId: string;
  ms: number;
  errs: number;
  gap: number;
  slow: number;
  paintAt: number;
  bgUrl: string;
  bgImg: HTMLImageElement | null;
  /** V26: the table pre-scaled to the video size (re-made only when the table image or the crop changes) */
  base: HTMLCanvasElement | null;
  baseKey: string;
  /** V26 device check: consecutive clean painted frames, and the cost of the last capture (ms) */
  clean: number;
  capMs: number;
  /** V26 background pause: when the page was hidden (0: visible), total time hidden, and cap time left */
  hiddenAt: number;
  hiddenMs: number;
  capLeft: number;
  capT1: number;
}

let sess: Session | null = null;
let rec: Recording | null = null;
let startTimer = 0;
let host: PluginHost | null = null;
let note = '';

function discardSession(): void {
  window.clearTimeout(startTimer);
  startTimer = 0;
  const s = sess;
  sess = null;
  fin = null;
  if (frameTap.fn === onFrame) frameTap.fn = null;
  if (!s) return;
  s.dead = true;
  window.clearTimeout(s.trail);
  window.clearTimeout(s.capTimer);
  s.chunks = [];
  try {
    if (s.mr.state !== 'inactive') s.mr.stop();
  } catch {
    /* ignore */
  }
  teardownMedia(s);
}
function teardownMedia(s: Session): void {
  try {
    s.stream.getTracks().forEach((t) => t.stop());
  } catch {
    /* ignore */
  }
  if (s.audio) audio.untapMix();
}
function discardAll(): void {
  discardSession();
  rec = releaseRecording(rec);
  note = '';
}

function enabled(app: PluginHost): boolean {
  return app.data.settings.recordMatches !== false;
}

function begin(app: PluginHost, label: string): void {
  if (sess || !host) return;
  const root = app.root;
  const table = root.querySelector('.table-canvas') as HTMLCanvasElement | null;
  const live = root.querySelector('.match-canvas') as HTMLCanvasElement | null;
  if (!table || !live || !live.clientWidth) return;
  const mime = pickMime(window.MediaRecorder);
  if (!mime) return;
  const cr = cropOf(live);
  const sz = recSize(cr.w, cr.h);
  const cv = document.createElement('canvas');
  cv.width = sz.w;
  cv.height = sz.h;
  const cx = cv.getContext('2d', { alpha: false });
  if (!cx) return;
  const stream = cv.captureStream(0);
  const track = (stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined) ?? null;
  let hasAudio = false;
  try {
    const a = audio.tapMix();
    const at = a?.getAudioTracks()[0];
    if (at) {
      stream.addTrack(at);
      hasAudio = true;
    }
  } catch {
    hasAudio = false;
  }
  const opts: MediaRecorderOptions = { mimeType: mime, videoBitsPerSecond: REC_BITRATE };
  if (hasAudio) opts.audioBitsPerSecond = REC_AUDIO_BITRATE;
  const mr = new MediaRecorder(stream, opts);
  const s: Session = { mr, stream, track, cv, cx, mime, chunks: [], t0: performance.now(), last: 0, due: 0, trail: 0, capTimer: 0, capped: false, stopped: false, settled: false, dead: false, audio: hasAudio, root, table, live, label, resultId: '', ms: 0, errs: 0, gap: SLOW_GAP_MS, slow: 0, paintAt: 0, bgUrl: '', bgImg: null, base: null, baseKey: '', clean: 0, capMs: 0, hiddenAt: 0, hiddenMs: 0, capLeft: REC_CAP_MS, capT1: 0 };
  mr.ondataavailable = (e) => {
    if (e.data && e.data.size > 0 && !s.dead) s.chunks.push(e.data);
  };
  mr.onerror = () => {
    if (sess === s) discardSession();
  };
  mr.onstop = () => onStopped(s);
  sess = s;
  mr.start(REC_SLICE_MS);
  armCap(s);
  frameTap.fn = onFrame;
  // the app went to the background mid-rack: the clip pauses (no frozen stretch) and so does the 8-minute cap
  if (!visWired) {
    visWired = true;
    document.addEventListener('visibilitychange', onVisibility);
  }
  if (document.hidden) onVisibility();
  try {
    capture(s, performance.now()); // the opening frame
  } catch {
    s.errs++;
  }
}

function armCap(s: Session): void {
  window.clearTimeout(s.capTimer);
  const t1 = performance.now();
  s.capTimer = window.setTimeout(() => {
    s.capped = true;
    stopSession(s);
  }, Math.max(0, s.capLeft));
  s.capT1 = t1;
}
let visWired = false;
function onVisibility(): void {
  const s = sess;
  if (!s || s.stopped || s.dead) return;
  try {
    const now = performance.now();
    if (document.hidden) {
      if (s.hiddenAt) return;
      s.hiddenAt = now;
      window.clearTimeout(s.capTimer);
      s.capTimer = 0;
      s.capLeft -= now - s.capT1;
      window.clearTimeout(s.trail);
      s.trail = 0;
      if (s.mr.state === 'recording') s.mr.pause();
    } else if (s.hiddenAt) {
      s.hiddenMs += now - s.hiddenAt;
      s.hiddenAt = 0;
      if (s.mr.state === 'paused') s.mr.resume();
      armCap(s);
      s.paintAt = 0;
      capture(s, now); // the table as it is now, so the clip resumes on the current picture
    }
  } catch {
    if (++s.errs > 8) discardSession();
  }
}

/** the table (rails included) plus room for the cue and glow, in CSS px of the match canvas; the whole canvas if unknown */
const CROP_PAD = 22;
export function cropRect(table: { x: number; y: number; w: number; h: number } | null, W: number, H: number, pad = CROP_PAD): { x: number; y: number; w: number; h: number } {
  if (!table || !(table.w > 20) || !(table.h > 20)) return { x: 0, y: 0, w: W, h: H };
  const x = Math.max(0, table.x - pad);
  const y = Math.max(0, table.y - pad);
  const x2 = Math.min(W, table.x + table.w + pad);
  const y2 = Math.min(H, table.y + table.h + pad);
  return { x, y, w: Math.max(2, x2 - x), h: Math.max(2, y2 - y) };
}
function cropOf(l: HTMLCanvasElement): { x: number; y: number; w: number; h: number } {
  return cropRect(frameTap.table, l.clientWidth, l.clientHeight);
}

function capture(s: Session, now: number): void {
  s.last = now;
  const t = s.table && s.table.isConnected ? s.table : (s.table = s.root.querySelector('.table-canvas') as HTMLCanvasElement | null);
  const l = s.live && s.live.isConnected ? s.live : (s.live = s.root.querySelector('.match-canvas') as HTMLCanvasElement | null);
  if (!t || !l || !l.clientWidth || !l.width || !l.height) return;
  const { cv, cx } = s;
  const cr = cropOf(l);
  const k = Math.min(cv.width / cr.w, cv.height / cr.h);
  const W = l.clientWidth;
  const H = l.clientHeight;
  const offX = (cv.width - cr.w * k) / 2;
  const offY = (cv.height - cr.h * k) / 2;
  // V26: the static table is scaled down to the video size once (from its frozen image when the scene has handed it
  // to the compositor); every capture then draws that small copy instead of re-reading the full-DPR table canvas
  const base = baseOf(s, t, cr, k, offX, offY, W, H);
  if (!base) return; // mid-resize or the table image is still decoding: skip this frame
  const t0 = performance.now();
  const cam = parseCamera(l.style.transform);
  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.fillStyle = '#150f27';
  cx.fillRect(0, 0, cv.width, cv.height);
  // CSS px -> video px, centred on the table; then the page's camera transform (translate, scale about the canvas centre)
  cx.setTransform(k, 0, 0, k, offX - cr.x * k, offY - cr.y * k);
  cx.translate(W / 2 + cam.x, H / 2 + cam.y);
  cx.scale(cam.s, cam.s);
  cx.translate(-W / 2, -H / 2);
  cx.drawImage(base, cr.x - offX / k, cr.y - offY / k, cv.width / k, cv.height / k);
  // only the cropped part of the live layer is read (device px), not the whole full-screen canvas
  const dx = l.width / W;
  const dy = l.height / H;
  cx.drawImage(l, cr.x * dx, cr.y * dy, cr.w * dx, cr.h * dy, cr.x, cr.y, cr.w, cr.h);
  s.track?.requestFrame();
  s.capMs = performance.now() - t0;
}

/** the table background at video size for this crop; null while it is not ready */
function baseOf(s: Session, t: HTMLCanvasElement, cr: { x: number; y: number; w: number; h: number }, k: number, offX: number, offY: number, W: number, H: number): HTMLCanvasElement | null {
  // the table is either a painted canvas or, when the scene froze it (or a match reuses the previous table image), a CSS background (blob url)
  let src: CanvasImageSource | null = null;
  let id = '';
  const m = !t.width || !t.height ? /url\(["']?([^"')]+)["']?\)/.exec(t.style.backgroundImage) : null;
  if (m) {
    if (s.bgUrl !== m[1]) {
      s.bgUrl = m[1];
      s.bgImg = new Image();
      s.bgImg.src = m[1];
    }
    if (s.bgImg && s.bgImg.complete && s.bgImg.naturalWidth) {
      src = s.bgImg;
      id = m[1];
    }
  } else if (t.width && t.height) {
    src = t;
    // a live table canvas is re-read only when its size changes or every ~2 s (it is static, the scene freezes it soon)
    id = `c${t.width}x${t.height}|${Math.floor(performance.now() / 2000)}`;
  }
  if (!src) return s.base;
  const key = `${id}|${cr.x},${cr.y},${cr.w},${cr.h}|${W}x${H}|${s.cv.width}x${s.cv.height}`;
  if (key === s.baseKey && s.base) return s.base;
  const b = s.base ?? document.createElement('canvas');
  b.width = s.cv.width;
  b.height = s.cv.height;
  const g = b.getContext('2d', { alpha: false });
  if (!g) return null;
  g.fillStyle = '#150f27';
  g.fillRect(0, 0, b.width, b.height);
  g.setTransform(k, 0, 0, k, offX - cr.x * k, offY - cr.y * k);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, W, H);
  s.base = b;
  s.baseKey = key;
  return b;
}

/**
 * The scene painted: capture it at the session's rate, with one trailing capture so the settled picture is never
 * lost. V26: frames where only the cue breathes are not captured, nor frames whose own draw took more than 8 ms;
 * captures run at 15 fps until the device proves it has room for 30.
 */
function onFrame(): void {
  const s = sess;
  if (!s || s.stopped || s.dead || s.hiddenAt) return;
  try {
    const now = performance.now();
    // painted frames arriving 28-150 ms apart mean the game itself is struggling: back the recorder off
    const pg = now - s.paintAt;
    const work = frameTap.work;
    if (s.paintAt && pg > 28 && pg < 150) {
      s.slow++;
      s.clean = 0;
    } else if (s.paintAt && pg <= 20 && work < 4 && s.capMs < 3) s.clean++;
    else if (work >= 4 || s.capMs >= 3) s.clean = 0;
    s.paintAt = now;
    s.gap = recGap(s.clean, s.slow);
    if (!recWants(work, frameTap.minor, now - s.last)) return;
    const d = recDue(now, s.due, s.gap);
    if (d.take) {
      s.due = d.due;
      window.clearTimeout(s.trail);
      s.last = now;
      // V26: the copy runs just after the frame (its own task), so the game's frame is presented without waiting for it
      s.trail = window.setTimeout(() => {
        s.trail = 0;
        if (!s.stopped && !s.dead && !s.hiddenAt) {
          try {
            capture(s, performance.now());
          } catch {
            if (++s.errs > 8) discardSession();
          }
        }
      }, 0);
    } else if (!s.trail) {
      // the trailing capture keeps the settled picture; it takes the due slot, so the next frame does not repeat it
      s.trail = window.setTimeout(() => {
        s.trail = 0;
        if (!s.stopped && !s.dead && !s.hiddenAt) {
          try {
            const t = performance.now();
            s.due = recDue(t, s.due, s.gap).due;
            capture(s, t);
          } catch {
            if (++s.errs > 8) discardSession();
          }
        }
      }, Math.max(1, s.due - now + 1));
    }
  } catch {
    if (++s.errs > 8) discardSession();
  }
}

function stopSession(s: Session): void {
  if (s.stopped || s.dead) return;
  s.stopped = true;
  window.clearTimeout(s.trail);
  window.clearTimeout(s.capTimer);
  if (frameTap.fn === onFrame) frameTap.fn = null;
  try {
    capture(s, performance.now()); // the last picture
  } catch {
    /* keep what we have */
  }
  const now = performance.now();
  s.ms = recPlayMs(now, s.t0, s.hiddenMs, s.hiddenAt);
  try {
    if (s.mr.state !== 'inactive') s.mr.stop();
    else onStopped(s);
  } catch {
    discardSession();
  }
}

function onStopped(s: Session): void {
  teardownMedia(s);
  if (s.dead || sess !== s) return;
  const blob = new Blob(s.chunks, { type: s.mime.split(';')[0] === 'video/mp4' ? 'video/mp4' : 'video/webm' });
  s.chunks = [];
  if (blob.size < 1000) {
    sess = null;
    refreshCard();
    return;
  }
  // the session may still be waiting for the rack to settle; the finished video waits here
  fin = { blob, s };
  tryPublish();
}

let fin: { blob: Blob; s: Session } | null = null;
function tryPublish(): void {
  if (!fin || !fin.s.settled) return;
  const { blob, s } = fin;
  fin = null;
  rec = releaseRecording(rec);
  rec = { blob, mime: s.mime, ext: extFor(s.mime), ms: s.ms, capped: s.capped, label: s.label, when: new Date(), resultId: s.resultId, url: null };
  sess = null;
  refreshCard();
}

// ---------------------------------------------------------------- results card
const FILM = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="5" width="13" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 10.5l5-3v9l-5-3z" fill="currentColor"/></svg>';
const DOWN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v10M7.5 10l4.5 4.5L16.5 10M5 19h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function cardHtml(r: ResultSummary): string {
  if (rec && rec.resultId === r.id) {
    const capNote = rec.capped ? `<p class="rec-note">Recording saved the first 8 minutes.</p>` : '';
    return `<section class="card rec-card" aria-label="Match recording" data-rec="${esc(r.id)}"><div class="rec-top"><span class="rec-ico">${FILM}</span><div class="rec-meta"><span class="kicker">Match recording</span><b class="tnum">${fmtDuration(rec.ms)} · ${fmtMB(rec.blob.size)}</b></div><div class="rec-acts"><button class="btn btn-secondary btn-sm rec-save" data-act="rec-save">${DOWN}Save video</button></div></div>${capNote}<p class="rec-note rec-msg" role="status" aria-live="polite">${esc(note)}</p></section>`;
  }
  if (sess && sess.settled && sess.resultId === r.id) {
    return `<section class="card rec-card busy" aria-label="Match recording" data-rec="${esc(r.id)}"><div class="rec-top"><span class="rec-ico">${FILM}</span><div class="rec-meta"><span class="kicker">Match recording</span><b>Finishing your video…</b></div></div></section>`;
  }
  return '';
}
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
function refreshCard(): void {
  try {
    const el = document.querySelector('.rec-card') as HTMLElement | null;
    if (!el) return;
    const id = el.dataset.rec;
    const tmp = document.createElement('div');
    tmp.innerHTML = cardHtml({ id } as ResultSummary);
    const fresh = tmp.firstElementChild as HTMLElement | null;
    // V24: the card is the last step of the Results reveal (celebrate.css); a swapped-in card keeps the old one's
    // clock so the busy -> ready swap never restarts (or blanks) the reveal
    const css = (e: Element): CSSAnimation[] => (typeof e.getAnimations === 'function' ? (e.getAnimations().filter((a) => 'animationName' in a) as CSSAnimation[]) : []);
    const was = css(el)[0];
    if (fresh) {
      el.replaceWith(fresh);
      for (const a of css(fresh)) {
        // still pending (the same frame as the render): both start together; none (a calm redraw): show it as is
        if (was) {
          if (was.currentTime !== null) a.currentTime = was.currentTime;
        } else a.finish();
      }
    } else el.remove();
  } catch {
    /* cosmetic */
  }
}

let saving = false;
function onSave(): void {
  const r = rec;
  if (!r || saving) return;
  saving = true;
  const btn = document.querySelector('.rec-save') as HTMLButtonElement | null;
  if (btn) btn.disabled = true;
  void saveRecording(r)
    .then((o) => {
      note = o.kind === 'error' ? o.msg : o.kind === 'declined' ? '' : o.msg;
    })
    .catch(() => {
      note = 'Could not save the video.';
    })
    .finally(() => {
      saving = false;
      if (rec !== r) return;
      const b = document.querySelector('.rec-save') as HTMLButtonElement | null;
      if (b) b.disabled = false;
      const m = document.querySelector('.rec-msg');
      if (m) m.textContent = note;
    });
}

// ---------------------------------------------------------------- wiring (inert when unsupported)
function wire(): void {
  if (!recordingSupported()) return;
  registerSlot('settings-display', (s: SaveData) => {
    const on = s.settings.recordMatches !== false;
    return `<div class="set-row"><label id="sw-recordMatches">Record matches</label><button class="switch" role="switch" aria-checked="${on}" aria-labelledby="sw-recordMatches" aria-label="Record matches" data-act="set:recordMatches:${!on}"></button></div><p class="muted small preview">Keeps a short video of each match so you can save it from the results screen.</p>`;
  });
  registerSlot('results-detail', (s, r) => {
    try {
      return r && r.kind === 'rack' && recCardShown(s?.stats?.racks ?? 0) ? cardHtml(r) : '';
    } catch {
      return '';
    }
  });
  registerAction('rec-save', () => {
    try {
      onSave();
    } catch {
      /* never throws */
    }
  });
  registerHook('match-start', (p: { mode: string; live: unknown; app: PluginHost }) => {
    try {
      discardAll();
      host = p.app;
      // V26 (ONB-7): the first Results stays simple, so the first rack is not recorded at all
      if (!p.live || !REC_MODES.includes(p.mode) || !enabled(p.app) || !recCardShown((p.app.data.stats?.racks ?? 0) + 1)) return;
      const live = p.live as { venueId?: string };
      const label = live.venueId || p.mode;
      // never ahead of the first frame: wait for an idle moment (the rival intro card holds the table anyway)
      const go = () => {
        startTimer = 0;
        try {
          begin(p.app, label);
        } catch {
          discardSession();
        }
      };
      startTimer = window.setTimeout(() => {
        const ric = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
        if (ric) ric(go, { timeout: 1500 });
        else go();
      }, 400);
    } catch {
      discardAll();
    }
  });
  registerHook('rack-settled', (p: { summary: ResultSummary }) => {
    try {
      const s = sess;
      if (!s) return;
      s.settled = true;
      s.resultId = p.summary.id;
      if (s.stopped) {
        if (fin) tryPublish();
      } else stopSession(s);
    } catch {
      discardAll();
    }
  });
  registerHook('match-end', () => {
    try {
      // a rack that settled keeps its recording for the Results screen; any other exit throws it away
      if (sess && !sess.settled) discardAll();
    } catch {
      /* ignore */
    }
  });
  registerHook('screen-render', (p: { screen: string }) => {
    try {
      if (p.screen !== 'results' && p.screen !== 'match' && (rec || sess?.settled)) discardAll();
    } catch {
      /* ignore */
    }
  });
}
wire();
