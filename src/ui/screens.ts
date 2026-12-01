import { VENUES, LESSONS, ITEMS, GOALS, CUPS, TRACKS, DECOR_SETS, rival, venue, item, goal, cup, ECONOMY, Item, Lesson, lessonTarget } from '../game/data';

const lessonBall = (l: Lesson): number => (l.goal.kind === 'combo' ? l.goal.ball : lessonTarget(l));
import { goalView, isVenueOpen, nextVenue, currentTarget, suggestedGoal, levelInfo, venueLedger, trackValue, trackTier, TIER_NAMES, recommendation, openVenues } from '../game/economy';
import type { SaveData, ResultSummary } from '../game/save';
import { art, bg } from '../art';
import { icon } from './icons';
import { cueSvg } from './cue';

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
  return `<div class="top-bar">${back ? `<button class="icon-btn" data-act="nav:${back}" aria-label="Back">${icon('back')}</button>` : '<span></span>'}<h1 class="screen-title">${esc(title)}</h1><button class="icon-btn" data-act="nav:settings" aria-label="Settings">${icon('gear')}</button></div>`;
}

function wallet(s: SaveData): string {
  const lv = levelInfo(s.xp);
  return `<div class="wallet"><span class="pill lv tnum" aria-label="Level ${lv.level}">Lv ${lv.level}</span><span class="pill tnum" aria-label="${s.coins} coins"><i class="coin"></i>${s.coins.toLocaleString()}</span><span class="pill tnum" aria-label="${s.xp} XP"><i class="xp">XP</i>${s.xp.toLocaleString()}</span></div>`;
}

function bar(value: number, need: number): string {
  const pct = need > 0 ? Math.max(0, Math.min(100, (value / need) * 100)) : 100;
  return `<div class="bar" role="progressbar" aria-valuenow="${value}" aria-valuemax="${need}"><i style="width:${pct}%"></i></div>`;
}

