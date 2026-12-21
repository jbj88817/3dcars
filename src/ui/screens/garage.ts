/** Garage: the car turns in the middle of the screen, everything else stays at the edges. */
import type { CarSpec, Livery } from '../../core/types';
import { Txt, clamp, countTo, kick, tpl } from '../dom';
import { CHEV, LOCK, STAR } from '../icons';
import { foot, ruler, setRuler, stars, type Ctx, type View } from '../view';

const STATS: [keyof CarSpec['stats'], string][] = [['speed', 'Top speed'], ['accel', 'Acceleration'], ['handling', 'Handling'], ['drift', 'Drift'], ['weight', 'Weight']];
const FINISH: Record<Livery['finish'], string> = { gloss: 'Gloss', metallic: 'Metallic', pearl: 'Pearl', satin: 'Satin', chrome: 'Chrome', carbon: 'Carbon' };

export function garageView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr garage"><i class="scrim corner"></i><i class="scrim right"></i>
<h1 class="hd">Garage</h1><div class="gr-stars" data-r="stars"></div>
<div class="gr-prev" data-r="prev" role="button" aria-label="Previous car">${CHEV('l')}<span data-r="prevN"></span></div>
<div class="gr-next" data-r="next" role="button" aria-label="Next car"><span data-r="nextN"></span>${CHEV('r')}</div>
<div class="gr-id" data-r="id"><p class="gr-mk"><span data-r="maker"></span><span class="num" data-r="idx"></span></p><h2 data-r="name"></h2><p class="gr-tg" data-r="tag"></p></div>
<div class="gr-lock" data-r="lock">${LOCK}<div><b data-r="lockT"></b><span data-r="lockS"></span></div></div>
<div class="gr-stats">${STATS.map(([k, n], i) => `<div class="st" data-r="s_${k}" style="--i:${i}"><span class="st-n">${n}</span><span class="st-d num" data-r="d_${k}"></span><b class="num" data-r="v_${k}">0</b>${ruler()}</div>`).join('')}<p class="st-c" data-r="cmp"></p></div>
<div class="gr-liv" data-r="liv"><p class="lv-n"><b data-r="lvName"></b><span data-r="lvFin"></span></p><div class="lv-row" data-r="row"></div></div>
<div class="gr-car" data-r="car" data-pick></div>
${foot([['ok', 'Choose', 'ok'], ['leftright', 'Change'], ['back', 'Back', 'back']])}</section>`);
  let ci = 0, li = 0, prev: CarSpec | null = null, cancel: (() => void)[] = [], sweep: number[] = [];
  const name = new Txt(r.name), maker = new Txt(r.maker), idx = new Txt(r.idx), tag = new Txt(r.tag);
  const okLabel = el.querySelector<HTMLElement>('.foot [data-act="ok"] > span:last-child')!;
  const sw: HTMLElement[] = [];

  const buildSwatches = () => {
    if (sw.length === app.liveries.length) return;
    sw.length = 0; r.row.replaceChildren();
    app.liveries.forEach((l, i) => {
      const { el: e } = tpl(`<div class="sw fin-${l.finish}" data-pick style="--b:${l.base};--a:${l.accent};--g:${l.glow}" aria-label="${l.name}, ${l.finish}"><i class="sw-c"></i><i class="sw-u"></i>${l.unlock ? LOCK : ''}</div>`);
      nav.bind(e, { ok: confirm, focus: () => { setLivery(i); }, dir: (d) => { if (d === 'up') { nav.focus(r.car, true); return true; } if (d === 'left' && i === 0) return true; return d === 'down'; } });
      sw.push(e); r.row.append(e);
    });
  };
  const locks = () => {
    const c = app.cars[ci], l = app.liveries[li], cl = c && !app.unlocked('car', c.id), ll = l && !app.unlocked('livery', l.id);
    const need = cl ? c.unlock?.stars ?? 0 : ll ? l.unlock?.stars ?? 0 : 0, on = !!(cl || ll);
    r.lock.classList.toggle('on', on);
    el.classList.toggle('locked', !!cl);
    if (on) { r.lockT.innerHTML = `Unlocks at <span class="num">${need}</span>${STAR}`; r.lockS.textContent = `${cl ? c.name : l.name + ' paint'}: ${need - app.save.stars} more to go`; }
    return on;
  };
  const setCar = (i: number, dir: number) => {
    const n = app.cars.length;
    if (!n) return;
    prev = app.cars[ci] ?? null;
    ci = (i + n) % n;
    const c = app.cars[ci];
    name.set(c.name); maker.set(c.maker); tag.set(c.tagline); idx.set(`${ci + 1}/${n}`);
    r.prevN.textContent = app.cars[(ci - 1 + n) % n].name; r.nextN.textContent = app.cars[(ci + 1) % n].name;
    r.id.style.setProperty('--dir', String(dir));
    if (dir) kick(r.id, 'swap');
    cancel.forEach((f) => f()); cancel = [];
    const from = dir ? prev : null;
    for (const [k] of STATS) {
      const v = c.stats[k], p = from ? from.stats[k] : v, d = v - p, dEl = r['d_' + k];
      sweep.forEach(clearTimeout); sweep = [];
      setRuler(r['s_' + k].querySelector('.ruler')!, v / 10, p / 10);
      r['s_' + k].classList.toggle('cmp', Math.abs(d) > 0.04);
      dEl.textContent = Math.abs(d) > 0.04 ? (d > 0 ? '+' : '−') + Math.abs(d).toFixed(1) : '';
      dEl.dataset.s = d > 0 ? 'up' : 'dn';
      cancel.push(countTo(p, v, 380, 0, (q) => { r['v_' + k].textContent = q.toFixed(1); }));
    }
    r.cmp.textContent = from ? `Compared with the ${from.name}` : '';
    locks();
    app.preview(c.id, app.liveries[li]?.id ?? app.save.lastLivery);
  };
  const setLivery = (i: number) => {
    li = clamp(i, 0, Math.max(0, app.liveries.length - 1));
    const l = app.liveries[li];
    if (!l) return;
    sw.forEach((s, k) => { s.classList.toggle('on', k === li); s.classList.toggle('lk', !app.unlocked('livery', app.liveries[k].id)); });
    r.lvName.textContent = l.name; r.lvFin.textContent = FINISH[l.finish];
    locks();
    app.preview(app.cars[ci]?.id ?? app.save.lastCar, l.id);
  };
  const stepCar = (d: number) => { app.bus.emit('uiMove', {}); setCar(ci + d, d); };
  function confirm() {
    if (locks()) { cx.denied(); kick(r.lock, 'shake'); return; }
    const c = app.cars[ci], l = app.liveries[li];
    if (c && l) app.setup = { ...app.setup, carId: c.id, liveryId: l.id };
    cx.go(cx.toRace ? 'tracks' : 'menu');
  }
  nav.bind(r.car, {
    ok: confirm,
    dir: (d) => { if (d === 'left' || d === 'right') { stepCar(d === 'left' ? -1 : 1); return true; } if (d === 'down' && sw[li]) nav.focus(sw[li], true); return true; },
  });
  r.prev.addEventListener('click', () => stepCar(-1));
  r.next.addEventListener('click', () => stepCar(1));
  return {
    el,
    enter() {
      buildSwatches();
      r.stars.innerHTML = stars(app.save.stars);
      okLabel.textContent = cx.toRace ? 'Choose circuit' : 'Drive this one';
      ci = Math.max(0, app.cars.findIndex((c) => c.id === (app.setup.carId || app.save.lastCar)));
      li = Math.max(0, app.liveries.findIndex((l) => l.id === (app.setup.liveryId || app.save.lastLivery)));
      setCar(ci, 0); setLivery(li);
      // Stat rulers sweep up from zero like a watch hand self-check.
      el.querySelectorAll<HTMLElement>('.gr-stats .ruler').forEach((e, i) => { const v = e.style.getPropertyValue('--v'); e.style.setProperty('--v', '0'); sweep.push(window.setTimeout(() => e.style.setProperty('--v', v), 120 + i * 50)); });
      return r.car;
    },
    leave() { cancel.forEach((f) => f()); cancel = []; },
    back() { const s = app.setup; app.preview(s.carId, s.liveryId); cx.go(cx.toRace ? 'mode' : 'menu'); },
  };
}
