/** Circuit select (three posters, the chosen one floods with its colour) and the loading screen that grows out of it. */
import type { TrackDef } from '../../core/types';
import { Num, Txt, clamp, fmtTime, kick, ordinal, tpl } from '../dom';
import { medalName, medalSVG } from '../icons';
import { centreline, emblem, mapSVG } from '../trackmap';
import { themeOf } from '../theme';
import { DIFF, MODE_NAME, diffPips, foot, km, medalTimes, record, trackName, type Ctx, type View } from '../view';

export const posterVars = (t: TrackDef) => { const c = themeOf(t); return `--p:${c.accent};--pi:${c.ink};--pp:${c.paper};--on:${c.onAccent};--ps:${c.second}`; };

export function tracksView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr tracks"><i class="scrim full"></i>
<h1 class="hd" data-r="head">Choose a circuit</h1><p class="tk-sub" data-r="sub"></p>
<div class="posters" data-r="row"></div>
${foot([['ok', 'Start race', 'ok'], ['leftright', 'Circuit'], ['back', 'Back', 'back']])}</section>`);
  const okLabel = el.querySelector<HTMLElement>('.foot [data-act="ok"] > span:last-child')!;
  let cards: HTMLElement[] = [], cur = 0, key = '';
  const start = () => {
    cx.select();
    const s = app.setup, gp = s.mode === 'gp', id = gp ? app.tracks[0].id : app.tracks[cur].id;
    app.setup = { ...s, trackId: id };
    app.startRace(app.setup);
  };
  const facts = (t: TrackDef) => {
    const d = app.setup.difficulty, rec = record(app, t.id, d), trial = app.setup.mode === 'trial';
    const next = rec.medal < 4 ? medalTimes(t, d)[4 - (rec.medal + 1)] : null;
    const rows: [string, string][] = [['Length', `<b class="num">${km(centreline(t).length)}</b>`], ['Laps', `<b class="num">${app.setup.laps ?? t.laps}</b>`], ['Best lap', `<b class="num">${fmtTime(rec.lap)}</b>`], ['Best race', `<b class="num">${fmtTime(rec.total)}</b>`]];
    const foot = trial
      ? `<div class="po-md">${medalSVG(rec.medal)}<p>${rec.medal ? medalName(rec.medal) + ' medal' : 'No medal yet'}${next ? `<br><span>${medalName(rec.medal + 1)} at <b class="num">${fmtTime(next)}</b></span>` : ''}</p></div>`
      : `<div class="po-md">${rec.rank ? `<b class="po-rk num">${rec.rank}<sup>${ordinal(rec.rank)}</sup></b><p>Best finish<br><span>${DIFF[d].name} class</span></p>` : `<p>Not raced yet<br><span>${DIFF[d].name} class</span></p>`}</div>`;
    return `<dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${foot}`;
  };
  const build = () => {
    r.row.replaceChildren();
    const n = app.tracks.length;
    r.row.style.setProperty('--n', String(n)); r.row.style.setProperty('--g', n > 3 ? '2.9' : '2.35');
    cards = app.tracks.map((t, i) => {
      const { el: c } = tpl(`<article class="poster" style="${posterVars(t)};--i:${i}" aria-label="${trackName(t)}">${emblem(t.id)}
<div class="po-in"><p class="po-top">${app.setup.mode === 'gp' ? `<span>Round ${i + 1}</span>` : ''}${diffPips(t.difficulty)}</p>
<h2>${trackName(t).split(' ').join('<br>')}</h2><p class="po-st">${t.subtitle.replace(/(\d) (?=[ap]\.m\.)/g, '$1&nbsp;')}</p>
<p class="po-bl">${t.blurb}</p><div class="po-more">${facts(t)}</div></div>
<div class="po-map">${mapSVG(t, 500, 460, 24)}</div></article>`);
      nav.bind(c, {
        ok: () => start(),
        focus: () => pick(i),
        dir: (d) => d === 'up' || d === 'down',
      });
      c.dataset.tap = '';
      r.row.append(c);
      return c;
    });
  };
  const pick = (i: number) => {
    cur = i;
    cards.forEach((c, k) => c.classList.toggle('cur', k === i));
    kick(cards[i], 'draw');
    cx.theme(app.tracks[i]);
  };
  return {
    el,
    enter() {
      const s = app.setup, k = JSON.stringify([s.mode, s.difficulty, app.save.bestLap, app.save.bestTotal, app.save.medals, app.save.bestRank, app.tracks.length]);
      if (k !== key) { key = k; build(); }
      const gp = s.mode === 'gp';
      r.head.textContent = gp ? 'Grand Prix' : 'Choose a circuit';
      r.sub.textContent = gp ? `${app.tracks.length} rounds, ${DIFF[s.difficulty].name} class. The first round starts here.` : `${MODE_NAME[s.mode]}, ${DIFF[s.difficulty].name} class`;
      okLabel.textContent = gp ? 'Start Grand Prix' : s.mode === 'trial' ? 'Start run' : 'Start race';
      cur = gp ? 0 : Math.max(0, app.tracks.findIndex((t) => t.id === s.trackId));
      return cards[cur] ?? null;
    },
    leave(next) { if (next !== 'loading') cx.theme(cx.track()); },
    back() { cx.go('garage'); },
  };
}

const TIPS = [
  'Hold the drift until the light turns magenta. That release boosts the longest.',
  'Tap drift with a direction while airborne. Landing the trick gives you a boost.',
  'Sit in the wake of a car ahead, then pull out. The slingshot costs nothing.',
  'Fire an Arc Mine or raise Aegis when the missile warning closes in.',
  'Every photon adds a little top speed. A hit costs you three.',
  'Press the throttle half a second before Go for a flying start. Holding it all along gives a normal one.',
  'Look back before you drop a mine. Someone is usually there.',
  'In grav-lock your wheels fold and the wall becomes the road. Steer as usual.',
  'Counter-steer in a drift to run wide. Steer in to tighten the line.',
  'The further back you are, the stronger the items from the prism gates.',
];

export function loadingView(cx: Ctx): View {
  const { app } = cx;
  const { el, r } = tpl(`<section class="scr loading"><div class="ld" data-r="ld"><div class="ld-em" data-r="em"></div>
