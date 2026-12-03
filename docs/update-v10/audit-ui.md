# V10 UI/UX audit: menus, buttons, HUD

Reviewer pass against polished commercial mobile pool and casual games (clear hierarchy, one button system, tactile press, few entry points per screen). Build at `c06e67b`, `vite preview`, Playwright at 390x844@2x, with spot checks at 320x568, 844x390 and 1280x800, using fresh, mid (2,400 XP) and late (30,000 XP, everything owned) saves. Screenshots are in `docs/update-v10/audit-shots/`.

**Verdict:** the art, palette, glass nav and table are strong. What keeps it from feeling premium is the **system** around them. There are 65 distinct button looks across 14 screens, four overlapping inventory screens, 8+ modes on Home with no ranking, long walls of locked cards, and a CSS file made of six "design passes" stacked on top of each other. Fix the system and every screen improves at once.

Measured (390x844, mid save; `scratchpad/audit-ui/measure.cjs`):

| Screen | Tappables | Words | Scroll height | Primary (gold) buttons |
| --- | --- | --- | --- | --- |
| Home | 26 | 206 | 1974 px (2.3 screens) | 1 |
| Club (Cue Locker) | 130 | 536 | 9302 px (11 screens) | 0 |
| Collection Studio | 222 | 242+ | 18479 px (22 screens) | 0 |
| Academy | 57 | 1217 | 6239 px (7.4 screens) | 1 |
| Workshop | 20 | 189 | 1754 px | **7** |

---

## 1. Ranked problems (worst first)

### P1. No real button system: 65 visual variants, 3 shapes, 5 primary heights
- **Evidence:** `ui-button-zoo.jpg`, `ui-topbars.jpg`. The measured primary heights are 40, 44, 60, 64 and 68 px. Primary is a **pill** (radius 999) while secondary and ghost are **16 px rounded rects**, so the gold CTA and its siblings sit side by side in different shapes (Home "Watch the scene" over "Choose rival / Quick rack"; Results "Next rack" over "Shop / Career / Home"). There are two small modifiers that both apply: `.btn-sm` (styles.css:2939) and `.btn.sm` (1840, 4376). `.btn-primary` is defined at styles.css:255, 1626, 3820, 4021, 4905, 4948, 5048, flow.css:48, glass.css:259 and arrival.css:43. `.tg` (HUD toggles) is defined 12 times across match.css and styles.css.
- **Selected states disagree.** Club tabs use an amber fill (`.tab.on`, 748/3962). Filter chips use an amber outline (`.chip-btn.on`, 2216/3930). Settings segments use a turquoise fill (`.seg button.on`, 915). Versus options use a turquoise outline with a check mark. The player has to learn four "selected" looks.
- **Press feedback is weak.** Base `.btn:active` is `translateY(2px) scale(0.99)` at 80 ms with `ease` (252). A 1% scale cannot be seen on a phone, and there is no release overshoot. Disabled has two different treatments: `[disabled]` gets `opacity .45` and `aria-disabled` gets `grayscale(.5) brightness(.85)` (4313).
- **Sheen on every primary.** An infinite 4.5 s shimmer (`sheen`, 3846) runs on all of them. Workshop shows seven gold "Play" buttons shimmering at once.
- **Fix:** build one `.btn` system with 3 variants × 3 sizes (spec in §2), one shape family (all pills, or all 14 px radius, not both), and one selected-state language (turquoise fill = selected, everywhere). Delete every `.screen .btn-*` / `.sheet-wrap .btn-*` override and put the final values in one block. Limit the sheen to **one** element per screen (`.btn-primary.is-hero`) and run it once on enter, not forever. Workshop's per-row "Play" becomes secondary-sm; only "Build a table" stays gold.