export function bottomNav(active: 'play' | 'career' | 'club'): string {
  const b = (id: string, label: string, ic: string) => `<button class="nav-btn${active === id ? ' on' : ''}" data-act="nav:${id === 'play' ? 'home' : id}" ${active === id ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></button>`;
  return `<nav class="bottom-nav" aria-label="Main">${b('play', 'Play', 'play')}${b('career', 'Career', 'trophy')}${b('club', 'Club', 'club')}</nav>`;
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
export function homeScreen(s: SaveData, storageOk: boolean): string {
  const live = s.live;
  const lv = levelInfo(s.xp);
  const fresh = s.stats.racks === 0 && s.xp === 0 && !Object.values(s.lessons).some((l) => l.cleared);
  const rec = recommendation(s);
  const cupRun = s.cupRun && !live ? s.cupRun : null;
  let primary: string;
  let secondary: string;
  if (live) {
    const r = rival(live.rivalId);
    primary = `<button class="btn btn-primary" data-act="resume">Resume rack ${icon('play')}</button><p class="under">vs ${esc(r.name)} · ${live.mode === 'cup' ? esc(cup(live.cupId ?? '')?.name ?? 'Cup') : esc(venue(live.venueId).name)}</p>`;
    secondary = `<button class="btn btn-secondary" data-act="quick-new">${icon('play')}New quick rack</button>`;
  } else if (fresh) {
    primary = `<button class="btn btn-primary" data-act="quick">Start rack ${icon('play')}</button><p class="under">Free · against Mia</p>`;
    secondary = `<button class="btn btn-secondary" data-act="lesson:straight-in">${icon('cap')}First lesson · 30 s</button>`;
  } else {
    primary = `<button class="btn btn-primary" data-act="continue">Continue career ${icon('play')}</button><p class="under">${esc(rec && rec.act.startsWith('career-rival') ? rec.title : `vs ${rival(s.lastRival).name}`)}</p>`;
    secondary = cupRun
      ? `<div class="row"><button class="btn btn-secondary" data-act="cup-start:${cupRun.cupId}">${icon('trophy')}Resume cup ${cupRun.wins}–${cupRun.losses}</button><button class="btn btn-secondary" data-act="quick">${icon('play')}Quick rack</button></div>`
      : `<button class="btn btn-secondary" data-act="quick">${icon('play')}Quick rack</button>`;
  }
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
  return `<div class="screen home has-nav">
    <div class="home-band" style="background:${bg('home_room')};background-size:cover;background-position:center 30%">${roomProps(s, 'home')}<div class="home-band-top">${wordmark()}<button class="icon-btn" data-act="nav:settings" aria-label="Settings">${icon('gear')}</button></div></div>
    <div class="column">
      ${wallet(s)}
      <div class="home-actions">${primary}${secondary}</div>
      <div class="play-tiles"><button class="tile" data-act="nav:academy">${icon('cap')}<span><b>Academy</b><small>${LESSONS.filter((l) => s.lessons[l.id]?.cleared).length}/${LESSONS.length} drills</small></span></button><button class="tile" data-act="practice">${icon('cue')}<span><b>Practice</b><small>Free table</small></span></button></div>
      ${objective}
      ${goalLine}
      ${recLine}
      ${storageOk ? '' : `<p class="muted small center">This browser view can't save progress. Full racks still play this session.</p>`}
    </div>
    ${bottomNav('play')}
    <div class="rotate-card" role="dialog" aria-label="Rotate your phone"><div><div class="phone"></div><div class="h3">Turn your phone upright</div><p class="muted">The menu is designed for portrait. Racks play either way.</p></div></div>
  </div>`;
}

// ---------------------------------------------------------------- career
export function careerScreen(s: SaveData, ui: CareerUi): string {
  const v = venue(ui.venue);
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
      return `<button class="rival-card${sel ? ' sel' : ''}" data-act="rival:${id}" aria-pressed="${sel}">
        <span class="avatar lg" style="background-image:url('${art(r.portrait)}')"></span>
        <span class="rc-body"><span class="rc-name">${esc(r.name)}${beaten ? `<span class="chip open sm">${icon('check')}Beaten</span>` : `<span class="chip gold sm">New</span>`}</span><span class="traits">${traits}</span>
        ${sel ? `<span class="muted small">${esc(r.style)}</span>${reward ? `<span class="reward-line">${s.owned.includes(reward.id) ? 'Earned' : 'First win'}: ${esc(reward.name)} cue</span>` : ''}` : ''}</span>
        <span class="chev">${icon('right')}</span>
      </button>`;
    })
    .join('');
  const c = v.cup ? cup(v.cup) : null;
  const run = c && s.cupRun?.cupId === c.id ? s.cupRun : null;
  const cupCard = c
    ? `<button class="card cup-card" data-act="cup:${c.id}"><i class="trophy${s.trophies.includes(c.trophy) ? '' : ' dim'}"></i><span><b>${esc(c.name)}</b><span class="muted small">${esc(cupFormat(c.id))}${run ? ` · in progress ${run.wins}–${run.losses}` : s.cupsWon.includes(c.id) ? ' · title won' : ''}</span></span>${icon('right')}</button>`
    : '';
  const all = VENUES.map((x) => {
    const o = s.xp >= x.xp;
    return `<li><button class="all-row${o ? '' : ' locked'}" data-act="${o ? `venue:${x.id}` : 'noop'}"><span class="mini-pic" style="background:${bg(x.art)}"></span><span><b>${esc(x.name)}</b><small class="tnum">${o ? `${venueLedger(s, x.id).done}/${venueLedger(s, x.id).total} complete` : `Opens at ${x.xp.toLocaleString()} XP`}</small></span>${o ? icon('right') : icon('lock')}</button></li>`;
  }).join('');
  const rv = rival(ui.rival);
  return `<div class="screen has-nav"><div class="column">
    ${topBar('Career')}
    ${wallet(s)}
    <div class="venue-hero" style="background:${bg(v.art)}"><div class="vh-text"><span class="kicker">Venue</span><span class="vh-name">${esc(v.name)}</span><span class="muted small">${esc(v.blurb)}</span></div><button class="ledger-pill" data-act="ledger:${v.id}" aria-label="Venue completion ${led.done} of ${led.total}">${icon('check')}<span class="tnum">${led.done}/${led.total}</span></button></div>
    <div class="chip-row" role="group" aria-label="Open venues">${chips}</div>
    <h2 class="section-h">Select rival</h2>
    <div class="rival-list">${rivals}</div>
    ${cupCard}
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
        const state = rec?.cleared ? `<span class="chip open sm">${icon('check')}Cleared</span>` : open ? `<span class="muted small tnum">+${ECONOMY.academyFirst.coins}</span>` : `<span class="chip locked sm">${icon('lock')}${esc(venue(l.venue).name)}</span>`;
        return `<button class="drill${open ? '' : ' locked'}" data-act="${open ? `lesson:${l.id}` : 'noop'}" ${open ? '' : 'aria-disabled="true"'}>
          <span class="badge${rec?.cleared ? ' done' : ''}"><b>${lessonBall(l)}</b></span>
          <span class="d-body"><b>${esc(l.name)}</b><small>${esc(l.text)}</small><small class="meta">${esc(venue(l.venue).name)}${l.precision === 'precise' ? ' · precise' : ''}${rec ? ` · best: ${rec.cleared ? 'cleared' : 'not yet'} · ${rec.tries} ${rec.tries === 1 ? 'try' : 'tries'}` : ''}</small></span>${state}
        </button>`;
      })
      .join('')}</div>`;
  }).join('');
  return `<div class="screen has-nav"><div class="column">
    ${topBar('Academy', 'home')}
    <p class="muted center">One skill per drill. First clears pay ${ECONOMY.academyFirst.coins} coins and ${ECONOMY.academyFirst.xp} XP once; retries are free. ${cleared}/${LESSONS.length} cleared.</p>
    <div class="row">${next ? `<button class="card continue-drill" data-act="lesson:${next.id}"><span class="kicker">${cleared ? 'Continue' : 'Start here'}</span><b>${esc(next.name)}</b><small>${esc(next.skill)}</small></button>` : ''}<button class="card continue-drill" data-act="practice"><span class="kicker">Practice</span><b>Free table</b><small>No awards</small></button></div>
    ${groups}
  </div>${bottomNav('play')}</div>`;
}

// ---------------------------------------------------------------- club
type St = { label: string; cls: string; action: string; actionLabel: string; note: string };
function itemState(s: SaveData, it: Item): St {
  const owned = s.owned.includes(it.id);
  const equipped = s.equipped[it.slot] === it.id;
  const vOpen = isVenueOpen(s, it.venue);
  const verb = it.slot === 'sign' ? 'Apply sign' : it.slot === 'shelf' ? 'Place shelf' : it.slot === 'prop' ? 'Display' : 'Equip';
  if (equipped) {
    const canRemove = it.slot !== 'cue' && it.slot !== 'felt';
    return { label: it.slot === 'sign' ? 'Applied' : 'Equipped', cls: 'eq', action: canRemove ? `unequip:${it.slot}` : 'noop', actionLabel: canRemove ? 'Remove' : 'Equipped', note: '' };
  }
  if (owned) return { label: 'Owned', cls: 'own', action: `equip:${it.id}`, actionLabel: verb, note: '' };
  if (it.earn) return { label: it.earn.kind === 'rival' ? 'Rival reward' : it.earn.kind === 'track' ? 'Technique reward' : 'Venue reward', cls: 'earn', action: it.earn.kind === 'rival' ? `career-rival:${it.earn.id}` : it.earn.kind === 'ledger' ? `ledger:${it.earn.id}` : 'tab:trophies', actionLabel: it.earn.kind === 'track' ? 'View goal' : 'Show me', note: it.earn.text + '.' };
  if (!vOpen) return { label: `Opens at ${venue(it.venue).name}`, cls: 'locked', action: 'noop', actionLabel: 'Locked', note: `${venue(it.venue).name} opens at ${venue(it.venue).xp.toLocaleString()} XP.` };
  if (it.price > 0) {
    const short = it.price - s.coins;
    return { label: `${it.price}`, cls: 'price', action: short > 0 ? 'noop' : `buy:${it.id}`, actionLabel: short > 0 ? `${short} more coins` : `Buy · ${it.price}`, note: short > 0 ? `You have ${s.coins} coins.` : '' };
  }
  return { label: 'Earn it', cls: 'earn', action: 'noop', actionLabel: 'Not yet earned', note: it.desc };
}

function swatch(it: Item): string {
  if (it.slot === 'cue') return cueSvg(it);
  if (it.slot === 'felt' && it.colors) return `<span class="felt-sw" style="background:${it.colors.felt}"><i style="background:#f5c400"></i><i style="background:linear-gradient(180deg,#f7f3e8 30%,#1f4fc8 30% 70%,#f7f3e8 70%)"></i><i style="background:#151319"></i></span>`;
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
  return `<div class="card item-hero ${st.cls}"><div class="hero-art">${swatch(it)}</div><div class="hero-text"><span class="kicker">${esc(it.slot === 'cue' ? (it.earn ? 'Signature finish' : 'Cue finish') : it.slot)} · ${esc(venue(it.venue).name)}</span><b>${esc(it.name)}</b><span class="muted small">${esc(st.note || it.desc)}</span></div><button class="btn ${st.action === 'noop' ? 'btn-ghost' : st.cls === 'price' ? 'btn-primary' : 'btn-secondary'} hero-btn" data-act="${st.action}" ${st.action === 'noop' ? 'aria-disabled="true"' : ''}>${esc(st.actionLabel)}</button>${felt}</div>`;
}

export function clubScreen(s: SaveData, ui: ClubUi): string {
  const tabs = ['cues', 'decor', 'goals', 'trophies'];
  const tabBar = `<div class="tabs" role="tablist">${tabs.map((t) => `<button class="tab${ui.tab === t ? ' on' : ''}" role="tab" aria-selected="${ui.tab === t}" data-act="tab:${t}">${t === 'cues' ? 'Cue Locker' : t}</button>`).join('')}</div>`;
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
      ${['felt', 'prop', 'sign', 'shelf', 'chalk', 'rail']
        .map((slot) => {
          const items = list.filter((i) => i.slot === slot);
          return items.length ? `<h2 class="section-h">${{ felt: 'Felts', prop: 'Room pieces', sign: 'Sign', shelf: 'Shelf', chalk: 'Chalk', rail: 'Rail trim' }[slot]}</h2><div class="grid-items">${items.map((i) => tile(s, i, ui)).join('')}</div>` : '';
        })
        .join('')}
      <h2 class="section-h">Venue decor sets</h2><div class="card list-card">${sets}</div>`;
  } else if (ui.tab === 'goals') {
    body =
      GOALS.map((g) => {
        const v = goalView(s, g.id)!;
        if (!v.available && g.kind === 'ledger') return '';
        const pinned = s.pin === g.id;
        const act = v.done ? `<span class="chip open sm">${icon('check')}Done</span>` : !v.available ? `<span class="chip locked sm">${icon('lock')}${esc(venue(g.venue).name)}</span>` : pinned ? `<button class="btn btn-ghost sm" data-act="pin:none">Pinned</button>` : `<button class="btn btn-secondary sm" data-act="pin:${g.id}">Pin</button>`;
        return `<div class="card goal-row${pinned ? ' hl' : ''}"><span class="thumb" style="background:${goalThumb(g.id)}"></span><span class="g-body"><b>${esc(g.name)}</b><small class="tnum">${esc(v.label)}</small>${bar(v.value, v.need)}<small>${esc(g.desc)}</small></span>${act}</div>`;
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
      return `<div class="card track-row"><span class="medal ${['', 'bronze', 'silver', 'gold'][tier]}${tier ? '' : ' dim'}"></span><span class="g-body"><b>${esc(t.name)}</b><small class="tnum">${tier ? TIER_NAMES[tier] : 'Not started'} · ${v}${tier < 3 ? ` / ${need} for ${TIER_NAMES[tier + 1]}` : ''}</small>${bar(Math.min(v, need), need)}<small>${esc(t.desc)} Gold: ${esc(item(t.cue)!.name)} cue.</small></span></div>`;
    }).join('');
    const beaten = Object.keys(s.rivalWins).filter((k) => s.rivalWins[k] > 0).length;
    body = `<h2 class="section-h">Technique tracks</h2>${tracks}<h2 class="section-h">Cup trophies</h2>${cupsHtml}
      <h2 class="section-h">Records</h2><div class="card records tnum"><span><b>${s.records.bestRun}</b><small>Best run</small></span><span><b>${s.records.fastestWin || '–'}</b><small>Fastest win (shots)</small></span><span><b>${beaten}/25</b><small>Rivals beaten</small></span><span><b>${s.stats.wins}–${s.stats.losses}</b><small>Racks won–lost</small></span></div>`;
  }
  return `<div class="screen has-nav"><div class="column">
    ${topBar('My Club')}
    ${wallet(s)}
    ${tabBar}
    ${body}
  </div>${bottomNav('club')}</div>`;
}

