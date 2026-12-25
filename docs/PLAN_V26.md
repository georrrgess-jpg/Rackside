# V26 plan: AAA-mobile polish across play, motion, menus and rewards

## Goal
A large update that makes Rackside feel like a top mobile game in every part:
- **Play:** the felt stays clear while you aim. Spin and power are thumb-friendly. Short phones get a bigger table. Fouls are explained where they happen.
- **Moments:** praise, the 8-ball drop, the break, fouls and the rack win land at once and look premium. There is a shot cam, the "Rack 'em" lead-in really racks, and pockets have no seams.
- **Menus:** taps answer at once, tab changes are directional with no double-exposed frame, and sheets animate out. Goals, Trophies, Ranked and Career are regrouped, and landscape and 320 px get proper layouts.
- **Rewards:** Results plays out fully before any sheet opens. Level-up, Champion, rank-up and chest get one shared reward stage with sound and haptics, and quest XP settles levels correctly.
- **Feel:** the soundtrack is offered on first run, there is a roll sound, break and pot sounds have weight, reward cues are synthesized, haptics are gated and patterned, and the tutorial copy is true.
- **Performance and stability:** recording and art prewarm stop stealing match frames. Fixes for Escape, stale timers, storage-full saves and the quality governor.

## Constraints (all workstreams)
- **Size:** the release file is 15,386,031 B. The hard cap is 16,000,000 with 100 KB headroom, so all of V26 may add at most 450 KB. Per-workstream budgets are below, about 435 KB in total. No new raster images; use CSS, SVG or procedural art.
- **Runtime:** 60 fps on a mid phone. No new idle rAF loops on menus. The match loop must still sleep at rest (`restful()`). Animate transform and opacity only. Cache and pre-bake canvas work. Reduced Motion shows end states.
- **Saves:** no save-format change (SAVE_VERSION unchanged). Use new `ext` keys where state is needed.
- **Checks:** `npx tsc --noEmit` and `npx vitest run` pass at the end of each workstream. Add tests for new logic.
- **Agents do not:** run `git commit`, publish, run `npm run build:artifact` or run `scripts/layout-sweep.mjs`. They do not edit `scripts/`, `vite.config.ts` or files they don't own.
- **Builds:** `npx vite build --outDir <scratch>/<KEY>/dist`. Preview with `npx vite preview --outDir … --port <own port> --strictPort` in the background. Stop only your own PID.
- **Screenshots:** 390x844, 320x568 and 844x390 for every visible change. Check clipping at 320 px.

## Timeline and safety protocol (about 4.5 h wall clock)

| Wave | Who | Time-box |
|---|---|---|
| 0 Contracts | lead | 10 min |
| 1 Build | 8 workstreams in parallel | 90 min hard stop |
| 2 Review | 1 reviewer per workstream, read-only | 25 min |
| 3 Fix | owners or fix agents | 40 min |
| 4 Integrate and verify | lead | 60 min |
| Buffer | | 25 min |

- **Tiers:** every workstream has Tier 1 (P0/P1, must land), Tier 2 (should) and Tier 3 (only if time allows).
  - At minute 70 of Wave 1, start no new Tier 2 or 3 task.
  - At minute 85, stop and leave the tree compiling.
  - Unfinished Tier 2/3 items go to the Wave 3 fix list or to the deferred list. They never overrun the deadline.
- **Each task:** after every task, a workstream's own files must compile (`tsc` clean for its files) so that partial work can ship.
- **Recovery:** if a workstream breaks the build and can't fix it within 10 minutes, the lead reverts exactly its owned-file list (`git checkout -- <files>`, deleting its new files) and ships the rest.
- **Usage or clock pressure:** if usage limits or the deadline get close, skip Waves 2–3 for Tier 2/3 work and go straight to Wave 4 with what is green. What passes verification at T-60 min is what ships.

