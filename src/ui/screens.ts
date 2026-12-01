import { VENUES, RIVALS, LESSONS, ITEMS, GOALS, CUPS, BANK_BADGES, rival, venue, item, goal, cup, ECONOMY, Item } from '../game/data';
import { goalView, isVenueOpen, nextVenue, currentTarget, suggestedGoal, canPin } from '../game/economy';
import type { SaveData, ResultSummary } from '../game/save';
import { art, bg } from '../art';
import { icon } from './icons';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function wordmark(small = false): string {
  return `<div class="wordmark${small ? ' sm' : ''}" aria-label="Rackside"><span class="wm">RACKSIDE</span><span class="wings"><i></i><span class="emblem"><b>8</b></span><i></i></span></div>`;
}

function titleBar(back = 'home'): string {
  return `<div class="title-bar"><button class="icon-btn" data-act="nav:${back}" aria-label="Back">${icon('back')}</button>${wordmark(true)}<button class="icon-btn" data-act="nav:home" aria-label="Home">${icon('home')}</button></div>`;
}

function wallet(s: SaveData): string {
  return `<div class="wallet"><span class="pill tnum" aria-label="${s.coins} coins"><i class="coin"></i>${s.coins}</span><span class="pill tnum" aria-label="${s.xp} XP"><i class="xp">XP</i>${s.xp}</span></div>`;
}

function bar(value: number, need: number): string {
  const pct = need > 0 ? Math.max(0, Math.min(100, (value / need) * 100)) : 100;
  return `<div class="bar" role="progressbar" aria-valuenow="${value}" aria-valuemax="${need}"><i style="width:${pct}%"></i></div>`;
}

export function goalThumb(id: string): string {
  switch (id) {
    case 'wall-sign':
      return bg('wall_sign');
    case 'rooftop-brass':
      return bg('venue_rooftop');
    case 'bank-mastery':
      return 'radial-gradient(circle at 50% 45%, #ffd9a0 0 22%, #b8732a 23% 30%, #2e214b 31%)';
    case 'club-colors':
      return 'linear-gradient(135deg,#2e214b 0 40%,#4f3b72 40% 52%,#49e4d2 52% 58%,#4f3b72 58% 70%,#171127 70%)';
    case 'trophy-shelf':
      return bg('home_room');
    default:
      return bg('home_room');
  }
}