### P2. Four inventory surfaces for one job (Club Cue Locker, Club Decor, Pro Shop, Collection Studio)
- **Evidence:** `ui-inventory-trio.jpg`. Club → Cue Locker shows 112 cue tiles, mostly locked, in an 11-screen grid (screens.ts:459 `clubScreen`). Pro Shop is a separate nav tab with its own cards (features/shop.ts:133). Club also has a "Pro Shop" row that duplicates that tab. Collection Studio (features/studio.ts) is a third catalogue: 205 rows, a 22-screen page, **native `<select>` dropdowns** (Category / Unlock / Venue / Owned) and a search field styled like an admin panel. Loadouts are buried mid-page.
- **Why it hurts:** "Where do I change my cue?" has three answers. "Where do I buy one?" has two. Native selects break the game's look and open the OS picker.
- **Fix:** merge into two tabs.
  - **Locker** (Club) holds only what you own. The top shows the Studio's live table preview. Below it is a slot strip (Cue · Balls · Felt · Trim · Card · Room), and tapping a slot opens a bottom-sheet grid of owned items for that slot. Loadouts go in a 3-chip row under the preview.
  - **Shop** is the only place where items are bought, earned or locked: Featured / Ready to buy / Saving up / Coming next.
  - Retire Collection Studio as a separate screen. Replace the selects with chip filters, or drop them, since a slot grid of under 30 items needs no filters. Hide locked cues by default behind an "Show 80 locked" row.

### P3. Home is a long menu with no clear order (17+ entry points)
- **Evidence:** `ui-home-fresh.jpg`, `ui-home-late.jpg`. Below the hero card come: the Story card + Journal pill, More ways to play (Ranked, Workshop, Tours, Club Nights, Local Versus), Learn and practise (Academy, Practice, Break Lab), Today (3 quests + 3 GO buttons + chest), and Your progress (next venue, goal line, rec line). The **section order changes** between fresh and returning players (screens.ts:268 `fresh ? practise + modes : modes + practise`), which breaks muscle memory. The late-save hero is "Watch: Small Rooms / **Watch the scene**", so the biggest button on a pool game's Home doesn't start a game. "Choose rival" duplicates the Career tab.
- **Fix:** Home = 4 blocks, fixed order, about 1.3 screens tall.
  1. **Hero**: Play / Resume as a single 64 px CTA, always "play". The story scene becomes a small badge on the hero card ("New scene ▸"), never the CTA.
  2. **Today**: one compact strip with 3 quest rings and the chest, which expands to a sheet. Remove the three per-quest GO buttons; quests track themselves.
  3. **Modes**: a 2×3 tile grid (Ranked, Nights, Tours, Academy, Workshop, Versus) with a lock badge and a one-word state ("New", "2/8", "Opens Lv 4"). Practice and Break Lab move into Academy.
  4. **Progress**: next venue bar + pinned goal on one card.
  - Drop "Choose rival" (Career tab) and the Story card (the hero badge plus the Career venue header cover it).

### P4. Screen header is inconsistent: right-hand slot means something different on every screen
- **Evidence:** `ui-topbars.jpg`. **Settings shows a Settings gear on itself** (screens.ts:568 via `topBar()` at 41). Ranked has an info icon, Break Lab a graduation cap, Versus nothing, and Pro Shop no back button. Studio shows a coin balance in place of the gear. `topBar` is copy-pasted inline in shop.ts:133, story.ts:342, tours.ts:98/158 and workshop.ts:197, so it cannot be fixed in one place.
- **Fix:** one exported `screenHeader({ title, back, right: 'settings'|'info'|'wallet'|null })`. Rules: tab roots (Home, Career, Club, Shop) get **wallet** on the right. Drill-ins get back on the left and contextual **info** on the right. Settings is reached only from the Home band and the Pause sheet. Never show the gear on Settings.

