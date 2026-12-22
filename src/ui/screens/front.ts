/** Boot, title, main menu, mode select. */
import type { Difficulty, GameMode, Screen } from '../../core/types';
import { Txt, clamp, esc, kick, tpl } from '../dom';
import { glyph } from '../device';
import { WORDMARK, wordmarkSVG } from '../logo';
import { STAR, medalSVG } from '../icons';
import { DIFF, DIFFS, MODE_NAME, foot, ruler, setRuler, trackName, type Ctx, type View } from '../view';

/** Boot and title share one view: the wordmark that loads on black simply stays while the race fades in behind it. */
export function frontView(cx: Ctx): View {
  const { app } = cx;
  const { el, r } = tpl(`<section class="scr front">
<div class="ft-black" data-r="black"></div><i class="scrim ft-scrim"></i>
<div class="ft-live" data-r="live"><span class="ft-tag">Live</span><div><b data-r="lvTrack"></b><span data-r="lvText"></span></div></div>
<div class="ft-mark" data-r="mark">${wordmarkSVG('hero')}</div>
<div class="ft-press" data-r="press"><span class="kb-only">Press any key</span><span class="pad-only">Press any button</span><span class="touch-only">Tap to start</span></div>
<div class="ft-note">Headphones on. A controller helps.</div>
</section>`);
  const svg = r.mark.querySelector('svg')!, wheel = svg.querySelector<SVGGElement>('.wm-wheel')!, trail = svg.querySelector<SVGPathElement>('.wm-trail')!;
  const letters = [...svg.querySelectorAll<SVGPathElement>('.wm-l')], gp = svg.querySelector<SVGGElement>('.wm-gp')!;
  const NS = 'http://www.w3.org/2000/svg', valve = document.createElementNS(NS, 'path');
  valve.setAttribute('d', `M${WORDMARK.ox},${WORDMARK.cy - 36}V${WORDMARK.cy - 57}`); valve.setAttribute('class', 'wm-valve');
  wheel.append(valve);
  // While the wheel rolls, the letters exist only where it has been: a clip that ends on the tyre itself.
  const clip = document.createElementNS(NS, 'clipPath'), cut = document.createElementNS(NS, 'path'), word = svg.querySelector<SVGGElement>('.wm-letters')!;
  clip.id = 'wm-boot'; clip.append(cut); svg.append(clip);
  let p = 0, now: Screen = 'boot', done = false, capT = 0;
  const lvTrack = new Txt(r.lvTrack), lvText = new Txt(r.lvText);
  const pose = () => {
    const W = WORDMARK, start = -W.ox - 80, e = p < 1 ? p : 1, dx = start * (1 - e);
    wheel.setAttribute('transform', `translate(${dx.toFixed(2)} 0) rotate(${((dx / W.r) * 57.3).toFixed(1)} ${W.ox} ${W.cy})`);
    trail.setAttribute('transform', `translate(${dx.toFixed(2)} 0)`);
    if (p < 1) {
      const x = W.ox + dx, q = W.r + 6;
      cut.setAttribute('d', `M-20,-40H${x}V${W.cy - q}A${q},${q} 0 0 0 ${x},${W.cy + q}V200H-20Z`);
      word.setAttribute('clip-path', 'url(#wm-boot)');
    } else word.removeAttribute('clip-path');
    // Freshly driven letters are hot and cool down with distance.
    letters.forEach((l, i) => { const far = W.ox + dx - (W.letters[i]?.x ?? 1e4) - 90; l.classList.toggle('on', i < 7 || p >= 1); l.style.setProperty('--h', i < 7 && p < 1 ? `${Math.round(clamp(1 - far / 380, 0, 1) * 100)}%` : '0%'); });
    gp.classList.toggle('on', p >= 1);
    valve.style.opacity = p >= 1 ? '0' : '1';
  };
  pose();
  const press = () => { if (now === 'title') cx.go('menu'); };
  addEventListener('keydown', (e) => { if (now === 'title' && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== 'Shift' && !/^F\d+$/.test(e.key)) press(); });
  el.addEventListener('click', press);
  cx.nav.bind(r.press, { ok: press });
  return {
    el,
    enter(prev, s) {
      now = s;
      if (s === 'title' && prev !== 'boot') { p = 1; done = true; pose(); }
      el.classList.toggle('title', s === 'title');
      return s === 'title' ? r.press : null;
    },
    leave() { now = 'race'; },
    back() { /* nowhere to go back to */ },
    update(dt) {
      if (!done) {
        // The wheel is the progress bar. It never runs faster than the eye can follow, never slower than the real load.
        const goal = now === 'title' ? 1 : clamp(app.loading, 0.04, 1), v = now === 'title' ? 1.6 : 0.85;
        if (p < goal) { p = Math.min(goal, p + dt * v * Math.min(1, 0.25 + (goal - p) * 4)); if (p > 0.998) p = 1; pose(); }
        if (p >= 1) { done = true; el.classList.add('ready'); kick(svg, 'land'); }
      }
      if (now === 'title' && (capT -= dt) <= 0) {
        capT = 0.5;
        const race = app.race, on = !!race && race.cars.length > 1;
        r.live.classList.toggle('on', on);
        if (on) {
          const a = race.cars[race.order[0]], b = race.cars[race.order[1]];
          lvTrack.set(trackName(race.track.def));
          const gap = a && b ? Math.max(0, (a.progress - b.progress) / Math.max(20, b.speed)) : 0;
          lvText.set(`${a?.info.name ?? ''} leads by ${gap.toFixed(1)} s, lap ${clamp(a?.lap ?? 1, 1, race.laps)} of ${race.laps}`);
        }
      }
    },
  };
}

