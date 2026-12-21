import { RIVALS, VENUES, LESSONS, GOALS, CUPS, TRACKS, DECOR_SETS, NIGHTS, NIGHT_TIERS, tour as getTour, night, rival, venue, item, goal, cup, ECONOMY, Item, Lesson, Night, lessonTarget } from '../game/data';

const lessonBall = (l: Lesson): number => (l.goal.kind === 'combo' ? l.goal.ball : lessonTarget(l));
/** a small pool ball (solid or stripe) so a drill's target reads as a ball, not a step number */
function ballChip(n: number, done = false): string {
  const c = BALL_COLORS[n] ?? '#ccc';
  const stripe = n >= 9;
  const bgc = stripe ? `linear-gradient(180deg,#f6f1e4 0 24%,${c} 24% 76%,#f6f1e4 76%)` : c;
  return `<span class="ballchip${done ? ' done' : ''}" style="--bc:${c};background:${bgc}" role="img" aria-label="Target ball ${n}${done ? ', cleared' : ''}"><b>${n}</b></span>`;
}
const TRACK_ICON: Record<string, string> = { banks: 'bank', 'clean-run': 'run', safety: 'shield', escape: 'escape', combo: 'combo', closeout: 'eight' };
import { cardArt } from './cardart';
import { goalView, isVenueOpen, nextVenue, currentTarget, suggestedGoal, levelInfo, venueLedger, trackValue, trackTier, TIER_NAMES, recommendation, openVenues, masteryInfo, masteryStars } from '../game/economy';
import type { SaveData, ResultSummary } from '../game/save';
import { art, bg, toBlobUrl } from '../art';
import { icon, modeArt, heroArt } from './icons';
import { cueSvg } from './cue';
import { menuBusy } from './fx';
import { BlobCache } from './blob-cache';
import { slot } from './plugins';
import { MAIN_GROUPS, MORE_GROUPS, TIER_LABEL, TIER_ORDER, lockerGroupById, lockerLayout, lockerSuggest, lockerTier, pluralOf, resolveGroup, scrollKey, type LockerGroup } from './locker-model';
import { BALL_COLORS } from '../render/balls';
import { DAILY, chestReady, chestCoins, questText } from '../game/daily';
import { weeklyView, streakDots, chestDrop } from '../game/v12-quests';
import { CHEST_TIER } from '../game/chapters-v13';
import { QDEFS, QCOLOR, TIER_COL, qIcon, chestSvg, flameSvg, type QTier } from './quest-icons';
import { bakeTable, weaveTile, TRIM_FINISHES } from '../render/table';
import './flow.css';
import './home.css';
import { nextObjective } from '../game/story';
import { rivalTags, RIVAL_TAGS } from '../features/rivalfiles';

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

/**
 * The one screen header (V10). Rules: tab roots (Career, Club, Shop) carry the wallet on the right;
 * drill-ins carry Back on the left and, when the screen has rules to explain, an info button on the right.
 * Settings is reached from the Home band and the Pause sheet only, so no header shows a gear.
 */
export interface HeaderOpts {
  title: string;
  /** act for the Back button (e.g. 'back', 'nav:home'); omitted on tab roots */
  back?: string;
  right?: 'wallet' | 'info' | null;
  /** coins for the wallet slot */
  coins?: number;
  /** the wallet is shown but does not navigate (on the Shop itself) */
  walletStatic?: boolean;
  info?: { act: string; label: string };
}
export function screenHeader(o: HeaderOpts): string {
  const left = o.back ? `<button class="icon-btn" data-act="${esc(o.back)}" aria-label="Back">${icon('back')}</button>` : '<span class="hd-slot" aria-hidden="true"></span>';
  let right = '<span class="hd-slot" aria-hidden="true"></span>';
  if (o.right === 'wallet' && o.coins !== undefined) {
    const n = o.coins.toLocaleString();
    // V22: an empty wallet is an invitation, not a zero: a gentle Earn pill that starts a quick rack
    right = o.walletStatic
      ? `<span class="hd-wallet tnum" aria-label="${o.coins} coins"><i class="coin"></i>${n}</span>`
      : o.coins === 0
        ? earnPill('hd-wallet hd-earn')
        : `<button class="hd-wallet tnum" data-act="nav:shop" aria-label="${o.coins} coins. Open the Shop"><i class="coin"></i><span data-cu="coins">${n}</span></button>`;
  } else if (o.right === 'info' && o.info) right = `<button class="icon-btn" data-act="${esc(o.info.act)}" aria-label="${esc(o.info.label)}">${icon('info')}</button>`;
  return `<header class="top-bar">${left}<h1 class="screen-title">${esc(o.title)}</h1>${right}</header>`;
}

/** the zero-coin wallet: a coin, "Earn coins" and a play mark; it starts a quick rack (the economy is unchanged) */
function earnPill(cls: string): string {
  return `<button class="${cls}" data-act="quick" aria-label="No coins yet. Play a quick rack to earn coins"><i class="coin" aria-hidden="true"></i><span class="earn-t">Earn<span class="earn-x"> coins</span></span><span class="earn-go" aria-hidden="true">${icon('play')}</span></button>`;
}

function wallet(s: SaveData): string {
  const lv = levelInfo(s.xp);
  const stars = lv.next === null ? masteryStars(s.xp) : 0;
  const pct = lv.next === null ? 100 : Math.max(2, Math.min(100, ((s.xp - lv.start) / Math.max(1, lv.next - lv.start)) * 100));
  const to = lv.next === null ? (stars ? `Club Mastery ★${stars}` : 'Top level') : `${(lv.next - s.xp).toLocaleString()} to go`;
  const label = `Level ${lv.level}${stars ? `, ${stars} Club Mastery stars` : ''}. ${s.xp.toLocaleString()} XP${lv.next === null ? '' : `, ${(lv.next - s.xp).toLocaleString()} XP to level ${lv.level + 1}`}`;
  // V23: the level sits in a ring that fills toward the next level; XP and coins count up (features/menu-v23.ts)
  return `<div class="wallet"><div class="wl-level" role="group" aria-label="${esc(label)}"><span class="wl-badge tnum" style="--p:${(pct / 100).toFixed(3)}" aria-hidden="true"><small>LV</small><b>${lv.level}</b></span><span class="wl-body" aria-hidden="true"><span class="wl-row"><b class="tnum" data-cu="xp">${s.xp.toLocaleString()}</b><em>XP</em><small class="tnum">${esc(to)}</small></span><span class="wl-bar"><i style="width:${pct.toFixed(1)}%"></i></span></span></div>${s.coins === 0 ? earnPill('pill coin-btn coin-earn') : `<button class="pill tnum coin-btn" data-act="nav:shop" aria-label="${s.coins} coins. Open the Pro Shop"><i class="coin"></i><span data-cu="coins">${s.coins.toLocaleString()}</span><span class="coin-plus" aria-hidden="true">${icon('bag')}</span></button>`}</div>`;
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
  // V23: an at-a-glance row under the name: streak, wins and rivals beaten (the line stays for a fresh save)
  const opened = openVenues(s.xp).length;
  const chip = (ic: string, v: string, cls = '') => `<span class="hg-chip${cls}">${icon(ic)}<span class="tnum">${v}</span></span>`;
  const glance = s.stats.racks
    ? `<span class="hg-glance">${chip('flame', s.daily.streak ? `${s.daily.streak}-day` : 'No streak', s.daily.streak ? ' lit' : '')}${chip('trophy', `${s.stats.wins} ${s.stats.wins === 1 ? 'win' : 'wins'}`)}${chip('home2', `${opened}/${VENUES.length} venues`)}</span>`
    : `<small>${esc(line)}</small>`;
  return `<div class="home-greet"><span class="hg-k">${part}</span>${name ? `<b>${esc(name)}</b>` : ''}${glance}</div>`;
}

/** one Home mode tile: lit medallion with bespoke art, a verb line and a one-word state; locked tiles say how they open */
export interface ModeTile {
  act: string;
  ic: string;
  name: string;
  verb: string;
  state?: string;
  locked?: boolean;
  hot?: boolean;
  cls?: string;
  /** art key (ranked, nights, tours, academy, workshop, versus, career, quick, practice, breaklab); defaults from the name */
  art?: string;
  /** colour tone for the medallion; defaults to the art key */
  tone?: string;
  /** a small corner badge ("New", "Resume"); a hot tile without one gets a calm pulsing dot */
  badge?: string;
  /** locked tiles: how they open ("Opens at 4,000 XP"); derived from `state` when omitted */
  unlock?: string;
  /** 0..1, a thin progress bar under the text */
  progress?: number;
  /** span both columns (a horizontal tile) */
  wide?: boolean;
}
const TILE_ART: Record<string, string> = { ranked: 'ranked', 'club nights': 'nights', nights: 'nights', tours: 'tours', academy: 'academy', workshop: 'workshop', versus: 'versus', career: 'career', quick: 'quick', 'quick rack': 'quick', practice: 'practice', 'free practice': 'practice', 'break lab': 'breaklab' };
function unlockText(t: ModeTile): string {
  if (t.unlock) return t.unlock;
  const st = t.state ?? '';
  if (/^after/i.test(st)) return `Opens ${st.charAt(0).toLowerCase()}${st.slice(1)}`;
  if (/xp$/i.test(st)) return `Opens at ${st}`;
  return st || 'Locked';
}
/** a lit medallion: tone plate + bespoke art (falls back to the flat icon for an unknown tile) */
export function medallion(key: string | undefined, fallbackIcon: string, extra = ''): string {
  const art = key ? modeArt(key) : '';
  return `<span class="mt-ico tone-${art ? key : 'plain'}${extra ? ` ${extra}` : ''}" aria-hidden="true"><span class="mt-plate"></span>${art || icon(fallbackIcon)}</span>`;
}
export function modeTile(t: ModeTile): string {
  const key = t.art ?? TILE_ART[t.name.toLowerCase()];
  const unlock = t.locked ? unlockText(t) : '';
  const label = `${t.name}: ${t.verb}${t.locked ? `. Locked: ${unlock}` : t.state ? `. ${t.state}` : ''}`;
  const tone = t.tone ?? (key && ART_TONES.has(key) ? key : 'plain');
  const ico = `<span class="mt-ico tone-${tone}" aria-hidden="true"><span class="mt-plate"></span>${key ? modeArt(key) : icon(t.ic)}${t.locked ? `<span class="mt-lockpin">${icon('lock')}</span>` : ''}</span>`;
  const corner = t.locked ? '' : t.badge ? `<span class="mt-badge">${esc(t.badge)}</span>` : t.hot ? '<span class="mt-dot" aria-hidden="true"></span>' : '';
  const prog = t.progress !== undefined && !t.locked ? `<span class="mt-prog" aria-hidden="true"><i style="width:${Math.round(Math.max(0, Math.min(1, t.progress)) * 100)}%"></i></span>` : '';
  const state = t.locked ? `<span class="mt-state is-lock tnum">${icon('lock')}${esc(unlock)}</span>` : t.state ? `<span class="mt-state tnum">${esc(t.state)}</span>` : '';
  return `<button class="mode-tile tone-${tone}${t.locked ? ' locked' : ''}${t.hot ? ' hot' : ''}${t.wide ? ' mt-wide' : ''}${t.cls ? ` ${t.cls}` : ''}" data-act="${t.locked ? 'noop' : esc(t.act)}"${t.locked ? ' aria-disabled="true"' : ''} aria-label="${esc(label)}">${ico}<span class="mt-txt"><b>${esc(t.name)}</b><small>${esc(t.verb)}</small></span>${corner}${prog}${state}</button>`;
}
const ART_TONES = new Set(['ranked', 'nights', 'tours', 'academy', 'workshop', 'versus', 'career', 'quick', 'practice', 'breaklab']);