### P5. Walls of locked content: dimmed text fails contrast and buries what is playable
- **Evidence:** `ui-locked-walls.jpg`. Academy lists all 48 drills, with 46 locked, each a full-size card with 3 to 4 lines of copy (1,217 words). Nights shows 7 locked of 8 and Story 9 locked chapters, all as identical cards. Locked meta text is `#9d8cc4` at 12 px under `opacity .55` + `saturate(.6)`, which comes out at about **2.5:1** on the plum card (WCAG AA needs 4.5:1).
- **Fix:** show **open items + the next one to unlock**. Collapse the rest into one row: "38 more drills · next opens at Rooftop (160 XP)". Locked cards use full-opacity text and a lock chip. Dim only the art (`filter` on the thumbnail, never `opacity` on the card), keeping text at ≥4.5:1. Academy groups become horizontal carousels per skill, so the screen is about 2 screens tall, not 7.

### P6. In-match HUD: coaching covers the table, labels state the wrong thing, desktop is a phone HUD in a corner
- **Evidence:** `ui-hud-landscape.jpg`, `ui-hud-portrait.jpg`, `ui-hud-desktop.jpg`.
  - The Velvet coach bubble covers about 35% of the felt in landscape and sits over the cue-ball line on the break in portrait (`.coach-bubble`, styles.css:3479 / match.css:670). Its 36 px dismiss tick is under the 44 px target.
  - The guide toggle reads **"Full"**: it shows the current state but looks like an action. Safety and Bank are toggles without `aria-pressed` (controller.ts:427, state set by class only at 2086).
  - The portrait player name is truncated to "ALE…" while the centre has free space. The group indicators are 7 empty rings with no solid/stripe meaning until assigned.
  - Power is labelled twice ("Power" on top, "Pull" in amber below, plus "62%"), and the spin control is a tiny ball under the strip with no label at 320 px.
  - At 1280x800 the HUD keeps phone sizes: 11 px status text, 28 px toggles floating in a column at the far right, and the top scoreboard misaligned with the table.
  - The pre-rack "Let's play" rival card is one extra tap on every rack.