export function menuView(cx: Ctx): View {
  const { app, nav } = cx;
  const items: [string, string, () => string, () => void][] = [
    ['quick', 'Quick race', () => quickText(), () => { cx.select(); app.startRace({ ...app.setup, mode: 'single', laps: undefined }); }],
    ['race', 'Race', () => 'Grand Prix, single race, time trial, or two players', () => { cx.toRace = true; cx.go('mode'); }],
    ['garage', 'Garage', () => `${app.cars.filter((c) => app.unlocked('car', c.id)).length} of ${app.cars.length} cars unlocked`, () => { cx.toRace = false; cx.go('garage'); }],
    ['settings', 'Settings', () => 'Graphics, sound, controls, accessibility', () => cx.go('settings')],
  ];
  const quickText = () => {
    const t = cx.track(app.setup.trackId), c = app.cars.find((q) => q.id === app.setup.carId);
    return `Straight to the grid: ${trackName(t) || 'next circuit'}, ${DIFF[app.setup.difficulty].name} class, in the ${c?.name ?? 'last car'}`;
  };
  const { el, r } = tpl(`<section class="scr menu"><i class="scrim left"></i><i class="scrim edges"></i>
<div class="mn-mark" data-r="mark">${wordmarkSVG()}</div>
<nav class="mn-list" data-r="list">${items.map(([id, n], i) => `<div class="mi" data-id="${id}" data-r="i_${id}" style="--i:${i}"><span class="mi-t">${n}</span><i class="tr"></i></div>`).join('')}</nav>
<p class="mn-sub" data-r="sub"></p>
<div class="mn-me" data-r="me"></div>
${foot([['ok', 'Select', 'ok'], ['back', 'Title', 'back']])}</section>`);
  let last = 'quick', met = false;
  items.forEach(([id, , sub, go]) => nav.bind(r['i_' + id], {
    ok: go,
    focus: () => { last = id; r.sub.textContent = sub(); kick(r.sub, 'swap'); },
  }));
  return {
    el,
    enter(prev) {
      const s = app.save;
      // Nobody has driven here yet: start them in the calm class. It stays a choice on the race screen.
      if (!met) { met = true; if (app.setup.difficulty === 'pro' && ![s.bestLap, s.bestRank, s.medals, s.cups].some((q) => Object.values(q).some(Boolean))) app.setup = { ...app.setup, difficulty: 'cadet' }; }
      const locked = [...app.cars.filter((c) => c.unlock && !app.unlocked('car', c.id)).map((c) => ({ n: c.name, s: c.unlock!.stars })), ...app.liveries.filter((c) => c.unlock && !app.unlocked('livery', c.id)).map((c) => ({ n: c.name + ' paint', s: c.unlock!.stars }))].sort((a, b) => a.s - b.s);
      const next = locked[0];
      r.me.innerHTML = `<div class="me-s">${STAR}<b class="num">${s.stars}</b></div>${next ? `<p>${esc(next.n)} at <span class="num">${next.s}</span> stars</p>${ruler('sm')}` : '<p>Everything unlocked</p>'}`;
      const ru = r.me.querySelector<HTMLElement>('.ruler');
      if (ru && next) requestAnimationFrame(() => setRuler(ru, s.stars / next.s));
      if (prev === 'title') {
        // The big wordmark travels to its corner.
        const from = document.querySelector('.front .ft-mark svg')?.getBoundingClientRect(), to = r.mark.getBoundingClientRect();
        if (from && to.width) r.mark.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.6,0,.1,1)' });
      }
      return r['i_' + last];
    },
    back() { cx.go('title'); },
  };
}