/** acts that start (or resume) a rack in one tap: Home's hero button only ever does one of these */
const PLAY_ACTS = new Set(['resume', 'career-rival', 'play-rival', 'quick', 'continue', 'lesson', 'tutorial-replay', 'tutorial-rack']);

export function homeScreen(s: SaveData, storageOk: boolean): string {
  const live = s.live;
  const lv = levelInfo(s.xp);
  const fresh = s.stats.racks === 0 && s.xp === 0 && !Object.values(s.lessons).some((l) => l.cleared);
  const pending = s.onboarding.tutorial === 'pending';
  const cupRun = s.cupRun && !live ? s.cupRun : null;
  // V10: the hero is always "play". The Story objective (nextObjective) still decides what comes next, but a
  // scene, a visit or a menu becomes a small badge on the hero card, never the button.
  const obj = nextObjective(s);
  const [oa, ob = ''] = obj.act.split(':');
  const face = (url: string) => `<span class="un-face" style="background-image:url('${url}')" aria-hidden="true"></span>`;
  const faceIcon = (ic: string) => medallion(({ play: 'quick', trophy: 'ranked', cap: 'academy' } as Record<string, string>)[ic], ic, 'un-face un-ico');
  let kicker = 'Up next';
  let pic = faceIcon('play');
  let act = obj.act;
  let label = 'Play';
  let title = obj.label;
  let detail = obj.detail;
  let badge = '';
  const playable = PLAY_ACTS.has(oa) || (oa === 'cup' && !!cupRun && cupRun.cupId === ob);
  if (!playable) {
    // the objective is not a rack: keep it one tap away as a badge, and make the hero play the next rival
    const badgeLabel: Record<string, string> = { 'st-play': 'New scene', visit: `Visit ${ob ? venue(ob).name : ''}`, 'tr-open': 'District Tour', cup: 'See the cup', nav: ob === 'ranked' ? 'Ranked' : ob === 'career' ? 'Career' : 'Open' };
    badge = `<button class="un-badge pill-hit" data-act="${esc(obj.act)}">${icon(oa === 'st-play' ? 'star' : 'right')}<span>${esc(badgeLabel[oa] ?? 'Open')}</span></button>`;
    const rec = recommendation(s);
    const last = rival(s.lastRival || 'mia');
    const rid = rec && rec.act.startsWith('career-rival:') ? rec.act.split(':')[1] : isVenueOpen(s, last.venue) ? last.id : 'mia';
    const r = rival(rid);
    pic = face(art(r.portrait));
    kicker = `Up next · ${venue(r.venue).name}`;
    title = oa === 'st-play' ? `Rack up against ${r.name}` : obj.label;
    detail = oa === 'st-play' ? obj.label : obj.detail;
    act = `play-rival:${r.id}`;
    label = `Play ${r.name}`;
  } else {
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
        act = isVenueOpen(s, r.venue) ? `play-rival:${r.id}` : obj.act;
        label = `Play ${r.name}`;
        if (fresh) detail = `${obj.detail}. Every finished rack pays coins and XP.`;
        break;
      }
      case 'cup':
        pic = faceIcon('trophy');
        kicker = 'Up next · Cup';
        label = 'Continue cup';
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
      case 'tutorial-rack':
        pic = face(art('coach_velvet'));
        label = 'Start the lesson';
        break;
    }
  }
  // the Journal stays one tap away from Home when no scene is waiting
  if (!badge && !pending && !fresh) badge = `<button class="un-badge quiet pill-hit" data-act="nav:story">${icon('star')}<span>Journal</span></button>`;
  const alt = live
    ? `<button class="btn btn-ghost btn-sm" data-act="quick-new">${icon('play')}New quick rack</button>`
    : fresh
      ? `<button class="btn btn-ghost btn-sm" data-act="lesson:straight-in">${icon('cap')}New to pool? 30-second lesson</button>`
      : oa !== 'quick'
        ? `<button class="btn btn-ghost btn-sm" data-act="quick">${icon('play')}Quick rack</button>`
        : '';
  const upNext = `<section class="card up-next" aria-label="Up next"><span class="un-art" aria-hidden="true">${heroArt()}</span>${pic}<div class="un-text"><span class="kicker" title="${esc(kicker)}">${esc(kicker)}</span><b class="un-title">${esc(title)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</div>${badge}<button class="btn btn-primary btn-lg is-hero" data-act="${esc(act)}">${esc(label)} ${icon('play')}</button>${alt ? `<div class="un-more">${alt}</div>` : ''}</section>`;
  // Progress: next venue bar and the pinned goal on one card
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
  // Modes, grouped by intent: Compete (rated, structured, head to head) and Improve (learn, build, tune).
  // Features fill their own tile through a slot; a locked tile says how it opens.
  const goldNights = Object.values(s.nights).filter((r) => r.best >= 3).length;
  const cleared = LESSONS.filter((l) => s.lessons[l.id]?.cleared).length;
  const openNights = NIGHTS.filter((n) => s.xp >= n.xp).length;
  const firstNight = NIGHTS.reduce((m, n) => Math.min(m, n.xp), Infinity);
  const compete = [
    slot('mode-ranked', s) || modeTile({ act: 'nav:ranked', ic: 'trophy', name: 'Ranked', verb: 'Rated racks', state: 'After 1st rack', unlock: 'Opens after your 1st rack', locked: true }),
    slot('mode-tours', s) || modeTile({ act: 'tr-list', ic: 'star', name: 'Tours', verb: 'Three stops', state: 'Locked', locked: true }),
    modeTile({ act: 'nav:nights', ic: 'star', name: 'Club Nights', verb: 'Beat 3 shots', state: s.nightRun ? 'In progress' : `${goldNights}/${NIGHTS.length} Gold`, badge: s.nightRun ? 'Resume' : undefined, hot: !!s.nightRun, locked: !openNights, unlock: Number.isFinite(firstNight) ? `Opens at ${firstNight.toLocaleString()} XP` : undefined, progress: goldNights / Math.max(1, NIGHTS.length) }),
    slot('mode-versus', s) || modeTile({ act: 'nav:versus', ic: 'club', name: 'Versus', verb: 'Pass and play', state: '2 players' }),
    slot('mode-afterhours', s),
  ].join('');
  const improve = [
    modeTile({ act: 'nav:academy', ic: 'cap', name: 'Academy', verb: cleared ? 'Practise a skill' : 'Learn your first skill', state: `${cleared}/${LESSONS.length} drills`, hot: !cleared, progress: cleared / Math.max(1, LESSONS.length) }),
    slot('mode-workshop', s) || modeTile({ act: 'ws-open', ic: 'brush', name: 'Workshop', verb: 'Build a shot', state: 'Build' }),
    modeTile({ act: 'nav:breaklab', ic: 'target', name: 'Break Lab', verb: 'Tune your break', state: 'Presets' }),
  ].join('');
  const modes = pending
    ? `<p class="home-teaser" role="note">${icon('lock')}<span>Ranked, Tours, Club Nights and more open once you finish your first lesson.</span></p>`
    : `<section class="home-sec home-modes" aria-label="Game modes"><div class="mode-group"><h2 class="section-h" id="hs-compete">Compete<small>Swipe for more</small></h2><div class="mode-rail stagger" role="group" aria-labelledby="hs-compete">${compete}</div></div><div class="mode-group"><h2 class="section-h" id="hs-improve">Improve<small>Learn, build, tune</small></h2><div class="mode-grid mg-3 stagger" role="group" aria-labelledby="hs-improve">${improve}</div></div></section>`;
  const today = todayStrip(s);
  // V24: the extras (Cue Studio, After Hours) share one short rail below the modes, so the hero is the one call to action up top
  const spot = (slot('home-studio', s) + slot('home-ah', s)).trim();
  return `<div class="screen home has-nav">
    <div class="home-band"><span class="hb-bg" style="background:${bg('home_room')};background-size:cover;background-position:center 30%" aria-hidden="true"></span><span class="hb-rays" aria-hidden="true"><i></i><i></i><i></i></span>${roomProps(s, 'home')}${greeting(s)}<div class="home-band-top"><button class="icon-btn sound-btn${s.settings.muted ? ' off' : ''}" data-act="sound-toggle" aria-label="${s.settings.muted ? 'Sound is off: tap to turn it on' : 'Sound is on: tap to mute'}" aria-pressed="${!s.settings.muted}">${icon(s.settings.muted ? 'mute' : 'sound')}</button>${wordmark()}<button class="icon-btn" data-act="nav:settings" aria-label="Settings">${icon('gear')}</button></div></div>
    <div class="column">
      ${wallet(s)}
      ${upNext}
      ${today}
      ${modes}
      ${spot ? `<section class="home-sec" aria-labelledby="hs-spot"><h2 class="section-h" id="hs-spot">Spotlight</h2><div class="home-spot">${spot}</div></section>` : ''}
      <section class="home-sec home-prog" aria-labelledby="hs-prog"><h2 class="section-h" id="hs-prog">Progress</h2>${objective}${slot('home-goals', s) || goalLine}</section>
      ${storageOk ? '' : `<p class="muted small center">This browser view can't save progress. Full racks still play this session.</p>`}
    </div>
    ${bottomNav('play')}
    <div class="rotate-card" role="dialog" aria-label="Rotate your phone"><div><div class="phone"></div><div class="h3">Turn your phone upright</div><p class="muted">The menu is designed for portrait. Racks play either way.</p></div></div>
  </div>`;
}

// ---------------------------------------------------------------- daily table
/** Home's compact Today strip: three quest rings (each with its own icon) and the chest; it opens the Quests screen */
export function todayStrip(s: SaveData): string {
  const d = s.daily;
  if (d.quests.length !== 3 || s.onboarding.tutorial === 'pending') return '';
  const now = Date.now();
  const claimed = d.quests.filter((q) => q.claimed).length;
  const w = weeklyView(s, now);
  const readyQ = d.quests.filter((q) => !q.claimed && q.progress >= q.need).length;
  const ready = chestReady(d);
  const waiting = readyQ + (ready ? 1 : 0) + w.goals.filter((x) => x.ready).length + (w.bonusReady ? 1 : 0);
  const rings = d.quests
    .map((q, i) => {
      const done = q.progress >= q.need;
      const rdy = done && !q.claimed;
      const pct = Math.max(0, Math.min(1, q.progress / Math.max(1, q.need)));
      const inner = q.claimed ? icon('check') : rdy ? `<b class="tnum">+${DAILY.quest.coins}</b>` : qIcon(q.kind, 'td-qi');
      const state = q.claimed ? 'claimed' : rdy ? `claim ${DAILY.quest.coins} coins` : `${Math.min(q.progress, q.need)} of ${q.need}`;
      return `<button class="td-ring${q.claimed ? ' done' : rdy ? ' ready' : ''}" style="color:${QCOLOR[q.kind]}" data-act="${rdy ? `qs-claim:${i}` : 'nav:quests'}" aria-label="${esc(questText(q))}: ${state}"><svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rt"/><circle cx="18" cy="18" r="15" class="rf" style="stroke-dasharray:${(94.2 * pct).toFixed(1)} 94.2"/></svg>${inner}</button>`;
    })
    .join('');
  // the chest glows in the rarity of the cosmetic it holds today (coin gold when it holds none)
  const drop = ready ? chestDrop(s, d.day) : null;
  const rc = drop ? TIER_COL[(CHEST_TIER[drop] ?? 'rare') as QTier] : '#ffc45f';
  const chest = `<button class="td-chest${d.chest ? ' opened' : ready ? ' ready' : ''}" style="--rc:${rc}" data-act="${!d.chest && ready ? 'qs-chest' : 'nav:quests'}" aria-label="${d.chest ? 'Chest opened. Come back tomorrow' : ready ? `Open the daily chest${drop ? ': a cosmetic is inside' : ''}` : `Daily chest: ${claimed} of 3 quests claimed`}"><i class="qs-rays"></i>${chestSvg('', d.chest)}</button>`;
  // the foot: the last seven days and the weekly track
  const dots = streakDots(s, d.day);
  const doneDays = dots.filter((x) => x.state === 'done').length;
  const days = `<span class="td-days" role="img" aria-label="Last seven days: ${doneDays} with a quest claimed">${flameSvg('td-fl', d.streak > 0)}${dots.map((x) => `<i class="${x.state === 'done' ? 'on' : ''}${x.now ? ' now' : ''}"></i>`).join('')}</span>`;
  const wk = `<span class="td-week" role="img" aria-label="Weekly challenge: ${w.claimedN} of 3 goals claimed${w.bonusClaimed ? ', bonus claimed' : ''}">Weekly<span class="wk">${w.goals.map((x) => `<i class="${x.claimed ? 'on' : x.ready || x.g.progress > 0 ? 'part' : ''}"></i>`).join('')}</span>${w.bonusClaimed ? icon('star') : ''}</span>`;
  const sub = waiting
    ? `<span class="td-ready">${waiting} to claim</span>`
    : d.streak
      ? `${icon('flame')}<span class="tnum">${d.streak}-day streak</span>`
      : `<span class="td-weekly">Start a streak</span>`;
  return `<section class="card today td2${waiting ? ' hot' : ''}" aria-label="Today">${QDEFS}<i class="td-fx" aria-hidden="true"></i><button class="td-head" data-act="nav:quests" aria-label="Open Quests: ${claimed} of 3 quests claimed${waiting ? `, ${waiting} to claim` : ''}"><span class="kicker">Today</span><b class="tnum">${claimed}/3 quests</b><small>${sub}</small></button><div class="td-rings">${rings}</div>${chest}<div class="td-foot">${days}${wk}</div></section>`;
}