- **Fix:**
  - The coach bubble docks in the **non-table band**: below the scoreboard in portrait, in the right control column in landscape. Max 2 lines, auto-hides after the first shot, dismiss button 44 px.
  - Rename the toggle "Guide: Full" or use an eye icon with a state dot. Add `aria-pressed`.
  - Names get `min-width:0; flex:1` with a 9-character display cap. Show the group as a solid/stripe ball icon once assigned.
  - Remove "Pull" (the strip handle's arrow shows direction) and put the % inside the handle. Add a "Spin" label and enlarge the spin target to 56 px.
  - Desktop: scale the HUD with `clamp()` tokens (`--hud-scale: clamp(1, 0.6 + 0.04vh, 1.4)`) and anchor the controls next to the table edge rather than the viewport edge.
  - The rival card auto-advances after 1.2 s, or a tap anywhere on it starts.

### P7. Two modes have no bottom nav and a large empty bottom area
- **Evidence:** `ui-no-nav-screens.jpg`. Local Versus has the bottom 40% empty; Break Lab is a list with no nav, so the user can't see they are still "in Play". Ranked and Tours do the same. Only Shop and Workshop use `has-nav` (shop.ts:132, workshop.ts:226).
- **Fix:** every non-modal screen keeps the glass nav with the parent tab active (Play for all modes). Versus becomes a bottom sheet from the Home mode tile (names, series, guide, Start) rather than a full screen.

### P8. Unrequested modal over Career for returning or migrated saves
- **Evidence:** `ui-arrival-sheet.jpg`. Opening the Career tab on a late save throws up "8 new venues", a full-height sheet of eight venue cards. Each card has a cast, cup rules and a shelf price list, plus a **green** primary (arrival.css:43 recolours `.btn-primary` per room). This fires from the `screen-render` hook (arrival.ts:100).
- **Fix:** show one card at a time ("New: The Gilded Hotel", then a "1 of 8" pager) or, better, a dot badge on each venue in Career that opens its card on tap. Keep primary gold. Room accent can tint the card border, never the CTA.

### P9. CSS architecture: six layered "passes" fight each other
- **Evidence:** styles.css is 5,123 lines with section headers for the base, "major update" (1793), v3, v4, "V5 menu design system" (3707), V7 and V9. `:root` is declared 4 times (styles.css:41, 1794, 3711; glass.css:12) with overlapping tokens (`--radius:18px`, `--r-lg:20px`, `--r-md:16px`). 62 selectors are defined 3+ times (`.tabs`/`.tab` ×4, `.bottom-nav` ×4, `.sticky-cta .btn-primary` ×4, `.screen.has-nav::after` ×4). There are 16 `!important` and 50 `z-index` rules in styles.css. Every visual fix now needs a higher-specificity override, which is why P1 exists.
- **Fix (V10 workstream, no visual change first):** split into `tokens.css` (one `:root`), `components.css` (btn, card, chip, seg, tab, header, sheet, list-row), `screens/*.css` and `hud.css`. Delete superseded blocks rather than override them. Add a z-index scale (`--z-nav:40; --z-sheet:60; --z-toast:70; --z-coach:45`). Re-run `scripts/layout-sweep.mjs` for parity.

### P10. Settings segments: inconsistent order and wording
- **Evidence:** `ui-button-zoo.jpg` (panel 2). Haptics, Clarity and Stats are `Off | On`, Coach voice is `On | Off`, and Sound is `On | Muted` (screens.ts:571-600). "Now playing · music and credits" is an all-caps 2-line button in the Audio card. The pin goal / Rules / Reset save buttons are ghost buttons of mixed widths.
- **Fix:** binary settings become a **switch** (right = on), and multi-value settings stay segmented. Move "Music and credits" into a plain list row with a chevron. Put destructive Reset in its own "Danger" row with red text and a confirm sheet.

### P11. Copy and reward clarity
- **Evidence:** `ui-results-concede.jpg`. A conceded rack shows "+0 coins / +0 XP" in two big gold tiles, then "Losses still pay and still move your career", which contradicts the header "No award for a conceded rack". The Club Nights header explains star → tier → coin tiers in one 40-word paragraph. "Rival File", "Journal", "Collection Studio", "Workshop" and "Break Lab" are all brand names with no verb.
- **Fix:** hide the zero tiles on a concede and drop the loss line. Show Nights rewards as 3 inline star chips with coin values. Every mode tile subtitle starts with a verb ("Beat 3 shots", "Build a shot", "Practise breaks").

### P12. Desktop/landscape menus are a phone column on a big empty background
- **Evidence:** `ui-desktop-home.jpg`. At 1280x800 Home is a 540 px column (styles.css:1661) with about 58% of the width empty, and the nav pinned under the column. At 844x390 the hero band and Up-next card fill the first screen; the nav becomes a left rail (good).
- **Fix:** at ≥1000 px use a two-column Home (hero + Today on the left, Modes grid + Progress on the right, max 1100 px) and a left nav rail like landscape. Other screens: 720 px column, with grids at 3 to 4 columns.

### P13. Small tap targets (measured < 44 px)
- Home wallet coin pill 110×32 (`.coin-btn.pill`), Journal pill 91×36, daily GO 42×44, Career "Rival file" 116×40, Workshop Play/Copy code 40 px tall, Versus name inputs 43 px, the Settings `<input type=range>` 32 px track, and the coach dismiss at 36 px.
- **Fix:** set `min-height:44px` in the component layer (sm = 44, not 40), and use a 44 px hit-area pseudo-element on pills.

### P14. Motion is short but flat
- Screen enter is 180 ms `ease-out` with an 8 px rise (3729) and leave is 240 ms. That is good, but every screen uses the same fade-up, so tab switches feel like page loads. The sheet spring (4260) is good. Cards press at `scale(.985)`, which is hard to see.
- **Fix:** tab switch = 160 ms crossfade + 12 px horizontal slide in the nav direction (`screenDir` already computes it). Drill-in = 220 ms slide from the right with the old screen pushed back 30% (iOS-style). Card press = `scale(.97)` at 90 ms. Results reward counters roll up over 600 ms with a coin-burst on the tile.

---

## 2. Proposed component spec (tokens from the existing `:root`)

**Tokens (one `:root`).** Colours: `--ink #171127`, `--plum #2e214b`, `--plum-2 #3a2a5c`, `--line #4f3b72`, `--turq #49e4d2`, `--amber #ffc45f`, `--amber-2 #f29b2f`, `--cream #fff2d8`, `--lav #c9bde6`, `--red #ff6b6b`. Add these:

```
--r-pill: 999px; --r-card: 18px; --r-ctl: 14px;
--sp: 4px 8px 12px 16px 24px 32px  (--sp-1..6)
--t-press: 90ms; --t-release: 160ms; --t-ui: 180ms; --t-screen: 220ms;
--ease-out: cubic-bezier(.2,.8,.2,1); --ease-spring: cubic-bezier(.3,1.4,.5,1);
--focus: 0 0 0 3px var(--turq);
```

**Buttons:** one `.btn` + variant + size, all pills (`--r-pill`), Barlow Condensed 800 italic uppercase, icon 0.9em, gap 8 px.

| Variant | Fill | Edge / depth | Text | Use |
| --- | --- | --- | --- | --- |
| `primary` | amber gradient `#ffe08a→--amber→--amber-2` | 1px inset top highlight `rgba(255,255,255,.6)`, 4px bottom lip `#a8551a`, glow `0 10px 24px rgba(242,155,47,.3)` | `#241536` | **One per screen**: the next action |
| `secondary` | `--plum-2→#2f2250` | 1.5px `rgba(160,130,220,.7)`, 3px lip `#1b1230`, inset highlight `.14` | `--cream` | Alternate actions, list-row actions |
| `ghost` | `rgba(23,17,39,.35)` | 1.5px `--line` | `--lav` | Tertiary, Leave, Cancel |
| `danger` (modifier) | ghost | 1.5px `--red` @60% | `--red` | Concede, Reset |

| Size | Height | Font | Padding-x | Where |
| --- | --- | --- | --- | --- |
| `lg` | 60 px | 30 px | 28 | Hero CTA, Results, sheets' main action |
| `md` (default) | 52 px | 20 px | 20 | Card actions, sheet secondaries |
| `sm` | 44 px | 15 px | 14 | In-row actions (min hit 44) |

**States:**
- Press: `scale(.96)` + lip drops to 1 px + `translateY(2px)`, `--t-press` linear. Release: `--t-release` `--ease-spring`.
- Hover (pointer only): `brightness(1.06)`.
- Focus-visible: `--focus`, offset 3 px.
- Disabled: one look, `aria-disabled` + `saturate(.3) brightness(.8)`, no lip, no sheen, still focusable, and tapping explains why (toast).
- Loading: label replaced by a 3-dot pulse, same width.
- Sheen: `.is-hero` only, plays once 400 ms after screen enter.

**Selection controls (one language: turquoise = selected):**
- `.seg` (2 to 4 options): track `rgba(0,0,0,.25)`, selected = turquoise fill + ink text, with a 180 ms sliding thumb.
- `.chip` (filters/tabs inside a screen): 36 px visual / 44 px hit, selected = turquoise fill.
- Amber fill is reserved for primary CTA and rewards.
- `.switch` for booleans: 52×32, turquoise when on.

**Cards and rows:** `.card` radius 18, 1.5px `--edge`, `--shadow-1`, padding 16. `.row` (list item) min 64 px with a 44 px icon chip, title (DM Sans 600 16), one subtitle line (DM Sans 14 `--lav`) and a chevron, pressing at `scale(.98)`. Section header: Barlow 700 italic 18 px with the turquoise tick, 24 px above and 8 px below.

**Header:** 56 px, back (44 px icon button) / centred title (Barlow 800 italic 26 px) / right slot (wallet | info | none).

**Type scale:** Display 40/32/26 (Barlow 800i), Body 16/14 (DM Sans 400/500), Caption 12 (DM Sans 700, uppercase, letter-spacing .08em, never below 12 px, always ≥ 4.5:1).

---

## 3. Flow simplifications (taps from app open, title included)

| Task | Now | Proposed | How |
| --- | --- | --- | --- |
| Start a rack (returning) | 3: title Play → Home CTA → "Let's play" card. With a pending story scene: 5+ (title → Watch scene → skip/close → Quick rack → Let's play) | **2**: title Play → Home "Play" | Story never owns the CTA; rival card auto-advances |
| Start a rack (first run) | 3 + tutorial | 2 + tutorial | Same |
| Change cue | 4 + scrolling 11 screens: Club → (Cue Locker default) → find tile → Equip | **3**: Club → Cue slot → tap owned cue (equips) | Locker shows owned only |
| Buy an item | 3 to 4 (Shop → item → Buy), or via Club → Pro Shop row (+1) | **3** with one path | Remove Club's Pro Shop row |
| Save a loadout | Club → Collection Studio → scroll 1.5 screens → Save current (3 + scroll) | **2**: Club → loadout chip "Save" | Loadouts under the preview |
| Play Club Nights | Home → scroll 1 to 2 screens → Club Nights → night → Play (4 + scroll) | **3**, no scroll: Home → Nights tile → Play next | Modes grid above the fold, list opens on "next" |
| Local Versus | Home → scroll → Local Versus → Start (3 + scroll) | **2**: Home → Versus tile (sheet) → Start | Sheet, not screen |
| Settings from anywhere | Gear on most screens (and on Settings itself) | Home gear or Pause | One entry, consistent |
| Claim daily chest | Home → scroll 2 screens → chest | Home → Today strip → chest (2, no scroll) | Today strip under hero |

---

## 4. Already good: keep

- **Art direction and palette**: plum/amber/turquoise with the painted venues and character portraits. It is distinctive and consistent.
- **Liquid Glass bottom nav** (glass.ts/glass.css): the active-pill lens, label clarity and the landscape left rail at 844x390.
- **One hero CTA per Home card** (V9 `nextObjective` source of truth). Keep the idea; just never let it be a non-play action.
- **Ranked Rivals screen**: the clearest screen in the game. It has one opponent card, one CTA, a milestone strip and a tier table. Use it as the template.
- **Pause sheet**: Resume primary, two-tap concede with label change, controls inline.
- **Table rendering, aim line, ghost ball and power strip gradient**: they read well at 320 to 1280 px.
- **Results layout**: big outcome title, docked footer with one primary and three ghost links, next-venue progress.
- **Screen transition plumbing**: direction-aware `screenDir`, scroll memory per screen, a reduced-motion path everywhere (`.reduced`), and no layout jank seen on screen change.
- **Accessibility groundwork**: aria-labels on icon buttons, `role=slider` on the strip/wheel, focus-visible rings, and `layout-sweep.mjs` as a regression net.

---

### Evidence index (`docs/update-v10/audit-shots/`)
`ui-button-zoo.jpg` (P1, P10), `ui-inventory-trio.jpg` (P2), `ui-home-fresh.jpg` / `ui-home-late.jpg` (P3), `ui-topbars.jpg` (P4), `ui-locked-walls.jpg` (P5), `ui-hud-portrait.jpg` / `ui-hud-landscape.jpg` / `ui-hud-desktop.jpg` (P6), `ui-no-nav-screens.jpg` (P7), `ui-arrival-sheet.jpg` (P8), `ui-results-concede.jpg` (P11), `ui-desktop-home.jpg` (P12). Scripts to reproduce: `shoot.cjs`, `match.cjs`, `measure.cjs` in the session scratchpad `audit-ui/`.
