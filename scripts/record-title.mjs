// Renders the title intro frame by frame (deterministic clock) and encodes it to H.264 for phones.
// usage: node scripts/record-title.mjs <preview-url> <tall|wide> <out.mp4> [fps]
// The text, Play button and grain are left out: they stay live DOM over the video.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const [url, key, out, fpsArg] = process.argv.slice(2);
const fps = Number(fpsArg || 30);
const SECS = 7.6;
const view = key === 'wide' ? { width: 844, height: 390 } : { width: 390, height: 844 };
const dpr = Number(process.env.DPR || 2);

const dir = mkdtempSync(join(tmpdir(), 'title-rec-'));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: view, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
await p.clock.install({ time: 0 });
await p.goto(url + '#record-title'); // the live renderer, never the recorded film
await p.addStyleTag({ content: '.ts-stage,.ts-skip,.ts-grain{visibility:hidden!important}' });
// let the art decode (real time), nudging the fake clock so the app's own timers run
for (let i = 0; i < 200; i++) {
  if (await p.evaluate(() => !!document.querySelector('.title-screen.run'))) break;
  await p.clock.runFor(10);
  await p.waitForTimeout(25);
}
if (!(await p.evaluate(() => !!document.querySelector('.title-screen.run')))) throw new Error('title never started');
// from here the clock only moves when stepped (an installed clock otherwise flows, screenshots included)
await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1);

// every Web Animation / CSS animation / transition is paused and driven from the film clock
await p.evaluate(() => {
  window.__born = new Map();
  window.__film = 0;
  window.__sync = () => {
    for (const a of document.getAnimations()) {
      if (!window.__born.has(a)) {
        window.__born.set(a, window.__film);
        a.pause();
      }
      a.currentTime = (window.__film - window.__born.get(a)) * 1000;
    }
  };
});
const sub = 4; // clock sub-steps per frame so new animations are born close to their real start
const n = Math.round(SECS * fps);
for (let f = 0; f < n; f++) {
  for (let s = 0; s < sub; s++) {
    await p.clock.runFor(1000 / fps / sub);
    await p.evaluate((dt) => { window.__film += dt; window.__sync(); }, 1 / fps / sub);
  }
  await p.screenshot({ path: join(dir, `f${String(f).padStart(4, '0')}.png`) });
}
await b.close();

const W = Math.round((view.width * dpr) / 2) * 2;
const H = Math.round((view.height * dpr) / 2) * 2;
execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-framerate', String(fps), '-i', join(dir, 'f%04d.png'),
  '-vf', `scale=${W}:${H}:flags=lanczos,format=yuv420p`,
  '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.2', '-preset', 'veryslow', '-crf', process.env.CRF || '26',
  '-tune', 'film', '-movflags', '+faststart', '-an', out,
]);
rmSync(dir, { recursive: true, force: true });
console.log('wrote', out, `${W}x${H}@${fps}`);
