import { RIVALS, VENUES, LESSONS, ITEMS, GOALS, CUPS, TRACKS, DECOR_SETS, NIGHTS, NIGHT_TIERS, V8_ROOM, tour as getTour, night, rival, venue, item, goal, cup, ECONOMY, Item, Lesson, Night, lessonTarget } from '../game/data';

const lessonBall = (l: Lesson): number => (l.goal.kind === 'combo' ? l.goal.ball : lessonTarget(l));
/** a small pool ball (solid or stripe) so a drill's target reads as a ball, not a step number */
function ballChip(n: number, done = false): string {
  const c = BALL_COLORS[n] ?? '#ccc';
  const stripe = n >= 9;
  const bgc = stripe ? `linear-gradient(180deg,#f6f1e4 0 24%,${c} 24% 76%,#f6f1e4 76%)` : c;
  return `<span class="ballchip${done ? ' done' : ''}" style="--bc:${c};background:${bgc}" role="img" aria-label="Target ball ${n}${done ? ', cleared' : ''}"><b>${n}</b></span>`;
}
const TRACK_ICON: Record<string, string> = { banks: 'bank', 'clean-run': 'run', safety: 'shield', escape: 'escape', combo: 'combo', closeout: 'eight' };
import { goalView, isVenueOpen, nextVenue, currentTarget, suggestedGoal, levelInfo, venueLedger, trackValue, trackTier, TIER_NAMES, recommendation, openVenues } from '../game/economy';
import type { SaveData, ResultSummary } from '../game/save';
import { art, bg, toBlobUrl } from '../art';
import { icon } from './icons';
import { cueSvg } from './cue';
import { slot } from './plugins';
import { BALL_COLORS } from '../render/balls';
import { DAILY, chestReady, chestCoins, questText, questAct } from '../game/daily';
import { bakeTable } from '../render/table';
import './flow.css';
import { nextObjective } from '../game/story';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface CareerUi {
  venue: string;
  rival: string;
  allOpen: boolean;
}
export interface ClubUi {
  tab: string;
  sel: string | null;
  filter: string;
}

function wordmark(small = false): string {
  return `<div class="wordmark${small ? ' sm' : ''}" aria-label="Rackside"><span class="wm">RACKSIDE</span><span class="wings"><i></i><span class="emblem"><b>8</b></span><i></i></span></div>`;
}

function topBar(title: string, back = ''): string {
  return `<div class="top-bar">${back ? `<button class="icon-btn" data-act="${back === 'back' ? 'back' : `nav:${back}`}" aria-label="Back">${icon('back')}</button>` : '<span></span>'}<h1 class="screen-title">${esc(title)}</h1><button class="icon-btn" data-act="nav:settings" aria-label="Settings">${icon('gear')}</button></div>`;
}

function wallet(s: SaveData): string {
  const lv = levelInfo(s.xp);
  return `<div class="wallet"><span class="pill lv tnum" aria-label="Level ${lv.level}">Lv ${lv.level}</span><button class="pill tnum coin-btn" data-act="nav:shop" aria-label="${s.coins} coins. Open the Pro Shop"><i class="coin"></i>${s.coins.toLocaleString()}<span class="coin-plus" aria-hidden="true">${icon('bag')}</span></button><span class="pill tnum" aria-label="${s.xp} XP"><i class="xp">XP</i>${s.xp.toLocaleString()}</span></div>`;
}

function bar(value: number, need: number): string {
  const pct = need > 0 ? Math.max(0, Math.min(100, (value / need) * 100)) : 100;
  return `<div class="bar" role="progressbar" aria-valuenow="${value}" aria-valuemax="${need}"><i style="width:${pct}%"></i></div>`;
}

export function bottomNav(active: 'play' | 'career' | 'club' | 'shop'): string {
  const b = (id: string, label: string, ic: string) => `<button class="nav-btn${active === id ? ' on' : ''}" data-act="nav:${id === 'play' ? 'home' : id}" ${active === id ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></button>`;
  // Liquid Glass (src/ui/glass.ts): the bar material and the sliding lens sit under the tabs
  const i = ['play', 'career', 'club', 'shop'].indexOf(active);
  return `<nav class="bottom-nav" aria-label="Main" style="--i:${i}"><span class="lg-bar" aria-hidden="true"></span><span class="lg-lens" aria-hidden="true"></span>${b('play', 'Play', 'play')}${b('career', 'Career', 'trophy')}${b('club', 'Club', 'club')}${b('shop', 'Shop', 'bag')}</nav>`;
}

/** goal artwork: what the goal actually rewards */
export function goalArt(s: SaveData, id: string): string {
  const g = goal(id);
  if (!g) return '';
  if (g.kind === 'ledger') return `<span class="thumb" style="background:${bg(venue(g.venue).art)}"></span>`;
  if (g.kind === 'track' || g.kind === 'badge') {
    const t = TRACKS.find((x) => (g.kind === 'badge' ? x.id === 'banks' : `track-${x.id}` === id));
    const tier = t ? trackTier(t, trackValue(s, t)) : 0;
    return `<span class="thumb medal-thumb tier${tier}">${icon(TRACK_ICON[t?.id ?? 'banks'] ?? 'star')}</span>`;
  }
  const it = item(g.reward);
  if (it?.slot === 'cue') return `<span class="thumb cue-thumb">${cueSvg(it)}</span>`;
  if (id === 'wall-sign') return `<span class="thumb art-thumb"><img src="${art('wall_sign')}" alt=""></span>`;
  if (id === 'trophy-shelf') return `<span class="thumb icon-thumb shelf">${icon('shelf')}</span>`;
  if (id === 'rooftop-brass') return `<span class="thumb icon-thumb brass"><span class="cue-mini" style="background:linear-gradient(90deg,#3f78c8 0 6%,#d9b36a 6% 26%,#f0d9a8 26%)"></span></span>`;
  return `<span class="thumb icon-thumb">${icon('target')}</span>`;
}

export function goalThumb(id: string): string {
  const g = goal(id);
  if (g?.kind === 'ledger') return bg(venue(g.venue).art);
  if (g?.kind === 'track' || g?.kind === 'badge') return 'radial-gradient(circle at 50% 45%, #ffd9a0 0 22%, #b8732a 23% 30%, #2e214b 31%)';
  switch (id) {
    case 'wall-sign':
      return `url('${art('wall_sign')}') center/contain no-repeat, #2e214b`;
    case 'rooftop-brass':
      return bg('venue_rooftop');
    case 'club-colors':
      return 'linear-gradient(135deg,#2e214b 0 40%,#4f3b72 40% 52%,#49e4d2 52% 58%,#4f3b72 58% 70%,#171127 70%)';
    default:
      return bg('home_room');
  }
}

function roomProps(s: SaveData, cls: string): string {
  const sign = s.equipped.sign === 'wall-sign' ? `<img class="${cls}-sign" src="${art('wall_sign')}" alt="Your Wall Sign">` : '';
  const prop = s.equipped.prop ? `<img class="${cls}-prop" src="${art(item(s.equipped.prop)?.art ?? '')}" alt="${esc(item(s.equipped.prop)?.name ?? '')}">` : '';
  return sign + prop;
}

/** Career venue to show by default: the newest open venue. */
export function defaultVenue(s: SaveData): string {
  const open = openVenues(s.xp);
  return open[open.length - 1].id;
}

// ---------------------------------------------------------------- home (Play)
function greeting(s: SaveData): string {
  const h = new Date().getHours();
  const part = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const name = s.onboarding.name;
  const line = s.daily.streak > 1 ? `${s.daily.streak}-day streak · keep it lit` : s.stats.racks ? `${s.stats.wins} wins so far` : 'The table is yours';
  return `<div class="home-greet"><span class="hg-k">${part}</span>${name ? `<b>${esc(name)}</b>` : ''}<small>${esc(line)}</small></div>`;
}