// ---------------------------------------------------------------- settings
function seg(name: string, value: string, opts: [string, string][]): string {
  return `<div class="seg" role="radiogroup" aria-label="${name}">${opts.map(([v, l]) => `<button role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-act="set:${name}:${v}">${l}</button>`).join('')}</div>`;
}

export function settingsScreen(s: SaveData, info: { storageOk: boolean; commit: string; target: string; exportText: string | null; msg: string }): string {
  const st = s.settings;
  return `<div class="screen"><div class="column">
    ${topBar('Settings', 'home')}
    <h2 class="section-h">Controls</h2>
    <div class="card">
      <div class="set-row"><label>Shot control</label>${seg('input', st.input, [['pull', 'Pull strip'], ['shoot', 'Power + Shoot']])}</div>
      <p class="muted small preview">${st.input === 'pull' ? 'Pull the power strip down and let go to shoot. Slide away or back to the top to cancel.' : 'Set power on the strip, then press Shoot. Nothing fires until you press it.'}</p>
      <div class="set-row"><label>Controls side</label>${seg('hand', st.hand, [['left', 'Left'], ['right', 'Right']])}</div>
      <div class="set-row"><label>Aim guide</label>${seg('guide', st.guide, [['full', 'Full'], ['short', 'Short'], ['pro', 'Pro']])}</div>
      <div class="set-row"><label>Rival pace</label>${seg('rivalPace', st.rivalPace, [['quick', 'Quick'], ['normal', 'Normal']])}</div>
      <div class="set-row"><label>Haptics</label>${seg('haptics', String(st.haptics), [['false', 'Off'], ['true', 'On']])}</div>
    </div>
    <h2 class="section-h">Display</h2>
    <div class="card">
      <div class="set-row"><label>Motion</label>${seg('motion', st.motion, [['system', 'System'], ['reduced', 'Reduced'], ['full', 'Full']])}</div>
      <div class="set-row"><label>Quality</label>${seg('quality', st.quality, [['auto', 'Auto'], ['high', 'High'], ['low', 'Battery']])}</div>
      <div class="set-row"><label>Performance stats</label>${seg('showStats', String(st.showStats), [['false', 'Off'], ['true', 'On']])}</div>
    </div>
    <h2 class="section-h">Audio</h2>
    <div class="card">
      <div class="set-row"><label for="sfx">Sound effects</label><input id="sfx" type="range" min="0" max="1" step="0.05" value="${st.sfx}" data-set="sfx"></div>
      <div class="set-row"><label for="amb">Room ambience</label><input id="amb" type="range" min="0" max="1" step="0.05" value="${st.ambience}" data-set="ambience"></div>
    </div>
    <h2 class="section-h">Save</h2>
    <div class="card">
      <div class="set-row"><label>Progress</label><span class="muted small">${info.storageOk ? 'Saved on this device' : 'Storage blocked here: progress lasts this session'}</span></div>
      <div class="set-row"><button class="btn btn-ghost sm" data-act="export">Export save</button><button class="btn btn-ghost sm" data-act="import">Import save</button></div>
      ${info.exportText !== null ? `<textarea id="savebox" aria-label="Save code">${esc(info.exportText)}</textarea><p class="muted small">Copy this code to move progress between the hosted game and the mobile file, or paste a code and press Import.</p>` : ''}
      ${info.msg ? `<p class="muted small warn">${esc(info.msg)}</p>` : ''}
      <div class="set-row"><button class="btn btn-ghost sm" data-act="rules">Rules</button><button class="btn btn-ghost sm danger" data-act="reset">Reset progress</button></div>
    </div>
    <p class="foot-note">Rackside ${esc(info.target)} build · ${esc(info.commit)}</p>
  </div></div>`;
}