export function modeView(cx: Ctx): View {
  const { app, nav } = cx;
  const modes: [GameMode, string][] = [
    ['gp', 'Every circuit back to back. Points after each round, podium at the end.'],
    ['single', 'One circuit, seven rivals, three laps.'],
    ['trial', 'You, the road and the ghost of your best run.'],
  ];
  if (!matchMedia('(pointer: coarse)').matches) modes.push(['versus', 'Two players on one screen. Share the keyboard or plug in gamepads.']);
  const { el, r } = tpl(`<section class="scr mode"><i class="scrim bottom"></i>
<h1 class="hd">Race</h1>
<div class="md-cols" style="--n:${modes.length}">${modes.map(([id, t], i) => `<div class="md" data-r="m_${id}" style="--i:${i}"><i class="tr"></i><h2>${MODE_NAME[id]}</h2><p>${t}</p><div class="md-rec" data-r="rec_${id}"></div></div>`).join('')}</div>
<div class="md-diff" data-r="diff"><span class="lab">Speed class</span><div class="seg" data-r="seg">${DIFFS.map((d) => `<span data-d="${d}">${DIFF[d].name}</span>`).join('')}<i class="seg-h"></i></div><p data-r="dt"></p></div>
${foot([['ok', 'Choose car', 'ok'], ['leftright', 'Mode'], ['back', 'Back', 'back']])}</section>`);
  let mode: GameMode = 'gp';
  const setDiff = (d: Difficulty, sound = true) => {
    if (d !== app.setup.difficulty && sound) app.bus.emit('uiMove', {});
    app.setup = { ...app.setup, difficulty: d };
    r.seg.style.setProperty('--at', String(DIFFS.indexOf(d)));
    r.seg.querySelectorAll<HTMLElement>('[data-d]').forEach((e) => e.classList.toggle('on', e.dataset.d === d));
    r.dt.textContent = DIFF[d].text;
    records();
  };
  const records = () => {
    const d = app.setup.difficulty, cup = app.save.cups[d] ?? 0;
    r.rec_gp.innerHTML = cup ? `${medalSVG(cup)}<span>${['', 'Third', 'Second', 'Champion'][cup]} in the ${DIFF[d].name} cup</span>` : `${medalSVG(0)}<span>No ${DIFF[d].name} cup yet</span>`;
    const wins = app.tracks.filter((t) => app.save.bestRank[`${t.id}:${d}`] === 1).length;
    r.rec_single.innerHTML = `${medalSVG(wins === app.tracks.length && wins ? 3 : 0)}<span><b class="num">${wins}</b> of <b class="num">${app.tracks.length}</b> circuits won</span>`;
    const md = app.tracks.map((t) => Math.max(app.save.medals[t.id] ?? 0, app.save.medals[`${t.id}:${d}`] ?? 0));
    r.rec_trial.innerHTML = md.map((m) => medalSVG(m)).join('') + `<span>${md.filter(Boolean).length ? 'Medals so far' : 'No medals yet'}</span>`;
  };
  const step = (n: number) => { const i = clamp(DIFFS.indexOf(app.setup.difficulty) + n, 0, 2); setDiff(DIFFS[i]); };
  const go = () => { app.setup = { ...app.setup, mode }; cx.toRace = true; cx.go('garage'); };
  modes.forEach(([id]) => nav.bind(r['m_' + id], {
    ok: go,
    focus: () => { mode = id; el.querySelectorAll('.md').forEach((m) => m.classList.toggle('cur', m === r['m_' + id])); },
    dir: (d) => { if (d === 'down') { nav.focus(r.diff, true); return true; } return d === 'up'; },
  }));
  nav.bind(r.diff, {
    ok: go,
    dir: (d) => { if (d === 'up') nav.focus(r['m_' + mode], true); else if (d !== 'down') step(d === 'left' ? -1 : 1); return true; },
  });
  r.seg.querySelectorAll<HTMLElement>('[data-d]').forEach((e) => e.addEventListener('click', (ev) => { ev.stopPropagation(); setDiff(e.dataset.d as Difficulty); }));
  return {
    el,
    enter() {
      mode = app.setup.mode === 'attract' ? 'gp' : app.setup.mode;
      setDiff(app.setup.difficulty, false);
      return r['m_' + mode];
    },
    back() { cx.go('menu'); },
    alt() { setDiff(DIFFS[(DIFFS.indexOf(app.setup.difficulty) + 1) % 3]); },
  };
}