// ---------------------------------------------------------------- home
export function homeScreen(s: SaveData, storageOk: boolean): string {
  const live = s.live;
  const signOn = s.equipped.sign === 'wall-sign';
  const target = currentTarget(s);
  let goalCard = '';
  if (s.owned.includes('wall-sign') && !signOn) {
    goalCard = `<div class="card goal-card hl"><div class="thumb" style="background:${goalThumb('wall-sign')}"></div><div class="info"><span class="kicker">Reward ready</span><span class="label">Wall Sign</span><span class="muted small">Hang it in your club.</span><button class="btn btn-secondary" data-act="apply-sign">${icon('brush')}Apply sign</button></div></div>`;
  } else if (target) {
    goalCard = `<button class="card goal-card hl" data-act="nav:club:goals" aria-label="Pinned goal ${esc(target.name)}, ${esc(target.label)}"><div class="thumb" style="background:${goalThumb(target.id)}"></div><div class="info"><span class="kicker">Pinned goal</span><span class="label">${esc(target.name)}</span><span class="muted small tnum">${esc(target.label)}</span>${bar(target.value, target.need)}</div></button>`;
  } else {
    const sug = suggestedGoal(s);
    if (sug) {
      const g = goal(sug)!;
      goalCard = `<div class="card goal-card"><div class="thumb" style="background:${goalThumb(sug)}"></div><div class="info"><span class="kicker">Pick a goal</span><span class="label">${esc(g.name)}</span><span class="muted small">${esc(g.desc)}</span><button class="btn btn-secondary" data-act="pin:${sug}">${icon('target')}Pin goal</button></div></div>`;
    } else {
      const nv = nextVenue(s.xp);
      goalCard = nv
        ? `<div class="card goal-card"><div class="thumb" style="background:${bg(nv.art)}"></div><div class="info"><span class="kicker">Next venue</span><span class="label">${esc(nv.name)}</span><span class="muted small tnum">${s.xp} / ${nv.xp} XP</span>${bar(s.xp, nv.xp)}</div></div>`
        : '';
    }
  }
  const newbie = s.stats.racks === 0 && !Object.values(s.lessons).some((l) => l.cleared);
  const rv = rival(live ? live.rivalId : s.lastRival);
  const primary = live
    ? `<button class="btn btn-primary" data-act="resume">Resume rack ${icon('play')}</button><div class="muted small" style="text-align:center;margin-top:-4px">vs ${esc(rival(live.rivalId).name)} · ${live.mode === 'cup' ? esc(cup(live.cupId ?? '')?.name ?? 'Cup') : esc(venue(live.venueId).name)}</div>`
    : `<button class="btn btn-primary" data-act="quick">Play rack ${icon('play')}</button><div class="muted small" style="text-align:center;margin-top:-4px">Quick rack vs ${esc(rv.name)} · free to play</div>`;
  return `<div class="screen home">
    <div class="home-art" style="background:${bg('home_room')};background-position:center top;background-size:cover"></div>
    ${signOn ? `<img class="home-sign" src="${art('wall_sign')}" alt="Your Wall Sign hangs in the lounge">` : ''}
    <div class="column">
      <div class="home-top">${wordmark()}${wallet(s)}</div>
      <div class="spacer"></div>
      ${newbie ? `<button class="card" data-act="lesson:straight-in" style="display:flex;align-items:center;gap:10px;text-align:left"><span style="width:28px;height:28px;flex:none">${icon('cap')}</span><span><b>New here?</b> <span class="muted">Learn aim and power in a 30-second lesson.</span></span></button>` : ''}
      ${goalCard}
      <div class="home-actions">
        ${primary}
        <div class="row"><button class="btn btn-secondary" data-act="nav:career">${icon('trophy')}Career</button><button class="btn btn-secondary" data-act="nav:academy">${icon('cap')}Academy</button></div>
      </div>
      <div class="home-foot"><button class="btn btn-secondary" data-act="nav:club">${icon('club')}Club</button><span class="divider"></span><button class="icon-btn" data-act="nav:settings" aria-label="Settings">${icon('gear')}</button></div>
      ${live ? `<button class="linkish" data-act="quick-new">Start a new rack instead</button>` : ''}
      ${storageOk ? '' : `<div class="muted small" style="text-align:center">This browser view can't save progress. You can still play full racks this session.</div>`}
    </div>
    <div class="rotate-card" role="dialog" aria-label="Rotate your phone"><div><div class="phone"></div><div class="h3">Turn your phone upright</div><p class="muted">The menu is designed for portrait. Racks play either way.</p></div></div>
  </div>`;
}

// ---------------------------------------------------------------- career
export function careerScreen(s: SaveData, sel: { venue: string; rival: string }): string {
  const rv = rival(sel.rival);
  const firstLocked = VENUES.find((v) => s.xp < v.xp);
  const cards = VENUES.map((v) => {
    const open = s.xp >= v.xp;
    const isNext = firstLocked?.id === v.id;
    const expanded = open && sel.venue === v.id;
    let status = '';
    if (open) status = `<span class="chip open">Open</span>`;
    else if (isNext) status = `<span class="muted tnum" style="font-family:var(--display);font-style:italic;font-weight:800;font-size:22px;color:var(--cream)">${s.xp} / ${v.xp} XP</span>${bar(s.xp, v.xp)}`;
    else status = `<span class="chip locked">${icon('lock')}Locked</span><span class="muted small">Opens at ${v.xp} XP</span>`;
    let inner = '';
    if (expanded) {
      const rivals = v.rivals
        .map((id) => {
          const r = rival(id);
          return `<button class="rival${sel.rival === id ? ' sel' : ''}" data-act="rival:${id}" aria-pressed="${sel.rival === id}"><span class="avatar" style="background-image:url('${art(r.portrait)}')"></span><span><b>${esc(r.name)}</b><span class="muted small">${esc(r.tag)}</span></span></button>`;
        })
        .join('');
      const c = v.cup ? cup(v.cup) : null;
      const run = s.cupRun && c && s.cupRun.cupId === c.id ? s.cupRun : null;
      const cupBtn = c
        ? `<button class="btn btn-ghost" data-act="cup:${c.id}" style="margin-top:10px;width:100%">${icon('trophy')}${run ? `Continue ${esc(c.name)} ${run.wins}–${run.losses}` : esc(c.name)}${s.trophies.includes(c.trophy) ? ' ✓' : ''}</button>`
        : '';
      inner = `<div style="grid-column:1/-1"><p class="muted small" style="margin:4px 2px 0">${esc(v.blurb)}</p><div class="rivals">${rivals}</div><p class="muted small" style="margin:8px 2px 0">${esc(rv.style)}</p>${cupBtn}</div>`;
    }
    return `<div class="card venue${open ? '' : ' locked'}${isNext || expanded ? ' hl' : ''}" ${open ? `data-act="venue:${v.id}" role="button" tabindex="0" aria-expanded="${expanded}"` : ''}>
      <div class="pic" style="background:${bg(v.art)}"></div>
      <div class="meta"><span class="h3">${esc(v.name)}</span>${status}${!open && isNext ? `<span class="muted small">${esc(v.opens)}</span>` : ''}</div>
      <span class="chev">${open ? (expanded ? '' : '›') : ''}</span>
      ${inner}
    </div>`;
  }).join('');
  return `<div class="screen"><div class="column">
    ${titleBar()}
    <div class="banner">Career</div>
    ${wallet(s)}
    <div class="versus"><div class="side"><span class="avatar" style="background-image:url('${art('avatar_player')}')"></span><span class="name">You</span></div><span class="vs-badge">VS</span><div class="side r"><span class="avatar" style="background-image:url('${art(rv.portrait)}')"></span><span class="name">${esc(rv.name)}</span></div></div>
    ${cards}
    <div class="spacer"></div>
    <button class="btn btn-primary" data-act="career-play" style="position:sticky;bottom:0">Play rack ${icon('play')}</button>
  </div></div>`;
}

// ---------------------------------------------------------------- academy
export function academyScreen(s: SaveData): string {
  const rows = VENUES.map((v) => {
    const ls = LESSONS.filter((l) => l.venue === v.id);
    if (!ls.length) return '';
    const open = isVenueOpen(s, v.id);
    return `<div class="section-h">${esc(v.name)}${open ? '' : ` · opens at ${v.xp} XP`}</div>` +
      ls
        .map((l) => {
          const rec = s.lessons[l.id];
          const done = rec?.cleared;
          const st = done ? `<span class="chip open">${icon('check')}Cleared</span>` : open ? `<span class="muted small tnum">+${ECONOMY.academyFirst.coins} coins · +${ECONOMY.academyFirst.xp} XP</span>` : `<span class="chip locked">${icon('lock')}</span>`;
          const num = l.goal.kind === 'combo' ? l.goal.ball : l.goal.ball;
          return `<button class="card lesson-row" data-act="${open ? `lesson:${l.id}` : 'noop'}" ${open ? '' : 'aria-disabled="true" style="opacity:.6"'}>
            <span class="badge${done ? ' done' : ''}"><b>${num}</b></span>
            <span><span class="kicker">${esc(l.skill)}</span><span class="h3" style="display:block;font-size:22px">${esc(l.name)}</span><span class="muted small">${esc(l.text)}${rec ? ` · ${rec.tries} ${rec.tries === 1 ? 'try' : 'tries'}` : ''}</span>${l.grantsPart ? `<span class="muted small" style="display:block;color:var(--amber)">First clear also earns ${esc(item(l.grantsPart)!.name)}</span>` : ''}</span>
            ${st}
          </button>`;
        })
        .join('');
  }).join('');
  return `<div class="screen"><div class="column">
    ${titleBar()}
    <div class="banner">Academy</div>
    <p class="muted" style="text-align:center;margin:0">One skill per drill. First clears pay once; retries are always free.</p>
    <button class="card" data-act="practice" style="display:flex;align-items:center;gap:12px;text-align:left"><span style="width:34px;height:34px;flex:none">${icon('cue')}</span><span><span class="h3" style="font-size:22px">Practice table</span><br><span class="muted small">Place balls, test power and spin, switch guides. No awards.</span></span></button>
    ${rows}
  </div></div>`;
}

// ---------------------------------------------------------------- club
function itemState(s: SaveData, it: Item): { label: string; cls: string; action: string; actionLabel: string; note: string } {
  const owned = s.owned.includes(it.id);
  const equipped = s.equipped[it.slot] === it.id;
  const vOpen = isVenueOpen(s, it.venue);
  const verb = it.slot === 'sign' ? 'Apply sign' : it.slot === 'shelf' ? 'Place shelf' : 'Equip';
  if (equipped) {
    const canRemove = it.slot !== 'cue' && it.slot !== 'felt';
    return { label: it.slot === 'sign' ? 'Applied' : 'Equipped', cls: 'eq', action: canRemove ? `unequip:${it.slot}` : 'noop', actionLabel: canRemove ? 'Remove' : 'Equipped ✓', note: '' };
  }
  if (owned) return { label: 'Owned', cls: 'own', action: `equip:${it.id}`, actionLabel: verb, note: '' };
  if (!vOpen) return { label: `Opens at ${venue(it.venue).name}`, cls: 'locked', action: 'noop', actionLabel: 'Locked', note: `${venue(it.venue).name} opens at ${venue(it.venue).xp} XP.` };
  if (it.price > 0) {
    const short = it.price - s.coins;
    return { label: `${it.price}`, cls: 'price', action: short > 0 ? 'noop' : `buy:${it.id}`, actionLabel: short > 0 ? `${short} more coins` : `Buy · ${it.price}`, note: '' };
  }
  return { label: 'Earn it', cls: 'locked', action: 'noop', actionLabel: 'Not yet earned', note: it.desc };
}

function swatch(it: Item): string {
  if (it.slot === 'cue' && it.colors) {
    const c = it.colors;
    return `<span class="cue-sw" style="background:linear-gradient(90deg,${c.shaft} 0 52%,${c.accent} 52% 55%,${c.butt} 55% 72%,${c.accent} 72% 75%,${c.wrap} 75% 88%,${c.butt} 88%)"></span>`;
  }
  if (it.slot === 'felt' && it.colors) return `<span style="width:80%;height:30px;border-radius:6px;background:${it.colors.felt};border:4px solid #5c2c2e"></span>`;
  if (it.slot === 'sign') return `<img src="${art('wall_sign')}" alt="" style="height:44px">`;
  if (it.slot === 'shelf') return `<span style="display:flex;gap:4px;align-items:flex-end;border-bottom:4px solid #6b3f22;padding:0 6px"><i class="trophy" style="width:16px;height:20px"></i><i class="trophy silver" style="width:14px;height:17px"></i></span>`;
  if (it.slot === 'ferrule') return `<span class="cue-sw" style="background:linear-gradient(90deg,#3f78c8 0 6%,#d9b36a 6% 22%,#f0d9a8 22%)"></span>`;
  if (it.slot === 'chalk') return `<span style="width:24px;height:24px;border-radius:4px;background:linear-gradient(135deg,#f3d58f,#b8862f)"></span>`;
  if (it.slot === 'rail') return `<span style="width:80%;height:22px;border-radius:6px;border:4px solid #d9b36a;background:#137d73"></span>`;
  return '';
}

export function clubScreen(s: SaveData, ui: { tab: string; sel: string | null }): string {
  const signOn = s.equipped.sign === 'wall-sign';
  const shelfOn = s.equipped.shelf === 'trophy-shelf';
  const trophies = s.trophies.map((t) => `<i class="trophy${t.includes('championship') ? '' : ' silver'}" title="${esc(cup(t.replace('trophy-', ''))?.name ?? t)}"></i>`).join('');
  const badges = s.badges.map((b) => `<i class="medal ${b.includes('gold') ? 'gold' : b.includes('silver') ? 'silver' : ''}"></i>`).join('');
  const room = `<div class="club-room" style="background:${bg('home_room')};background-size:cover;background-position:center 30%">${signOn ? `<img class="sign" src="${art('wall_sign')}" alt="Wall Sign">` : ''}${shelfOn ? `<div class="shelf" aria-label="Trophy shelf">${trophies}${badges}${!trophies && !badges ? '<span class="muted small">Win a cup or earn a badge</span>' : ''}</div>` : ''}</div>`;
  const tabs = ['cues', 'decor', 'goals', 'trophies'];
  const tabBar = `<div class="tabs" role="tablist">${tabs.map((t) => `<button class="tab${ui.tab === t ? ' on' : ''}" role="tab" aria-selected="${ui.tab === t}" data-act="tab:${t}">${t}</button>`).join('')}</div>`;
  let body = '';
  let detail = '';
  if (ui.tab === 'cues' || ui.tab === 'decor') {
    const list = ITEMS.filter((it) => (ui.tab === 'cues' ? it.slot === 'cue' || it.slot === 'ferrule' : !['cue', 'ferrule'].includes(it.slot)));
    body = `<div class="grid-items">${list
      .map((it) => {
        const st = itemState(s, it);
        return `<button class="item${ui.sel === it.id ? ' sel' : ''}${st.cls === 'locked' ? ' locked' : ''}" data-act="sel:${it.id}" aria-label="${esc(it.name)}, ${esc(st.label)}">
          <span class="swatch">${swatch(it)}</span><span class="nm">${esc(it.name)}</span>
          <span class="st">${st.cls === 'price' ? `<i class="coin" style="width:14px;height:14px"></i>${st.label}` : st.cls === 'locked' ? `${icon('lock')}${esc(st.label)}`.replace('<svg', '<svg style="width:12px;height:12px"') : esc(st.label)}</span>
          ${st.cls === 'eq' ? `<span class="tick">✓</span>` : ''}
        </button>`;
      })
      .join('')}</div>`;
    const it = ui.sel ? item(ui.sel) : null;
    if (it) {
      const st = itemState(s, it);
      detail = `<div class="card detail"><div><div class="h3" style="font-size:22px">${esc(it.name)}</div><div class="muted small">${esc(st.note || it.desc)}</div></div><button class="btn ${st.action === 'noop' ? 'btn-ghost' : 'btn-primary'}" data-act="${st.action}" ${st.action === 'noop' ? 'aria-disabled="true"' : ''} style="${st.action === 'noop' ? '' : 'min-height:50px;font-size:22px'}">${esc(st.actionLabel)}</button></div>`;
    } else detail = `<p class="muted small" style="text-align:center">Tap an item to see how to get it.</p>`;
  } else if (ui.tab === 'goals') {
    body = GOALS.map((g) => {
      const v = goalView(s, g.id)!;
      const pinned = s.pin === g.id;
      const act = v.done ? `<span class="chip open">${icon('check')}Done</span>` : !v.available ? `<span class="chip locked">${icon('lock')}${esc(venue(g.venue).name)}</span>` : pinned ? `<button class="btn btn-ghost" data-act="pin:none" style="min-height:40px;font-size:17px">Pinned ✓</button>` : `<button class="btn btn-secondary" data-act="pin:${g.id}" style="min-height:40px;font-size:17px">Pin</button>`;
      return `<div class="card${pinned ? ' hl' : ''}" style="display:grid;grid-template-columns:64px 1fr auto;gap:10px;align-items:center">
        <span class="goal-card" style="display:block;padding:0"><span class="thumb" style="display:block;background:${goalThumb(g.id)};aspect-ratio:1;border-radius:10px"></span></span>
        <span style="display:flex;flex-direction:column;gap:5px;min-width:0"><span class="h3" style="font-size:21px">${esc(g.name)}</span><span class="muted small tnum">${esc(v.label)}</span>${bar(v.value, v.need)}<span class="muted small">${esc(g.desc)}</span></span>
        ${act}
      </div>`;
    }).join('') + `<p class="muted small" style="text-align:center">Pin one goal at a time. Progress is kept when you switch.</p>`;
  } else {
    const rows = CUPS.map((c) => {
      const won = s.trophies.includes(c.trophy);
      return `<div class="card" style="display:flex;align-items:center;gap:12px"><i class="trophy${c.id.includes('championship') ? '' : ' silver'}" style="${won ? '' : 'filter:grayscale(1) brightness(.5)'}"></i><span style="flex:1"><span class="h3" style="font-size:21px">${esc(c.name)}</span><br><span class="muted small">${won ? 'Won · on display' + (shelfOn ? '' : ' once you place the Trophy Shelf') : esc(c.conditions)}</span></span>${won ? `<span class="chip open">${icon('check')}</span>` : `<span class="chip locked">${esc(venue(c.venue).name)}</span>`}</div>`;
    }).join('');
    const brows = BANK_BADGES.map((b) => {
      const has = s.badges.includes(b.id);
      return `<div class="card" style="display:flex;align-items:center;gap:12px"><i class="medal ${b.id.includes('gold') ? 'gold' : b.id.includes('silver') ? 'silver' : ''}" style="${has ? '' : 'filter:grayscale(1) brightness(.5)'}"></i><span style="flex:1"><span class="h3" style="font-size:21px">${esc(b.name)}</span><br><span class="muted small tnum">${esc(b.desc)} · ${Math.min(s.calledBanks, b.need)} / ${b.need}</span></span>${has ? `<span class="chip open">${icon('check')}</span>` : ''}</div>`;
    }).join('');
    body = `<div class="section-h">Cup trophies</div>${rows}<div class="section-h">Mastery badges</div>${brows}<p class="muted small" style="text-align:center">Call a bank with the Call bank button in a rack, then pot it off a rail.</p>
    <div class="section-h">Record</div><div class="card muted small tnum">Racks ${s.stats.racks} · Wins ${s.stats.wins} · Losses ${s.stats.losses} · Banks ${s.stats.banks} · Combos ${s.stats.combos} · Break and runs ${s.stats.breakAndRuns}</div>`;
  }
  return `<div class="screen"><div class="column">
    ${titleBar()}
    <div class="banner">My Club</div>
    ${wallet(s)}
    ${room}
    ${tabBar}
    ${body}
    <div class="spacer"></div>
    ${detail}
  </div></div>`;
}

// ---------------------------------------------------------------- settings
function seg(name: string, value: string, opts: [string, string][]): string {
  return `<div class="seg" role="radiogroup" aria-label="${name}">${opts.map(([v, l]) => `<button role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-act="set:${name}:${v}">${l}</button>`).join('')}</div>`;
}

export function settingsScreen(s: SaveData, info: { storageOk: boolean; commit: string; target: string; exportText: string | null; msg: string }): string {
  const st = s.settings;
  return `<div class="screen"><div class="column">
    ${titleBar()}
    <div class="banner">Settings</div>
    <div class="card">
      <div class="set-row"><label for="sfx">Sound effects</label><input id="sfx" type="range" min="0" max="1" step="0.05" value="${st.sfx}" data-set="sfx"></div>
      <div class="set-row"><label for="amb">Room ambience</label><input id="amb" type="range" min="0" max="1" step="0.05" value="${st.ambience}" data-set="ambience"></div>
    </div>
    <div class="card">
      <div class="set-row"><label>Aim guide</label>${seg('guide', st.guide, [['full', 'Full'], ['short', 'Short'], ['pro', 'Pro']])}</div>
      <div class="set-row"><label>Shot control</label>${seg('input', st.input, [['pull', 'Pull strip'], ['shoot', 'Power + Shoot']])}</div>
      <div class="set-row"><label>Controls side</label>${seg('hand', st.hand, [['left', 'Left'], ['right', 'Right']])}</div>
      <div class="set-row"><label>Haptics</label>${seg('haptics', String(st.haptics), [['false', 'Off'], ['true', 'On']])}</div>
    </div>
    <div class="card">
      <div class="set-row"><label>Motion</label>${seg('motion', st.motion, [['system', 'System'], ['reduced', 'Reduced'], ['full', 'Full']])}</div>
      <div class="set-row"><label>Quality</label>${seg('quality', st.quality, [['auto', 'Auto'], ['high', 'High'], ['low', 'Battery']])}</div>
      <div class="set-row"><label>Performance stats</label>${seg('showStats', String(st.showStats), [['false', 'Off'], ['true', 'On']])}</div>
    </div>
    <div class="card">
      <div class="set-row"><label>Progress</label><span class="muted small">${info.storageOk ? 'Saved on this device' : 'Storage blocked here: progress lasts this session'}</span></div>
      <div class="set-row"><button class="btn btn-ghost" data-act="export">Export save</button><button class="btn btn-ghost" data-act="import">Import save</button></div>
      ${info.exportText !== null ? `<textarea id="savebox" aria-label="Save code">${esc(info.exportText)}</textarea><p class="muted small" style="margin:4px 0">Copy this code to move progress between the hosted game and the mobile file, or paste a code and press Import.</p>` : ''}
      ${info.msg ? `<p class="muted small" style="color:var(--amber)">${esc(info.msg)}</p>` : ''}
      <div class="set-row"><button class="btn btn-ghost" data-act="rules">Rules</button><button class="btn btn-ghost" data-act="reset" style="border-color:#7a3a4a;color:#ffb3b3">Reset progress</button></div>
    </div>
    <p class="foot-note">Rackside ${esc(info.target)} build · ${esc(info.commit)}</p>
  </div></div>`;
}

// ---------------------------------------------------------------- results
export function resultsScreen(s: SaveData, r: ResultSummary): string {
  const rv = r.rivalId ? rival(r.rivalId) : null;
  const heroArt = r.kind === 'lesson' ? 'home_room' : venue(rv?.venue ?? 'neighborhood').art;
  const title = r.kind === 'lesson' ? r.title : r.outcome === 'win' ? 'Rack won' : r.outcome === 'conceded' ? 'Rack conceded' : 'Rack complete';
  const gains = `<div class="card gains"><div class="gain"><i class="coin"></i><span><span class="big tnum">+${r.coins}</span><br><span class="lbl">Coins</span></span></div><div class="gain"><i class="xp">XP</i><span><span class="big tnum">+${r.xp}</span><br><span class="lbl">XP</span></span></div></div>`;
  const nv = nextVenue(r.xpBefore);
  let venueCard = '';
  if (r.venueOpened) {
    const v = venue(r.venueOpened);
    venueCard = `<div class="card goal-card hl"><div class="thumb" style="background:${bg(v.art)}"></div><div class="info"><span class="kicker">New venue open</span><span class="label">${esc(v.name)}</span><span class="muted small tnum">${r.xpAfter} / ${v.xp} XP</span>${bar(1, 1)}</div></div>`;
  } else if (nv && r.kind === 'rack') {
    venueCard = `<div class="card goal-card"><div class="thumb" style="background:${bg(nv.art)}"></div><div class="info"><span class="kicker">Next venue</span><span class="label">${esc(nv.name)}</span><span class="muted small tnum">${r.xpAfter} / ${nv.xp} XP</span>${bar(r.xpAfter, nv.xp)}</div></div>`;
  }
  let goalCard = '';
  if (r.goalId && r.kind === 'rack') {
    const g = goal(r.goalId)!;
    const gv = goalView(s, r.goalId)!;
    if (r.earned.includes('wall-sign')) {
      goalCard = `<div class="card goal-card hl"><img class="reward-sign" src="${art('wall_sign')}" alt="Wall Sign"><div class="info"><span class="kicker">Reward earned</span><span class="label">Wall Sign</span><span class="muted small tnum">${g.need} / ${g.need} racks</span>${bar(1, 1)}</div></div>`;
    } else {
      goalCard = `<div class="card goal-card${r.goalDone ? ' hl' : ''}"><div class="thumb" style="background:${goalThumb(r.goalId)}"></div><div class="info"><span class="kicker">${r.goalDone ? 'Goal complete' : 'Pinned goal'}</span><span class="label">${esc(g.name)}</span><span class="muted small tnum">${esc(gv.label)}</span>${bar(gv.value, gv.need)}</div></div>`;
    }
  }
  const extras: string[] = [];
  if (r.badge) extras.push(`<div class="card" style="display:flex;gap:12px;align-items:center"><i class="medal"></i><span><b>${esc(BANK_BADGES.find((b) => b.id === r.badge)?.name ?? '')} badge earned</b><br><span class="muted small">Next: ${esc(BANK_BADGES.find((b) => b.id === BANK_BADGES.find((x) => x.id === r.badge)?.next)?.name ?? 'all done')}</span></span></div>`);
  if (r.cup) {
    const c = cup(r.cup.id)!;
    extras.push(`<div class="card" style="display:flex;gap:12px;align-items:center"><i class="trophy${c.id.includes('championship') ? '' : ' silver'}"></i><span><b>${esc(c.name)} · ${r.cup.wins}–${r.cup.losses}</b><br><span class="muted small">${r.cup.over ? (r.cup.won ? (r.cupBonus ? `Cup won! +${r.cupBonus} bonus coins.` : 'Cup won again.') : 'Cup over. Your rack awards are kept.') : 'Next rack is up.'}</span></span></div>`);
  }
  if (r.earned.filter((e) => e !== 'wall-sign').length) extras.push(`<div class="card hl muted">Earned: ${r.earned.filter((e) => e !== 'wall-sign').map((e) => esc(item(e)?.name ?? e)).join(', ')}</div>`);
  // primary and one direct secondary action
  let primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Play again</button>`;
  if (r.cup && !r.cup.over) primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next cup rack</button>`;
  if (r.kind === 'lesson') primary = r.outcome === 'cleared' ? `<button class="btn btn-primary" data-act="next-lesson">${icon('play')}Next lesson</button>` : `<button class="btn btn-primary" data-act="again">${icon('retry')}Retry</button>`;
  let secondary = '';
  if (r.earned.includes('wall-sign') || (s.owned.includes('wall-sign') && s.equipped.sign !== 'wall-sign' && r.kind === 'rack')) secondary = `<button class="btn btn-secondary" data-act="apply-sign">${icon('brush')}Apply sign</button>`;
  else if (r.venueOpened) secondary = `<button class="btn btn-secondary" data-act="visit:${r.venueOpened}">Visit ${esc(venue(r.venueOpened).name)}</button>`;
  else if (r.earned.some((e) => e.startsWith('brass'))) secondary = `<button class="btn btn-secondary" data-act="equip-earned">Equip ${esc(item(r.earned.find((e) => e.startsWith('brass'))!)!.name)}</button>`;
  else if (s.coins >= 200 && !s.owned.includes('cue-club-colors')) secondary = `<button class="btn btn-secondary" data-act="buy-equip:cue-club-colors">Buy Club Colors cue · 200</button>`;
  else if (!s.pin && suggestedGoal(s) && r.kind === 'rack') secondary = `<button class="btn btn-secondary" data-act="pin:${suggestedGoal(s)}">${icon('target')}Pin ${esc(goal(suggestedGoal(s)!)!.name)}</button>`;
  else if (r.kind === 'lesson' && r.outcome !== 'cleared') secondary = `<button class="btn btn-secondary" data-act="practice-lesson">Practice this setup</button>`;
  return `<div class="screen results"><div class="column">
    <div class="hero" style="background:${bg(heroArt)};background-size:cover;background-position:center 40%"></div>
    <div class="banner">${esc(title)}</div>
    <p class="muted" style="text-align:center;margin:0">${esc(r.detail)}</p>
    ${gains}
    ${extras.join('')}
    ${venueCard}
    ${goalCard}
    <p class="muted small" style="text-align:center;margin:0">${esc(r.tip)}</p>
    <div class="spacer"></div>
    ${primary}
    ${secondary}
    <button class="linkish" data-act="nav:home">Home</button>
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
      <li><b>Banks.</b> A bank counts when the ball touches a real rail (not a pocket jaw) before it drops. Tap Call bank and pick a pocket to count it for Bank Mastery.</li>
      <li><b>Awards.</b> Win: 100 coins, 60 XP. Completed loss: 60 coins, 40 XP. An early 8 pays after you finish two turns or four legal shots. Conceded racks pay nothing.</li>
    </ol>
    <button class="btn btn-primary" data-act="close-sheet">Got it</button>
  </div></div>`;
}

export function cupSheet(s: SaveData, cupId: string): string {
  const c = cup(cupId)!;
  const r = rival(c.rival);
  const run = s.cupRun?.cupId === cupId ? s.cupRun : null;
  const other = s.cupRun && s.cupRun.cupId !== cupId ? cup(s.cupRun.cupId) : null;
  return `<div class="sheet-wrap" data-sheet="cup"><div class="card sheet" role="dialog" aria-modal="true" aria-label="${esc(c.name)}">
    <h2>${esc(c.name)}</h2>
    <div class="versus"><div class="side"><span class="avatar" style="background-image:url('${art('avatar_player')}')"></span><span class="name">You</span></div><span class="vs-badge">VS</span><div class="side r"><span class="avatar" style="background-image:url('${art(r.portrait)}')"></span><span class="name">${esc(r.name)}</span></div></div>
    <p class="muted">${esc(c.conditions)}</p>
    <p class="muted small">Free to enter. Every finished rack pays the normal award. The first cup win here adds ${ECONOMY.cupFirstBonus} bonus coins and the trophy.${s.cupsWon.includes(c.id) ? ' You already hold this trophy.' : ''}</p>
    ${other ? `<p class="muted small" style="color:var(--amber)">Starting this cup ends your ${esc(other.name)} run. Racks already played keep their awards.</p>` : ''}
    <button class="btn btn-primary" data-act="cup-start:${c.id}">${run ? `Continue ${run.wins}–${run.losses}` : 'Start cup'}</button>
    <button class="btn btn-ghost" data-act="close-sheet">Not now</button>
  </div></div>`;
}

export function confirmSheet(text: string, yes: string, act: string): string {
  return `<div class="sheet-wrap" data-sheet="confirm"><div class="card sheet" role="dialog" aria-modal="true"><p style="text-align:center">${esc(text)}</p><button class="btn btn-primary" data-act="${act}">${esc(yes)}</button><button class="btn btn-ghost" data-act="close-sheet">Cancel</button></div></div>`;
}

export { RIVALS, canPin };