/** the Today strip's sheet: the three quests and the chest in full */
export function dailySheet(s: SaveData): string {
  return `<div class="sheet-wrap" data-sheet="daily"><div class="card sheet daily-sheet" role="dialog" aria-modal="true" aria-label="Today">${dailyCard(s)}<button class="btn btn-ghost" data-act="close-sheet">Close</button></div></div>`;
}

export function dailyCard(s: SaveData): string {
  const d = s.daily;
  if (d.quests.length !== 3 || s.onboarding.tutorial === 'pending') return '';
  const claimed = d.quests.filter((q) => q.claimed).length;
  // quests track themselves: a row only carries a button when there is something to claim
  const rows = d.quests
    .map((q, i) => {
      const done = q.progress >= q.need;
      const btn = q.claimed
        ? `<span class="chip open sm">${icon('check')}+${DAILY.quest.coins}</span>`
        : done
          ? `<button class="btn btn-primary btn-sm claim" data-act="daily-claim:${i}">Claim ${DAILY.quest.coins}</button>`
          : `<span class="reward-pill tnum"><i class="coin sm"></i>${DAILY.quest.coins}</span>`;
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
/** what kind of habit a Rival File tag describes: attack (amber), defence (turquoise) or position and precision (lavender) */
const TAG_KIND: Record<string, 'atk' | 'def' | 'pos'> = {
  combos: 'atk', breakouts: 'atk', banks: 'atk', break: 'atk', 'firm-speed': 'atk', cuts: 'atk', follow: 'atk',
  traps: 'def', safeties: 'def', kicks: 'def', 'two-way': 'def', 'no-banks': 'def', 'soft-speed': 'def', 'loose-leaves': 'def',
};
/** venue shown by the last Career render (read by Career slots, which only receive the save) */
export let careerVenueId = 'neighborhood';
/** the last Career render asked to show where the next venue sits (read by the venue picker) */
export let careerAllOpen = false;
export function careerScreen(s: SaveData, ui: CareerUi): string {
  const v = venue(ui.venue);
  careerVenueId = v.id;
  careerAllOpen = !!ui.allOpen;
  const rivals = [...v.rivals]
    .sort((a, b) => Number((s.rivalWins[a] ?? 0) > 0) - Number((s.rivalWins[b] ?? 0) > 0))
    .map((id) => {
      const r = rival(id);
      const beaten = (s.rivalWins[id] ?? 0) > 0;
      const sel = ui.rival === id;
      const reward = r.reward ? item(r.reward)! : null;
      // V13: style tags (the Rival File's own labels), tinted by what kind of habit they describe
      const tagIds = rivalTags(r).slice(0, sel ? 3 : 2);
      const traits = tagIds.map((t) => `<span class="trait tg-${TAG_KIND[t] ?? 'pos'}">${esc(RIVAL_TAGS[t]?.label ?? t)}</span>`).join('');
      // V8 Rival Files: the selected card carries a Rival File button (a sibling: buttons cannot nest)
      if (sel) return `<div class="rc-wrap">${rivalCard(true)}<button class="btn btn-secondary btn-sm rf-open" data-sweep-layered data-act="rf-open:${id}" aria-label="Rival File: ${esc(r.name)}">${icon('info')}Rival File</button></div>`;
      return rivalCard(false);
      function rivalCard(sel: boolean): string {
      return `<button class="rival-card${sel ? ' sel' : ''}" data-act="rival:${id}" aria-pressed="${sel}">
        <span class="avatar lg" style="background-image:url('${art(r.portrait)}')"></span>
        <span class="rc-body"><span class="rc-name">${esc(r.name)}${beaten ? `<span class="chip open sm">${icon('check')}Beaten</span>` : `<span class="chip gold sm">New</span>`}</span><span class="rc-role">${esc(r.tag)}</span><span class="traits">${traits}</span>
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
  const rv = rival(ui.rival);
  return `<div class="screen has-nav has-cta"><div class="column">
    ${screenHeader({ title: 'Career', right: 'wallet', coins: s.coins })}
    <p class="screen-hint">Beat rivals for coins and XP. XP opens new venues; each cup is the final test.</p>
    ${slot('career-picker', s)}
    <h2 class="section-h">Rivals at ${esc(v.name)} <small class="tnum">${v.rivals.filter((id) => (s.rivalWins[id] ?? 0) > 0).length}/${v.rivals.length} beaten</small></h2>
    <div class="rival-list">${rivals}</div>
    ${cupCard}
    ${slot('career-venue', s)}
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
  const drillCard = (l: Lesson): string => {
    const open = isVenueOpen(s, l.venue);
    const rec = s.lessons[l.id];
    const isNext = next?.id === l.id;
    const state = rec?.cleared ? `<span class="chip open sm">${icon('check')}Cleared</span>` : isNext ? `<span class="chip gold sm">Up next</span>` : open ? `<span class="reward-pill tnum"><i class="coin sm"></i>${ECONOMY.academyFirst.coins}</span>` : `<span class="chip locked sm">${icon('lock')}<span class="tnum">${venue(l.venue).xp.toLocaleString()}</span> XP</span>`;
    return `<button class="drill${open ? '' : ' locked'}${isNext ? ' next' : ''}" data-act="${open ? `lesson:${l.id}` : 'noop'}" ${open ? '' : 'aria-disabled="true"'}>
          ${ballChip(lessonBall(l), !!rec?.cleared)}
          <span class="d-body"><b>${esc(l.name)}</b><small>${esc(l.text)}</small><small class="meta">${open ? esc(venue(l.venue).name) : `Opens with ${esc(venue(l.venue).name)}`}${l.precision === 'precise' ? ' · precise aim' : ''}${rec ? ` · ${rec.cleared ? 'cleared' : 'not yet'} · ${rec.tries} ${rec.tries === 1 ? 'try' : 'tries'}` : ''}</small></span>${state}
        </button>`;
  };
  // V10: each skill shows what is playable plus the next drill to open; everything later folds into one row
  const later: Lesson[] = [];
  const groups = CATS.map(([cat, name]) => {
    const ls = LESSONS.filter((l) => l.cat === cat);
    const open = ls.filter((l) => isVenueOpen(s, l.venue));
    const locked = ls.filter((l) => !isVenueOpen(s, l.venue)).sort((x, y) => venue(x.venue).xp - venue(y.venue).xp);
    later.push(...locked.slice(1));
    // up to four unfinished drills stay in view; cleared drills and the rest fold into one row per skill
    const todo = open.filter((l) => !s.lessons[l.id]?.cleared);
    const done = open.filter((l) => s.lessons[l.id]?.cleared);
    const shown = [...todo.slice(0, 4), ...locked.slice(0, 1)];
    const folded = [...todo.slice(4), ...done];
    const fold = folded.length
      ? `<details class="more-locked"><summary class="row-btn collapsed"><span class="rb-ico" aria-hidden="true">${icon(todo.length > 4 ? 'play' : 'check')}</span><span><b class="tnum">${folded.length} more ${folded.length === 1 ? 'drill' : 'drills'} in ${name}</b><small class="tnum">${done.length} cleared${todo.length > 4 ? ` · ${todo.length - 4} still to play` : ''}</small></span>${icon('right')}</summary><div class="more-body drill-list">${folded.map(drillCard).join('')}</div></details>`
      : '';
    return `<h2 class="section-h">${name} <small class="tnum">${done.length}/${ls.length}</small></h2><div class="drill-list stagger">${shown.map(drillCard).join('')}</div>${fold}`;
  }).join('');
  later.sort((x, y) => venue(x.venue).xp - venue(y.venue).xp);
  const firstLater = later[0] ? venue(later[0].venue) : null;
  const laterRow = later.length
    ? `<details class="more-locked"><summary class="row-btn collapsed"><span class="rb-ico" aria-hidden="true">${icon('lock')}</span><span><b class="tnum">${later.length} more drills</b><small>Next opens at ${esc(firstLater!.name)} (<span class="tnum">${firstLater!.xp.toLocaleString()}</span> XP)</small></span>${icon('right')}</summary><div class="more-body drill-list">${later.map(drillCard).join('')}</div></details>`
    : '';
  return `<div class="screen has-nav academy-scr"><div class="column">
    ${screenHeader({ title: 'Academy', back: 'nav:home' })}
    <div class="card acad-head">${medallion('academy', 'cap', 'acad-med')}<div><b class="tnum">${cleared} of ${LESSONS.length} drills cleared</b><small>One skill per drill. First clears pay ${ECONOMY.academyFirst.coins} coins and ${ECONOMY.academyFirst.xp} XP; retries are free.</small>${bar(cleared, LESSONS.length)}</div><div class="acad-actions">${next ? `<button class="btn btn-primary btn-sm" data-act="lesson:${next.id}" aria-label="${cleared ? 'Next drill' : 'Start'}: ${esc(next.name)}">${icon('play')}${cleared ? 'Next drill' : 'Start drills'}</button>` : ''}<button class="btn btn-secondary btn-sm" data-act="practice">${icon('cue')}Free practice</button><button class="btn btn-ghost btn-sm" data-act="nav:breaklab">${icon('target')}Break Lab</button></div></div>
    ${groups}
    ${laterRow}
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

/** V22: capped; an evicted preview is baked again when it is next shown */
const TRIM_PREVIEW = new BlobCache(48);
const TRIM_PENDING = new Map<string, Item>();
/** trims whose PNG is being encoded right now (the encode runs off the main thread) */
const TRIM_BUSY = new Set<string>();
let trimTimer = 0;
let lastInput = 0;
let inputWired = false;
/** true when no finger has touched, scrolled or wheeled the screen for `ms` (idle bakes wait for it) */
export function inputQuiet(ms = 500): boolean {
  if (!inputWired && typeof window !== 'undefined') {
    inputWired = true;
    const mark = (): void => {
      lastInput = performance.now();
    };
    for (const ev of ['touchstart', 'touchmove', 'pointerdown', 'wheel', 'scroll']) window.addEventListener(ev, mark, { passive: true, capture: true });
  }
  return performance.now() - lastInput >= ms;
}
/** V17 finishes are baked as a close-up of one corner (see bakeTrimCanvas) */
const isCloseTrim = (it: Item): boolean => !!it.pattern && (TRIM_FINISHES as readonly string[]).includes(it.pattern);
/** the same baked material the table uses, so preview and play match */
function bakeTrimCanvas(it: Item): HTMLCanvasElement {
  const c = it.colors!;
  // V17 finishes (burl, zebra, carbon, brushed, inlay, marble) are a material, which a thin rail on a whole-table
  // thumbnail cannot show: they are baked a little larger and cropped to one corner (pocket, cap, sights, both rails)
  const close = isCloseTrim(it);
  const look = { felt: '#137d73', feltDark: '#0d5c55', brass: false, trim: it.id === 'trim-classic' ? null : { wood: c.wood, wood2: c.wood2, metal: c.metal, dia: c.dia, sight: it.sight, cap: it.cap, finish: it.pattern } };
  if (!close) return bakeTable(0.5, look);
  // V22: only the corner is rasterised (the canvas is the crop), about a sixth of the full-table cost
  return bakeTable(0.8, look, { w: 0.4, h: 0.21 });
}
/** a swatch-sized stand-in in the trim's own rail colours while its preview bakes (no flat teal block) */
function trimPlaceholder(it: Item): string {
  const c = it.colors ?? {};
  const wood = c.wood ?? '#7d3a2a';
  const wood2 = c.wood2 ?? '#3f1914';
  const metal = c.metal ?? '#c8a47c';
  if (isCloseTrim(it)) {
    // one corner: pocket and cap top left, the two rails along the top and left, cloth inside
    return `background:radial-gradient(circle at 11% 20%,#07050a 0 8%,${metal} 8.5% 11%,transparent 11.5%),linear-gradient(180deg,${wood} 0 24%,${wood2} 24% 29%,transparent 29%),linear-gradient(90deg,${wood} 0 13%,${wood2} 13% 16%,#137d73 16%)`;
  }
  // the whole table: a rail frame around the cloth
  return `background:linear-gradient(#137d73,#0f6a62) center/84% 70% no-repeat,linear-gradient(160deg,${wood},${wood2});border-radius:10px`;
}
/** distance in px from the viewport to an element (0 when any of it is on screen), Infinity when not laid out */
function offScreenBy(el: Element, vh: number): number {
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return Infinity;
  return r.bottom < 0 ? -r.bottom : r.top > vh ? r.top - vh : 0;
}
/**
 * Baking a trim preview (a table render plus a PNG encode) used to run inside the Club/Shop render, a
 * 100+ ms stall on the first visit. A screen now draws the card with a placeholder and the baked
 * image is swapped in from idle time, one trim per task; prewarmTrimArt() does the same ahead of time.
 * V13: the PNG is encoded with toBlob (off the main thread; the sync toDataURL cost 70 ms a trim at 4x CPU).
 * V22: a swatch on or near the screen is baked even while a finger scrolls (nearest first: a trim tab used to stay
 * blank for a whole scroll); only ahead-of-time work waits for a still moment and for a tab switch to finish.
 */
function pumpTrims(): void {
  trimTimer = 0;
  // never during a match or the intro: those frames belong to the table
  if (typeof document !== 'undefined' && document.querySelector('.match, .title-screen')) {
    trimTimer = window.setTimeout(pumpTrims, 2000);
    return;
  }
  if (!TRIM_PENDING.size) return;
  // the waiting swatch nearest the screen
  const vh = window.innerHeight || 800;
  let pick: string | undefined;
  let best = Infinity;
  for (const el of document.querySelectorAll<HTMLElement>('.trim-sw[data-trim]')) {
    const id = el.dataset.trim ?? '';
    if (!TRIM_PENDING.has(id) || el.closest('.leaving')) continue;
    const d = offScreenBy(el, vh);
    if (d < best) {
      best = d;
      pick = id;
    }
  }
  if (best > vh) {
    // ahead-of-time work: waits out a tab switch, and a finger on the list
    if (menuBusy()) {
      trimTimer = window.setTimeout(pumpTrims, 900);
      return;
    }
    if (!inputQuiet(500)) {
      trimTimer = window.setTimeout(pumpTrims, 250);
      return;
    }
    pick ??= TRIM_PENDING.keys().next().value;
  }
  const it = pick === undefined ? undefined : TRIM_PENDING.get(pick);
  if (!it || pick === undefined) return;
  const id = pick;
  TRIM_PENDING.delete(id);
  TRIM_BUSY.add(id);
  const finish = (u: string): void => {
    TRIM_BUSY.delete(id);
    TRIM_PREVIEW.set(id, u);
    if (u) {
      document.querySelectorAll<HTMLElement>('.trim-sw[data-trim]').forEach((el) => {
        if (el.dataset.trim !== id) return;
        el.style.background = '';
        el.style.borderRadius = '';
        el.style.backgroundImage = `url('${u}')`;
      });
    }
    if (TRIM_PENDING.size) queueTrims(best <= vh);
  };
  try {
    const cv = bakeTrimCanvas(it);
    // a blob: URL keeps the multi-hundred-KB PNG out of every Club render's HTML string
    const encode = (): void => {
      try {
        if (typeof cv.toBlob === 'function' && typeof URL?.createObjectURL === 'function') cv.toBlob((b) => finish(b ? URL.createObjectURL(b) : ''), 'image/png');
        else finish(toBlobUrl(cv.toDataURL('image/png')));
      } catch {
        finish('');
      }
    };
    // V22: the canvas is rasterised and read back inside toBlob, so that runs in an idle task of its own rather than
    // stacking onto the table draw (together they made the Club's idle long tasks)
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(encode, { timeout: best <= vh ? 100 : 300 });
    else encode();
  } catch {
    finish('');
  }
}
/** `soon`: a swatch on screen is waiting, so the next bake does not wait for a fully idle frame */
function queueTrims(soon = false): void {
  if (trimTimer || typeof window === 'undefined') return;
  inputQuiet();
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  trimTimer = ric ? ric(pumpTrims, { timeout: soon ? 120 : 400 }) : window.setTimeout(pumpTrims, 40);
}
/** bake the Club's trim previews in idle time so a first visit finds them ready */
export function prewarmTrimArt(items: readonly Item[]): void {
  for (const it of items) if (it.slot === 'trim' && !TRIM_PREVIEW.has(it.id) && !TRIM_BUSY.has(it.id)) TRIM_PENDING.set(it.id, it);
  if (TRIM_PENDING.size) queueTrims();
}
function trimPreview(it: Item): string {
  const u = TRIM_PREVIEW.get(it.id);
  // a close-up of one corner: rail material, pocket cap and sights are what trim changes
  if (u === undefined) {
    if (!TRIM_BUSY.has(it.id)) TRIM_PENDING.set(it.id, it);
    queueTrims(true);
    return `<span class="trim-sw full" data-trim="${esc(it.id)}" style="${trimPlaceholder(it)}" role="img" aria-label="${esc(it.name)} table trim"></span>`;
  }
  return u ? `<span class="trim-sw full" style="background-image:url('${u}')" role="img" aria-label="${esc(it.name)} table trim"></span>` : `<span class="felt-sw" style="background:#137d73;border-color:${it.colors?.wood}"></span>`;
}

/** player-card emblem/frame preview: a small card in the item's colours (no image assets needed) */
function cardSwatch(it: Item): string {
  const c = it.colors ?? {};
  const a = c.a ?? '#c9bde6';
  const b = c.b ?? '#2e214b';
  const hi = c.c ?? '#fff2d8';
  const art = cardArt(it.slot, it.pattern, a, b, hi, it.id);
  if (art) return `<span class="card-sw ${it.slot} art" role="img" aria-label="${esc(it.name)} ${it.slot === 'emblem' ? 'emblem' : 'card frame'}">${art}</span>`;
  return it.slot === 'emblem'
    ? `<span class="card-sw emblem" style="--a:${a};--b:${b};--c:${hi}" role="img" aria-label="${esc(it.name)} emblem"><i></i></span>`
    : `<span class="card-sw frame" style="--a:${a};--b:${b};--c:${hi}" role="img" aria-label="${esc(it.name)} card frame"><i></i></span>`;
}

/** the cloth weave as a CSS background layer for a felt swatch (the table's own tile, drawn 3x so it reads at thumbnail size) */
const WEAVE_BG = new Map<string, string>();
/** bake every cloth weave in idle time, one per task, so a first visit to the Cloth shelf or Locker finds them ready */
export function prewarmWeaves(items: readonly Item[]): void {
  if (typeof window === 'undefined') return;
  const todo = [...new Set(items.filter((it) => it.slot === 'felt' && it.pattern).map((it) => it.pattern!))].filter((w) => !WEAVE_BG.has(w));
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  const step = (): void => {
    const w = todo.shift();
    if (w === undefined) return;
    weaveBg(w);
    if (todo.length) ric ? ric(step, { timeout: 1000 }) : window.setTimeout(step, 60);
  };
  if (todo.length) ric ? ric(step, { timeout: 1000 }) : window.setTimeout(step, 60);
}
function weaveBg(weave?: string): string {
  if (!weave || typeof document === 'undefined') return '';
  let u = WEAVE_BG.get(weave);
  if (u !== undefined) return u;
  u = '';
  try {
    const t = weaveTile(weave);
    if (t) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = t.width;
      const g = cv.getContext('2d')!;
      for (let i = 0; i < 3; i++) g.drawImage(t, 0, 0);
      u = `url('${toBlobUrl(cv.toDataURL('image/png'))}') 0 0/${t.width}px ${t.width}px,`;
    }
  } catch {
    u = '';
  }
  WEAVE_BG.set(weave, u);
  return u;
}

/**
 * A chalk cube in a colour (V22): every chalk swatch in the game is this markup; v22-art.css draws the cube
 * (lit top face, cup recess, shaded front) from the inline background, and each place only sizes it.
 */
export function chalkSwatch(color: string, label: string): string {
  return `<span class="chalk-sw" role="img" aria-label="${esc(label)}" style="background:linear-gradient(135deg,color-mix(in srgb,${color} 70%,#fff),${color})"></span>`;
}
/** a ferrule on a short cue end: tip, the ferrule in its colour, then the maple shaft */
export function ferruleSwatch(color: string, label: string, tip = '#3f78c8'): string {
  return `<span class="cue-mini" role="img" aria-label="${esc(label)}" style="background:linear-gradient(90deg,${tip} 0 6%,${color} 6% 22%,#f0d9a8 22%)"></span>`;
}

export function swatch(it: Item): string {
  if (it.slot === 'cue') return cueSvg(it);
  if (it.slot === 'trim') return trimPreview(it);
  if (it.slot === 'emblem' || it.slot === 'frame') return cardSwatch(it);
  if (it.slot === 'felt' && it.colors) return `<span class="felt-sw" style="background:${weaveBg(it.pattern)}${it.colors.felt}"><i style="background:#f5c400"></i><i style="background:linear-gradient(180deg,#f7f3e8 30%,#1f4fc8 30% 70%,#f7f3e8 70%)"></i><i style="background:#151319"></i></span>`;
  if (it.slot === 'balls') return `<span class="felt-sw ball-sw" style="background:#1f5f58" role="img" aria-label="${esc(it.name)} ball set: 1, 10 and 8"><canvas class="ball-sw-cv" data-set="${esc(it.id)}" aria-hidden="true"></canvas></span>`;
  if (it.slot === 'sign') return `<img src="${art('wall_sign')}" alt="" class="sw-img">`;
  if (it.slot === 'prop' && it.art) return `<img src="${art(it.art)}" alt="" class="sw-img">`;
  if (it.slot === 'shelf') return `<span class="shelf-sw"><i class="trophy"></i><i class="trophy silver"></i></span>`;
  // V10: chalk and ferrule swatches show the item's own color (colors.tip / colors.ferrule)
  if (it.slot === 'ferrule') return ferruleSwatch(it.colors?.ferrule ?? '#d9b36a', `${it.name} ferrule`);
  if (it.slot === 'chalk') return chalkSwatch(it.colors?.tip ?? '#d9b36a', `${it.name} chalk`);
  if (it.slot === 'rail') return `<span class="felt-sw" style="background:#137d73;border-color:#d9b36a"></span>`;
  return '';
}

// ---------------------------------------------------------------- Club Locker (V14 picker, V16 setup stage: docs/V16_LOCKER.md)
/** slot glyphs (24 box, currentColor), the same shapes as the Shop's shelves */
const LOCKER_ICON: Record<string, string> = {
  more: '<circle cx="5.5" cy="12" r="2.3" fill="currentColor"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/><circle cx="18.5" cy="12" r="2.3" fill="currentColor"/>',
};
const lockerIcon = (k: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${LOCKER_ICON[k]}</svg>`;
const CLASSIC_TRIM = { wood: '#7a3e3a', wood2: '#4a2026', metal: '#c9a27a', dia: '#f4e3c3' };
const hexOr = (v: string | undefined, d: string): string => (v && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d);

/** a tile's art: the cue itself, three real balls (painted lazily by features/locker), or the item's swatch */
function lockerArt(it: Item, lazy = false): string {
  // tiles past the first screenful load lazily: a veteran owns 200 cues and an SVG cue image is decoded on the main thread
  if (it.slot === 'cue') return lazy ? cueSvg(it).replace('<img ', '<img loading="lazy" ') : cueSvg(it);
  if (it.slot === 'balls') return `<span class="lk-balls" role="img" aria-label="${esc(it.name)}: 1, 10 and 8"><canvas class="sp-ball-cv" data-set="${esc(it.id)}" aria-hidden="true"></canvas></span>`;
  return swatch(it);
}

/** what a tile says under its name (tier, Equipped, or a price chip), and its accessible label */
export function lockerTileState(s: SaveData, it: Item): { eq: boolean; owned: boolean; html: string; label: string } {
  const st = itemState(s, it);
  // V20: a Cue Studio design (cs-N) is tagged Custom
  const tier = /^cs-\d$/.test(it.id) ? 'Custom' : TIER_LABEL[lockerTier(it)];
  const eq = st.cls === 'eq';
  const owned = eq || st.cls === 'own';
  if (eq) return { eq, owned, html: `<em class="lk-eqb">${icon('check')}${esc(st.label)}</em>`, label: `${it.name}, ${tier}, ${st.label.toLowerCase()}${st.action === 'noop' ? '' : '. Tap to remove'}` };
  if (owned) return { eq, owned, html: `<em class="lk-tl">${tier}</em>`, label: `${it.name}, ${tier}. Tap to ${st.actionLabel.toLowerCase()}` };
  const coins = `<i class="coin sm" aria-hidden="true"></i>${it.price.toLocaleString()}`;
  if (st.cls === 'locked') return { eq, owned, html: `<em class="lk-price lock tnum">${icon('lock')}${it.price > 0 ? it.price.toLocaleString() : ''}</em>`, label: `${it.name}, ${tier}, not owned. ${st.label}. ${st.note}` };
  if (it.price > 0) return { eq, owned, html: `<em class="lk-price tnum${s.coins < it.price ? ' short' : ''}">${coins}</em>`, label: `${it.name}, ${tier}, ${it.price.toLocaleString()} coins. Opens the Shop` };
  const how = it.earn?.text ?? it.desc;
  return { eq, owned, html: `<em class="lk-price earn">${icon('trophy')}Earn</em>`, label: `${it.name}, not owned. Earn it: ${how}` };
}

/** one card in the picker: owned ones equip in place on tap, the rest open the Shop sheet (or how to earn them) */
export function lockerTile(s: SaveData, it: Item, lazy = false): string {
  const t = lockerTileState(s, it);
  return `<button class="lk-tile s-${it.slot} t-${lockerTier(it)}${t.eq ? ' eq' : ''}${t.owned ? '' : ' get'}" data-id="${esc(it.id)}" data-slot="${it.slot}" data-act="lk-tap:${esc(it.id)}"${t.owned ? ` aria-pressed="${t.eq}"` : ''} aria-label="${esc(t.label)}">
    <span class="lk-art">${lockerArt(it, lazy)}</span><span class="lk-nm">${esc(it.name)}</span><span class="lk-st">${t.html}</span>
  </button>`;
}

/** the CSS variables the setup stage and the slot thumbnails paint with: the cloth and the trim's woods and metal */
export function lockerStageVars(s: SaveData): string {
  const f = item(s.equipped.felt ?? '')?.colors ?? {};
  const tr = item(s.equipped.trim ?? '');
  const t = tr?.slot === 'trim' && tr.colors ? tr.colors : CLASSIC_TRIM;
  const metal = s.equipped.rail === 'brass-rail' && (!tr || tr.id === 'trim-classic') ? '#e6c36a' : hexOr(t.metal, CLASSIC_TRIM.metal);
  return `--felt:${hexOr(f.felt, '#137d73')};--felt-d:${hexOr(f.dark, '#0d5c55')};--wood:${hexOr(t.wood, CLASSIC_TRIM.wood)};--wood2:${hexOr(t.wood2, CLASSIC_TRIM.wood2)};--metal:${metal};--dia:${hexOr(t.dia, CLASSIC_TRIM.dia)}`;
}
/** the equipped cloth as a background (its weave tile over its colour) */
export const lockerCloth = (s: SaveData): string => `${weaveBg(item(s.equipped.felt ?? '')?.pattern)}var(--felt)`;
const eqName = (s: SaveData, sl: Item['slot'], d: string): string => item(s.equipped[sl] ?? d)?.name ?? '';

/**
 * "Your setup": the whole loadout together, a little table with the player's cloth, rails, balls and cue. It is
 * layers (CSS for cloth and trim, an image for the cue, one canvas for the balls) so an equip repaints only the
 * layer that changed (features/locker.ts).
 */
export const lockerStageLabel = (s: SaveData): string =>
  `Your setup: ${eqName(s, 'cue', 'cue-house')} cue, ${eqName(s, 'balls', 'balls-classic')} balls, ${eqName(s, 'felt', 'felt-teal')} cloth, ${eqName(s, 'trim', 'trim-classic')} trim`;
export function lockerStage(s: SaveData): string {
  const cue = item(s.equipped.cue ?? 'cue-house') ?? item('cue-house')!;
  const balls = s.equipped.balls ?? 'balls-classic';
  return `<section class="lk-stage" style="${lockerStageVars(s)}" aria-label="${esc(lockerStageLabel(s))}">
    <div class="lk-table" aria-hidden="true"><div class="lk-cloth" style="background:${lockerCloth(s)}"></div><i class="lk-pk a"></i><i class="lk-pk b"></i><i class="lk-pk c"></i><i class="lk-pk d"></i><i class="lk-pk e"></i><i class="lk-pk f"></i>
      <canvas class="lk-st-balls" data-set="${esc(balls)}"></canvas><span class="lk-st-cue">${cueSvg(cue)}</span><i class="lk-lamp"></i></div>
    <span class="lk-stage-k">Your setup</span>
    <button class="lk-studio" data-act="nav:studio" aria-label="Try looks on your table in the Studio">${icon('brush')}<span>Studio</span></button>
  </section>`;
}

/** a slot tab's thumbnail of what is equipped there */
export function lockerThumb(s: SaveData, id: string): string {
  if (id === 'cue') return `<span class="lk-th-cue">${cueSvg(item(s.equipped.cue ?? 'cue-house') ?? item('cue-house')!)}</span>`;
  if (id === 'balls') return `<canvas class="lk-th-ball" data-set="${esc(s.equipped.balls ?? 'balls-classic')}"></canvas>`;
  if (id === 'felt') return `<span class="lk-th-felt" style="background:${lockerCloth(s)}"></span>`;
  if (id === 'trim') return `<span class="lk-th-trim"><i></i></span>`;
  const em = item(s.equipped.emblem ?? '');
  return em ? swatch(em) : lockerIcon('more');
}
export function lockerSlotLabel(s: SaveData, id: string): string {
  const gg = lockerGroupById(id);
  return gg && MAIN_GROUPS.includes(gg.id) ? `${gg.name}: ${eqName(s, gg.slots[0], '') || 'none'}` : 'More: card, room and extras';
}
function lockerSlots(s: SaveData, g: LockerGroup): string {
  const isMore = MORE_GROUPS.includes(g.id);
  const tabs = [...MAIN_GROUPS, 'more' as const]
    .map((id) => {
      const on = id === 'more' ? isMore : id === g.id;
      const gg = id === 'more' ? null : lockerGroupById(id)!;
      return `<button class="lk-slot s-${id}${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-act="lk-slot:${id}" aria-label="${esc(lockerSlotLabel(s, id))}"><span class="lk-th">${lockerThumb(s, id)}</span><b>${gg ? gg.name : 'More'}</b></button>`;
    })
    .join('');
  return `<div class="lk-slots" role="tablist" aria-label="What to change" style="${lockerStageVars(s)}">${tabs}</div>`;
}

/** the picker for one group: yours (equipped first, tap to equip), then the Get more shelf and saved looks */
export function lockerPicker(s: SaveData, g: LockerGroup): string {
  const sub = MORE_GROUPS.includes(g.id)
    ? `<div class="lk-sub" role="tablist" aria-label="More slots">${MORE_GROUPS.map((id) => `<button class="${id === g.id ? 'on' : ''}" role="tab" aria-selected="${id === g.id}" data-act="lk-slot:${id}">${esc(lockerGroupById(id)!.name)}</button>`).join('')}</div>`
    : '';
  const L = lockerLayout(s, g, 'owned');
  const plural = pluralOf(g);
  let n = 0;
  const grid = (items: Item[]): string => `<div class="lk-grid">${items.map((i) => lockerTile(s, i, n++ >= 24)).join('')}</div>`;
  // a short collection reads as one grid; a long one gets tier headers after the equipped row
  const flat = L.owned <= 9;
  const mine = !L.owned
    ? `<p class="lk-none">No ${esc(plural)} yet. Get one below.</p>`
    : flat
      ? grid([...L.lead, ...L.sections.flatMap((x) => x.items)])
      : TIER_ORDER.map((tier) => {
          // the equipped card leads its own tier group (the stage already shows the whole setup)
          const x = L.sections.find((y) => y.tier === tier);
          const items = [...L.lead.filter((i) => lockerTier(i) === tier), ...(x?.items ?? [])];
          return items.length ? `<section class="lk-sec" aria-label="${TIER_LABEL[tier]}"><h4 class="lk-h t-${tier}">${TIER_LABEL[tier]}<small class="tnum">${x?.owned ?? items.length}</small></h4>${grid(items)}</section>` : '';
        }).join('');
  const hint = g.id === 'felt' && s.equipped.felt !== 'felt-teal' && s.owned.includes('felt-teal') ? `<button class="lk-link lk-hint" data-act="lk-tap:felt-teal">Use Classic Teal (clearest balls)</button>` : '';
  const sug = lockerSuggest(s, g, 6);
  const shop = `<button class="lk-link" data-act="lk-shop:${g.shop}">Shop all ${g.shop === 'extras' ? 'extras' : esc(plural)}${icon('right')}</button>`;
  const more = `<section class="lk-more" aria-label="Get more ${esc(plural)}"><div class="lk-ph"><h3>Get more</h3>${shop}</div>${sug.length ? grid(sug) : `<p class="lk-none">You own every ${esc(g.noun)} the Pro Shop sells.</p>`}</section>`;
  const los = [0, 1, 2].map((i) => s.loadouts[i]).map((lo, i) => (lo ? `<button class="lk-lo" data-act="st-lo-apply:${i}" aria-label="Wear saved look ${esc(lo.name)}">${icon('check')}<span>${esc(lo.name)}</span></button>` : '')).join('');
  const free = [0, 1, 2].find((i) => !s.loadouts[i]);
  const save = free !== undefined ? `<button class="lk-lo add" data-act="st-lo-save:${free}"><b aria-hidden="true">+</b><span>Save current look</span></button>` : `<button class="lk-lo add" data-act="nav:studio">${icon('brush')}<span>Manage looks</span></button>`;
  return `${sub}<section class="lk-mine" aria-label="Your ${esc(plural)}"><div class="lk-ph"><h3>Your ${esc(plural)} <small class="tnum">${L.owned}</small></h3>${L.owned > 1 ? '<span class="lk-tip">Tap to equip</span>' : ''}</div>${hint}${g.id === 'cue' ? slot('lk-cue-top', s) : ''}${mine}</section>
    ${more}${slot('club-ah', s)}
    <section class="lk-looks" aria-label="Saved looks"><div class="lk-ph"><h3>Saved looks</h3></div><div class="lk-los">${los}${save}</div></section>`;
}

function locker(s: SaveData, ui: ClubUi): string {
  const g = resolveGroup(ui.filter, ui.sel);
  return `<div class="lk" data-group="${g.id}">
    <div class="lk-top">${lockerStage(s)}${lockerSlots(s, g)}</div>
    <div class="lk-scroll" role="tabpanel" aria-label="${esc(g.name)}" data-key="${scrollKey(g.id, 'owned')}">${lockerPicker(s, g)}</div>
  </div>`;
}

export function clubScreen(s: SaveData, ui: ClubUi): string {
  // V10: the Club is the Locker (only what you own, by slot), plus Goals and Trophies. Buying lives in the Shop.
  const tab = ui.tab === 'goals' || ui.tab === 'trophies' ? ui.tab : 'locker';
  const tabs: [string, string][] = [['locker', 'Locker'], ['goals', 'Goals'], ['trophies', 'Trophies']];
  const tabBar = `<div class="tabs" role="tablist" aria-label="Club sections">${tabs.map(([t, n]) => `<button class="tab${tab === t ? ' on' : ''}" role="tab" aria-selected="${tab === t}" data-act="tab:${t}">${n}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'locker') body = locker(s, ui);
  else if (tab === 'goals') {
    body =
      GOALS.map((g) => {
        const v = goalView(s, g.id)!;
        if (!v.available && g.kind === 'ledger') return '';
        const pinned = s.pin === g.id;
        const rw = item(g.reward);
        const owned = !!rw && s.owned.includes(rw.id);
        const equipped = !!rw && s.equipped[rw.slot] === rw.id;
        let act: string;
        if (g.kind === 'coins' && rw && !owned && v.available && s.coins >= rw.price && rw.price > 0) act = `<button class="btn btn-primary btn-sm" data-act="buy-equip:${rw.id}">Buy · ${rw.price}</button>`;
        else if (rw && owned && !equipped && rw.slot === 'sign') act = `<button class="btn btn-secondary btn-sm" data-act="apply-sign">Hang it</button>`;
        else if (rw && owned && !equipped && (g.kind === 'coins' || g.kind === 'racks' || g.kind === 'track')) act = `<button class="btn btn-secondary btn-sm" data-act="equip:${rw.id}">${rw.slot === 'cue' ? 'Equip' : rw.slot === 'shelf' ? 'Place' : 'Use'}</button>`;
        else if (v.done) act = `<span class="chip open sm">${icon('check')}Done</span>`;
        else if (!v.available) act = `<span class="chip locked sm">${icon('lock')}${esc(venue(g.venue).name)}</span>`;
        else act = pinned ? `<button class="btn btn-ghost btn-sm" data-act="pin:none" aria-pressed="true">${icon('target')}Pinned</button>` : `<button class="btn btn-secondary btn-sm" data-act="pin:${g.id}">Pin</button>`;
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
  return `<div class="screen has-nav club${tab === 'locker' ? ' lk-on' : ''}"><div class="column">
    ${screenHeader({ title: 'My Club', right: 'wallet', coins: s.coins })}
    ${tabBar}
    ${body}
  </div>${bottomNav('club')}</div>`;
}

// ---------------------------------------------------------------- settings
function seg(name: string, value: string, opts: [string, string][]): string {
  return `<div class="seg" role="radiogroup" aria-label="${name}">${opts.map(([v, l]) => `<button role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-act="set:${name}:${v}">${l}</button>`).join('')}</div>`;
}

/** a boolean setting as a switch (right = on); `invert` for settings stored as their opposite (Sound = !muted) */
function toggle(name: string, label: string, on: boolean, invert = false): string {
  const next = invert ? String(on) : String(!on);
  return `<div class="set-row"><label id="sw-${name}">${label}</label><button class="switch" role="switch" aria-checked="${on}" aria-labelledby="sw-${name}" aria-label="${esc(label)}" data-act="set:${name}:${next}"></button></div>`;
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

/** V23: a Settings group header: an icon chip, the name and a one-line summary */
function setH(ic: string, name: string, sub: string, cls = ''): string {
  return `<h2 class="section-h set-h${cls}"><span class="set-ic" aria-hidden="true">${icon(ic)}</span><span class="set-ht">${name}${sub ? `<small>${sub}</small>` : ''}</span></h2>`;
}

export function settingsScreen(s: SaveData, info: { storageOk: boolean; cloud?: string; commit: string; target: string; exportText: string | null; msg: string; audio: string }): string {
  const st = s.settings;
  return `<div class="screen settings has-nav"><div class="column">
    ${screenHeader({ title: 'Settings', back: 'back' })}
    ${setH('cue', 'Controls', 'Aim, power and pace')}
    <div class="card set-card">
      <div class="set-row"><label>Shot control</label>${seg('input', st.input, [['pull', 'Pull strip'], ['shoot', 'Power + Shoot']])}</div>
      <p class="muted small preview">${st.input === 'pull' ? 'Pull the power strip down and let go to shoot. Slide sideways or back to the top to cancel. Aim by dragging anywhere on the table (slow drags are finer) or tap a ball to aim straight at it.' : 'Set power on the strip, then press Shoot. Nothing fires until you press it.'}</p>
      <div class="set-row"><label>Controls side</label>${seg('hand', st.hand, [['left', 'Left'], ['right', 'Right']])}</div>
      <div class="set-row"><label>Aim guide</label>${seg('guide', st.guide, [['full', 'Full'], ['short', 'Short'], ['pro', 'Pro']])}</div>
      <div class="set-row"><label>Rival pace</label>${seg('rivalPace', st.rivalPace, [['quick', 'Quick'], ['normal', 'Normal']])}</div>
      ${toggle('haptics', 'Haptics', !!st.haptics)}
    </div>
    ${setH('eye', 'Display', 'Motion, quality and clarity')}
    <div class="card set-card">
      <div class="set-row"><label>Motion</label>${seg('motion', st.motion, [['system', 'System'], ['reduced', 'Reduced'], ['full', 'Full']])}</div>
      <div class="set-row"><label>Quality</label>${seg('quality', st.quality, [['auto', 'Auto'], ['high', 'High'], ['low', 'Battery']])}</div>
      ${toggle('clarity', 'Table Clarity', !!st.clarity)}
      <p class="muted small preview">Bolder ball outlines, ringed stripes and darker numbers, plus a higher-contrast aim guide. Works with every ball set and cloth.</p>
      ${toggle('showStats', 'Performance stats', !!st.showStats)}
      ${slot('settings-display', s)}
    </div>
    ${setH('sound', 'Audio', 'Music, effects and voice')}
    <div class="card set-card audio-card${st.muted ? ' is-muted' : ''}">
      ${toggle('muted', 'Sound', !st.muted, true)}
      ${toggle('mixAudio', 'Keep my music playing', !!st.mixAudio)}
      <p class="muted small preview">${st.mixAudio ? 'Apple Music, podcasts and other apps keep playing. The game\'s own music pauses; effects and ambience play over yours. Your silent switch mutes the game.' : 'The game plays its own music and takes over your phone\'s audio, even with the silent switch on.'}</p>
      ${slider('music', 'Music', st.music)}
      ${slider('sfx', 'Effects', st.sfx)}
      ${slider('ambience', 'Ambience', st.ambience)}
      <p class="muted small preview audio-state">${info.audio}</p>
      ${toggle('voice', 'Coach voice', !!st.voice)}
      <button class="row-btn set-link" data-act="now-playing"><span class="rb-ico" aria-hidden="true">${icon('note')}</span><span><b>Music and credits</b><small>Preview every track</small></span>${icon('right')}</button>
    </div>
    ${setH('shield', 'Save', 'Where your progress lives')}
    <div class="card set-card">
      <div class="set-row"><label>Progress</label><span class="muted small">${progressNote(info.storageOk, info.cloud)}</span></div>
      <div class="set-row set-btns"><button class="btn btn-secondary btn-sm" data-act="export">Export save</button><button class="btn btn-secondary btn-sm" data-act="import">Import save</button></div>
      ${info.exportText !== null ? `<textarea id="savebox" aria-label="Save code">${esc(info.exportText)}</textarea><p class="muted small">Copy this code to move progress between the hosted game and the mobile file, or paste a code and press Import.</p>` : ''}
      ${info.msg ? `<p class="muted small warn">${esc(info.msg)}</p>` : ''}
    </div>
    ${setH('info', 'Help', 'Rules and the tutorial')}
    <div class="card set-card set-list">
      <button class="row-btn set-link" data-act="rules"><span class="rb-ico" aria-hidden="true">${icon('info')}</span><span><b>Rules of 8-ball</b><small>Fouls, the break and calling the 8</small></span>${icon('right')}</button>
      <button class="row-btn set-link" data-act="tutorial-replay"><span class="rb-ico" aria-hidden="true">${icon('cap')}</span><span><b>Replay the tutorial</b><small>A short rack with Velvet</small></span>${icon('right')}</button>
    </div>
    ${setH('retry', 'Danger zone', '', ' is-danger')}
    <div class="card set-card set-list is-danger">
      <button class="row-btn set-link danger" data-act="reset"><span class="rb-ico" aria-hidden="true">${icon('retry')}</span><span><b>Reset progress</b><small>Erases coins, XP, items and records. Asks first.</small></span>${icon('right')}</button>
    </div>
    <p class="foot-note">Rackside ${esc(info.target)} build · ${esc(info.commit)}</p>
  </div>${bottomNav('play')}</div>`;
}

// ---------------------------------------------------------------- results
/** level progress for Results: fills from where this result started to where it ended */
function levelStrip(r: ResultSummary): string {
  if (!r.xp) return '';
  const lv = levelInfo(r.xpAfter);
  if (lv.next === null) {
    // V10: past the last level, XP fills Club Mastery stars instead
    const m = masteryInfo(r.xpAfter);
    const into = Math.max(0, Math.min(100, (m.into / m.need) * 100));
    const from = masteryStars(r.xpBefore) < m.stars ? 0 : Math.max(0, Math.min(100, ((m.into - (r.xpAfter - r.xpBefore)) / m.need) * 100));
    return `<div class="lv-strip mastery"><span class="lv-badge sm tnum">${lv.level}</span><span class="lv-text"><b class="tnum">${icon('star')}Club Mastery${m.stars ? ` · ${m.stars} ${m.stars === 1 ? 'star' : 'stars'}` : ''}</b><small class="tnum">${(m.need - m.into).toLocaleString()} XP to the next star</small><span class="bar"><i data-from="${from.toFixed(1)}" data-fill="${into.toFixed(1)}" style="width:${into.toFixed(1)}%"></i></span></span></div>`;
  }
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
  // V10: a concession pays nothing, so it shows no zero tiles and no "losses still pay" line
  const conceded = r.outcome === 'conceded';
  const tip = conceded ? 'Finish a rack, even a losing one, and it pays coins and XP.' : r.tip;
  const gains = conceded && !r.coins && !r.xp ? '' : `<div class="gains"><div class="gain card"><i class="coin lg"></i><span><span class="big tnum" data-count="${r.coins}" data-prefix="+">+${r.coins}</span><span class="lbl">Coins</span></span></div><div class="gain card"><i class="xp lg">XP</i><span><span class="big tnum" data-count="${r.xp}" data-prefix="+">+${r.xp}</span><span class="lbl">XP</span></span></div></div>${levelStrip(r)}`;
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
    feature = `<div class="card feature hl venue-new"><span class="thumb" style="background:${bg(v.art)}"></span><div class="hero-text"><span class="kicker">${more.length ? `${opened.length} venues unlocked` : 'Venue unlocked'}</span><b>${opened.map((x) => esc(x.name)).join(' and ')}</b><span class="muted small">${esc(v.opens)}${more.map((x) => ` ${esc(x.opens)}`).join('')}</span></div></div>`;
    featureAct = opened.map((x, i) => `<button class="btn ${i ? 'btn-ghost' : 'btn-primary'}" data-act="visit:${x.id}">Visit ${esc(x.name)} ${icon('right')}</button>`).join('');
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
  // (a finished daily quest has its own button below the feature card, so it is not repeated here)
  if (r.levelAfter && r.levelBefore && r.levelAfter > r.levelBefore && !feature.includes('Level up')) details.push(`Level ${r.levelAfter} reached`);
  // primary and paths
  let primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next rack</button>`;
  if (r.cup && !r.cup.over) primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next cup rack</button>`;
  if (r.kind === 'night') primary = `<button class="btn btn-primary" data-act="again">${icon('retry')}Play again</button>`;
  if (r.kind === 'lesson') primary = r.outcome === 'cleared' ? `<button class="btn btn-primary" data-act="next-lesson">${icon('play')}Next drill</button>` : `<button class="btn btn-primary" data-act="again">${icon('retry')}Retry</button>`;
  if (!featureAct && !s.pin && suggestedGoal(s) && r.kind === 'rack') featureAct = `<button class="btn btn-secondary" data-act="pin:${suggestedGoal(s)}" aria-label="Pin goal: ${esc(goal(suggestedGoal(s)!)!.name)}. Home tracks it">${icon('target')}Set goal: ${esc(goal(suggestedGoal(s)!)!.name)}</button>`;
  const clubPrice = item('cue-club-colors')?.price ?? 200;
  if (!featureAct && s.coins >= clubPrice && !s.owned.includes('cue-club-colors')) featureAct = `<button class="btn btn-secondary" data-act="buy-equip:cue-club-colors">Buy Club Colors cue · ${clubPrice}</button>`;
  // headline: calm and specific (the table already shouted RACK WON)
  const head = r.kind === 'rack' ? (r.outcome === 'win' ? 'Victory' : r.outcome === 'conceded' ? 'Rack conceded' : 'Good game') : r.title;
  const progress = details.length
    ? `<section class="card progress-card"><h2 class="pc-h">This ${r.kind === 'lesson' ? 'drill' : r.kind === 'night' ? 'Night' : 'rack'}</h2><ul>${details.slice(0, 4).map((d) => `<li>${d}</li>`).join('')}</ul>${details.length > 4 ? `<details><summary>${details.length - 4} more</summary><ul>${details.slice(4).map((d) => `<li>${d}</li>`).join('')}</ul></details>` : ''}<p class="muted small tip">${esc(tip)}</p></section>`
    : `<p class="muted small center tip">${esc(tip)}</p>`;
  const back = r.kind === 'night' ? `<button class="btn btn-ghost btn-sm" data-act="nav:nights">${icon('star')}Nights</button>` : r.kind === 'lesson' ? `<button class="btn btn-ghost btn-sm" data-act="nav:academy">${icon('cap')}Academy</button>` : `<button class="btn btn-ghost btn-sm" data-act="nav:career">${icon('trophy')}Career</button>`;
  const review = canReview && r.kind !== 'night' && r.outcome !== 'conceded' ? `<button class="btn btn-ghost btn-sm" data-act="review">${icon('replay')}Replay</button>` : '';
  // V23: a warm gold mood for a win, a cool one for a loss; the wallet chip is where the won coins fly to
  const mood = won ? 'mood-win' : r.outcome === 'loss' || r.outcome === 'missed' ? 'mood-loss' : 'mood-even';
  const wallet = r.coins > 0 ? `<span class="res-wallet tnum" role="img" aria-label="${s.coins.toLocaleString()} coins"><i class="coin" aria-hidden="true"></i><span class="res-wallet-n" aria-hidden="true">${s.coins.toLocaleString()}</span></span>` : '';
  return `<div class="screen results has-foot ${mood}"><div class="column">
    <div class="hero" style="background:${bg(heroArt)};background-size:cover;background-position:center 40%">${won ? '<i class="res-rays" aria-hidden="true"></i>' : ''}<i class="res-ring" aria-hidden="true"></i>${wallet}<div class="res-head${won ? ' won' : ''}"><span class="kicker">${esc(r.kind === 'rack' ? (r.mode === 'cup' ? 'Cup rack' : rv ? `vs ${rv.name}` : 'Rack') : r.kind === 'lesson' ? 'Academy' : 'Club Night')}</span><h1>${esc(head)}</h1><p>${esc(r.detail)}</p></div></div>
    ${gains}
    ${slot('results-top', s, r)}
    ${feature}
    ${featureAct}
    ${r.daily?.length ? `<button class="btn btn-ghost daily-done" data-act="nav:quests">${icon('star')}Daily quest done · claim in Quests</button>` : ''}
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
    <ul class="terms"><li><b>Format</b><span>${esc(cupFormat(c.id))}</span></li><li><b>Guide</b><span>${c.guideMax === 'full' ? 'Any' : c.guideMax === 'short' ? 'Short at most' : 'Pro only (aim line)'}</span></li><li><b>Clock</b><span>${c.clock ? `${c.clock} s per shot` : 'None'}</span></li><li><b>Entry</b><span>Free. Each finished rack pays the normal award.</span></li><li><b>Title</b><span>${esc(c.trophyName)} and ${ECONOMY.cupFirstBonus} coins the first time${s.cupsWon.includes(c.id) ? ' (already won)' : ''}</span></li></ul>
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
  const row = (n: Night): string => {
    const open = s.xp >= n.xp;
    const rec = s.nights[n.id];
    const best = rec?.best ?? 0;
    const isNext = !run && next?.id === n.id;
    const status = !open ? `<span class="chip locked sm">${icon('lock')}${n.xp.toLocaleString()} XP</span>` : isNext && !rec ? `<span class="chip gold sm">Up next</span>` : starRow(best);
    return `<button class="drill night-row${open ? '' : ' locked'}${isNext ? ' next' : ''}" data-act="${open ? `night-sheet:${n.id}` : 'noop'}" ${open ? '' : 'aria-disabled="true"'}>
      <span class="badge${best >= 3 ? ' done' : ''}"><b>${NIGHTS.indexOf(n) + 1}</b></span>
      <span class="d-body"><b>${esc(n.name)}</b><small>${esc(n.theme)}</small><small class="meta">${esc(nightPrize(s, n))} · ${n.guideMax === 'full' ? 'Full guide' : n.guideMax === 'short' ? 'Short guide' : 'Pro guide'}${rec ? ` · ${rec.plays} ${rec.plays === 1 ? 'run' : 'runs'}` : ''}</small></span>${status}
    </button>`;
  };
  // V10: open Nights plus the next one to open; later Nights fold into one row
  const locked = NIGHTS.filter((n) => s.xp < n.xp);
  const list = [...openN, ...locked.slice(0, 1)].map(row).join('');
  const more = locked.slice(1);
  const moreRow = more.length
    ? `<details class="more-locked"><summary class="row-btn collapsed"><span class="rb-ico" aria-hidden="true">${icon('lock')}</span><span><b class="tnum">${more.length} more Night${more.length === 1 ? '' : 's'}</b><small>Next at <span class="tnum">${more[0].xp.toLocaleString()}</span> XP</small></span>${icon('right')}</summary><div class="more-body drill-list">${more.map(row).join('')}</div></details>`
    : '';
  // V22: one compact legend row (read-only), not chips that look tappable
  const tierChips = NIGHT_TIERS.map((t, i) => `<span class="nt-li t${i + 1}" role="listitem"><em aria-hidden="true">${'★'.repeat(i + 1)}</em><span class="sr-only">${i + 1} star${i ? 's' : ''}:</span><span class="nt-nm">${TIER[i + 1]}</span><b class="tnum"><i class="coin sm" aria-hidden="true"></i>${t.coins}</b></span>`).join('');
  const golds = NIGHTS.filter((n) => (s.nights[n.id]?.best ?? 0) >= 3).length;
  const stars = Object.values(s.nights).reduce((a, r) => a + (r?.best ?? 0), 0);
  return `<div class="screen has-nav nights-scr"><div class="column">
    ${screenHeader({ title: 'Club Nights', back: 'nav:home' })}
    <div class="card nt-hero">${medallion('nights', 'star', 'nt-med')}<span class="nt-ht"><span class="kicker">After dark</span><b class="tnum">${golds} of ${NIGHTS.length} Gold</b><small class="screen-hint">Three short shot challenges. Each star tier pays once.</small><span class="nt-hstat tnum">${icon('star')}${stars} stars · ${openN.length} open</span></span></div>
    <div class="nt-legend" role="list" aria-label="Star rewards, paid once each">${tierChips}</div>
    ${cont}
    <div class="drill-list stagger">${list}</div>
    ${moreRow}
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