// ---------------------------------------------------------------- results
export function resultsScreen(s: SaveData, r: ResultSummary): string {
  const rv = r.rivalId ? rival(r.rivalId) : null;
  const heroArt = r.kind === 'lesson' ? 'home_room' : venue(rv?.venue ?? 'neighborhood').art;
  const won = r.outcome === 'win' || r.outcome === 'cleared';
  const gains = `<div class="gains"><div class="gain card"><i class="coin lg"></i><span><span class="big tnum">+${r.coins}</span><span class="lbl">Coins</span></span></div><div class="gain card"><i class="xp lg">XP</i><span><span class="big tnum">+${r.xp}</span><span class="lbl">XP</span></span></div></div>`;
  // one feature card: newest reward first, then venue, level, next unlock
  const earnedItems = r.earned.map((e) => item(e)).filter(Boolean) as Item[];
  let feature = '';
  let featureAct = '';
  if (earnedItems.length) {
    const it = earnedItems.find((i) => i.slot === 'cue') ?? earnedItems[0];
    feature = `<div class="card feature hl"><div class="hero-art">${swatch(it)}</div><div class="hero-text"><span class="kicker">${r.decor ? 'Venue complete · decor set earned' : 'New reward'}</span><b>${esc(it.name)}</b><span class="muted small">${esc(it.desc)}${earnedItems.length > 1 ? ` · +${earnedItems.length - 1} more` : ''}</span></div></div>`;
    featureAct = it.id === 'wall-sign' ? `<button class="btn btn-secondary" data-act="apply-sign">${icon('brush')}Apply sign</button>` : `<button class="btn btn-secondary" data-act="equip-earned:${it.id}">${it.slot === 'cue' ? 'Equip' : 'Use'} ${esc(it.name)}</button>`;
  } else if (r.venueOpened) {
    const v = venue(r.venueOpened);
    feature = `<div class="card feature hl"><span class="thumb" style="background:${bg(v.art)}"></span><div class="hero-text"><span class="kicker">New venue open</span><b>${esc(v.name)}</b><span class="muted small">${esc(v.opens)}</span></div></div>`;
    featureAct = `<button class="btn btn-secondary" data-act="visit:${v.id}">Visit ${esc(v.name)}</button>`;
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
  // details disclosure
  const details: string[] = [];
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
  if (r.levelAfter && r.levelBefore && r.levelAfter > r.levelBefore && !feature.includes('Level up')) details.push(`Level ${r.levelAfter} reached`);
  // primary and paths
  let primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next rack</button>`;
  if (r.cup && !r.cup.over) primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next cup rack</button>`;
  if (r.kind === 'lesson') primary = r.outcome === 'cleared' ? `<button class="btn btn-primary" data-act="next-lesson">${icon('play')}Next drill</button>` : `<button class="btn btn-primary" data-act="again">${icon('retry')}Retry</button>`;
  if (!featureAct && !s.pin && suggestedGoal(s) && r.kind === 'rack') featureAct = `<button class="btn btn-secondary" data-act="pin:${suggestedGoal(s)}">${icon('target')}Pin ${esc(goal(suggestedGoal(s)!)!.name)}</button>`;
  if (!featureAct && s.coins >= 200 && !s.owned.includes('cue-club-colors')) featureAct = `<button class="btn btn-secondary" data-act="buy-equip:cue-club-colors">Buy Club Colors cue · 200</button>`;
  return `<div class="screen results"><div class="column">
    <div class="hero" style="background:${bg(heroArt)};background-size:cover;background-position:center 40%"></div>
    <div class="banner${won ? ' won' : ''}">${won && r.kind === 'rack' ? `<i class="trophy sm"></i>` : ''}${esc(r.kind === 'lesson' ? r.title : r.title)}</div>
    <p class="muted center">${esc(r.detail)}</p>
    ${gains}
    ${feature}
    ${details.length ? `<details class="card details"><summary>What moved · ${details.length}</summary><ul>${details.map((d) => `<li>${d}</li>`).join('')}</ul><p class="muted small">${esc(r.tip)}</p></details>` : `<p class="muted small center">${esc(r.tip)}</p>`}
    <div class="spacer"></div>
    ${primary}
    ${featureAct}
    <div class="row links"><button class="linkish" data-act="nav:career">Career</button><button class="linkish" data-act="nav:home">Home</button></div>
  </div></div>`;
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