<div class="ld-t"><p class="ld-r" data-r="round"></p><h1 data-r="name"></h1><p class="ld-s" data-r="subt"></p></div>
<div class="ld-map" data-r="map"></div>
<p class="ld-tip" data-r="tip"></p><p class="ld-pc"><b class="num" data-r="pc">0</b><span>%</span></p></div></section>`);
  const pc = new Txt(r.pc, '0');
  let draw = new Num(r.map, '--draw', 0.004), shown = 0, tipT = 0, tip = Math.floor(Math.random() * TIPS.length);
  return {
    el,
    enter(prev) {
      const id = app.setup.trackId, t = cx.track(id);
      shown = 0; draw = new Num(r.map, '--draw', 0.004); draw.set(1); pc.set('0');
      if (t) {
        cx.theme(t);
        r.ld.setAttribute('style', posterVars(t));
        r.em.innerHTML = emblem(t.id); r.name.innerHTML = trackName(t).split(' ').join('<br>'); r.subt.textContent = t.subtitle;
        r.map.innerHTML = mapSVG(t, 900, 760, 40);
      }
      const s = app.setup, i = app.tracks.findIndex((q) => q.id === id);
      r.round.textContent = s.mode === 'gp' ? `Grand Prix, round ${i + 1} of ${app.tracks.length}` : `${MODE_NAME[s.mode]}, ${DIFF[s.difficulty].name} class`;
      // Grow out of the poster that was chosen.
      const card = document.querySelector<HTMLElement>(prev === 'tracks' ? '.poster.cur' : prev === 'results' ? '.results.ahead .rs-next' : '.none')?.getBoundingClientRect();
      const W = innerWidth, H = innerHeight, cut = card && prev === 'results' ? H * 0.27 : 0, box = (l: number, t: number, q: number, b: number, c: number) => `polygon(${l + c}px ${t}px, ${q}px ${t}px, ${q}px ${b}px, ${l}px ${b}px)`;
      r.ld.animate(card ? [{ clipPath: box(card.left, card.top, card.right, card.bottom, cut) }, { clipPath: box(-cut, 0, W, H, cut) }] : [{ opacity: 0 }, { opacity: 1 }], { duration: card ? 460 : 200, easing: 'cubic-bezier(.7,0,.15,1)' });
      tipT = 0;
      return null;
    },
    // A track that is already loaded can be ready before the poster has grown: never leave it half open.
    // Reading the style afterwards settles the full-screen shape, so the wipe that follows has a start value.
    leave() { shown = 1; draw.set(0); pc.set('100'); r.ld.getAnimations().forEach((a) => a.cancel()); void getComputedStyle(r.ld).clipPath; },
    back() { /* loading cannot be cancelled */ },
    update(dt) {
      const goal = clamp(app.loading, 0, 1);
      if (goal < shown - 0.3) shown = goal;
      shown += (goal - shown) * Math.min(1, dt * 7);
      if (goal >= 1 && shown > 0.985) shown = 1;
      draw.set(1 - shown); pc.set(String(Math.round(shown * 100)));
      if ((tipT -= dt) <= 0) { tipT = 5.5; tip = (tip + 1) % TIPS.length; r.tip.textContent = TIPS[tip]; kick(r.tip, 'swap'); }
    },
  };
}