export function homeScreen(s: SaveData, storageOk: boolean): string {
  const live = s.live;
  const lv = levelInfo(s.xp);
  const fresh = s.stats.racks === 0 && s.xp === 0 && !Object.values(s.lessons).some((l) => l.cleared);
  const rec = recommendation(s);
  const cupRun = s.cupRun && !live ? s.cupRun : null;
  // V9 Flow: one "Up next" card holds the screen's only primary button. It follows the Story objective
  // (nextObjective), the same source the story card and journal use, so Home never shows two different next steps.
  const obj = nextObjective(s);
  const [oa, ob = ''] = obj.act.split(':');
  const face = (url: string) => `<span class="un-face" style="background-image:url('${url}')" aria-hidden="true"></span>`;
  const faceIcon = (ic: string) => `<span class="un-face un-ico" aria-hidden="true">${icon(ic)}</span>`;
  let kicker = 'Up next';
  let pic = faceIcon('play');
  let act = obj.act;
  let label = 'Go';
  let detail = obj.detail;
  switch (oa) {
    case 'resume': {
      kicker = 'Rack in progress';
      label = 'Resume rack';
      if (live) {
        pic = face(art(rival(live.rivalId).portrait));
        const liveTour = live.mode === 'tour' && live.tour ? getTour(live.tour.tourId) : undefined;
        detail = `${live.mode === 'cup' ? cup(live.cupId ?? '')?.name ?? 'Cup' : liveTour ? `${liveTour.name} · stop ${live.tour!.stop + 1}` : venue(live.venueId).name} · saved where you left it`;
      }
      break;
    }
    case 'career-rival': {
      const r = rival(ob);
      pic = face(art(r.portrait));
      kicker = fresh ? 'Your first rack' : `Up next · ${venue(r.venue).name}`;
      // one tap starts the rack (Career shows the same rival preselected)
      act = isVenueOpen(s, r.venue) ? `play-rival:${r.id}` : obj.act;
      label = `Play ${r.name}`;
      if (fresh) detail = `${obj.detail}. Every finished rack pays coins and XP.`;
      break;
    }
    case 'cup':
      pic = faceIcon('trophy');
      kicker = 'Up next · Cup';
      label = cupRun && cupRun.cupId === ob ? 'Continue cup' : 'See the cup';
      break;
    case 'st-play':
      pic = face(art('coach_velvet'));
      kicker = 'Up next · Story';
      label = 'Watch the scene';
      break;
    case 'quick':
    case 'continue':
      label = 'Start rack';
      break;
    case 'lesson':
      pic = faceIcon('cap');
      label = 'Start drill';
      break;
    case 'tutorial-replay':
      pic = face(art('coach_velvet'));
      label = 'Start the lesson';
      break;
    case 'visit':
      pic = `<span class="un-face" style="background:${bg(venue(ob).art)};background-size:cover" aria-hidden="true"></span>`;
      label = `Visit ${venue(ob).name}`;
      break;
    case 'tr-open':
      pic = faceIcon('star');
      kicker = 'Up next · District Tour';
      label = 'Open the Tour';
      break;
    case 'nav':
      label = ob === 'career' ? 'Open Career' : ob === 'ranked' ? 'Open Ranked' : 'Go';
      break;
  }
  const extra: string[] = [];
  if (live) extra.push(`<button class="btn btn-ghost btn-sm" data-act="quick-new">${icon('play')}New quick rack</button>`);
  else if (fresh) extra.push(`<button class="btn btn-ghost btn-sm" data-act="lesson:straight-in">${icon('cap')}New to pool? 30-second lesson</button>`);
  else {
    if (oa !== 'nav' || ob !== 'career') extra.push(`<button class="btn btn-ghost btn-sm" data-act="nav:career">${icon('trophy')}Choose rival</button>`);
    if (oa !== 'quick') extra.push(`<button class="btn btn-ghost btn-sm" data-act="quick">${icon('play')}Quick rack</button>`);
  }
  const upNext = `<section class="card up-next" aria-label="Up next">${pic}<div class="un-text"><span class="kicker">${esc(kicker)}</span><b class="un-title">${esc(obj.label)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</div><button class="btn btn-primary" data-act="${esc(act)}">${esc(label)} ${icon('play')}</button>${extra.length ? `<div class="un-more">${extra.join('')}</div>` : ''}</section>`;
  // one objective (next venue) beside one achievable goal
  const nv = lv.nextVenue;
  const objective = nv
    ? `<button class="card objective" data-act="visit-next"><span class="thumb" style="background:${bg(nv.art)}"></span><span class="info"><span class="kicker">Level ${lv.level} · next venue</span><span class="label">${esc(nv.name)}</span><span class="muted small tnum">${s.xp.toLocaleString()} / ${nv.xp.toLocaleString()} XP · ${(nv.xp - s.xp).toLocaleString()} to go</span>${bar(s.xp - (VENUES[VENUES.indexOf(nv) - 1]?.xp ?? 0), nv.xp - (VENUES[VENUES.indexOf(nv) - 1]?.xp ?? 0))}</span></button>`
    : `<div class="card objective"><span class="thumb" style="background:${bg('venue_crown')}"></span><span class="info"><span class="kicker">Level ${lv.level} · every venue open</span><span class="label">Complete the rooms</span><span class="muted small">Pin a venue or technique goal in the Club.</span></span></div>`;
  const target = currentTarget(s);
  let goalLine = '';
  if (s.owned.includes('wall-sign') && s.equipped.sign !== 'wall-sign') goalLine = `<button class="goal-line hl" data-act="apply-sign"><span class="dot"></span><span><b>Wall Sign earned</b> · tap to hang it</span>${icon('brush')}</button>`;
  else if (target) goalLine = `<button class="goal-line" data-act="nav:club:goals"><span class="dot"></span><span><b>${esc(target.name)}</b> · <span class="tnum">${esc(target.label)}</span></span>${icon('right')}</button>`;
  else {
    const sug = suggestedGoal(s);
    if (sug) goalLine = `<button class="goal-line" data-act="pin:${sug}"><span class="dot off"></span><span>Pin a goal: <b>${esc(goal(sug)!.name)}</b></span>${icon('target')}</button>`;
  }
  const recLine = rec && !fresh && !(rec.act.startsWith('career-rival') && !live) ? `<button class="goal-line" data-act="${rec.act}"><span class="dot rec"></span><span><b>${esc(rec.title)}</b> · ${esc(rec.detail)}</span>${icon('right')}</button>` : '';
  // grouped modes: every row is icon + name + one plain line saying what it is
  const row = (act: string, ic: string, name: string, line: string, cls = '') => `<button class="mode-row${cls}" data-act="${act}"><span class="mr-ico" aria-hidden="true">${icon(ic)}</span><span class="mr-txt"><b>${name}</b><small>${line}</small></span>${icon('right')}</button>`;
  const goldNights = Object.values(s.nights).filter((r) => r.best >= 3).length;
  const playSlot = slot('home-play', s);
  // Ranked hides its entry until the first finished rack: say so instead of leaving the mode invisible
  const rankedLocked = !playSlot.includes('rk-home') && s.stats.racks === 0 && s.onboarding.tutorial !== 'pending' ? `<div class="mode-row locked" role="note"><span class="mr-ico" aria-hidden="true">${icon('lock')}</span><span class="mr-txt"><b>Ranked Rivals</b><small>Rated racks against the cast · opens after your first rack</small></span><span></span></div>` : '';
  const modes = `<section class="home-sec" aria-labelledby="hs-modes"><h2 class="section-h" id="hs-modes">More ways to play</h2><div class="mode-list">
      ${playSlot}${rankedLocked}
      ${row('nav:nights', 'star', 'Club Nights', s.nightRun ? `Resume ${esc(night(s.nightRun.nightId)!.name)} · encounter ${s.nightRun.index + 1} of 3` : `Three quick shot challenges · <span class="tnum">${goldNights}/${NIGHTS.length}</span> Gold`, ' mr-nights')}
      ${row('nav:versus', 'club', 'Local Versus', 'Two players take turns on this device', ' mr-versus')}
    </div></section>`;
  const cleared = LESSONS.filter((l) => s.lessons[l.id]?.cleared).length;
  const practise = `<section class="home-sec" aria-labelledby="hs-learn"><h2 class="section-h" id="hs-learn">Learn and practise</h2><div class="learn-row">
      <button class="learn-tile lt-academy" data-act="nav:academy">${icon('cap')}<b>Academy</b><small class="tnum">${cleared}/${LESSONS.length} drills</small></button>
      <button class="learn-tile lt-practice" data-act="practice">${icon('cue')}<b>Practice</b><small>Free table</small></button>
      <button class="learn-tile lt-break" data-act="nav:breaklab">${icon('target')}<b>Break Lab</b><small>The break</small></button>
    </div></section>`;
  const daily = dailyCard(s);
  return `<div class="screen home has-nav">
    <div class="home-band" style="background:${bg('home_room')};background-size:cover;background-position:center 30%">${roomProps(s, 'home')}${greeting(s)}<div class="home-band-top"><button class="icon-btn sound-btn${s.settings.muted ? ' off' : ''}" data-act="sound-toggle" aria-label="${s.settings.muted ? 'Sound is off: tap to turn it on' : 'Sound is on: tap to mute'}" aria-pressed="${!s.settings.muted}">${icon(s.settings.muted ? 'mute' : 'sound')}</button>${wordmark()}<button class="icon-btn" data-act="nav:settings" aria-label="Settings">${icon('gear')}</button></div></div>
    <div class="column">
      ${wallet(s)}
      ${upNext}
      ${slot('home-story', s)}
      ${fresh ? practise + modes : modes + practise}
      ${daily ? `<section class="home-sec" aria-labelledby="hs-today"><h2 class="section-h" id="hs-today">Today</h2>${daily}</section>` : ''}
      <section class="home-sec" aria-labelledby="hs-prog"><h2 class="section-h" id="hs-prog">Your progress</h2>${objective}${slot('home-goals', s) || goalLine + recLine}</section>
      ${storageOk ? '' : `<p class="muted small center">This browser view can't save progress. Full racks still play this session.</p>`}
    </div>
    ${bottomNav('play')}
    <div class="rotate-card" role="dialog" aria-label="Rotate your phone"><div><div class="phone"></div><div class="h3">Turn your phone upright</div><p class="muted">The menu is designed for portrait. Racks play either way.</p></div></div>
  </div>`;
}

// ---------------------------------------------------------------- daily table
export function dailyCard(s: SaveData): string {
  const d = s.daily;
  if (d.quests.length !== 3 || s.onboarding.tutorial === 'pending') return '';
  const claimed = d.quests.filter((q) => q.claimed).length;
  const rows = d.quests
    .map((q, i) => {
      const done = q.progress >= q.need;
      const btn = q.claimed
        ? `<span class="chip open sm">${icon('check')}+${DAILY.quest.coins}</span>`
        : done
          ? `<button class="btn btn-primary btn-sm claim" data-act="daily-claim:${i}">Claim ${DAILY.quest.coins}</button>`
          : `<button class="btn btn-ghost btn-sm" data-act="${questAct(q)}" aria-label="Go: ${esc(questText(q))}">Go</button>`;
      return `<li class="q-row${q.claimed ? ' claimed' : done ? ' ready' : ''}"><span class="q-body"><b>${esc(questText(q))}</b>${bar(q.progress, q.need)}<small class="tnum">${Math.min(q.progress, q.need)} / ${q.need}</small></span>${btn}</li>`;
    })
    .join('');
  const ready = chestReady(d);
  const chest = d.chest
    ? `<div class="chest opened">${icon('check')}<span>Chest opened · come back tomorrow for three new quests</span></div>`
    : `<button class="chest${ready ? ' ready' : ''}" data-act="${ready ? 'daily-chest' : 'noop'}" ${ready ? '' : 'aria-disabled="true"'}><span class="chest-ico" aria-hidden="true"></span><span><b>${ready ? 'Open the chest!' : 'Daily chest'}</b><small class="tnum">${chestCoins(d)} coins + ${DAILY.chest.xp} XP · ${claimed}/3 claimed</small></span></button>`;
  const streakNote = d.streak >= DAILY.streakCueDays || s.owned.includes(DAILY.streakCue) ? '' : ` · day ${DAILY.streakCueDays}: Hot Streak cue`;
  return `<section class="card daily" aria-label="Daily Table">
    <div class="daily-head"><span class="kicker">Daily Table</span>${d.streak ? `<span class="streak on" aria-label="${d.streak} day streak"><span class="sk-ico">${icon('flame')}</span><b class="tnum">${d.streak}</b><small>day streak${streakNote}</small></span>` : `<span class="streak zero"><span class="sk-ico">${icon('flame')}</span><small>Clear a quest to start a streak</small></span>`}</div>
    <ul class="q-list">${rows}</ul>
    ${chest}
  </section>`;
}

// ---------------------------------------------------------------- career
/** venue shown by the last Career render (read by Career slots, which only receive the save) */
export let careerVenueId = 'neighborhood';
export function careerScreen(s: SaveData, ui: CareerUi): string {
  const v = venue(ui.venue);
  careerVenueId = v.id;
  const room = V8_ROOM[v.id];
  const open = openVenues(s.xp);
  const led = venueLedger(s, v.id);
  const nv = nextVenue(s.xp);
  const chips = open.map((x) => `<button class="chip-btn${x.id === v.id ? ' on' : ''}" data-act="venue:${x.id}" aria-pressed="${x.id === v.id}">${esc(x.name)}</button>`).join('');
  const rivals = [...v.rivals]
    .sort((a, b) => Number((s.rivalWins[a] ?? 0) > 0) - Number((s.rivalWins[b] ?? 0) > 0))
    .map((id) => {
      const r = rival(id);
      const beaten = (s.rivalWins[id] ?? 0) > 0;
      const sel = ui.rival === id;
      const reward = r.reward ? item(r.reward)! : null;
      const traits = (r.traits ?? [r.tag]).slice(0, 2).map((t) => `<span class="trait">${esc(t)}</span>`).join('');
      // V8 Rival Files: the selected card carries a Rival File button (a sibling: buttons cannot nest)
      if (sel) return `<div class="rc-wrap">${rivalCard(true)}<button class="btn btn-secondary btn-sm rf-open" data-sweep-layered data-act="rf-open:${id}" aria-label="Rival File: ${esc(r.name)}">${icon('info')}Rival File</button></div>`;
      return rivalCard(false);
      function rivalCard(sel: boolean): string {
      return `<button class="rival-card${sel ? ' sel' : ''}" data-act="rival:${id}" aria-pressed="${sel}">
        <span class="avatar lg" style="background-image:url('${art(r.portrait)}')"></span>
        <span class="rc-body"><span class="rc-name">${esc(r.name)}${beaten ? `<span class="chip open sm">${icon('check')}Beaten</span>` : `<span class="chip gold sm">New</span>`}</span><span class="traits">${traits}</span>
        ${sel ? `<span class="muted small">${esc(r.style)}</span>${reward ? `<span class="reward-line">${s.owned.includes(reward.id) ? 'Earned' : 'First win'}: ${esc(reward.name)} cue</span>` : ''}` : ''}</span>
        <span class="chev">${icon('right')}</span>
      </button>`;
      }
    })
    .join('');
  const c = v.cup ? cup(v.cup) : null;
  const run = c && s.cupRun?.cupId === c.id ? s.cupRun : null;
  const cupCard = c
    ? `<button class="card cup-card" data-act="cup:${c.id}"><i class="trophy${s.trophies.includes(c.trophy) ? '' : ' dim'}"></i><span><b>${esc(c.name)}</b><span class="muted small">${esc(cupFormat(c.id))}${run ? ` · in progress ${run.wins}–${run.losses}` : s.cupsWon.includes(c.id) ? ' · title won' : ''}</span></span>${icon('right')}</button>`
    : '';
  const all = VENUES.map((x) => {
    const o = s.xp >= x.xp;
    return `<li><button class="all-row${o ? '' : ' locked'}" data-act="${o ? `venue:${x.id}` : 'noop'}" ${o ? '' : 'aria-disabled="true"'}><span class="mini-pic" style="background:${bg(x.art)}"></span><span><b>${esc(x.name)}</b><small class="tnum">${o ? `${venueLedger(s, x.id).done}/${venueLedger(s, x.id).total} complete` : `Opens at ${x.xp.toLocaleString()} XP`}</small></span>${o ? icon('right') : icon('lock')}</button></li>`;
  }).join('');
  const rv = rival(ui.rival);
  return `<div class="screen has-nav has-cta"><div class="column">
    ${topBar('Career')}
    ${wallet(s)}
    <p class="screen-hint">Beat the rivals in each venue for coins and XP. XP opens new venues; each venue's cup is its final test.</p>
    <div class="venue-hero${room ? ' v8-room' : ''}" style="background:${bg(v.art)}${room ? `;--room-bg:${room.bg};--room-ink:${room.ink};--room-accent:${room.accent};--room-glow:${room.glow}` : ''}"><div class="vh-text"><span class="kicker">Venue</span><span class="vh-name">${esc(v.name)}</span><span class="muted small">${esc(v.blurb)}</span></div><button class="ledger-pill${led.complete ? ' complete' : ''}" data-act="ledger:${v.id}" aria-label="Venue completion ${led.done} of ${led.total}">${led.complete ? icon('check') : `<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rt"/><circle cx="18" cy="18" r="15" class="rf" style="stroke-dasharray:${(94.2 * led.done) / Math.max(1, led.total)} 94.2"/></svg>`}<span class="tnum">${led.done} of ${led.total}</span></button></div>
    ${open.length > 1 ? `<div class="chip-row" role="group" aria-label="Open venues">${chips}</div>` : ''}
    <h2 class="section-h">Choose a rival <small class="tnum">${v.rivals.filter((id) => (s.rivalWins[id] ?? 0) > 0).length}/${v.rivals.length} beaten</small></h2>
    <div class="rival-list">${rivals}</div>
    ${cupCard}
    ${slot('career-venue', s)}
    ${nv ? `<div class="card next-venue"><span class="mini-pic" style="background:${bg(nv.art)}"></span><span><span class="kicker">Next venue</span><b>${esc(nv.name)}</b><span class="muted small tnum">${(nv.xp - s.xp).toLocaleString()} XP to go · ${esc(nv.opens.split(',')[0])}</span>${bar(s.xp, nv.xp)}</span></div>` : ''}
    <details class="all-venues" ${ui.allOpen ? 'open' : ''}><summary>All venues</summary><ul>${all}</ul></details>
    <div class="spacer"></div>
    <div class="sticky-cta"><button class="btn btn-primary" data-act="career-play">Play ${esc(rv.name)} ${icon('play')}</button></div>
  </div>${bottomNav('career')}</div>`;
}

export function cupFormat(id: string): string {
  const c = cup(id)!;
  const parts = c.stages.map((st) => (st.wins === 1 ? `1 rack vs ${rival(st.rival).name}` : `best of ${st.wins * 2 - 1} vs ${rival(st.rival).name}`));
  return parts.join(', then ');
}

// ---------------------------------------------------------------- academy
const CATS: [Lesson['cat'], string][] = [
  ['cue', 'Cue skills'],
  ['position', 'Position'],
  ['defense', 'Defense'],
  ['patterns', 'Patterns'],
];
export function academyScreen(s: SaveData): string {
  const next = LESSONS.find((l) => isVenueOpen(s, l.venue) && !s.lessons[l.id]?.cleared);
  const cleared = LESSONS.filter((l) => s.lessons[l.id]?.cleared).length;
  const groups = CATS.map(([cat, name]) => {
    const ls = LESSONS.filter((l) => l.cat === cat);
    return `<h2 class="section-h">${name} <small class="tnum">${ls.filter((l) => s.lessons[l.id]?.cleared).length}/${ls.length}</small></h2><div class="drill-list">${ls
      .map((l) => {
        const open = isVenueOpen(s, l.venue);
        const rec = s.lessons[l.id];
        const state = rec?.cleared ? `<span class="chip open sm">${icon('check')}Cleared</span>` : next?.id === l.id ? `<span class="chip gold sm">Up next</span>` : open ? `<span class="reward-pill tnum"><i class="coin sm"></i>${ECONOMY.academyFirst.coins}</span>` : `<span class="chip locked sm">${icon('lock')}${esc(venue(l.venue).name)}</span>`;
        const isNext = next?.id === l.id;
        return `<button class="drill${open ? '' : ' locked'}${isNext ? ' next' : ''}" data-act="${open ? `lesson:${l.id}` : 'noop'}" ${open ? '' : 'aria-disabled="true"'}>
          ${ballChip(lessonBall(l), !!rec?.cleared)}
          <span class="d-body"><b>${esc(l.name)}</b><small>${esc(l.text)}</small><small class="meta">${open ? esc(venue(l.venue).name) : `<span class="unlock">Opens with ${esc(venue(l.venue).name)} at <span class="tnum">${venue(l.venue).xp.toLocaleString()}</span> XP</span>`}${l.precision === 'precise' ? ' · precise aim' : ''}${rec ? ` · best: ${rec.cleared ? 'cleared' : 'not yet'} · ${rec.tries} ${rec.tries === 1 ? 'try' : 'tries'}` : ''}</small></span>${state}
        </button>`;
      })
      .join('')}</div>`;
  }).join('');
  return `<div class="screen has-nav"><div class="column">
    ${topBar('Academy', 'home')}
    <div class="card acad-head"><div><b class="tnum">${cleared} of ${LESSONS.length} drills cleared</b><small>One skill per drill. First clears pay ${ECONOMY.academyFirst.coins} coins and ${ECONOMY.academyFirst.xp} XP; retries are free.</small>${bar(cleared, LESSONS.length)}</div><div class="acad-actions">${next ? `<button class="btn btn-primary btn-sm" data-act="lesson:${next.id}" aria-label="${cleared ? 'Next drill' : 'Start'}: ${esc(next.name)}">${icon('play')}${cleared ? 'Next drill' : 'Start drills'}</button>` : ''}<button class="btn btn-secondary btn-sm" data-act="practice">${icon('cue')}Free practice</button><button class="btn btn-ghost btn-sm" data-act="nav:breaklab">${icon('target')}Break Lab</button></div></div>
    ${groups}
  </div>${bottomNav('play')}</div>`;
}

// ---------------------------------------------------------------- club
export type St = { label: string; cls: string; action: string; actionLabel: string; note: string };
export function itemState(s: SaveData, it: Item): St {
  const owned = s.owned.includes(it.id);
  const equipped = s.equipped[it.slot] === it.id;
  const vOpen = isVenueOpen(s, it.venue);
  const verb = it.slot === 'sign' ? 'Apply sign' : it.slot === 'shelf' ? 'Place shelf' : it.slot === 'prop' ? 'Display' : 'Equip';
  if (equipped) {
    const canRemove = it.slot !== 'cue' && it.slot !== 'felt' && it.slot !== 'trim' && it.slot !== 'balls';
    return { label: it.slot === 'sign' ? 'Applied' : 'Equipped', cls: 'eq', action: canRemove ? `unequip:${it.slot}` : 'noop', actionLabel: canRemove ? 'Remove' : 'Equipped', note: '' };
  }
  if (owned) return { label: 'Owned', cls: 'own', action: `equip:${it.id}`, actionLabel: verb, note: '' };
  if (it.earn) {
    const k = it.earn.kind;
    const labels: Record<string, string> = { rival: 'Rival reward', track: 'Technique reward', ledger: 'Venue reward', cup: 'Cup title reward', night: 'Club Night reward', rivals: 'Venue rivals reward', drills: 'Drill reward', streak: 'Daily streak reward', rank: 'Ranked reward', milestone: 'Ranked Milestone', tour: 'District Tour reward' };
    // unknown kinds (new features) still render: generic label, and the item's own requirement text
    const label = labels[k] ?? 'Reward';
    const action = k === 'rival' ? `career-rival:${it.earn.id}` : k === 'ledger' ? `ledger:${it.earn.id}` : k === 'cup' ? `cup:${it.earn.id}` : k === 'night' ? `night-sheet:${it.earn.id}` : k === 'rivals' ? `visit:${it.earn.id}` : k === 'drills' ? 'nav:academy' : k === 'streak' ? 'nav:home' : k === 'rank' || k === 'milestone' ? 'nav:ranked' : k === 'tour' ? `tr-open:${it.earn.id.split(':')[0]}` : 'tab:trophies';
    return { label, cls: 'earn', action, actionLabel: k === 'track' ? 'View goal' : 'Show me', note: it.earn.text + '.' };
  }
  if (!vOpen) return { label: `Opens at ${venue(it.venue).name}`, cls: 'locked', action: 'noop', actionLabel: 'Locked', note: `${venue(it.venue).name} opens at ${venue(it.venue).xp.toLocaleString()} XP.` };
  if (it.price > 0) {
    const short = it.price - s.coins;
    return { label: `${it.price}`, cls: 'price', action: short > 0 ? 'noop' : `buy:${it.id}`, actionLabel: short > 0 ? `${short} more coins` : `Buy & equip · ${it.price}`, note: short > 0 ? `You have ${s.coins} coins.` : '' };
  }
  return { label: 'Earn it', cls: 'earn', action: 'noop', actionLabel: 'Not yet earned', note: it.desc };
}

const TRIM_PREVIEW = new Map<string, string>();
/** the same baked material the table uses, so preview and play match */
function trimPreview(it: Item): string {
  let u = TRIM_PREVIEW.get(it.id);
  if (!u) {
    try {
      const c = it.colors!;
      const cv = bakeTable(0.5, { felt: '#137d73', feltDark: '#0d5c55', brass: false, trim: it.id === 'trim-classic' ? null : { wood: c.wood, wood2: c.wood2, metal: c.metal, dia: c.dia } });
      // a blob: URL keeps the multi-hundred-KB PNG out of every Club render's HTML string
      u = toBlobUrl(cv.toDataURL('image/png'));
    } catch {
      u = '';
    }
    TRIM_PREVIEW.set(it.id, u);
  }
  // a close-up of one corner: rail material, pocket cap and sights are what trim changes
  return u ? `<span class="trim-sw full" style="background-image:url('${u}')" role="img" aria-label="${esc(it.name)} table trim"></span>` : `<span class="felt-sw" style="background:#137d73;border-color:${it.colors?.wood}"></span>`;
}

/** player-card emblem/frame preview: a small card in the item's colours (no image assets needed) */
function cardSwatch(it: Item): string {
  const c = it.colors ?? {};
  const a = c.a ?? '#c9bde6';
  const b = c.b ?? '#2e214b';
  const hi = c.c ?? '#fff2d8';
  return it.slot === 'emblem'
    ? `<span class="card-sw emblem" style="--a:${a};--b:${b};--c:${hi}" role="img" aria-label="${esc(it.name)} emblem"><i></i></span>`
    : `<span class="card-sw frame" style="--a:${a};--b:${b};--c:${hi}" role="img" aria-label="${esc(it.name)} card frame"><i></i></span>`;
}

export function swatch(it: Item): string {
  if (it.slot === 'cue') return cueSvg(it);
  if (it.slot === 'trim') return trimPreview(it);
  if (it.slot === 'emblem' || it.slot === 'frame') return cardSwatch(it);
  if (it.slot === 'felt' && it.colors) return `<span class="felt-sw" style="background:${it.colors.felt}"><i style="background:#f5c400"></i><i style="background:linear-gradient(180deg,#f7f3e8 30%,#1f4fc8 30% 70%,#f7f3e8 70%)"></i><i style="background:#151319"></i></span>`;
  if (it.slot === 'balls') return `<span class="felt-sw ball-sw" style="background:#1f5f58" role="img" aria-label="${esc(it.name)} ball set: 1, 10 and 8"><canvas class="ball-sw-cv" data-set="${esc(it.id)}" aria-hidden="true"></canvas></span>`;
  if (it.slot === 'sign') return `<img src="${art('wall_sign')}" alt="" class="sw-img">`;
  if (it.slot === 'prop' && it.art) return `<img src="${art(it.art)}" alt="" class="sw-img">`;
  if (it.slot === 'shelf') return `<span class="shelf-sw"><i class="trophy"></i><i class="trophy silver"></i></span>`;
  if (it.slot === 'ferrule') return `<span class="cue-mini" style="background:linear-gradient(90deg,#3f78c8 0 6%,#d9b36a 6% 22%,#f0d9a8 22%)"></span>`;
  if (it.slot === 'chalk') return `<span class="chalk-sw"></span>`;
  if (it.slot === 'rail') return `<span class="felt-sw" style="background:#137d73;border-color:#d9b36a"></span>`;
  return '';
}

function tile(s: SaveData, it: Item, ui: ClubUi): string {
  const st = itemState(s, it);
  return `<button class="item${ui.sel === it.id ? ' sel' : ''} ${st.cls}" data-act="sel:${it.id}" aria-pressed="${ui.sel === it.id}" aria-label="${esc(it.name)}, ${esc(st.label)}">
    <span class="swatch">${swatch(it)}</span><span class="nm">${esc(it.name)}</span>
    <span class="st">${st.cls === 'price' ? `<i class="coin sm"></i>${st.label}` : st.cls === 'locked' ? `${icon('lock')}${esc(st.label)}` : esc(st.label)}</span>
    ${st.cls === 'eq' ? `<span class="tick">${icon('check')}</span>` : ''}
  </button>`;
}

function hero(s: SaveData, it: Item): string {
  const st = itemState(s, it);
  const felt = it.slot === 'felt' && s.equipped.felt !== 'felt-teal' ? `<button class="linkish" data-act="equip:felt-teal">Use Classic Teal (clearest balls)</button>` : '';
  return `<div class="card item-hero ${st.cls}"><div class="hero-art">${swatch(it)}</div><div class="hero-text"><span class="kicker">${esc(it.slot === 'cue' ? (it.earn ? 'Signature finish' : 'Cue finish') : it.slot === 'trim' ? 'Table trim' : it.slot)} · ${esc(venue(it.venue).name)}</span><b>${esc(it.name)}</b><span class="muted small">${esc(st.note || it.desc)}</span></div><button class="btn ${st.action === 'noop' ? 'btn-ghost' : st.cls === 'price' ? 'btn-primary' : 'btn-secondary'} hero-btn" data-act="${st.action}" ${st.action === 'noop' ? 'aria-disabled="true"' : ''}>${esc(st.actionLabel)}</button>${felt}</div>`;
}

export function clubScreen(s: SaveData, ui: ClubUi): string {
  const tabs = ['cues', 'decor', 'goals', 'trophies'];
  const TAB_NAMES: Record<string, string> = { cues: 'Cue Locker', decor: 'Decor', goals: 'Goals', trophies: 'Trophies' };
  const TAB_HINTS: Record<string, string> = {
    cues: 'Tap a cue to see it, then buy or equip it. Earned cues say exactly where they come from.',
    decor: 'Table trim, cloth, ball sets and your lounge. Equipped pieces show in your next rack.',
    goals: 'Pin one goal and Home tracks it for you. Progress is kept when you switch.',
    trophies: 'Technique medals, cup trophies and your records.',
  };
  const tabBar = `<div class="tabs" role="tablist" aria-label="Club sections">${tabs.map((t) => `<button class="tab${ui.tab === t ? ' on' : ''}" role="tab" aria-selected="${ui.tab === t}" data-act="tab:${t}">${TAB_NAMES[t] ?? esc(t)}</button>`).join('')}</div><p class="screen-hint">${TAB_HINTS[ui.tab] ?? ''}</p>`;
  let body = '';
  if (ui.tab === 'cues') {
    const cues = ITEMS.filter((i) => i.slot === 'cue' || i.slot === 'ferrule');
    const finishes = cues.filter((c) => c.slot === 'cue');
    const owned = finishes.filter((c) => s.owned.includes(c.id)).length;
    const filters: [string, string][] = [['all', 'All'], ['owned', 'Owned'], ['shop', 'Shop'], ['earned', 'Earned']];
    const pass = (c: Item) => ui.filter === 'all' || (ui.filter === 'owned' && s.owned.includes(c.id)) || (ui.filter === 'shop' && c.price > 0 && !s.owned.includes(c.id)) || (ui.filter === 'earned' && !!c.earn);
    const sel = item(ui.sel ?? '') && item(ui.sel!)!.slot === 'cue' ? item(ui.sel!)! : item(s.equipped.cue ?? 'cue-house')!;
    const shelves: [string, Item[]][] = VENUES.map((v) => [v.name, cues.filter((c) => c.venue === v.id && !(c.earn?.kind === 'track')) ] as [string, Item[]]);
    shelves.push(['Technique finishes', cues.filter((c) => c.earn?.kind === 'track')]);
    body = `${hero(s, sel)}
      <div class="chip-row">${filters.map(([f, l]) => `<button class="chip-btn${ui.filter === f ? ' on' : ''}" data-act="filter:${f}">${l}</button>`).join('')}<span class="muted small tnum count" aria-label="${owned} of ${finishes.length} cue finishes collected">${owned}/${finishes.length}</span></div>
      ${shelves
        .map(([name, list]) => {
          const shown = list.filter(pass);
          if (!shown.length) return '';
          return `<h2 class="section-h">${esc(name)}</h2><div class="grid-items">${shown.map((c) => tile(s, c, ui)).join('')}</div>`;
        })
        .join('')}`;
  } else if (ui.tab === 'decor') {
    const list = ITEMS.filter((i) => !['cue', 'ferrule'].includes(i.slot));
    const sel = ui.sel && item(ui.sel) && list.includes(item(ui.sel)!) ? item(ui.sel)! : null;
    const sets = DECOR_SETS.map((d) => {
      const L = venueLedger(s, d.venue);
      return `<button class="set-row-btn" data-act="ledger:${d.venue}"><span><b>${esc(d.name)}</b><small>${esc(item(d.felt)!.name)} felt · ${esc(item(d.prop)!.name)}</small></span><span class="tnum muted small">${L.done}/${L.total}</span></button>`;
    }).join('');
    body = `${sel ? hero(s, sel) : `<div class="club-room" style="background:${bg('home_room')};background-size:cover;background-position:center 30%">${roomProps(s, 'room')}${s.equipped.shelf ? `<div class="shelf">${s.trophies.map(() => '<i class="trophy"></i>').join('')}</div>` : ''}</div>`}
      ${['trim', 'felt', 'balls', 'emblem', 'frame', 'prop', 'sign', 'shelf', 'chalk', 'rail']
        .map((slot) => {
          const items = list.filter((i) => i.slot === slot);
          return items.length ? `<h2 class="section-h">${{ trim: 'Table trim', felt: 'Felts', balls: 'Ball sets', emblem: 'Player card · emblems', frame: 'Player card · frames', prop: 'Room pieces', sign: 'Sign', shelf: 'Shelf', chalk: 'Chalk', rail: 'Rail trim' }[slot]}</h2><div class="grid-items">${items.map((i) => tile(s, i, ui)).join('')}</div>` : '';
        })
        .join('')}
      <h2 class="section-h">Venue decor sets</h2><div class="card list-card">${sets}</div>`;
  } else if (ui.tab === 'goals') {
    body =
      GOALS.map((g) => {
        const v = goalView(s, g.id)!;
        if (!v.available && g.kind === 'ledger') return '';
        const pinned = s.pin === g.id;
        const rw = item(g.reward);
        const owned = !!rw && s.owned.includes(rw.id);
        const equipped = !!rw && s.equipped[rw.slot] === rw.id;
        let act: string;
        if (g.kind === 'coins' && rw && !owned && v.available && s.coins >= rw.price && rw.price > 0) act = `<button class="btn btn-primary sm" data-act="buy-equip:${rw.id}">Buy · ${rw.price}</button>`;
        else if (rw && owned && !equipped && rw.slot === 'sign') act = `<button class="btn btn-primary sm" data-act="apply-sign">Hang it</button>`;
        else if (rw && owned && !equipped && (g.kind === 'coins' || g.kind === 'racks' || g.kind === 'track')) act = `<button class="btn btn-secondary sm" data-act="equip:${rw.id}">${rw.slot === 'cue' ? 'Equip' : rw.slot === 'shelf' ? 'Place' : 'Use'}</button>`;
        else if (v.done) act = `<span class="chip open sm">${icon('check')}Done</span>`;
        else if (!v.available) act = `<span class="chip locked sm">${icon('lock')}${esc(venue(g.venue).name)}</span>`;
        else act = pinned ? `<button class="btn btn-ghost sm" data-act="pin:none" aria-pressed="true">${icon('target')}Pinned</button>` : `<button class="btn btn-secondary sm" data-act="pin:${g.id}">Pin</button>`;
        const ready = g.kind === 'coins' && !owned && v.value >= v.need;
        return `<div class="card goal-row${pinned ? ' hl' : ''}${v.done ? ' done' : ''}${ready ? ' ready' : ''}">${goalArt(s, g.id)}<span class="g-body"><b>${esc(g.name)}</b><small class="tnum">${ready ? 'Ready to buy' : esc(v.label)}</small>${bar(v.value, v.need)}<small>${esc(g.desc)}</small></span>${act}</div>`;
      }).join('') + `<p class="muted small center">Pin one goal at a time. Progress is kept when you switch.</p>`;
  } else {
    const cupsHtml = CUPS.map((c) => {
      const won = s.trophies.includes(c.trophy);
      return `<div class="card trophy-row"><i class="trophy${won ? '' : ' dim'}"></i><span><b>${esc(c.trophyName)}</b><small>${esc(c.name)} · ${esc(venue(c.venue).name)}${won ? ' · won' : ''}</small></span>${won ? `<span class="chip open sm">${icon('check')}</span>` : ''}</div>`;
    }).join('');
    const tracks = TRACKS.map((t) => {
      const v = trackValue(s, t);
      const tier = trackTier(t, v);
      const need = tier >= 3 ? t.tiers[2] : t.tiers[tier];
      return `<div class="card track-row"><span class="medal-ico tier${tier}" role="img" aria-label="${tier ? TIER_NAMES[tier] : 'No'} medal">${icon(TRACK_ICON[t.id] ?? 'star')}</span><span class="g-body"><b>${esc(t.name)}</b><small class="tnum">${tier ? TIER_NAMES[tier] : 'Not started'} · ${v}${tier < 3 ? ` / ${need} for ${TIER_NAMES[tier + 1]}` : ''}</small>${bar(Math.min(v, need), need)}<small>${esc(t.desc)} Gold: ${esc(item(t.cue)!.name)} cue.</small></span></div>`;
    }).join('');
    const beaten = Object.keys(s.rivalWins).filter((k) => s.rivalWins[k] > 0).length;
    body = `<h2 class="section-h">Technique tracks</h2>${tracks}<h2 class="section-h">Cup trophies</h2>${cupsHtml}
      <h2 class="section-h">Records</h2><div class="card records tnum"><span><b>${s.records.bestRun}</b><small>Best run</small></span><span><b>${s.records.fastestWin || '–'}</b><small>Fastest win (shots)</small></span><span><b>${beaten}/${RIVALS.length}</b><small>Rivals beaten</small></span><span><b>${s.stats.wins}–${s.stats.losses}</b><small>Racks won–lost</small></span></div>`;
  }
  return `<div class="screen has-nav"><div class="column">
    ${topBar('My Club')}
    ${wallet(s)}
    ${slot('club-shop', s)}${slot('club-top', s)}
    ${tabBar}
    ${body}
  </div>${bottomNav('club')}</div>`;
}

// ---------------------------------------------------------------- settings
function seg(name: string, value: string, opts: [string, string][]): string {
  return `<div class="seg" role="radiogroup" aria-label="${name}">${opts.map(([v, l]) => `<button role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-act="set:${name}:${v}">${l}</button>`).join('')}</div>`;
}

function slider(key: string, label: string, v: number): string {
  const pct = Math.round(v * 100);
  return `<div class="set-row slider-row"><label for="vol-${key}">${label}</label><input id="vol-${key}" type="range" min="0" max="1" step="0.05" value="${v}" data-set="${key}" aria-valuetext="${pct} percent"><output class="tnum" for="vol-${key}">${pct}%</output></div>`;
}

/** where progress is kept: the player's saved game on the artifact, this device, or nowhere */
function progressNote(local: boolean, cloud?: string): string {
  if (cloud === 'synced') return 'Saved to your game: it follows you to any device';
  if (cloud === 'saving') return 'Saving to your game…';
  if (cloud === 'connecting') return local ? 'Saved on this device · connecting…' : 'Connecting…';
  if (cloud === 'error') return local ? 'Saved on this device · will retry the online save' : 'Online save will retry · progress lasts this session for now';
  return local ? 'Saved on this device' : 'Storage blocked here: progress lasts this session';
}

export function settingsScreen(s: SaveData, info: { storageOk: boolean; cloud?: string; commit: string; target: string; exportText: string | null; msg: string; audio: string }): string {
  const st = s.settings;
  return `<div class="screen"><div class="column">
    ${topBar('Settings', 'back')}
    <h2 class="section-h">Controls</h2>
    <div class="card">
      <div class="set-row"><label>Shot control</label>${seg('input', st.input, [['pull', 'Pull strip'], ['shoot', 'Power + Shoot']])}</div>
      <p class="muted small preview">${st.input === 'pull' ? 'Pull the power strip down and let go to shoot. Slide sideways or back to the top to cancel. Aim by dragging anywhere on the table (slow drags are finer) or tap a ball to aim straight at it.' : 'Set power on the strip, then press Shoot. Nothing fires until you press it.'}</p>
      <div class="set-row"><label>Controls side</label>${seg('hand', st.hand, [['left', 'Left'], ['right', 'Right']])}</div>
      <div class="set-row"><label>Aim guide</label>${seg('guide', st.guide, [['full', 'Full'], ['short', 'Short'], ['pro', 'Pro']])}</div>
      <div class="set-row"><label>Rival pace</label>${seg('rivalPace', st.rivalPace, [['quick', 'Quick'], ['normal', 'Normal']])}</div>
      <div class="set-row"><label>Haptics</label>${seg('haptics', String(st.haptics), [['false', 'Off'], ['true', 'On']])}</div>
    </div>
    <h2 class="section-h">Display</h2>
    <div class="card">
      <div class="set-row"><label>Motion</label>${seg('motion', st.motion, [['system', 'System'], ['reduced', 'Reduced'], ['full', 'Full']])}</div>
      <div class="set-row"><label>Quality</label>${seg('quality', st.quality, [['auto', 'Auto'], ['high', 'High'], ['low', 'Battery']])}</div>
      <div class="set-row"><label>Table Clarity</label>${seg('clarity', String(!!st.clarity), [['false', 'Off'], ['true', 'On']])}</div>
      <p class="muted small preview">Bolder ball outlines, ringed stripes and darker numbers, plus a higher-contrast aim guide. Works with every ball set and cloth.</p>
      <div class="set-row"><label>Performance stats</label>${seg('showStats', String(st.showStats), [['false', 'Off'], ['true', 'On']])}</div>
    </div>
    <h2 class="section-h">Audio</h2>
    <div class="card audio-card${st.muted ? ' is-muted' : ''}">
      <div class="set-row"><label>Sound</label>${seg('muted', String(st.muted), [['false', 'On'], ['true', 'Muted']])}</div>
      ${slider('music', 'Music', st.music)}
      ${slider('sfx', 'Effects', st.sfx)}
      ${slider('ambience', 'Ambience', st.ambience)}
      <p class="muted small preview audio-state">${info.audio}</p>
      <div class="set-row"><label>Coach voice</label>${seg('voice', String(st.voice), [['true', 'On'], ['false', 'Off']])}</div>
      <button class="btn btn-secondary" data-act="now-playing">${icon('note')}Now Playing · music and credits</button>
    </div>
    <h2 class="section-h">Save</h2>
    <div class="card">
      <div class="set-row"><label>Progress</label><span class="muted small">${progressNote(info.storageOk, info.cloud)}</span></div>
      <div class="set-row"><button class="btn btn-ghost sm" data-act="export">Export save</button><button class="btn btn-ghost sm" data-act="import">Import save</button></div>
      ${info.exportText !== null ? `<textarea id="savebox" aria-label="Save code">${esc(info.exportText)}</textarea><p class="muted small">Copy this code to move progress between the hosted game and the mobile file, or paste a code and press Import.</p>` : ''}
      ${info.msg ? `<p class="muted small warn">${esc(info.msg)}</p>` : ''}
      <div class="set-row"><button class="btn btn-ghost sm" data-act="tutorial-replay">Replay tutorial with Velvet</button></div>
      <div class="set-row"><button class="btn btn-ghost sm" data-act="rules">Rules</button><button class="btn btn-ghost sm danger" data-act="reset">Reset progress</button></div>
    </div>
    <p class="foot-note">Rackside ${esc(info.target)} build · ${esc(info.commit)}</p>
  </div></div>`;
}

// ---------------------------------------------------------------- results
/** level progress for Results: fills from where this result started to where it ended */
function levelStrip(r: ResultSummary): string {
  if (!r.xp) return '';
  const lv = levelInfo(r.xpAfter);
  if (lv.next === null) return `<div class="lv-strip"><span class="lv-badge sm tnum">${lv.level}</span><span class="lv-text"><b>Max level</b><small class="tnum">${r.xpAfter.toLocaleString()} XP</small></span></div>`;
  const span = Math.max(1, lv.next - lv.start);
  const up = (r.levelAfter ?? lv.level) > (r.levelBefore ?? lv.level);
  const from = up ? 0 : Math.max(0, Math.min(100, ((r.xpBefore - lv.start) / span) * 100));
  const to = Math.max(0, Math.min(100, ((r.xpAfter - lv.start) / span) * 100));
  return `<div class="lv-strip${up ? ' up' : ''}"><span class="lv-badge sm tnum">${lv.level}</span><span class="lv-text"><b class="tnum">${up ? `Level up! Now level ${lv.level}` : `${(lv.next - r.xpAfter).toLocaleString()} XP to level ${lv.level + 1}`}</b><small>${up ? `${(lv.next - r.xpAfter).toLocaleString()} XP to level ${lv.level + 1}` : 'Level progress'}</small><span class="bar"><i data-from="${from.toFixed(1)}" data-fill="${to.toFixed(1)}" style="width:${to.toFixed(1)}%"></i></span></span></div>`;
}

export function resultsScreen(s: SaveData, r: ResultSummary, canReview = false): string {
  const rv = r.rivalId ? rival(r.rivalId) : null;
  const heroArt = r.kind !== 'rack' ? 'home_room' : venue(rv?.venue ?? 'neighborhood').art;
  const won = r.outcome === 'win' || r.outcome === 'cleared';
  const gains = `<div class="gains"><div class="gain card"><i class="coin lg"></i><span><span class="big tnum" data-count="${r.coins}" data-prefix="+">+${r.coins}</span><span class="lbl">Coins</span></span></div><div class="gain card"><i class="xp lg">XP</i><span><span class="big tnum" data-count="${r.xp}" data-prefix="+">+${r.xp}</span><span class="lbl">XP</span></span></div></div>${levelStrip(r)}`;
  // one feature card: newest reward first, then venue, level, next unlock
  const earnedItems = r.earned.map((e) => item(e)).filter(Boolean) as Item[];
  let feature = '';
  let featureAct = '';
  if (earnedItems.length) {
    const it = earnedItems.find((i) => i.slot === 'cue') ?? earnedItems[0];
    feature = `<div class="card feature hl"><div class="hero-art">${swatch(it)}</div><div class="hero-text"><span class="kicker">${r.decor ? 'Venue complete · decor set earned' : 'New reward'}</span><b>${esc(it.name)}</b><span class="muted small">${esc(it.desc)}${earnedItems.length > 1 ? ` · +${earnedItems.length - 1} more` : ''}</span></div></div>`;
    featureAct = it.id === 'wall-sign' ? `<button class="btn btn-secondary" data-act="apply-sign">${icon('brush')}Apply sign</button>` : `<button class="btn btn-secondary" data-act="equip-earned:${it.id}">${it.slot === 'cue' ? 'Equip' : 'Use'} ${esc(it.name)}</button>`;
  } else if (r.venueOpened) {
    const opened = (r.venuesOpened?.length ? r.venuesOpened : [r.venueOpened]).map((id) => venue(id));
    const v = opened[0];
    const more = opened.slice(1);
    feature = `<div class="card feature hl"><span class="thumb" style="background:${bg(v.art)}"></span><div class="hero-text"><span class="kicker">${more.length ? `${opened.length} new venues open` : 'New venue open'}</span><b>${opened.map((x) => esc(x.name)).join(' and ')}</b><span class="muted small">${esc(v.opens)}${more.map((x) => ` ${esc(x.opens)}`).join('')}</span></div></div>`;
    featureAct = opened.map((x, i) => `<button class="btn ${i ? 'btn-ghost' : 'btn-secondary'}" data-act="visit:${x.id}">Visit ${esc(x.name)}</button>`).join('');
  } else if (r.cup && r.cup.won) {
    const c = cup(r.cup.id)!;
    feature = `<div class="card feature hl"><i class="trophy big"></i><div class="hero-text"><span class="kicker">Cup title</span><b>${esc(c.trophyName)}</b><span class="muted small">${r.cupBonus ? `+${r.cupBonus} title coins` : 'Title won again'}</span></div></div>`;
  } else if (r.levelAfter && r.levelBefore && r.levelAfter > r.levelBefore) {
    const nv = nextVenue(r.xpAfter);
    feature = `<div class="card feature hl"><span class="lv-badge tnum">${r.levelAfter}</span><div class="hero-text"><span class="kicker">Level up</span><b>Level ${r.levelAfter}</b><span class="muted small">${nv ? `${esc(nv.name)} at ${nv.xp.toLocaleString()} XP` : 'Every venue is open'}</span></div></div>`;
  } else {
    const nv = nextVenue(r.xpAfter);
    if (nv && r.kind === 'rack') feature = `<div class="card feature"><span class="thumb" style="background:${bg(nv.art)}"></span><div class="hero-text"><span class="kicker">Next venue</span><b>${esc(nv.name)}</b><span class="muted small tnum">${r.xpAfter.toLocaleString()} / ${nv.xp.toLocaleString()} XP</span>${bar(r.xpAfter, nv.xp)}</div></div>`;
  }
  if (r.night) {
    const nn = night(r.night.id)!;
    const tot = r.night.stars.reduce((a, b) => a + b, 0);
    if (!feature) feature = `<div class="card feature${tot ? ' hl' : ''}"><div class="hero-text"><span class="kicker">${esc(nn.name)} · ${TIER[tot]}</span>${starRow(tot)}<span class="muted small">${r.night.stars.map((x, i) => `Encounter ${i + 1}: ${x ? 'star' : 'no star'}`).join(' · ')}</span></div></div>`;
  }
  // details disclosure
  const details: string[] = [];
  if (r.night) {
    const paid = r.night.paidAfter;
    details.push(`Tiers paid: ${paid ? TIER.slice(1, paid + 1).join(', ') : 'none yet'}${r.night.paidAfter > r.night.paidBefore ? ' (new this run)' : ''}`);
  }
  if (r.cup) {
    const c = cup(r.cup.id)!;
    details.push(`${esc(c.name)}: ${r.cup.over ? (r.cup.won ? 'title won' : 'attempt over, rack awards kept') : r.cup.advanced ? 'through to the final' : `${r.cup.wins}–${r.cup.losses}`}`);
  }
  if (r.goalId && r.kind === 'rack') {
    const gv = goalView(s, r.goalId);
    if (gv) details.push(`${esc(gv.name)}: ${esc(gv.label)}`);
  }
  for (const t of r.tracks ?? []) {
    const tr = TRACKS.find((x) => x.id === t.id)!;
    details.push(`${esc(tr.name)}: ${t.before} → ${t.after}${t.tier ? ` · ${t.tier} reached` : ''}`);
  }
  for (const rec of r.records ?? []) details.push(`New personal best · ${esc(rec)}`);
  if (r.rivalFirstWin && rv) details.push(`First win over ${esc(rv.name)}`);
  if (r.badge) details.push('New badge earned');
  if (r.daily?.length) details.push(`Daily quest${r.daily.length > 1 ? 's' : ''} complete · claim ${r.daily.length > 1 ? 'them' : 'it'} on Home`);
  if (r.levelAfter && r.levelBefore && r.levelAfter > r.levelBefore && !feature.includes('Level up')) details.push(`Level ${r.levelAfter} reached`);
  // primary and paths
  let primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next rack</button>`;
  if (r.cup && !r.cup.over) primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next cup rack</button>`;
  if (r.kind === 'night') primary = `<button class="btn btn-primary" data-act="again">${icon('retry')}Play again</button>`;
  if (r.kind === 'lesson') primary = r.outcome === 'cleared' ? `<button class="btn btn-primary" data-act="next-lesson">${icon('play')}Next drill</button>` : `<button class="btn btn-primary" data-act="again">${icon('retry')}Retry</button>`;
  if (!featureAct && !s.pin && suggestedGoal(s) && r.kind === 'rack') featureAct = `<button class="btn btn-secondary" data-act="pin:${suggestedGoal(s)}" aria-label="Pin goal: ${esc(goal(suggestedGoal(s)!)!.name)}. Home tracks it">${icon('target')}Set goal: ${esc(goal(suggestedGoal(s)!)!.name)}</button>`;
  if (!featureAct && s.coins >= 200 && !s.owned.includes('cue-club-colors')) featureAct = `<button class="btn btn-secondary" data-act="buy-equip:cue-club-colors">Buy Club Colors cue · 200</button>`;
  // headline: calm and specific (the table already shouted RACK WON)
  const head = r.kind === 'rack' ? (r.outcome === 'win' ? 'Victory' : r.outcome === 'conceded' ? 'Rack conceded' : 'Good game') : r.title;
  const progress = details.length
    ? `<section class="card progress-card"><h2 class="pc-h">This ${r.kind === 'lesson' ? 'drill' : r.kind === 'night' ? 'Night' : 'rack'}</h2><ul>${details.slice(0, 4).map((d) => `<li>${d}</li>`).join('')}</ul>${details.length > 4 ? `<details><summary>${details.length - 4} more</summary><ul>${details.slice(4).map((d) => `<li>${d}</li>`).join('')}</ul></details>` : ''}<p class="muted small tip">${esc(r.tip)}</p></section>`
    : `<p class="muted small center tip">${esc(r.tip)}</p>`;
  const back = r.kind === 'night' ? `<button class="btn btn-ghost btn-sm" data-act="nav:nights">${icon('star')}Nights</button>` : r.kind === 'lesson' ? `<button class="btn btn-ghost btn-sm" data-act="nav:academy">${icon('cap')}Academy</button>` : `<button class="btn btn-ghost btn-sm" data-act="nav:career">${icon('trophy')}Career</button>`;
  const review = canReview && r.kind !== 'night' && r.outcome !== 'conceded' ? `<button class="btn btn-ghost btn-sm" data-act="review">${icon('replay')}Replay</button>` : '';
  return `<div class="screen results has-foot"><div class="column">
    <div class="hero" style="background:${bg(heroArt)};background-size:cover;background-position:center 40%"><div class="res-head${won ? ' won' : ''}"><span class="kicker">${esc(r.kind === 'rack' ? (r.mode === 'cup' ? 'Cup rack' : rv ? `vs ${rv.name}` : 'Rack') : r.kind === 'lesson' ? 'Academy' : 'Club Night')}</span><h1>${esc(head)}</h1><p>${esc(r.detail)}</p></div></div>
    ${gains}
    ${slot('results-top', s, r)}
    ${feature}
    ${featureAct}
    ${r.daily?.length ? `<button class="btn btn-secondary daily-done" data-act="nav:home">${icon('star')}Daily quest done · claim on Home</button>` : ''}
    ${slot('results-detail', s, r)}
    ${progress}
  </div>
  <footer class="res-foot">${slot('results-primary', s, r) || primary}<div class="res-links">${slot('results-links', s, r)}${review}${back}<button class="btn btn-ghost btn-sm" data-act="nav:home">${icon('home2')}Home</button></div></footer>
  </div>`;
}

// ---------------------------------------------------------------- sheets
export function rulesSheet(): string {
  return `<div class="sheet-wrap" data-sheet="rules"><div class="card sheet rules" role="dialog" aria-modal="true" aria-label="Rules">
    <h2>Rackside 8-ball</h2>
    <ol>
      <li><b>Break.</b> Pot a ball or drive four balls to a cushion. The 8 on a clean break wins on the spot (golden break). If the cue ball also drops, the 8 is respotted and your opponent gets ball in hand behind the line.</li>
      <li><b>Open table.</b> After the break any ball except the 8 may be hit first. The first ball legally potted decides solids or stripes.</li>
      <li><b>Your group.</b> Hit one of your balls first. Keep shooting while you legally pot your own balls.</li>
      <li><b>Fouls.</b> Scratching the cue ball, hitting nothing, hitting the wrong ball first, or no ball reaching a cushion after contact. Your opponent gets ball in hand anywhere. Potted balls stay down.</li>
      <li><b>Safety.</b> Tap Safety before a shot to end your turn on purpose. House rule: an open table stays open after a called safety.</li>
      <li><b>The 8.</b> Clear your group, then pot the 8 in the called pocket. The game suggests a pocket; tap another pocket to change it. An early 8, the wrong pocket or a foul on the 8 loses the rack.</li>
      <li><b>Banks.</b> A bank counts when the ball touches a real rail (not a pocket jaw) before it drops. Tap Call bank and pick a pocket to count it for Called Banks.</li>
      <li><b>Awards.</b> Win: ${ECONOMY.win.coins} coins, ${ECONOMY.win.xp} XP. Completed loss: ${ECONOMY.loss.coins} coins, ${ECONOMY.loss.xp} XP. An early 8 pays after you finish two turns or four legal shots. Conceded racks pay nothing. First cup title: ${ECONOMY.cupFirstBonus} coins and the trophy.</li>
    </ol>
    <button class="btn btn-primary" data-act="close-sheet">Got it</button>
  </div></div>`;
}

export function cupSheet(s: SaveData, cupId: string): string {
  const c = cup(cupId)!;
  const run = s.cupRun?.cupId === cupId ? s.cupRun : null;
  const other = s.cupRun && s.cupRun.cupId !== cupId ? cup(s.cupRun.cupId) : null;
  const opp = rival(c.stages[run ? run.stage : 0].rival);
  return `<div class="sheet-wrap" data-sheet="cup"><div class="card sheet" role="dialog" aria-modal="true" aria-label="${esc(c.name)}">
    <h2>${esc(c.name)}</h2>
    <div class="versus"><div class="side"><span class="avatar" style="background-image:url('${art('avatar_player')}')"></span><span class="name">You</span></div><span class="vs-badge">VS</span><div class="side r"><span class="avatar" style="background-image:url('${art(opp.portrait)}')"></span><span class="name">${esc(opp.name)}</span></div></div>
    <ul class="terms"><li><b>Format</b> ${esc(cupFormat(c.id))}</li><li><b>Guide</b> ${c.guideMax === 'full' ? 'Any' : c.guideMax === 'short' ? 'Short at most' : 'Pro only (aim line)'}</li><li><b>Clock</b> ${c.clock ? `${c.clock} s per shot` : 'None'}</li><li><b>Entry</b> Free. Each finished rack pays the normal award.</li><li><b>Title</b> ${esc(c.trophyName)} trophy + ${ECONOMY.cupFirstBonus} coins the first time${s.cupsWon.includes(c.id) ? ' (already won)' : ''}</li></ul>
    ${other ? `<p class="muted small warn">Starting this cup ends your ${esc(other.name)} run. Racks already played keep their awards.</p>` : ''}
    <button class="btn btn-primary" data-act="cup-start:${c.id}">${run ? `Resume · ${run.stage && c.stages.length > 1 ? 'final ' : ''}${run.wins}–${run.losses}` : 'Enter cup'}</button>
    <button class="btn btn-ghost" data-act="close-sheet">Not now</button>
  </div></div>`;
}

export function ledgerSheet(s: SaveData, venueId: string): string {
  const L = venueLedger(s, venueId);
  const d = DECOR_SETS.find((x) => x.venue === venueId);
  return `<div class="sheet-wrap" data-sheet="ledger"><div class="card sheet" role="dialog" aria-modal="true" aria-label="${esc(L.venue.name)} completion">
    <h2>${esc(L.venue.name)}</h2>
    <p class="muted center tnum">${L.done} / ${L.total} complete${d ? ` · reward: ${esc(d.name)}` : ''}</p>
    ${bar(L.done, L.total)}
    <ul class="ledger">${L.items.map((i) => `<li class="${i.done ? 'done' : ''}"><span>${i.done ? icon('check') : '<i class="dot off"></i>'}</span><span>${esc(i.label)}</span>${i.done ? '' : `<button class="btn btn-ghost sm" data-act="${i.act.startsWith('rival:') ? 'career-rival:' + i.act.slice(6) : i.act}">Go</button>`}</li>`).join('')}</ul>
    <p class="muted small center">Completion never blocks your career. It is there when you want a reason to revisit a room.</p>
    <button class="btn btn-ghost" data-act="close-sheet">Close</button>
  </div></div>`;
}

export function confirmSheet(text: string, yes: string, act: string, extra = ''): string {
  return `<div class="sheet-wrap" data-sheet="confirm"><div class="card sheet" role="dialog" aria-modal="true"><p class="center">${esc(text)}</p>${extra}<button class="btn btn-primary" data-act="${act}">${esc(yes)}</button><button class="btn btn-ghost" data-act="close-sheet">Cancel</button></div></div>`;
}

// ---------------------------------------------------------------- club nights
const starRow = (n: number, of = 3) => `<span class="stars" aria-label="${n} of ${of} stars">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;
const TIER = ['No stars', 'Bronze', 'Silver', 'Gold'];

function nightPrize(s: SaveData, n: Night): string {
  const left = n.gold.filter((id) => !s.owned.includes(id)).map((id) => item(id)?.name ?? id);
  return left.length ? `Gold prize: ${left.map(esc).join(' + ')}` : n.gold.length ? 'Gold prize earned' : 'Coins and XP';
}

export function nightsScreen(s: SaveData): string {
  const run = s.nightRun;
  const openN = NIGHTS.filter((n) => s.xp >= n.xp);
  const next = run ? night(run.nightId)! : openN.find((n) => (s.nights[n.id]?.best ?? 0) < 3) ?? openN[0];
  // only an in-progress run gets its own card; otherwise the next Night is highlighted in the list
  const cont = run && next
    ? `<button class="card continue-drill night-continue" data-act="night:${next.id}"><span class="kicker">Resume · encounter ${run.index + 1} of 3</span><b>${esc(next.name)}</b><small>${esc(next.theme)}</small><span class="night-meta">${starRow(run.stars.reduce((a, b) => a + b, 0), run.index)}</span></button>`
    : '';
  const list = NIGHTS.map((n) => {
    const open = s.xp >= n.xp;
    const rec = s.nights[n.id];
    const best = rec?.best ?? 0;
    const isNext = !run && next?.id === n.id;
    const status = !open ? `<span class="chip locked sm">${icon('lock')}${n.xp.toLocaleString()} XP</span>` : isNext && !rec ? `<span class="chip gold sm">Up next</span>` : starRow(best);
    return `<button class="drill night-row${open ? '' : ' locked'}${isNext ? ' next' : ''}" data-act="${open ? `night-sheet:${n.id}` : 'noop'}" ${open ? '' : 'aria-disabled="true"'}>
      <span class="badge${best >= 3 ? ' done' : ''}"><b>${NIGHTS.indexOf(n) + 1}</b></span>
      <span class="d-body"><b>${esc(n.name)}</b><small>${esc(n.theme)}</small><small class="meta">${esc(nightPrize(s, n))} · ${n.guideMax === 'full' ? 'Full guide' : n.guideMax === 'short' ? 'Short guide' : 'Pro guide'}${rec ? ` · ${rec.plays} ${rec.plays === 1 ? 'run' : 'runs'}` : ''}</small></span>${status}
    </button>`;
  }).join('');
  return `<div class="screen has-nav"><div class="column">
    ${topBar('Club Nights', 'home')}
    <p class="screen-hint">Each Night is three short shot challenges. Clear one for a star: <b>1 star</b> Bronze, <b>2</b> Silver, <b>3</b> Gold. Each tier pays once (<span class="tnum">${NIGHT_TIERS.map((t) => t.coins).join(' · ')}</span> coins). Tap a Night to see its shots.</p>
    ${cont}
    <div class="drill-list">${list}</div>
  </div>${bottomNav('play')}</div>`;
}

export function nightSheet(s: SaveData, id: string): string {
  const n = night(id)!;
  const run = s.nightRun?.nightId === id ? s.nightRun : null;
  const rec = s.nights[id];
  const rows = n.encounters
    .map((e, i) => {
      const done = run && i < run.index ? (run.stars[i] ? '★ cleared' : 'no star') : '';
      const text = e.text.replace(/\s*(One|Two|Three|Four) shots?\.\s*$/i, '');
      return `<li><div><b>${i + 1}.</b> ${esc(text)}<div class="enc-meta"><span class="shots-chip tnum">${e.shots} shot${e.shots > 1 ? 's' : ''}</span>${done ? `<span class="muted small">${done}</span>` : ''}</div></div><button class="btn btn-ghost btn-sm" data-act="night-preview:${e.id}" aria-label="Free preview of encounter ${i + 1}">Preview</button></li>`;
    })
    .join('');
  const tiers = NIGHT_TIERS.map((t, i) => `<span class="tier t${i + 1}${(rec?.paid ?? 0) > i ? ' paid' : ''}"><b>${TIER[i + 1]}${(rec?.paid ?? 0) > i ? ' ✓' : ''}</b><small class="tnum"><i class="coin sm"></i>${t.coins} · ${t.xp} XP</small><em>${'★'.repeat(i + 1)}</em></span>`).join('');
  return `<div class="sheet-wrap" data-sheet="night"><div class="card sheet" role="dialog" aria-modal="true" aria-label="${esc(n.name)}">
    <h2>${esc(n.name)}</h2>
    <p class="muted center small" style="margin:0">${esc(n.theme)} ${n.guideMax === 'pro' ? 'Pro guide: aim line only.' : n.guideMax === 'short' ? 'Short guide at most.' : ''}</p>
    <ol class="enc-list">${rows}</ol>
    <div class="tiers">${tiers}</div>
    <p class="muted small center" style="margin:0">${esc(nightPrize(s, n))}${rec ? ` · best ${TIER[rec.best]}` : ''}. Previews are free practice with no rewards.</p>
    <button class="btn btn-primary" data-act="night-go:${id}">${run ? `Resume · encounter ${run.index + 1}` : 'Start Night'} ${icon('play')}</button>
    ${run ? `<button class="btn btn-secondary" data-act="night-restart:${id}">Restart from encounter 1</button>` : ''}
    <button class="btn btn-ghost" data-act="close-sheet">Close</button>
  </div></div>`;
}

/** settled summary after one encounter, before the next one starts */
export function encounterSheet(s: SaveData, info: { nightId: string; index: number; success: boolean; message: string; preview: boolean; review: boolean }): string {
  const n = night(info.nightId)!;
  const last = info.index >= 2;
  const run = s.nightRun;
  const stars = run ? run.stars : [];
  const next = info.preview ? `<button class="btn btn-primary" data-act="night-preview:${n.encounters[info.index].id}">Try again</button><button class="btn btn-secondary" data-act="night-sheet:${n.id}">Back to ${esc(n.name)}</button>` : `<button class="btn btn-primary" data-act="night-next">${last ? 'See results' : `Encounter ${info.index + 2}`} ${icon('play')}</button>`;
  return `<div class="sheet-wrap hud" data-sheet="encounter"><div class="card sheet" role="dialog" aria-modal="true" aria-label="Encounter result">
    <div class="kicker center">${esc(n.name)} · encounter ${info.index + 1} of 3${info.preview ? ' · preview' : ''}</div>
    <h2>${info.success ? 'Star earned' : 'No star'}</h2>
    <p style="text-align:center;margin:0">${esc(info.message)}</p>
    ${info.preview ? '<p class="muted small center" style="margin:0">Free preview: no rewards.</p>' : `<div class="center">${starRow(stars.reduce((a, b) => a + b, 0), 3)}</div>`}
    ${next}
    ${info.review ? `<button class="btn btn-ghost" data-act="review">${icon('play')}Review last shot</button>` : ''}
    <button class="btn btn-ghost" data-act="night-leave">${info.preview ? 'Leave preview' : 'Leave · resume later'}</button>
  </div></div>`;
}

// ---------------------------------------------------------------- now playing
const MOOD: Record<string, string> = {
  'after-the-break': 'Warm keys and brushed drums · the main theme',
  'chalk-lines': 'Unhurried piano for the first tables',
  'side-a-at-sunset': 'A brighter groove with muted guitar',
  'last-table-lit': 'Late, sparse and a little tense',
  'find-the-angle': 'Gentle and focused, for practice',
  'on-the-hill': 'Steady momentum for cup nights',
};

export function nowPlayingSheet(s: SaveData, a: { tracks: { id: string; title: string; context: string; bpm: number; loopSeconds: number }[]; now: string | null; previewing: string | null; state: string; credits: Record<string, string> }): string {
  const rows = a.tracks
    .map((t) => {
      const on = a.previewing === t.id;
      const playing = a.now === t.id;
      const mood = MOOD[t.id] ?? '';
      return `<li class="np-row${playing ? ' playing' : ''}${on ? ' on' : ''}"><button class="np-play" data-act="${on ? 'preview-stop' : `preview:${t.id}`}" aria-pressed="${on}" aria-label="${on ? 'Pause' : 'Play'} ${esc(t.title)}">${icon(on ? 'pauseSm' : 'play')}</button><div class="np-text"><b>${esc(t.title)}</b><small>${esc(mood)}</small>${playing && !on ? '<span class="np-eq" aria-label="Now playing"><i></i><i></i><i></i></span>' : ''}</div><details class="np-det"><summary aria-label="Details for ${esc(t.title)}">${icon('info')}</summary><small>${esc(t.context)} · ${t.bpm} BPM · ${Math.round(t.loopSeconds)} s loop</small></details></li>`;
    })
    .join('');
  const credits = Object.entries(a.credits)
    .map(([k, v]) => `<li><b>${esc(k)}:</b> ${esc(v)}</li>`)
    .join('');
  return `<div class="sheet-wrap" data-sheet="now-playing"><div class="card sheet" role="dialog" aria-modal="true" aria-label="Now Playing">
    <h2>Now Playing</h2>
    <p class="muted small center" style="margin:0">${esc(a.state)}</p>
    <ul class="np-list">${rows || '<li class="muted">No music files in this build.</li>'}</ul>
    ${credits ? `<details class="card details"><summary>Credits</summary><ul>${credits}</ul></details>` : ''}
    <button class="btn btn-primary" data-act="now-playing-close">Done</button>
  </div></div>`;
}

export function chestSheet(coins: number, xp: number, streak: number): string {
  return `<div class="sheet-wrap" data-sheet="chest"><div class="card sheet chest-sheet" role="dialog" aria-modal="true" aria-label="Daily chest">
    <div class="chest-burst" aria-hidden="true"><span class="chest-ico big"></span>${Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36}deg;--d:${(i % 3) * 0.08}s"></i>`).join('')}</div>
    <h2>Chest opened!</h2>
    <div class="gains"><div class="gain card"><i class="coin lg"></i><span><span class="big tnum">+${coins}</span><span class="lbl">Coins</span></span></div><div class="gain card"><i class="xp lg">XP</i><span><span class="big tnum">+${xp}</span><span class="lbl">XP</span></span></div></div>
    <p class="muted center small" style="margin:0">${streak > 1 ? `${streak}-day streak bonus included.` : 'Come back tomorrow to start a streak: every day adds to the chest.'}</p>
    <button class="btn btn-primary" data-act="close-sheet">Nice!</button>
  </div></div>`;
}
