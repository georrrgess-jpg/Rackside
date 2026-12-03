# V10 content and progression audit

Scope: the content tables, progression and cosmetic renderers as of V9.2 (save v7, `src/game/save.ts:6`). Read-only audit: no source was changed. Numbers come from `npx tsx` scripts over the live tables (`ITEMS`, `VENUES`, `LEVELS`…). `tests/content.test.ts` and `tests/progression8.test.ts` pass (18/18).

Pacing assumptions: 50% win rate gives 50 XP and 100 coins per eligible rack (`ECONOMY`, `src/game/data.ts:18-26`). One-time pools: drills 48×(25 XP, 50 c), Nights 8×(50 XP, 185 c), cup first titles 20×180 c, welcome gift 100 c. Total: 1,600 XP and 7,580 coins.

---

## 1. Inventory

| Area | Count | Notes |
| --- | --- | --- |
| Venues | 22 | 4 legacy, 6 V2, 4 V3, 8 V8. Gates fall on 17 levels; 5 gates are shared by two venues (420, 900, 1530, 2280, 3150). |
| Levels | 17, max at 5,050 XP | `chapters.ts:21` + `chapters3.ts:9` + `chapters8.ts:18`. Deltas: 80, 80, 120, 140, 220, 260, 300, 330, 360, 390, 420, 450, 450, 500, 450, 500. |
| Rivals | 61 | 3 per venue, except Neighborhood (2), Rooftop (1), Harbor (2) and Championship (2). AI `aim` falls from 0.37 to 0.021. |
| Cues | 112 | 59 shop (40,750 c total), 52 earned (rival 18, cup 12, tour 8, track 6, night 4, rank 2, streak 1, milestone 1), 1 default. |
| Cues by tier (`cueTier`) | basic 5, standard 19, premium 59, legendary 29 | 64 cues have no `mat`/`grip` and take the tier default (`cuemodel.ts:91-92`). |
| Ball sets | 17 (8 shop, 8 cup, 1 default) | All 16 sets are V8. 14 of 22 venues have no ball set. 15 finishes (`balls.ts:88-104`). |
| Felts | 25 (10 shop, 14 earned, 1 default) | 16 of 25 are blue or teal. 9 pre-V8 felts have no weave. 5 weaves (`table.ts:61`). |
| Trims | 23 (6 shop, 16 earned, 1 default) | 4 colours only: `wood`, `wood2`, `metal`, `dia` (`table.ts:9`). |
| Emblems / frames | 15 / 2 | 12 emblems are Tour patches; frames come only from Ranked. |
| Single-item slots | ferrule 1, chalk 1, rail 1, sign 1, shelf 1 | Ferrule and chalk colours are hard-coded to the brass items (`controller.ts:1066-1067`). |
| Props (decor) | 6 | V2 venues only (`prop_*.webp`). |
| Drills | 48 | 2–3 per venue. |
| Cups | 20 | Clock 0/45/60, guide full/short/pro, 1–2 stages. |
| Tours | 4 × 3 stops | Each pairs two V8 venues plus a guest room. |
| Club Nights / tracks / decor sets | 8 / 6 / 6 | |
| Story | 10 chapters | Ends on the `grand-suite-final` epilogue (`story.ts:258-266`). |

Shop cost by gate, against coins earned from racks alone:

| Gate XP | Shop value opened | Cumulative shop | Cumulative rack coins at gate |
| ---: | ---: | ---: | ---: |
| 0 / 80 / 160 | 975 / 1,600 / 590 | 3,165 | 0 / 160 / 320 |
| 420 | 3,000 | 7,865 | 840 |
| 900 | 3,350 | 13,565 | 1,800 |
| 2,280 | 5,925 | 28,165 | 4,560 |
| 3,150 | 6,550 | 37,440 | 6,300 |
| 5,050 (max) | 4,525 | 54,465 | 10,100 |

---

## 2. Problems, worst first

**P1. The level cap arrives far too early, and nothing follows it.**
- Max level is reached at 5,050 XP. That is about 101 racks, or **about 69 racks** once the one-time XP is counted (1,600 XP).
- Buying the whole shop takes about **469 racks** ((54,465 − 7,580) / 100). So roughly 400 racks are played after the cap, with XP that does nothing. The UI just shows "Max level" (`screens.ts:614`).
- Levels carry no rewards of their own. A level exists only because a venue gate needs one (`content.test.ts:118-123`).
- The story also ends at the cap (`story.ts:258`).

