/**
 * Ranked V12 screens: season banner and countdown, the Season Track, the reward strip beside the Play
 * button, the ladder with every step's reward, per-rack season feedback and the claim sheet.
 * Pure markup from the save (game/v12.ts owns every number); actions live at the bottom.
 * While ranks are hidden (placement, or a reveal not yet seen) nothing here names a rank, a rating,
 * a division or the shield.
 */
import { registerAction, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { item } from '../game/data';
import { RANKS, rankInfo, rankFloor, type Rank } from '../game/rating';
import { TRACK, POOLS, SEASON_MAX, poolItem, type TrackTier } from '../game/chapters-v12-ranked';
import { seasonView, seasonIndex, POINTS, trackReward, ladderRows, claimTier, claimAll, claimableCount, themeOf, syncSeason, type SeasonView, type V12Claim, type V12Summary } from '../game/v12';
import { esc } from '../ui/screens';
import { icon } from '../ui/icons';
import { levelUpSheet } from './levelup';
import { rankEmblem } from './rank-emblem';
import { seasonArt, seasonGlyph, rewardThumb, paintRankBalls } from './ranked-art';

const rarityName = (t: TrackTier): string => (t.cosmetic === 'legend' ? 'Legendary' : t.cosmetic === 'epic' ? 'Epic' : 'Rare');
const coin = '<i class="coin sm" aria-hidden="true"></i>';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function countdown(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  if (h >= 48) return `${Math.ceil(ms / 86_400_000)} days left`;
  if (h >= 1) return `${h}h ${Math.floor((ms % 3_600_000) / 60_000)}m left`;
  return `${Math.max(1, Math.ceil(ms / 60_000))}m left`;
}
const dateRange = (v: SeasonView): string => {
  const a = new Date(v.start);
  const b = new Date(v.end - 1);
  return `${MONTHS[a.getUTCMonth()]} ${a.getUTCDate()} to ${MONTHS[b.getUTCMonth()]} ${b.getUTCDate()} (UTC)`;
};
const money = (coins: number, xp: number): string => `<span class="rk-money tnum">${coin}${coins}${xp ? `<small>${xp} XP</small>` : ''}</span>`;
// ---------------------------------------------------------------- season banner
const DAY = 86_400_000;
/** the banner: themed art, the countdown, how far through the month it is, and the season's progress */
export function seasonBanner(s: SaveData, v: SeasonView = seasonView(s)): string {
  const n = v.claimable.length + v.past.reduce((a, p) => a + p.claimable.length, 0);
  const streak = v.streak;
  const month = Number(v.id.slice(5, 7)) - 1;
  const total = Math.max(1, v.end - v.start);
  const into = Math.max(0, Math.min(1, (v.end - v.msLeft - v.start) / total));
  const days = Math.round(total / DAY);
  const day = Math.max(1, Math.min(days, Math.floor(into * days) + 1));
  const urgent = v.msLeft < 3 * DAY;
  const pips = [0, 1, 2, 3, 4].map((i) => `<i${i < Math.ceil((v.tier / TRACK.length) * 5) ? ' class="on"' : ''}></i>`).join('');
  return `<section class="card rk-season${urgent ? ' urgent' : ''}" style="--sc:${v.theme.color}" aria-label="Season ${esc(v.theme.name)}, ${esc(countdown(v.msLeft))}">
    ${seasonArt(month)}
    <div class="rk-s-top"><span class="kicker">Ranked season</span><span class="rk-s-left tnum">${esc(countdown(v.msLeft))}</span></div>
    <div class="rk-s-name"><b>${esc(v.theme.name)}</b><span class="rk-s-pips" aria-hidden="true">${pips}</span></div>
    <p class="rk-s-tag">${esc(v.theme.tag)}</p>
    <div class="rk-s-time" role="img" aria-label="Day ${day} of ${days}"><span class="rk-s-tbar"><i style="--p:${into.toFixed(3)}"></i></span><span class="rk-s-dates tnum"><b>Day ${day}</b> of ${days} · ${esc(dateRange(v))}</span></div>
    <div class="rk-s-stats">
      <span class="rk-pill"><b class="tnum">${v.rec.pts}</b> points</span>
      <span class="rk-pill"><b class="tnum">${v.tier}</b> / ${TRACK.length} tiers</span>
      ${streak >= 2 ? `<span class="rk-pill hot">${icon('flame')}<b class="tnum">${streak}</b> win streak</span>` : ''}
      ${n ? `<button class="rk-pill claim" data-act="rk-claim-all">${icon('star')}<b class="tnum">${n}</b> to claim</button>` : ''}
    </div>
  </section>`;
}

// ---------------------------------------------------------------- reward lookups
/** the cosmetic a tier holds this season (whether or not it is owned), or null for a coin tier */
const cosOf = (id: string, t: TrackTier): string | null => (t.cosmetic ? poolItem(seasonIndex(id), t) : null);

// ---------------------------------------------------------------- next-reward focus
/** the next reward and its progress, with the claim button when tiers wait. Sits at the top of the Season Track card. */
export function trackStrip(s: SaveData, v: SeasonView = seasonView(s)): string {
  const n = v.claimable.length + v.past.reduce((a, p) => a + p.claimable.length, 0);
  const claim = n ? `<button class="btn btn-primary rk-focus-claim" data-act="rk-claim-all">${icon('star')}Claim ${n} reward${n === 1 ? '' : 's'}</button>` : '';
  if (!v.next) {
    return `<div class="rk-focus done" role="group" aria-label="Season Track complete"><span class="rk-focus-pv"><span class="rk-pv coin s-hero"><span class="rk-pv-coin">${icon('check')}</span></span></span><div class="rk-focus-t"><span class="rk-focus-k">Season Track</span><b>Season Track complete</b><small>Every tier of ${esc(v.theme.name)} is earned. A new track opens next month.</small></div>${claim}</div>`;
  }
  const t = v.next;
  const r = trackReward(s, v.id, t.n);
  const what = r.item ? esc(item(r.item)?.name ?? 'Reward') : `${r.coins} coins${r.xp ? ` · ${r.xp} XP` : ''}`;
  const cls = t.cosmetic ? ` cos t-${t.cosmetic}` : '';
  const ahead = TRACK.find((x) => x.cosmetic && x.n > t.n);
  const aheadIt = ahead ? item(cosOf(v.id, ahead) ?? '') : undefined;
  const hint = !t.cosmetic && ahead && aheadIt ? `<span class="rk-focus-ahead"><i class="rk-focus-mini">${rewardThumb(aheadIt.id, 'mini')}</i><span>Tier ${ahead.n}: <b>${esc(aheadIt.name)}</b></span></span>` : '';
  const sub = t.cosmetic ? `<span class="rk-badge rar t-${t.cosmetic}">${rarityName(t)}</span>${r.xp ? `<span class="muted small tnum">+${r.xp} XP</span>` : ''}` : `<span class="muted small tnum">${r.xp ? `+${r.xp} XP` : 'Coins'}</span>`;
  return `<div class="rk-focus${cls}" role="group" aria-label="Next Season Track reward: tier ${t.n}, ${what}, ${v.toNext} points to go">
    <span class="rk-focus-pv">${rewardThumb(r.item, 'hero', r.coins)}</span>
    <div class="rk-focus-t">
      <span class="rk-focus-k">Next reward · Tier ${t.n}</span>
      <b>${t.cosmetic ? esc(r.item ? item(r.item)?.name ?? 'Reward' : `${r.coins} coins`) : `${r.coins} coins`}</b>
      <span class="rk-focus-sub">${sub}</span>
      <span class="bar rk-sbar" aria-hidden="true" style="--p:${(v.pct / 100).toFixed(3)}"><i></i></span>
      <small class="tnum rk-focus-go"><span><b>${v.toNext}</b> pts to go</span><span>a win is worth ${POINTS.win}</span></small>
    </div>
    ${hint}${claim}
  </div>`;
}

// ---------------------------------------------------------------- Season Track: the reward rail
function rail(s: SaveData, v: SeasonView): string {
  const id = v.id;
  const rec = v.rec;
  const nextN = v.next?.n ?? 0;
  const nodes = TRACK.map((t) => {
    const got = rec.claimed.includes(t.n);
    const ready = !got && rec.pts >= t.at;
    const isNext = !got && !ready && t.n === nextN;
    const r = trackReward(s, id, t.n);
    const itemId = got ? cosOf(id, t) : r.item;
    const it = itemId ? item(itemId) : undefined;
    const act = ready ? `rk-claim:${id}:${t.n}` : `rk-tier:${t.n}`;
    const nm = it ? it.name : t.cosmetic && r.dup ? `+${r.coins} coins` : `${r.coins} coins`;
    const state = got ? `${icon('check')}Claimed` : ready ? 'Claim' : isNext ? `${t.at - rec.pts} pts to go` : `${t.at} pts`;
    const label = `Tier ${t.n}: ${it ? it.name : `${r.coins} coins`}${r.xp ? `, ${r.xp} XP` : ''}, ${got ? 'claimed' : ready ? 'ready to claim' : `unlocks at ${t.at} points`}`;
    const med = got ? icon('check') : `<span class="tnum">${t.n}</span>`;
    return `<li class="rk-n${t.cosmetic ? ` cos t-${t.cosmetic}` : ''}${got ? ' got' : ready ? ' ready' : ''}${isNext ? ' next' : ''}" data-tier="${t.n}">
      <button class="rk-n-btn" data-act="${act}" aria-label="${esc(label)}">
        <span class="rk-n-pv">${rewardThumb(itemId, 'rail', r.coins)}</span>
        <span class="rk-n-medw"><span class="rk-n-med">${med}</span></span>
        <span class="rk-n-nm">${esc(nm)}</span>
        <span class="rk-n-xp tnum">${r.xp} XP</span>
        <span class="rk-n-st tnum">${state}</span>
      </button>
    </li>`;
  }).join('');
  const frac = v.tier === 0 ? 0 : Math.min(1, (v.tier - 1 + (v.next ? v.pct / 100 : 0)) / (TRACK.length - 1));
  return `<div class="rk-rail" tabindex="0" role="region" aria-label="Season Track rewards, scroll sideways"><ol class="rk-rail-in" style="--n:${TRACK.length};--fill:${frac.toFixed(3)}">${nodes}</ol></div>`;
}

export function trackCard(s: SaveData, v: SeasonView = seasonView(s)): string {
  const past = v.past
    .map((p) => `<button class="btn btn-ghost btn-sm" data-act="rk-claim-past:${p.id}">${icon('star')}${p.claimable.length} reward${p.claimable.length === 1 ? '' : 's'} waiting from ${esc(themeOf(p.id).name)}</button>`)
    .join('');
  return `<section class="card rk-track-card" style="--sc:${v.theme.color}" aria-label="Season Track">
    <div class="rk-h"><span class="kicker">Season Track</span><span class="small muted tnum">${v.rec.pts} pts · tier ${v.tier}/${TRACK.length}</span></div>
    ${trackStrip(s, v)}
    ${past}
    ${rail(s, v)}
    <div class="rk-tr-bar"><span class="bar rk-bar" role="progressbar" aria-label="Season track progress" aria-valuemin="0" aria-valuemax="${TRACK[TRACK.length - 1].at}" aria-valuenow="${v.rec.pts}" style="--p:${Math.min(1, v.rec.pts / TRACK[TRACK.length - 1].at).toFixed(3)}"><i></i></span></div>
    <small class="muted rk-tr-note">Claim any tier, in any order. Points: win ${POINTS.win}, loss ${POINTS.loss}, plus streak, Clutch and quality bonuses. The cosmetics change every month; a duplicate pays coins instead.</small>
  </section>`;
}

// ---------------------------------------------------------------- ladder with every reward
const rc = (r: Rank): string => `--rc:${r.color};--ra:${r.accent}`;
function divPips(n: number): string {
  return `<span class="rk-div" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
}
const rewardNames = (r: Rank): { id: string; name: string }[] => r.rewards.map((x) => ({ id: x, name: x.startsWith('trophy-') ? 'Club display trophy' : item(x)?.name ?? x }));
export function ladderV12(s: SaveData, hide: boolean): string {
  const rk = s.ranked;
  const cur = hide ? null : rankInfo(rk.rating);
  const rows = ladderRows(s);
  // V18: the rank whose first division is the floor (the highest rank held, once placement is done)
  const fl = rankFloor(rk.tiers);
  const floorId = fl > 0 ? RANKS.find((r) => r.min === fl)?.id : undefined;
  const shield = !hide && s.v12?.shield ? `<span class="rk-shield" title="Promotion shield">${icon('shield')}Shield ready</span>` : '';
  const rungs = RANKS.slice()
    .reverse()
    .map((r) => {
      const idx = RANKS.indexOf(r);
      const isCur = !!cur && cur.rank.id === r.id;
      const reached = !!cur && cur.index >= idx;
      const lit = !cur || cur.index < idx ? 0 : cur.index > idx ? 3 : 4 - cur.div;
      const range = r.max === null ? `${r.min}+` : `${r.min}–${r.max - 1}`;
      const legacyGot = !hide && rk.tiers.includes(r.id);
      const mine = rows.filter((x) => x.step.rank === r.id);
      const up = mine.find((x) => x.step.div === 0);
      const chip = (id: string, name: string, got: boolean) => `<span class="rk-rw${got ? ' got' : ''}"><i class="rk-rw-pv">${rewardThumb(id, 'mini')}</i><span>${esc(name)}</span></span>`;
      const chips = (arr: { id: string; name: string }[], got: boolean) => arr.map((x) => chip(x.id, x.name, got)).join('');
      // the rank's entry row: the older first-promotion rewards and this version's coins and items
      const entryGot = !hide && (up ? up.got : legacyGot);
      const entryNext = !hide && !!up && up.next;
      const entry = `<li class="rk-st${entryGot ? ' got' : ''}${entryNext ? ' next' : ''}"><i class="rk-dot">${entryGot ? icon('check') : ''}</i><span class="rk-st-l">${r.id === 'chalk' ? 'Placement' : 'Rank up'}</span><span class="rk-st-r">${chips(rewardNames(r), legacyGot)}${up ? `${money(up.step.coins, up.step.xp)}${chips(up.step.items.map((id) => ({ id, name: item(id)?.name ?? id })), entryGot)}` : ''}</span></li>`;
      const divs = mine
        .filter((x) => x.step.div !== 0)
        .map((x) => {
          const got = !hide && x.got;
          const body = `${money(x.step.coins, x.step.xp)}${chips(x.step.items.map((id) => ({ id, name: item(id)?.name ?? id })), got)}`;
          return `<li class="rk-st${got ? ' got' : ''}${!hide && x.next ? ' next' : ''}"><i class="rk-dot">${got ? icon('check') : ''}</i><span class="rk-st-l">Division ${x.step.div === 2 ? 'II' : 'I'}</span><span class="rk-st-r">${x.step.coins || x.step.xp || x.step.items.length ? body : '<span class="muted small">Top of the ladder</span>'}</span></li>`;
        })
        .join('');
      const within = isCur && r.max !== null && cur ? Math.max(0, Math.min(1, (rk.rating - r.min) / (r.max - r.min))) : isCur ? 1 : 0;
      return `<li class="rk-rung${isCur ? ' cur' : ''}${reached ? ' reached' : ''}" style="${rc(r)}"${isCur ? ' aria-current="step"' : ''}>
        <span class="rk-emb">${rankEmblem(r.id, 56, { locked: !reached, label: '', shine: isCur, pips: r.max === null ? undefined : reached ? lit : 0 })}</span>
        <span class="rk-rung-main"><b>${esc(r.name)}</b><small class="tnum">${range}</small>${r.max === null ? '' : divPips(reached ? lit || 0 : 0)}</span>
        <span class="rk-rung-st">${!hide && floorId === r.id ? `<i class="rk-lk" role="img" aria-label="Rank floor: you can't drop below ${esc(r.name)}" title="Rank floor">${icon('lock')}</i>` : ''}${isCur ? '<em>You</em>' : ''}</span>
        ${isCur ? `<span class="rk-rung-bar" aria-hidden="true" style="--p:${within.toFixed(3)}"><i></i></span>` : ''}
        <ul class="rk-steps">${entry}${divs}</ul>
      </li>`;
    })
    .join('');
  return `<section class="card rk-ladder" aria-label="Rank ladder"><div class="rk-h"><span class="kicker">Rank ladder</span>${shield || '<span class="small muted">Every step pays once</span>'}</div><ol>${rungs}</ol><small class="muted">Divisions and rank-ups pay once, from your peak. Rewards and your peak stay yours if your rating drops.</small></section>`;
}

// ---------------------------------------------------------------- results feedback
/** the Season block of a ranked result: points earned, why, and what it unlocked (no ranks involved) */
export function seasonResult(k: V12Summary | undefined, hidden: boolean): string {
  if (!k || (!k.gained && !k.parts.length)) return '';
  const theme = themeOf(k.season);
  const month = Number(k.season.slice(5, 7)) - 1;
  const rows = k.parts.map((p) => `<li class="${/^(streak|comeback|runout|upset)$/.test(p.k) ? 'big' : ''}"><span>${esc(p.label)}</span><b class="tnum">+${p.pts}</b></li>`).join('');
  const tiers = k.tierAfter - k.tierBefore;
  const clutch = k.tags.find((t) => t === 'comeback' || t === 'runout');
  const tag = clutch ? `<span class="rk-badge clutch">${icon('flame')}Clutch</span>` : k.tags.includes('streak') ? `<span class="rk-badge streak">${icon('flame')}Streak</span>` : '';
  const next = TRACK[k.tierAfter];
  const steps = hidden
    ? ''
    : k.steps.map((x) => `<li class="rk-res-step">${icon('star')}<span><b>${esc(x.label)}</b> reached: ${money(x.coins, x.xp)}${x.items.length ? ` · ${x.items.map((id) => esc(item(id)?.name ?? id)).join(', ')}` : ''}</span></li>`).join('');
  const shield = hidden ? '' : k.shield === 'gained' ? `<li class="rk-res-step">${icon('shield')}<span><b>Shield ready.</b> Your next loss stops at this division's floor.</span></li>` : k.shield === 'held' ? `<li class="rk-res-step held">${icon('shield')}<span><b>Shield held.</b> The loss stopped at your division's floor.</span></li>` : '';
  const prev = k.tierAfter ? TRACK[k.tierAfter - 1].at : 0;
  const frac = next ? Math.max(0, Math.min(1, (k.ptsAfter - prev) / (next.at - prev))) : 1;
  // what the next tier holds, as the real reward (the card shows it without opening the track)
  const idNext = next ? cosOf(k.season, next) : null;
  const nextIt = idNext ? item(idNext) : undefined;
  const track = next
    ? `<div class="rk-sres-next${next.cosmetic ? ` cos t-${next.cosmetic}` : ''}"><span class="rk-sres-pv">${rewardThumb(nextIt?.id ?? null, 'mini', next.coins)}</span><div><span class="rk-note tnum"><b>${next.at - k.ptsAfter}</b> pts to tier ${next.n}</span><small class="muted">${nextIt ? esc(nextIt.name) : `${next.coins} coins · ${next.xp} XP`}</small><span class="bar rk-bar" aria-hidden="true" style="--p:${frac.toFixed(3)}"><i></i></span></div></div>`
    : '<p class="rk-note">Season Track complete.</p>';
  return `<section class="card rk-sres" style="--sc:${theme.color}" aria-label="Season points">
    <div class="rk-sres-top"><span class="rk-sres-ic">${seasonGlyph(month, 22)}</span><span class="kicker">${esc(theme.name)} · season points</span>${tag}</div>
    <div class="rk-sres-pts"><b class="tnum" data-count="${k.gained}">+${k.gained}</b><span class="rk-sres-u">pts</span><span class="muted tnum rk-sres-tot">${k.ptsAfter} total</span></div>
    <ul class="rk-sres-parts">${rows}</ul>
    ${k.bonusCoins ? `<p class="rk-sres-bonus">${coin}<span><b class="tnum">+${k.bonusCoins} bonus coins</b> for the streak and Clutch play (included in the total above)</span></p>` : ''}
    ${track}
    ${tiers > 0 ? `<button class="btn btn-secondary rk-sres-claim" data-act="rk-claim-all">${icon('star')}${tiers === 1 ? `Tier ${k.tierAfter} unlocked: claim it` : `${tiers} tiers unlocked: claim them`}</button>` : ''}
    ${steps || shield ? `<ul class="rk-res-steps">${steps}${shield}</ul>` : ''}
  </section>`;
}

// ---------------------------------------------------------------- claim sheet
export function claimSheet(rw: V12Claim): string {
  const list = rw.items.map((id) => item(id)).filter((it): it is NonNullable<ReturnType<typeof item>> => !!it);
  const n = rw.claimed.length;
  const title = n === 1 ? 'Reward claimed' : n > 1 ? `${n} rewards claimed` : 'Rewards collected';
  const top = list.find((it) => it.tier === 'legend') ?? list.find((it) => it.tier === 'epic') ?? list[0];
  return `<div class="sheet-wrap" data-sheet="rk-claim"><div class="card sheet rk-claim" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <span class="kicker">Ranked</span>
    <h2>${esc(title)}</h2>
    ${top ? `<div class="rk-claim-hero t-${top.tier ?? 'rare'}"><span class="rk-claim-rays" aria-hidden="true"></span>${rewardThumb(top.id, 'hero')}</div>` : ''}
    <div class="rk-claim-sum">${money(rw.coins, rw.xp)}</div>
    ${list.length ? `<ul class="rk-claim-items">${list.map((it) => `<li><span class="rk-sw">${rewardThumb(it.id, 'rail')}</span><span><b>${esc(it.name)}</b><small>${esc(it.tier === 'legend' ? 'Legendary' : it.tier === 'epic' ? 'Epic' : 'Rare')} · in your collection</small></span></li>`).join('')}</ul>` : ''}
    ${rw.dups ? `<p class="muted small">${rw.dups} cosmetic${rw.dups === 1 ? ' was' : 's were'} already yours, so ${rw.dups === 1 ? 'it paid' : 'they paid'} coins instead.</p>` : ''}
    ${rw.steps.length ? `<ul class="rk-claim-items steps">${rw.steps.map((x) => `<li><span>${icon('star')}</span><span><b>${esc(x.label)}</b><small>${x.coins} coins · ${x.xp} XP</small></span></li>`).join('')}</ul>` : ''}
    <button class="btn btn-primary" data-act="rk-claim-close">Continue</button>
  </div></div>`;
}
const pendingLevel: { lvl: V12Claim['levelUp'] | null } = { lvl: null };
function showClaim(app: PluginHost, rw: V12Claim): void {
  app.root.querySelector('[data-sheet="rk-claim"]')?.remove();
  pendingLevel.lvl = rw.levelUp ?? null;
  app.root.insertAdjacentHTML('beforeend', claimSheet(rw));
  paintRankBalls(app.root);
  (app.root.querySelector('[data-sheet="rk-claim"] .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- actions
function afterClaim(app: PluginHost, rw: V12Claim): void {
  if (!rw.claimed.length && !rw.steps.length) {
    app.toast('Nothing to claim yet.');
    return;
  }
  app.persist();
  app.render();
  showClaim(app, rw);
}
registerAction('rk-claim', (app, [id, n]) => afterClaim(app, claimTier(app.data, id, Number(n))));
registerAction('rk-claim-past', (app, [id]) => {
  const v = seasonView(app.data);
  const p = v.past.find((x) => x.id === id);
  if (!p) return;
  const rw = claimTier(app.data, id, p.claimable[0]);
  for (const n of p.claimable.slice(1)) {
    const r = claimTier(app.data, id, n);
    rw.coins += r.coins;
    rw.xp += r.xp;
    rw.items.push(...r.items);
    rw.dups += r.dups;
    rw.claimed.push(...r.claimed);
    rw.levelUp = r.levelUp ?? rw.levelUp;
  }
  afterClaim(app, rw);
});
registerAction('rk-claim-all', (app) => afterClaim(app, claimAll(app.data)));
registerAction('rk-claim-close', (app) => {
  app.root.querySelector('[data-sheet="rk-claim"]')?.remove();
  const lvl = pendingLevel.lvl;
  pendingLevel.lvl = null;
  if (lvl && (lvl.levels.length || lvl.stars) && !app.root.querySelector('.sheet-wrap')) {
    app.root.insertAdjacentHTML('beforeend', levelUpSheet({ levelUp: lvl } as never, app.data.xp));
  }
});
registerAction('rk-tier', (app, [n]) => {
  const v = seasonView(app.data);
  const t = TRACK[Number(n) - 1];
  if (!t) return;
  const r = trackReward(app.data, v.id, t.n);
  const got = v.rec.claimed.includes(t.n);
  const itemId = got ? cosOf(v.id, t) : r.item;
  const what = itemId ? item(itemId)?.name : `${r.coins} coins`;
  app.toast(got ? `Tier ${t.n} claimed: ${what}.` : `Tier ${t.n} (${what}) unlocks at ${t.at} points: ${Math.max(0, t.at - v.rec.pts)} to go.`);
});

/** centre the Season Track rail on the reward being earned (the frontier), so it opens on what matters */
export function focusRail(root: ParentNode, smooth = false): void {
  const rl = root.querySelector<HTMLElement>('.rk-rail');
  if (!rl) return;
  const nodes = rl.querySelectorAll<HTMLElement>('.rk-n');
  const t = rl.querySelector<HTMLElement>('.rk-n.next') ?? [...nodes].reverse().find((x) => x.classList.contains('ready')) ?? nodes[nodes.length - 1];
  if (!t) return;
  const a = t.getBoundingClientRect();
  const b = rl.getBoundingClientRect();
  rl.scrollTo({ left: Math.max(0, rl.scrollLeft + (a.left + a.width / 2) - (b.left + b.width / 2)), behavior: smooth ? 'smooth' : 'auto' });
}

/** roll the season over when the clock has crossed into a new month (called when the ladder opens) */
export function rollSeason(app: PluginHost): boolean {
  const v = app.data.v12;
  if (!v) return false;
  const before = v.season.id;
  syncSeason(v, Date.now());
  if (v.season.id === before) return false;
  app.persist();
  return true;
}
export { claimableCount, SEASON_MAX, POOLS };