## Wave 0: contracts (the lead adds stubs before launch)
Cross-workstream hooks compile from minute one because the lead adds these no-op or forwarding stubs before Wave 1 starts. The provider then owns and fills them. If Wave 0 is skipped, each provider adds its stubs as its first edit, and consumers grep for them before wiring calls. Signatures are fixed; providers may add optional params only.

- **`src/render/scene.ts` (C):**
  - `breakImpact(x: number, y: number, power: number): void`
  - `pocketFlash(p: number, kind: 'foul' | 'eight'): void`
  - `rackIn(reduced: boolean): number` returns the animation length in ms, or 0. `rackInSkip(): void`
  - `addPraise(text: string, tier: 1 | 2 | 3, x: number, y: number, o?: { balls?: number[]; glyph?: 'bank' | 'combo' }): void` (the stub forwards to addFloat)
  - `clearFloats(fadeMs?: number): void`
  - `DrawState` gets `cam?: number` (pocket index; -1 or undefined means rest) and `liftCue?: boolean`.
- **`src/features/hud-polish.ts` (B):** Box = `{ left; top; width; height }`.
  - `foulStamp(root, box, title: string, reason: string, still: boolean)`
  - `outcomeStamp(root, box, text: string, still: boolean)`
  - `breakChip(root, box, mph: number, verdict: string, still: boolean)`
  - `bihChip(root, side: 0 | 1 | null)`
  - `groupMoment(root, group: 'solids' | 'stripes', still: boolean)`
  - `turnPulse(root, still: boolean)`
  - `streakChip(root, run: number, still: boolean)`
  - `rackBanner(root, box, o: { win: boolean; title: string; sub?: string; chips?: string[]; portrait?: string; rankId?: string; still: boolean })` (the stub inserts today's `.win-banner` markup)
  - `centreBusy(root): boolean`
- **`src/features/spin-picker.ts` (B, new):** `attachSpinPicker(root: HTMLElement, o: { get(): [number, number]; set(a: number, b: number): void; enabled(): boolean; still(): boolean }): () => void`
- **`src/audio/engine.ts` (H):**
  - New AudioEngine methods: `roll(level)`, `ratchet(step)`, `detent()`, `aimLock()`, `breakHit(power)`, `turn()`, `praise(tier: 1 | 2 | 3 | 4)`, `coin(i)`, `tally()`, `xpFill(ms)`, `levelUp()`, `rankUp(major: boolean)`, `placement()`, `chestOpen()`, `equip()`, `purchase()`, `sheet(open: boolean)`, `musicTone(mode: 'open' | 'pause' | 'tense')`.
  - New optional params on existing methods: `pocket(n?, first?, step?, speed?: number, side?: boolean)`, `ball(speed, pan?: number)`, `cushion(speed, jaw?, pan?: number)`.
- **`src/ui/haptics.ts` (H, new):** `haptic(p: number | number[]): void`, `setHapticsSource(get: () => boolean): void` and `HAPTIC` patterns (strike(power), break, pot, eight, foul, win, levelUp, detent, tick, reveal, coin).
- **`src/ui/fx.ts` (G):** `dismissSheet(wrap: Element | null, then?: () => void): void` and `swapSheet(old: Element, html: string): HTMLElement | null`.
- **`src/ui/idle-gate.ts` (G, new):** `idleOk(): boolean`, `noteInput(): void`, `whenIdle(fn: () => void, budgetMs?: number): void`.
- **`src/features/results-v26.ts` (D, new):** `resultsScreenV26(s, r, canReview): string`. The stub forwards to `resultsScreen`. The lead also switches `src/app.ts` line ~442 to call it.
- **`src/features/reward-stage.ts` (D, new):** `rewardCardHtml(s, itemId, o?: { equip?: boolean }): string` and `stageBurst(root, at: Element | null, hue: string, still: boolean): void`.
- **`src/game/economy.ts` (F):** `nextLevelReward(level: number): { coins: number; item?: string } | null` (the stub returns null).

## Workstreams and file ownership
Each file has exactly one owner. Hotspots: `controller.ts` belongs to A, `scene.ts` to C, `screens.ts` to E and `app.ts` to G.

| Key | Workstream | Port | Budget |
|---|---|---|---|
| A | Match flow, input and moment timing | 4611 | 35 KB |
| B | Match HUD, layout and moment visuals (DOM) | 4612 | 60 KB |
| C | Table render, FX and recording performance (canvas) | 4613 | 55 KB |
| D | Results and the reward stage | 4614 | 70 KB |
| E | Menus: information architecture, Club, Career, Shop, layout | 4615 | 60 KB |
| F | Ranked, quests and progression | 4616 | 55 KB |
| G | Navigation motion, sheets, shell and stability | 4617 | 45 KB |
| H | Audio, haptics, onboarding and first session | 4618 | 55 KB |

**A owns:**
- `src/game/controller.ts`, `src/ui/hud-math.ts`
- `src/core/physics.ts`: only adds speed `s` to `pk` events
- `src/core/rules.ts`, `match.ts`, `ai.ts`, `table.ts`, `rng.ts`: read-only in practice
- Tests: `hud-math`, `physics`, `rules`, `ai`, `v17-hits`, `v24-feel` (controller assertions), new `v26-flow`

**B owns:**
- `src/match.css`
- `src/features/hud-polish.ts` and `.css`, `cast.ts` and `.css`, `ranked-arena.ts`
- New `src/features/spin-picker.ts` and `.css` (the CSS is imported by `spin-picker.ts`)
- Tests: `v24-feel` (hud-polish assertions), new `v26-hud`

**C owns:**
- `src/render/*.ts`, including `frame-tap.ts`
- `src/core/geometry.ts`
- `src/features/recording.ts` and `.css`
- Tests: `guide`, `v24-roll`, `v19-recording`, `progression10` (keep its scene.ts cue-key line), new `v26-render`

**D owns:**
- New `src/features/results-v26.ts` and `.css`, new `reward-stage.ts` and `.css` (each imports its own CSS)
- `celebrate.ts` and `.css`, `sheet-queue.ts`, `levelup.ts`, `unlock.ts` and `.css`, `arrival.ts` and `.css`
- `ranked-reveal.ts`, `ranked-fx.ts`, `rank-emblem.ts`
- Tests: `v23-celebrate`, `v13-popups` (sheet-queue part), `unlock`, `v12-venues` (levelup assertion), new `v26-results`

**E owns:**
- `src/ui/screens.ts`, `screens-v23.css`, `components.css`, `menu-v24.css`, `home.css`, `flow.css`, `gems-v25.css`, `icons.ts`, `locker-model.ts`, `shop-model.ts`, `cardart.ts`
- New `src/ui/menus-v26.ts`, imported by `screens.ts`, which registers new actions via `registerAction`
- `src/features/menu-v23.ts`, `locker.*`, `rivalfiles.*`, `venues.*`, `venue-fx.*`, `venue-stage.*`, `venue-hero.ts`, `venue-art.ts`, `v22-kit.*`, `v22-art.css`, `shop.ts`, `shop-show.ts`, `shop.css`, `shop-v24.css`, `cuestudio.css`, `studio.css`
- Tests: the shop tests, `locker`, `rivalfiles`, `venue-hero`, `venue-stage-cache`, `v24-menu` and `v22-perf` (homeScreen parts), new `v26-menus`

**F owns:**
- `src/features/ranked.ts`, `ranked-v12.ts`, `ranked.css`, `ranked-v23.css`, `ranked-art.ts`, `ranked-state.ts`
- `quests.ts` and `.css`, `src/ui/quest-icons.ts`
- `afterhours.ts`, `afterhours.css`, `afterhours-art.ts`, `tours.*`, `versus.*`, `breaklab.*`
- `src/game/daily.ts`, `v12-quests.ts`, `economy.ts`, `chapters10.ts`, `v11.ts`, `v12.ts`, `ranked.ts`, `rating.ts`, `afterHours.ts`
- Tests: `economy`, `daily`, `v12-quests`, the progression tests (economy parts), the ranked tests, `tours`, `versus`, `breaklab`, new `v26-progress`

**G owns:**
- `src/app.ts`, `main.ts`, `styles.css`
- `src/ui/fx.ts`, `press.ts`, `popups.ts`, `anim-pause.ts`, `glass.*`, `title.*`, `ui-v23.css`, `review.ts`, `plugins.ts`, `nobounce.ts`, `no-loupe.*`, `cue.ts`, `blob-cache.ts`
- New `src/ui/idle-gate.ts` and new `src/ui/toast.css` (imported by `popups.ts`)
- `src/game/save.ts`, `cloud.ts`
- `src/features/turning.ts` and `turning/`, `studio.ts`, `workshop.ts` and `workshop/`, `index.ts`
- Tests: `v24-menu` (fx part), `v23-press`, `v14-nav`, `v13-popups` (toastTop part), `v22-perf` (blob-cache and save), `cloud`, `studio`, `workshop`, `turning`, new `v26-motion`

**H owns:**
- `src/audio/engine.ts`, `venue-stinger.ts`, new `src/audio/synth.ts`
- New `src/ui/haptics.ts`
- `src/ui/onboarding.ts` and new `src/ui/coach-v26.css` (imported by `onboarding.ts`)
- `src/game/tutorial.ts`, `lessons.ts`
- `src/features/story.ts`, `story.css`, `src/game/story.ts`
- `src/features/cuestudio.ts`: buzz gating only
- `src/assets/audio/manifest.json`
- Tests: `v22-audio-mix`, `tutorial`, `lessons`, `story`, new `v26-audio`

**Shared rules:**
- **Shared test files** (`v24-feel`, `v11-qa`, `progression10`, `v12-venues`, `v13-popups`, `v22-perf`, `v24-menu`): edit only the assertions that cover your own files.
- **Icons:** never add to `icons.ts` unless you are E. Inline small SVG in your own module instead.
- **Sheets (MOT-05):** every workstream converts the `.sheet-wrap` / `[data-sheet]` `.remove()` calls in its own files to `dismissSheet()`.
- **Haptics:** every `navigator.vibrate` goes through `haptics.ts`.
- **Sounds:** every new reward sound is a call to H's API.

## Tasks by workstream (Tier 1 first; details and acceptance are in each workstream's brief)

**A: match flow**
- **Tier 1:**
  - Praise scored at the first pot, faded at aim and dropped under centre banners (MV3, PC-01).
  - 8-ball beat with hit-stop, auto fast-forward and an early-outcome stamp; the banner comes ≤ 0.5 s after the drop (MV2).
  - Foul stamp, pocket flash and ball-in-hand chip (PC-06, MV6).
  - Rival ball-in-hand glide and cue fade (PC-17, MV6, MV15).
  - Ball-in-hand finger offset (PC-07).
  - Shoot-mode shown pull: tap to contact ≤ 200 ms (PC-08).
  - Pull length clamped to 240–320 px (PC-04).
  - Break hit-stop, impact and speed chip (MV8).
  - Shot cam and rack-in hooks (MV9, MV10).
  - Spin picker, banner and streak hooks (PC-03, MV5, PC-01).
  - Illegal-aim status line (PC-12).
  - Escape, stale timers and the quality governor stepping back up (BUG-1, BUG-2, PERF-3).
  - Roll, pocket speed and pan, ratchet and detent, and gated haptic hooks (AUD-2/3/4/8, HAP-1, AUD-6).
- **Tier 2:** status never empty (PC-15); tap gives 3× for the whole rival turn (PC-13); dimmed-toggle feedback (PC-18); group moment hook (MV18); turn chime and pulse (PC-17).
- **Tier 3:** Pause header and quick toggles (M12).

**B: match HUD**
- **Tier 1:**
  - Rival reactions pinned to the nameplate and the streak shown as a nameplate chip; nothing over the felt (PC-01, MV16).
  - Compact HUD for short screens and a wider fine-aim wheel (PC-05, MV12, PC-11).
  - Spin picker (PC-03).
  - Rack banner plate sized from the table, with Ranked and loss variants and the win stinger (MV5, AUD-6).
  - Foul, outcome, break and ball-in-hand visuals (PC-06, MV2, MV8).
  - Opaque rack exit with a scrim (MV11).
  - Strip cap and thumb-zone seat (PC-04).
- **Tier 2:** compact intro for the next rack (PC-19); dim Safety and Bank during waits (PC-18); fast-forward pill in the control row (PC-13); group chip (MV18); turn pulse (PC-17); status band can grow for H's tip; Spin label at 11–12 px.
- **Tier 3:** Pause styles (M12).

**C: render**
- **Tier 1:**
  - Recording cost cut and paused in the background (PERF-1, BUG-4).
  - Pocket seam fix (MV7).
  - Tiered baked praise art clamped to the felt (MV4, MV3).
  - Call badge clamp (PC-10).
  - Illegal ✕ (PC-12).
  - Break flash, shorter rings and streak sparks (MV8, MV14).
  - Shot cam (MV9).
  - Pocket flash (PC-06, MV2).
- **Tier 2:** rack-in drop animation (MV10); lamp lighting (MV13); Full-guide line reaches the pocket (PC-14); breath window down to 4 s (PERF-6); recording card is secondary and hidden on the first Results (M7, ONB-7).
- **Tier 3:** capsule trail and edge confetti (MV17).

**D: Results and rewards**
- **Tier 1:**
  - The Results module in `results-v26`.
  - Hero visible at frame 0, single reveal (MV1).
  - Sheet-queue director with settle wait, pager and Skip all (META-01).
  - Reward-stage kit (META-15).
  - Level meter fill, pop and level-up sheet (META-04).
  - Face-off Results with payout ledger, merged level card, loss mood, landscape grid and gain-number fit (M7, META-06, M5, BUG-5).
  - Audio and haptic calls (META-02).
  - Warm sheet backdrop (MOT-13).
  - Sheet conversions (MOT-05).
- **Tier 2:** Champion reveal (META-05); rank-up takeover and placement drumroll (META-07).
- **Tier 3:** decode unlock art first (MV19); hide the goal pin on the first Results (ONB-7).

**E: menus**
- **Tier 1:**
  - Rival File lock icon (M1).
  - Goals regrouped to ≤ 2,500 px (M2).
  - Trophy cabinet (M3).
  - Small-phone Locker, Cue Studio and the sticky CTA (M6).
  - Landscape header, 2-column Settings and Goals, Career columns (M5).
  - Career duplicate removed (M10).
  - Chip strips wrap (M9).
  - Shop bought state in place (META-12).
  - Storage-full copy, Music slider and Haptics toggle (BUG-3, AUD-1, HAP-1).
  - Sheet conversions.
- **Tier 2:** Home dedupe and XP reward preview (M15, META-09); Shop top (M16); large numbers (BUG-5); prewarm gates (PERF-2); Shop grid swap (PERF-4); compositor-only glow (PERF-5, MOT-17).
- **Tier 3:** bake art filters (MOT-04 part).

**F: Ranked, quests, progression**
- **Tier 1:**
  - Quest XP settles levels (META-03).
  - Levels 2–17 pay, with no retro-pay and a `nextLevelReward` preview (META-09).
  - Ranked screen restructure and landscape (M4, M5).
  - Two-step chest with shared chest art (META-08).
  - 7-day streak sheet (META-10).
  - Claim coin flights (META-11).
  - Audio calls (META-02).
  - Sheet conversions.
- **Tier 2:** Ranked thumbnail cache (PERF-4); Quests dock and gold CTA (M19); After Hours reward card (META-13); shorter chip copy (M9).

**G: motion and shell**
- **Tier 1:**
  - Results double reveal root cause (MOT-01, MV1).
  - Two-frame navigation with no forced layout (MOT-02).
  - Sequenced tab transition (MOT-03).
  - `dismissSheet`, `swapSheet`, narrow pause and sheet X (MOT-05, MOT-06, M11).
  - Toast host outside render (MOT-09).
  - Idle gate and prewarm scoping (PERF-2, MOT-08).
  - Lens without SVG displacement (MOT-04).
  - Storage-full retry and toast (BUG-3).
  - Double-confirm guard (BUG-6).
  - Haptics default and `press.ts` routing (HAP-1).
  - No stinger replay on Results (AUD-6).
- **Tier 2:** title to Home entrance (MOT-07); title sheen (MOT-15); sliding tab pill and panel crossfade (MOT-10).
- **Tier 3:** menu calm mode (PERF-8); toast variants (MOT-12).

**H: audio and onboarding**
- **Tier 1:**
  - Audio API and haptics module.
  - Soundtrack choice on the welcome screen (AUD-1).
  - True tutorial copy (ONB-1, PC-09).
  - Coach tip in the status band, hidden on touch, ≤ 70 characters, held until the intro is gone (PC-02, ONB-5).
  - Fine-aim lesson (ONB-2).
  - Done-sheet CTA fit, gift flight and Velvet lines (ONB-4, ONB-3 part).
  - Reward and UI sound kit (AUD-5).
  - Roll voice (AUD-2).
  - Break and pot weight (AUD-4).
  - Gated haptic patterns (HAP-1).
- **Tier 2:** variation, jitter and pan (AUD-3); ratchet, detent and lock (AUD-8, PC-16); music lowpass (AUD-6); no story over Results (ONB-3); shorter bubbles and voice timing (ONB-6); coach aria and Clarity offer (A11Y-1 part).

## Cross-workstream requests
- **A calls into the others:** C's scene API, B's hud-polish and spin-picker API, H's audio and haptics API.
- **Anchors:** B anchors to classes in A's `hudHtml`. A keeps `.mt-status`, `.status-chip`, `.sb-side.me` and `.sb-side.them`, `.tg[data-act]` and `.ff`, and tells B about any rename.
- **Coach tip:** H puts its tip inside `.mt-status` with the class `coach-bubble coach-tip`, so A's announce() still finds it. B makes `.mt-status` able to grow.
- **Results:** D's `resultsScreenV26` keeps every `slot()` call and `data-act` from the old `resultsScreen`. C keeps the recording slot markup stable.
- **Level-ups:** F's claims return `levelUp?: LevelUp`, and F's `quests.ts` shows D's `levelUpSheet`. F exports `nextLevelReward` for D (Results bar) and E (Home chip).
- **Idle gate:** G provides `idleOk()`. E gates `screens.ts` (pumpTrims, prewarmWeaves) and `shop-show.ts` (idleCards, prebakeBallSets). G gates `cue.ts`, `studio.ts` and `workshop.ts`.
- **E to G:** move `shop.ts` wireStick's `getComputedStyle` out of the tap (E does it in `shop.ts`). G handles the `revealSelectedChip` layout read in `fx.ts`.
- **Win stinger:** B plays it at the banner. G stops `app.ts` replaying it on Results.

## Wave 2: review (read-only, one reviewer per workstream, 25 min)
- Diff against the workstream's acceptance list.
- Screenshots at 390x844, 320x568 and 844x390.
- Reduced Motion end states.
- File-ownership check: `git diff --name-only` must be a subset of the owned list.
- Perf spot checks:
  - match restful sleep probe;
  - 0 rAF on menus at rest;
  - idle-callback busy % (idlework.cjs);
  - REC=0 vs REC=1 frame work (match.cjs).
- Findings go to the owner as a short P0/P1 fix list.

## Wave 3: fixes (40 min)
- Owners, or fix agents on the same file lists, fix review P0/P1s first, then pick up any unfinished Tier 1.
- Tier 2/3 leftovers are only taken if time allows.

## Wave 4: integration and verification (lead, 60 min)
1. `npx tsc --noEmit`; `npx vitest run`, all green.
2. Lead-only grep checks:
   - no `navigator.vibrate` outside `haptics.ts`;
   - no direct `.sheet-wrap` `.remove()` outside `fx.ts`;
   - no new raster assets.
3. `npx vite build`, then `npm run build:artifact`. The release file must be ≤ 15,900,000 B. Record the delta against 15,386,031.
4. Smoke scripts:
   - first-run flow on a fresh save: title, welcome card, tutorial, first rack vs Mia, Results, Home;
   - a quick rack, a ranked rack and a cup final at 3 sizes;
   - Results opacity trace;
   - scratch/foul and the early-8 timeline;
   - Escape and the race repro;
   - quota repro;
   - recording in the background.
5. `scripts/layout-sweep.mjs --core --match --sheets` in the background on its own port. It must report 0 issues at 320x568, 390x844 and 844x390.
6. Write `docs/UPDATE_REPORT_V26.md` and do the release build. Revert any workstream that still fails, using its owned-file list.

## Deferred (with reasons)
- **M8** (challenge-row kit): an L-sized change across 8 files and 3 owners; it can't be done with disjoint ownership in this wave. Moved to V27.
- **M13** (Studio dedupe): P2 and off the core loop.
- **M14** (Tours and Nights locked walls): P2; M9 helps the chips.
- **M17** (Versus plates): P2, a low-traffic local mode.
- **M18** (Locker More sub-tabs): P2; the Locker gets M6 compaction now.
- **MOT-11** (container transform): P2 M; MOT-02/03 fix the bigger lag first.
- **MOT-14** (art fade-in): P2; mostly hidden once PERF-2 prewarms owned items.
- **MOT-16** (Shop sheet skeleton): P2 M; META-12 fixes the visible blank.
- **META-14** (Tour route strip): P2; Tours is gated for new players.
- **AUD-7** (title sting and ambience beds): P2 M; the audio budget goes to table and reward sounds, and AUD-1 fixes the silent first session.
- **PERF-7** (inliner): changes the release pipeline (`scripts/artifact.mjs`), which agents may not run. Too risky late in the window.
- **A11Y-1 "Larger text":** needs a full 115% sweep of every menu at 320 px. Only the coach aria, the Clarity offer and the Spin label land now.
- **ONB-7 progressive Home reveal:** restructures Home for new saves and conflicts with M15. Only the first-Results hides land now.
- **HAP-1 iOS switch-tick hack:** can't be verified without a real iPhone.
- **ONB-1/PC-09 green predictor rewire:** V9 removed the green pot line on purpose. V26 rewrites the copy and lets the Full-guide line reach the pocket (PC-14) instead.

## Resume status (safety log)

If this session stops part-way through, start here:

- **Shipped and live:** artifact Version 51 (V25 icons). `release/rackside-mobile.html` stays V25 until a verified V26 build replaces it.
- **Phase log:**
  - 08:40 UTC: audit and plan done (120 findings, 8 workstreams). The build wave starts next.
  - 09:27 UTC: all 8 build agents finished. Verifiers and fixes are running. WIP checkpoint committed: the source is mid-wave, and release/ is still V25.
  - 10:10 UTC: V26a verified (tsc clean, vitest 1210/1210, release 15,612,738 bytes, deep smoke at 3 sizes with 0 errors). Committed with the release build; the artifact goes to Version 52 next. The critic round follows.
  - 11:20 UTC: V26b shipped (critic round, artifact Version 53, commit e57e96a). The V27 finishing round (4 agents and an integrator) is running; it must end by 12:10 UTC. If it does not verify, Version 53 stays live.
  - 11:50 UTC: V27 shipped (artifact Version 54, release commit 13a0c8b): tsc clean, vitest 1242/1242, release 15,530,658 bytes, smoke 0 errors, full sweep 660 states with 0 issues.
  - 12:22 UTC: V28 shipped (artifact Version 55, commit 649bb44): tsc clean, vitest 1248/1248, release 15,553,066 bytes, smoke 0 errors, sweep 660 states with 0 issues. The session is done; no work is in flight.
- **Rule:** never publish a build that hasn't passed tsc, vitest, the size check and the smoke tests. If a workstream ends broken, revert its owned files before shipping.