**P2. Many cues are generated identically, and at match scale they look the same.**
- Geometry is fixed (`cuemodel.ts:9-11`). The only variables are the forearm inlay (`pattern`, about 20% of the cue's length), the butt material, the grip and five colours.
- In the match, the butt is drawn 6.2 px half-thick and the tip 2.5 px (`scene.ts:1084-1085`). So the inlay is barely readable, and the shaft (about 50% of the length) dominates.
- Every shaft is cream maple: luminance ranges only 0.80–0.90 across 32 near-identical hexes. No cue sets `colors.ferrule` or `colors.tip`, and the controller overrides both anyway.
- 64 legacy cues fall back to tier defaults. As a result, **79 effective `pattern|mat|grip` looks cover 112 cues**. Collisions include `chevron|walnut|linen` ×5 (arc-jade, midnight-signal, brass-angle, brass-needle, northern-mark), `stripe|walnut|linen` ×5 and `wave|ebony|leather` ×4.
- **89 pairs** share a material and have close palettes (butt RGB distance < 45, accent < 60). Examples:
  - `cue-platform-walnut` vs `cue-rivet-walnut`: butt Δ6, accent Δ15.
  - `cue-tenth-frame` vs `cue-talis-cut`: identical butt.
  - `cue-signal-brass`, `cue-brass-angle` and `cue-brass-needle`: identical accent.
- 59 cues are "premium", which renders as walnut/linen with the same pearl sleeve points (`cuemodel.ts:614-622`).

**P3. Cue names contradict their render.** The legacy cues have no `mat`, so the material comes from the price tier:
- `cue-midnight` "Midnight Ebony" renders walnut (`data.ts:455`).
- `cue-lantern-ash` renders maple (`chapters.ts:140`).
- `cue-walnut-groove` renders maple (`chapters3.ts:45`).
- `cue-marquee-ash` renders ebony (`chapters3.ts:54`).
- `cue-frost-ash` renders walnut (`chapters3.ts:55`).
- `cue-halo-silver` renders ebony, not metal (`chapters3.ts:56`).
- `cue-glasswing` renders walnut, not glass (`chapters.ts:158`).
- `cue-signal-brass` and `cue-brass-angle` render walnut (`chapters.ts:153`, `chapters.ts:170`).

In total, 41 legacy cues name a material or metal the renderer ignores. This reads as amateur in the Pro Shop.

**P4. Ball sets differ only in material, and five finishes are near-duplicates at match size.**
- Every set shares the number colours, the cue ball, the numeral font and the measle spots (`balls.ts:7`, `balls.ts:441`, `balls.ts:617-622`).
- `deco` and `porcelain` differ only in `pow` 42 vs 34 and `wrap` 0.42 vs 0.5 (`balls.ts:94`, `balls.ts:102`). `satin` and `enamel` sit in the same matte cluster. `gloss`, `lacquer` and `classic` differ only in highlight tightness.
- `enamel` and `porcelain` are each used twice.
- Only 7 finishes carry a rolling texture. On a 12–16 px ball the others read as "the same set".

**P5. Cosmetic slots with a single item, or with no visible effect.**
- Ferrule, chalk, rail, sign and shelf have one item each.
- Ferrule and chalk do change the in-match tip and ferrule, but through a hard-coded `=== 'brass-…'` check (`controller.ts:1066-1067`). A second chalk or ferrule item would render as the default.
- Frames: 2 items. Props: 6, V2 venues only.

**P6. The difficulty ceiling is already hit.**
- Ferry rivals (aim 0.030–0.027) and Gilded rivals (0.026–0.021) overlap the Aurora rivals (0.031–0.025).
- Below about 0.02° of error, aim no longer separates players. New late venues must get harder through `safe`, `sTry`, `look`, `psig`, `combo` and the cup format, not through `aim`.

**P7. Late prices are flat and early prices are inverted.**
- Bowling Annex (gate 420) sells cues at 200/325/475, while Harbor at the same gate sells at 450/600.
- The top shop cue is 1,400 (Aurora, gate 4100). Gilded, at the higher 5050 gate, tops out at 1,300 (`chapters8.ts:90-99`).
- There is no premium coin sink in the late game.

**P8. Older venues are thin.**
- Rooftop has 1 cue and 1 rival. Harbor and Championship have 2 rivals and 1–2 cues. None of the three has balls, felt or trim.
- None of the 14 pre-V8 venues has a ball set.
- All six V3/V8-era venue rows follow one template, which is good. The legacy rows do not.

**P9. Felt hues are monotone.** 16 of 25 felts are blue or teal, and only 2 are violet. There is no brown, tan or grey-green except Mill Olive and Roadside Slate. Pre-V8 felts have no weave.

**P10. Test pins that V10 must update (by the integration owner).** These encode V9 counts, not invariants:
- `content.test.ts:14` (22 venues), `:17` (112 cues), `:24-28` (drills, cups, levels), `:32-33` (trims), `:48` (4 tours) and `:70-71` (17 ball sets).
- `progression8.test.ts:69`: all venues open at 5,060 XP.

The real invariants to keep are listed in section 3.10.

---

## 3. V10 content spec

### 3.1 Ground rules (unchanged from V8)

- No existing ID, price, XP gate, reward route or save field changes. Do not touch the simulation.
- New content goes in a new manifest `src/game/chapters10.ts` (mirroring `chapters8.ts`), plus `drills10.ts`. It is appended in `data.ts:12, 178-179, 484, 605`.
- Save stays v7. Any new state goes in `s.ext['<key>']`. New items are validated by `item(id)` on load (`save.ts:379`).
- Each new venue row has exactly the V8 shape, so the generic assertions in `content.test.ts:50-67` apply. Row order: 3 shop cues, rival cue, cup cue, Tour cue. Then balls `[shop, cup]`, felts `[shop, rivals]`, and a ledger trim.

### 3.2 Levels: 17 → 30

**Formula.** For n = 18…30: `LEVELS[n-1] = LEVELS[n-2] + 500 + 25·(n−17)`. Deltas run 525 → 825, which is 10.5 → 16.5 racks per level.

```ts
export const V10_LEVELS = [5575, 6125, 6700, 7300, 7925, 8575, 9250, 9950, 10675, 11425, 12200, 13000, 13825];
```

**Pace.** Reaching level 30 takes about (13,825 − ~1,900 one-time XP) / 50 ≈ **240 racks**, up from 69.

**Level rewards.** Add a new earn kind `'level'` (`id = '<n>'`, granted from saved XP in `grantEarned`, `economy.ts:176`). Every non-venue level gives a cosmetic, and every new level also pays **+200 coins** once (2,600 c in total).

| Level | Reward |
| --- | --- |
| 19 | `frame-level-19` "Brass Rule" (frame, pattern `brushed`) |
| 21 | `chalk-level-21` "Signal Green" chalk |
| 23 | `emblem-level-23` "Cue Ball Crest" (pattern `crest`) |
| 25 | `frame-level-25` "Night Circuit" (`circuit`) |
| 27 | `ferrule-level-27` "Black Horn" ferrule |
| 29 | `trim-level-29` "Thirty Rails" (trim, see 3.6) |
| 30 | `cue-thirty` "Thirty" (legendary cue, see 3.4) and `frame-level-30` "House Legend" |

**After 30.** Each 1,000 XP grants a "Club Mastery" star (stored in `s.ext.mastery`) worth 100 coins, so XP never stops meaning something.

### 3.3 Six new venues (one per even level, no shared gates)

| id | name | XP (lvl) | art | rivals (last = signature) | cup | accent | room palette `{bg, ink, accent, glow}` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `lantern-library` | Lantern Library | 5575 (18) | `venue_library` | wren, theo, margot | `reading-room-cup` | `#3f8a5a` | `#1a2418`, `#f4ecd8`, `#3f8a5a`, `#e8c46a` |
| `rinkside-lounge` | Rinkside Lounge | 6700 (20) | `venue_rink` | bo, freya, kai | `faceoff-classic` | `#7fc8e8` | `#0e1c26`, `#eef8ff`, `#7fc8e8`, `#e84a4a` |
| `clocktower-loft` | Clocktower Loft | 7925 (22) | `venue_clocktower` | otto, lena, pax | `twelve-bells` | `#d89a3a` | `#1e1610`, `#fff0d8`, `#d89a3a`, `#ffd27a` |
| `observatory` | Starlight Observatory | 9250 (24) | `venue_observatory` | ada, idris, selene | `meridian-transit` | `#c88a5a` | `#0c1024`, `#e8ecff`, `#c88a5a`, `#9ab0ff` |
| `lighthouse-keep` | Lighthouse Keep | 10675 (26) | `venue_lighthouse` | finn, maren, gus | `beacon-trophy` | `#e8d27a` | `#16201e`, `#f2f4ee`, `#e8d27a`, `#fff4c0` |
| `grand-arena` | The Grand Arena | 12200 (28) | `venue_arena` | rio, sterling, ezra | `city-final` | `#d8dce8` | `#0a0a10`, `#ffffff`, `#c8203a`, `#d8dce8` |

**Blurbs.**
- Lantern Library: mahogany stacks, green banker's lamps and an oxblood reading room after closing.
- Rinkside Lounge: a glass-walled bar above the ice, with cold blue light and the red line under the floor.
- Clocktower Loft: under a backlit clock face, with iron gears and amber light through the numerals.
- Starlight Observatory: a table under the dome, with star charts, a copper telescope and a slit of night sky.
- Lighthouse Keep: a round whitewashed room in the keeper's quarters, as the beam sweeps the storm.
- The Grand Arena: the televised city final, with a black stage, broadcast rigs and one table in white light.

**Rivals.** Three per venue, distinct `ai` JSON (`content.test.ts:136`), with `tags` taken from the existing Rival Files tag IDs. `aim` stays in a band of 0.024 → 0.016, and difficulty grows mainly through defence, look-ahead and power control. Confirm the curve with `scripts/rival-check.ts` (see `docs/V8_DRILLS_AND_RIVALS.md`).

| venue | rival: tag, ai overrides on `ai(aim, …)` from `chapters8.ts:45` |
| --- | --- |
| library | wren "Quiet cutter" `ai(.024,{thin:.2,pos:.9,look:7,safe:.24})`; theo "Annotator" `ai(.023,{pos:.95,look:8,bank:.4,safe:.26,sTry:14})`; **margot** "Archivist" `ai(.022,{safe:.4,sTry:18,pos:.95,look:8,psig:.032})` → `cue-margots-index` |
| rink | bo "Slapshot" `ai(.023,{power:1.18,brk:.45,pos:.7,safe:.12})`; freya "Board work" `ai(.022,{bank:2.3,pos:.9,safe:.28})`; **kai** "Two-line" `ai(.021,{combo:true,pos:.98,look:8,safe:.3,sTry:16})` → `cue-kais-line` |
| clocktower | otto "Metronome" `ai(.021,{psig:.025,pos:.96,look:8,power:.92})`; lena "Escapement" `ai(.02,{safe:.38,sTry:18,bank:1.6,pos:.9})`; **pax** "Timekeeper" `ai(.019,{pos:1,look:8,safe:.3,sTry:18,psig:.028,thin:.35})` → `cue-paxs-hour` |
| observatory | ada "Plotter" `ai(.02,{pos:1,look:8,bank:.3,safe:.26,psig:.03})`; idris "Long glass" `ai(.019,{thin:0,power:1.06,pos:.92,safe:.22})`; **selene** "Eclipse" `ai(.018,{safe:.42,sTry:20,pos:.98,look:8,combo:true})` → `cue-selenes-orbit` |
| lighthouse | finn "Weathered" `ai(.019,{bank:1.9,safe:.3,sTry:16,pos:.95})`; maren "Tide reader" `ai(.018,{pos:1,look:8,power:.88,safe:.3,psig:.028})`; **gus** "Keeper" `ai(.017,{safe:.45,sTry:20,bank:1.3,pos:.98,look:8})` → `cue-guss-beam` |
| arena | rio "Showtime" `ai(.018,{brk:.4,power:1.08,combo:true,pos:.96,look:8,safe:.24})`; sterling "Broadcast pro" `ai(.017,{pos:1,look:8,safe:.34,sTry:18,psig:.026})`; **ezra** "Final boss" `ai(.016,{pos:1,look:8,safe:.36,sTry:20,bank:1.2,combo:true,thin:.2,psig:.024,brk:.45})` → `cue-ezras-final` |

**Cups.** Every cup uses `cupDef` (`chapters8.ts:225`). The last stage is the signature rival, and only clocks of 0, 45 or 60 are allowed.

| cup | stages | guide | clock | trophyName | reward |
| --- | --- | --- | --- | --- | --- |
| `reading-room-cup` | margot 2 | short | 60 | Reading Room Cup | `cue-library-seal` |
| `faceoff-classic` | freya 1, kai 2 | short | 45 | Faceoff Cup | `cue-faceoff` |
| `twelve-bells` | pax 3 | pro | 60 | Twelve Bells Trophy | `cue-twelve-bells` |
| `meridian-transit` | idris 1, selene 2 | pro | 45 | Transit Cup | `cue-transit-brass` |
| `beacon-trophy` | gus 3 | pro | 45 | Beacon Trophy | `cue-beacon` |
| `city-final` | sterling 2, ezra 3 | pro | 45 | City Final Trophy | `cue-city-final` |

**Drills.** Two per venue, so 12 in `drills10.ts`. Each needs a witness from `scripts/solve-drills.ts`. Suggested skills, by venue:
- library: `pattern` and `sequence`
- rink: `bank` and `kick`
- clocktower: `route` and `call8`
- observatory: `combo` and `breakout`
- lighthouse: `safety` and `kick` with `rails: 2`
- arena: `sequence` with `eight: true`, and `pattern`

**Tours.** Three new Tours, each with 2 new-venue stops (each carrying a Tour cue) and 1 guest stop. Each Tour also gets three patches through `TOUR_PATCHES` and an entry in `patchColors`.

| id | name | opensWith | guide | stops (venue/rival/bonus) |
| --- | --- | --- | --- | --- |
| `paper-and-ice` | Paper and Ice | library, rink | short | library/theo/`run 3`; rink/freya/`bank`; vinyl-room/june/`eight` (guest) |
| `midnight-mechanism` | Midnight Mechanism | clocktower, observatory | short | clocktower/lena/`escape`; observatory/ada/`combo`; ember-theater/sasha/`safety` (guest) |
| `final-light` | Final Light | lighthouse, arena | short | lighthouse/maren/`safety`; arena/rio/`run 4`; gilded-hotel/celeste/`eight` (guest) |

**Story.** Add chapter 11, "Encore", after `house-lights`: arrival beats for each new venue, signature-win beats, and an epilogue on `city-final`. Ezra is the city's broadcast champion, and Velvet stays the coach and speaker (do not reuse `velvet` as a rival id; `story.ts:13`).

### 3.4 New cue generator parameters (optional, defaults = today's render)

Add these to `Item`, `CueBuild` and `CueLook`. Also add them to the sprite cache key (`scene.ts:1091`), to `buildOfLook` (`scene.ts:62`) and to the Locker bitmap (`ui/cue.ts:9-16`). Without the cache-key change, cues will share sprites.

| param | values | render |
| --- | --- | --- |
| `shaft` | `maple` (default), `carbon`, `stained` | `carbon`: a #18181c shaft with a faint 45° weave and a 2 px accent band at the joint, so the cue is visible at match scale. `stained`: use `colors.shaft` as given, with grain, and allow dark shafts. |
| `points` | 0 (default), 4, 6 | Classic spliced points from the joint collar back into the forearm. Fill is `accent`, with a veneer line in `accent2`. Points change the silhouette of the butt, which is the strongest identity cue at 6 px. |
| `joint` | `steel` (default), `brass`, `ivory`, `black` | Collar fill instead of the `met` gradient. |
| `sleeve` | `plain` (default), `checker`, `stack` | Butt sleeve: a checker of `accent`/`butt`, or stacked leather rings. |
| `grip` (new values) | `wrapless`, `stacked` | `wrapless`: the butt material continues through the wrap. `stacked`: alternating leather rings. |
| `mat` (new values) | `burl`, `zebra`, `koa`, `carbon` | `burl`: swirled figure. `zebra`: bold dark stripes across the butt. `koa`: golden curl. `carbon`: matte weave. |
| `colors.tip` / `colors.ferrule` | hex | Already in `CueColors`. Stop `controller.ts:1066-1067` from overriding them. Chalk and ferrule items (3.7) win over the cue's own values. |

Legacy remaster (looks only, IDs and prices untouched): give every legacy cue an explicit `mat`/`grip` that matches its name (P3), and break the P2 collisions. For example:

| cue | mat | grip | extra |
| --- | --- | --- | --- |
| midnight | ebony | leather | |
| lantern-ash | ash | | |
| walnut-groove | walnut | | |
| marquee-ash | ash | woven | |
| frost-ash | ash | linen | |
| halo-silver | metal | | |
| glasswing | glass | | |
| signal-brass | metal | rope | |
| brass-angle | metal | | `points: 4` |
| northern-mark | glass | | `shaft: carbon` |
| arc-jade | lacquer | woven | |
| six-string | maple | stacked | |
| crown | walnut | | `points: 6` |
| harbor-teal | lacquer | rope | |

Then add a test: `pattern|mat|grip|shaft|points` is unique across all 112 + 37 cues.

### 3.5 New cues (37)

Prices continue the V8 curve (+50 per venue tier). Colours are `butt/wrap/shaft/accent/accent2`. Every row keeps `pattern|mat|grip` unique (`content.test.ts:66`).

| id | name | venue | price / earn | pattern | mat | grip | new params | colors |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cue-reading-lamp | Reading Lamp | library | 725 | grain | walnut | linen | joint brass | #4a2a1a/#1c2a1c/#f1dcae/#3f8a5a |
| cue-marginalia | Marginalia | library | 1025 | score | lacquer | leather | sleeve checker | #efe6cf/#3a1a1a/#f1dcae/#7a2a2a/#3f8a5a |
| cue-gilt-spine | Gilt Spine | library | 1425 | bands | koa | stacked | points 4 | #8a5a2a/#3a1410/#f1dcae/#e8c46a/#5a1a1a |
| cue-margots-index | Margot's Index | library | rival margot | sequence | ebony | velvet | joint ivory | #141018/#3a1414/#f1dcae/#e8c46a/#3f8a5a |
| cue-library-seal | Library Seal | library | cup reading-room-cup | crest | burl | leather | points 6 | #6a3a22/#1c120a/#f1dcae/#e8c46a/#2a4a32 |
| cue-stacks | The Stacks | library | tour paper-and-ice:0 | frames | maple | wrapless | | #c89a62/#c89a62/#f3e0b8/#2a4a32 |
| cue-blue-line | Blue Line | rink | 775 | stripe | ash | nylon | | #e8f0f4/#1c3a5a/#f3e2bd/#2a6ab8 |
| cue-zamboni | Zamboni | rink | 1100 | chevron | lacquer | woven | shaft stained `#dfe8ec` | #9ec8dc/#14283a/#dfe8ec/#ffffff/#e84a4a |
| cue-penalty-box | Penalty Box | rink | 1525 | slash | carbon | leather | shaft carbon | #1a1c22/#0a0c10/#18181c/#e84a4a/#7fc8e8 |
| cue-kais-line | Kai's Line | rink | rival kai | route | ebony | stacked | points 4 | #0e1c26/#08121a/#f1dcae/#7fc8e8/#ffffff |
| cue-faceoff | Faceoff | rink | cup faceoff-classic | diamond | metal | leather | joint black | #c8d4dc/#1c2430/#f1dcae/#e84a4a/#2a6ab8 |
| cue-overtime | Overtime | rink | tour paper-and-ice:1 | dots | glass | rope | | #7fc8e8/#0e1c26/#f1dcae/#ffffff/#e84a4a |
| cue-mainspring | Mainspring | clocktower | 825 | rings | teak | rope | joint brass | #8a5a2a/#2a1a0c/#f1dcae/#d89a3a |
| cue-roman-dial | Roman Dial | clocktower | 1175 | key | lacquer | linen | sleeve checker | #f0e4c8/#2a1a10/#f1dcae/#1e1610/#d89a3a |
| cue-iron-hands | Iron Hands | clocktower | 1625 | rivet | zebra | leather | points 6 | #3a3a3e/#141416/#f1dcae/#d89a3a/#8a8478 |
| cue-paxs-hour | Pax's Hour | clocktower | rival pax | deco | ebony | wrapless | joint brass | #1e1610/#1e1610/#f4e2bc/#ffd27a/#d89a3a |
| cue-twelve-bells | Twelve Bells | clocktower | cup twelve-bells | crown | metal | stacked | points 4 | #d8a84a/#2a1a0a/#f4e2bc/#1e1610/#fff0c0 |
| cue-pendulum | Pendulum | clocktower | tour midnight-mechanism:0 | wave | walnut | woven | | #4a2e1a/#1c120a/#f1dcae/#d89a3a/#ffd27a |
| cue-star-chart | Star Chart | observatory | 875 | dots | lacquer | nylon | | #141a3a/#080c1c/#f1dcae/#e8ecff/#9ab0ff |
| cue-copper-lens | Copper Lens | observatory | 1250 | rings | metal | linen | joint black | #c88a5a/#2a160a/#f1dcae/#0c1024/#ffd0a0 |
| cue-dark-sky | Dark Sky | observatory | 1725 | mosaic | carbon | leather | shaft carbon, points 6 | #0c1024/#05070f/#18181c/#9ab0ff/#c88a5a |
| cue-selenes-orbit | Selene's Orbit | observatory | rival selene | circuit | glass | velvet | joint ivory | #2a3070/#0c1024/#f1dcae/#e8ecff/#c88a5a |
| cue-transit-brass | Transit Brass | observatory | cup meridian-transit | diamond | burl | stacked | points 4 | #7a4a2a/#1c120a/#f4e4c0/#c88a5a/#e8ecff |
| cue-long-exposure | Long Exposure | observatory | tour midnight-mechanism:1 | stripe | ebony | rope | shaft stained `#2a2a30` | #0c1024/#05070f/#2a2a30/#9ab0ff |
| cue-whitewash | Whitewash | lighthouse | 925 | grain | birch | rope | | #f2efe6/#2a3a36/#f4e4c0/#e8d27a |
| cue-gale-warning | Gale Warning | lighthouse | 1325 | flags | lacquer | woven | sleeve checker | #e8e4dc/#16201e/#f1dcae/#c8303a/#e8d27a |
| cue-keepers-log | Keeper's Log | lighthouse | 1825 | growth | koa | leather | points 6, joint brass | #8a6030/#1c140a/#f1dcae/#e8d27a/#16201e |
| cue-guss-beam | Gus's Beam | lighthouse | rival gus | sequence | stone | stacked | | #dcdad2/#16201e/#f4e4c0/#e8d27a/#4a6656 |
| cue-beacon | Beacon | lighthouse | cup beacon-trophy | crown | glass | leather | points 4, joint ivory | #fff4c0/#16201e/#f4e4c0/#e8d27a/#ffffff |
| cue-storm-glass | Storm Glass | lighthouse | tour final-light:0 | vein | stone | wrapless | | #4a5a56/#4a5a56/#f1dcae/#e8d27a/#dcdad2 |
| cue-house-lights | House Lights | arena | 975 | marquee | maple | stacked | | #d8b070/#1c1418/#f3e0b8/#ffffff/#c8203a |
| cue-broadcast | Broadcast | arena | 1400 | circuit | lacquer | leather | shaft carbon | #c8203a/#140608/#18181c/#ffffff/#d8dce8 |
| cue-center-stage | Center Stage | arena | 1950 | deco | zebra | velvet | points 6, joint black | #2a2a2e/#0a0a10/#f4e2bc/#d8dce8/#c8203a |
| cue-ezras-final | Ezra's Final | arena | rival ezra | eight | carbon | stacked | shaft carbon, points 4 | #0a0a10/#0a0a10/#18181c/#d8dce8/#c8203a |
| cue-city-final | City Final | arena | cup city-final | crest | metal | wrapless | points 6, joint ivory | #d8dce8/#d8dce8/#f4e4c0/#c8203a/#0a0a10 |
| cue-encore-run | Encore Run | arena | tour final-light:1 | bubbles | ebony | woven | shaft stained `#3a1418` | #1a0a0e/#0a0406/#3a1418/#c8203a/#d8dce8 |
| cue-thirty | Thirty | neighborhood | level 30 | crown | burl | stacked | points 6, joint brass, shaft stained `#f6e8c8` | #5a2a14/#1c0a06/#f6e8c8/#ffd76a/#fff1b8 |

That is 37 cues: 36 venue cues and 1 level cue. Shop cue prices per venue: library 725/1025/1425, rink 775/1100/1525, clocktower 825/1175/1625, observatory 875/1250/1725, lighthouse 925/1325/1825, arena 975/1400/1950.

### 3.6 Ball sets (12), felts (12) and trims (7)

**New ball parameters** (in `BallSetSpec` and `specKey`, `balls.ts:31-49`; defaults keep today's look):

| param | values | notes |
| --- | --- | --- |
| `cueBall` | `measle` (default), `dot`, `ring` | `dot` is one red spot on each pole, `ring` is a thin equator ring in `colors.spot`. Both are still spin-readable. |
| `numerals` | `sans` (default, DM Sans 900), `condensed` (Barlow Condensed 800, already bundled) | Never decorative or serif fonts, for readability. |
| `colors.spot` | hex | Colour of the cue-ball marks. Default is `#d62834`. |

**New finishes.** Add these to `FINISHES` and the `Tex` union, and keep number discs untouched (`balls.ts:634`):

| finish | definition |
| --- | --- |
| `vellum` | `fin({spec:.4,pow:28,sheen:.34,sheenPow:5,env:.2,soft:1,wrap:.55,specTint:[1,.95,.86]})`. Warm matte, distinct from porcelain by its tint. |
| `tortoise` | tex: dark mottled amber flecks under gloss |
| `frost` | `fin({spec:.6,pow:50,env:.25,soft:.9,rim:[200,230,255],rimK:.9})`. Etched, with a cool rim. |
| `crystal` | tex `ice`: fine sparkling facets |
| `patina` | `fin({spec:.8,pow:80,sheen:.24,specTint:[1,.88,.66]})`. Warm brass-tinted speculars. |
| `speckle` | tex: terrazzo flecks |
| `nightglass` | `fin({spec:1.5,pow:320,depth:.8,sat:1.1,env:1.2,soft:.15,rim:COOL,rimK:.8})` |
| `nebula` | tex: soft cloud bands with star glints |
| `abalone` | tex: hue-shifting banded swirl, stronger than `pearl` |
| `seastone` | tex `granite`: low-amplitude grain |
| `broadcast` | `fin({spec:1.6,pow:340,env:1.5,soft:.08,fill:.28})`. Tournament high gloss. |
| `goldleaf` | tex: gold flakes on the white band and caps only |

Then add a test: every finish's parameter vector differs from every other by at least 15% on one of `spec`, `pow`, `env`, `soft`, `wrap` or `tex`. This also catches the existing `deco`/`porcelain` pair: retune `deco` to `specTint:[1,.92,.78]`, `edge`-led.

**Sets.** One shop set and one cup set per venue.

| venue | shop set (price) | cup set |
| --- | --- | --- |
| library | `balls-vellum-reading` Vellum Reading (1000): vellum, numerals condensed | `balls-tortoise-library` Tortoiseshell: tortoise |
| rink | `balls-frosted-puck` Frosted (1075): frost, cueBall dot | `balls-black-ice` Black Ice: crystal, spot `#7fc8e8` |
| clocktower | `balls-brass-patina` Brass Patina (1150): patina, edge `#b8862e` | `balls-mainspring-terrazzo` Mainspring Terrazzo: speckle |
| observatory | `balls-nightglass` Nightglass (1225): nightglass, cueBall ring, spot `#9ab0ff` | `balls-nebula` Nebula: nebula |
| lighthouse | `balls-seastone` Seastone (1300): seastone | `balls-abalone-keep` Abalone: abalone, edge `#e8d27a` |
| arena | `balls-broadcast-gloss` Broadcast Gloss (1400): broadcast, numerals condensed, pin `#d8dce8` | `balls-city-gold` City Gold: goldleaf, cueBall dot |

**Felts.** Pattern = weave. Add new weaves `baize`, `tweed` and `speed` to `table.ts:61-106`. Lightness must stay within 0.17–0.42, matching the current range. Run the Table Clarity check on every felt, especially ochre and rust against balls 1, 5, 9 and 13.

| venue | shop felt (price) | earned felt (beat all three) |
| --- | --- | --- |
| library | `felt-reading-green` Reading Green #2e5e3c / #1f4229, baize (700) | `felt-oxblood-study` Oxblood Study #5c2328 / #40171b, tweed |
| rink | `felt-glacier-grey` Glacier Grey #55666f / #3c4a52, speed (750) | `felt-northern-spruce` Northern Spruce #234a3e / #18342b, fine |
| clocktower | `felt-iron-slate` Iron Slate #3c4650 / #2a3138, tweed (800) | `felt-rust-tweed` Rust Tweed #6a3c26 / #4a2a1a, tweed |
| observatory | `felt-dome-midnight` Dome Midnight #1e2a4e / #141d38, speed (850) | `felt-nebula-plum` Nebula Plum #4a2a5e / #331d42, wool |
| lighthouse | `felt-storm-sage` Storm Sage #4a6656 / #33483c, baize (900) | `felt-signal-ochre` Signal Ochre #7a5a22 / #563f17, twill |
| arena | `felt-broadcast-blue` Broadcast Blue #1d4fa0 / #143a76, speed (950) | `felt-title-green` Title Green #1f6e3a / #164f29, fine |

**Trims.** There are 6 ledger trims plus the level-29 trim. Add optional trim params:
- `sight`: `diamond` (default), `dot`, `bar` or `star`
- `cap`: `round` (default), `square` or `none`

| trim | wood | wood2 | metal | dia | sight / cap |
| --- | --- | --- | --- | --- | --- |
| `trim-library-mahogany` | #5a2418 | #2e120c | #e8c46a | #f4ecd8 | dot |
| `trim-rink-boards` | #e8f0f4 | #a8b8c4 | #c8303a | #2a6ab8 | bar, square |
| `trim-clock-iron` | #2a2a2e | #141416 | #d89a3a | #ffd27a | diamond, square |
| `trim-observatory-copper` | #141a3a | #080c1c | #c88a5a | #e8ecff | star |
| `trim-lighthouse-white` | #e6e2d8 | #a8a298 | #e8d27a | #16201e | dot |
| `trim-arena-black` | #121216 | #050507 | #d8dce8 | #c8203a | bar |
| `trim-level-29` "Thirty Rails" | #3a1f14 | #1c0e08 | #ffd76a | #fff1b8 | star, earn level 29 |

### 3.7 Cosmetic slots: make the dead ones real

1. **Chalk** (already a slot; colours the tip crown in the match). Replace the hard-coded check at `controller.ts:1067` with the chalk item's `colors.tip`. Ship 8 chalks:
   - 4 shop: `chalk-classic-blue` at 0 (default owned), `chalk-tour-green` 150, `chalk-red-line` 150, `chalk-graphite` 200.
   - 4 earned: `chalk-level-21`, plus library, observatory and arena drill-clear chalks with `earn.kind 'drills'`.
2. **Ferrule** (`controller.ts:1066`). Ship 5:
   - `ferrule-ivory` at 0 (default owned)
   - `ferrule-black-horn` (level 27)
   - `ferrule-silver` 300
   - `ferrule-carbon` 400
   - `ferrule-brass`, which stays the existing `brass-ferrule`
3. **Add chalk and ferrule to `LOADOUT_SLOTS`** (`save.ts:52`). Old loadouts lack the keys; fall back to the equipped item.
4. **Frames:** 3 level frames (3.2), plus 3 Tour frames, one per new Tour gold patch, alongside the emblems.
5. **Not recommended:** an aim-line colour (a readability risk) or pocket effects (performance risk on phones).

### 3.8 Backfill for thin legacy venues (optional, cheap)

Give Rooftop, Harbor and Championship one shop ball set each, reusing V10 finishes with a distinct `edge`:
- Rooftop: `balls-string-lights`, gloss, edge #ffc45f, 400
- Harbor: `balls-harbor-enamel`, frost, edge #137d73, 500
- Championship: `balls-spotlight`, broadcast, edge #ffd76a, 700

Also add weaves to the 9 pre-V8 felts (`chapters.ts`, `data.ts:457-459`).

### 3.9 Art assets

All art is made with Higgsfield like the existing set and logged in `src/assets/art/ASSETS.md`.

**Venue cards:** 560×420 WebP, gpt_image_2_6 (high), using `venue_gilded` as a style reference. Every card shares the existing brief: a painterly illustration, a frontal symmetric view of an empty room with a pool table centred, warm practical lighting, no people, no text and no logos.

| file | brief |
| --- | --- |
| `venue_library.webp` | Library reading room at night: mahogany stacks to the ceiling, rolling ladder, green banker's lamps, oxblood leather chairs, table under a brass pendant. |
| `venue_rink.webp` | Glass-walled lounge above an ice rink: cold blue rink light below, red and blue lines visible through glass, white tile, steel stools, one warm pendant. |
| `venue_clocktower.webp` | Loft behind a giant backlit clock face (numerals as silhouettes): iron gears, timber beams, amber light. |
| `venue_observatory.webp` | Domed observatory: open slit of starry sky, copper telescope, star-chart walls, deep navy with copper accents. |
| `venue_lighthouse.webp` | Round whitewashed room inside a lighthouse: spiral stair, storm through porthole windows, a soft yellow beam crossing the ceiling, sage-grey palette. |
| `venue_arena.webp` | Televised final stage: black arena, tiered seats in shadow, broadcast lighting rig, single table in a white light cone, crimson and silver accents. |

**Rival portraits:** 18 at 224×224, nano_banana_2, with `rival_mia` as the style reference: `rival_wren`, `rival_theo`, `rival_margot`, `rival_bo`, `rival_freya`, `rival_kai`, `rival_otto`, `rival_lena`, `rival_pax`, `rival_ada`, `rival_idris`, `rival_selene`, `rival_finn`, `rival_maren`, `rival_gus`, `rival_rio`, `rival_sterling` and `rival_ezra`.

**Story expressions:** if margot, kai, pax, selene, gus and ezra appear in chapter 11, they also need `_intro` (360×480), `_good` and `_bad` variants, following `ASSETS.md:100-141`.

**Optional room props:** `prop_library` (lamp), `prop_rink` (scoreboard), `prop_clocktower` (clock hand), `prop_observatory` (orrery), `prop_lighthouse` (lens) and `prop_arena` (trophy). Each would be a background-removed piece of about 256 px.

### 3.10 Invariants and test plan

**Keep these.** IDs are unique (`content.test.ts:80-82`). Every venue's `art` and every rival's portrait exists (`:83-94`). The cup's last stage is the venue's signature rival, and its opponents come from its venue (`:95-100`). Clocks are one of 0, 45 or 60 (`:102`). Gates fall on `LEVELS` and never more than two share one (`:118-123`). Rival `ai` JSON is unique (`:136`). Each V10 row follows the V8 shape, with a unique `pattern|mat|grip` per row (`:50-67`).

**Update these pins.** The integration owner changes them to the V10 totals:

| quantity | new count |
| --- | --- |
| venues | 28 |
| rivals | 79 |
| cues | 149 (112 + 37), with rival 24, cup 18, tour 14 |
| drills | 60 |
| cups | 26 |
| levels | 30 |
| trims | 30 |
| ball sets | 32 (17 + 12 + 3 backfill) |
| Tours | 7 |

Also update `progression8.test.ts:69`, so that all venues are open at 12,200 XP.

**Add a `progression10.test.ts` covering:**
- Lantern Library opens at 5,575 and The Grand Arena at 12,200.
- Each level reward and the +200 coins arrive once.
- Chalk and ferrule items render their colours, with no `brass-` special case.
- New cue params are part of the sprite cache key.
- Effective cue looks are unique across the whole catalogue.

**Pace check after V10.** About 240 racks to level 30. About 33k coins by then, against a shop of about 89k (54,465 + 34,550 new). So the catalogue remains a long collection goal, without a dead XP zone.
