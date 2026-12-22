/** Garage: the car turns in the middle of the screen, everything else stays at the edges. */
import type { AppApi, CarSpec, Livery } from '../../core/types';
import { Txt, clamp, countTo, kick, tpl } from '../dom';
import { CHEV, LOCK, STAR } from '../icons';
import { store } from '../store';
import { foot, ruler, setRuler, stars, type Ctx, type View } from '../view';

const STATS: [keyof CarSpec['stats'], string][] = [['speed', 'Top speed'], ['accel', 'Acceleration'], ['handling', 'Handling'], ['drift', 'Drift'], ['weight', 'Weight']];
const FINISH: Record<Livery['finish'], string> = { gloss: 'Gloss', metallic: 'Metallic', pearl: 'Pearl', satin: 'Satin', chrome: 'Chrome', carbon: 'Carbon' };

const rgb = (h: string) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Something for player two that nobody mixes up with the first car: last time's choice, else another car in the paint least like it. */
export function secondRide(app: AppApi, one: { carId: string; liveryId: string }): { carId: string; liveryId: string } {
  const old = app.setup.p2 ?? store.p2;
  if (old && app.cars.some((c) => c.id === old.carId) && app.liveries.some((l) => l.id === old.liveryId) && app.unlocked('car', old.carId) && app.unlocked('livery', old.liveryId) && old.liveryId !== one.liveryId) return old;
  const car = app.cars.find((c) => c.id !== one.carId && app.unlocked('car', c.id))?.id ?? one.carId, a = rgb(app.liveries.find((l) => l.id === one.liveryId)?.base ?? '#888888');
  const far = (l: Livery) => { const b = rgb(l.base); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
  const paint = app.liveries.filter((l) => l.id !== one.liveryId && app.unlocked('livery', l.id)).sort((x, y) => far(y) - far(x))[0];
  return { carId: car, liveryId: paint?.id ?? one.liveryId };
}

export function garageView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr garage"><i class="scrim corner"></i><i class="scrim right"></i>
<h1 class="hd" data-r="head">Garage</h1><p class="tk-sub" data-r="sub"></p><div class="gr-stars" data-r="stars"></div>
<div class="gr-prev" data-r="prev" role="button" aria-label="Previous car">${CHEV('l')}<span data-r="prevN"></span></div>
<div class="gr-next" data-r="next" role="button" aria-label="Next car"><span data-r="nextN"></span>${CHEV('r')}</div>
<div class="gr-id" data-r="id"><p class="gr-mk"><span data-r="maker"></span><span class="num" data-r="idx"></span></p><h2 data-r="name"></h2><p class="gr-tg" data-r="tag"></p></div>
<div class="gr-lock" data-r="lock">${LOCK}<div><b data-r="lockT"></b><span data-r="lockS"></span></div></div>
<div class="gr-stats">${STATS.map(([k, n], i) => `<div class="st" data-r="s_${k}" style="--i:${i}"><span class="st-n">${n}</span><span class="st-d num" data-r="d_${k}"></span><b class="num" data-r="v_${k}">0</b>${ruler()}</div>`).join('')}<p class="st-c" data-r="cmp"></p></div>
<div class="gr-liv" data-r="liv"><p class="lv-n"><b data-r="lvName"></b><span data-r="lvFin"></span></p><div class="lv-row" data-r="row"></div></div>
<div class="gr-car" data-r="car" data-pick></div>
${foot([['ok', 'Choose', 'ok'], ['leftright', 'Change'], ['back', 'Back', 'back']])}</section>`);
  // In versus the page is walked through twice, once for each player.
  let seat = 0, two = false;
  const head = new Txt(r.head, 'Garage'), sub = new Txt(r.sub);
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
    const c = app.cars[ci], l = app.liveries[li], one = app.setup;
    if (seat && c?.id === one.carId && l?.id === one.liveryId) {
      r.lock.classList.add('on', 'taken'); el.classList.remove('locked');
      r.lockT.textContent = 'Player 1 has this one'; r.lockS.textContent = 'Pick another car or paint'; return true;
    }
    r.lock.classList.remove('taken');
    const cl = c && !app.unlocked('car', c.id), ll = l && !app.unlocked('livery', l.id);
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
    if (c && l) {
      if (seat) { app.setup = { ...app.setup, p2: { carId: c.id, liveryId: l.id } }; store.p2 = app.setup.p2; }
      else app.setup = { ...app.setup, carId: c.id, liveryId: l.id };
    }
    if (two && !seat) { cx.select(); sit(1, 1); nav.focus(r.car, false); return; }
    cx.go(cx.toRace ? 'tracks' : 'menu');
  }
  /** Fill the page for a player. `dir` slides the car name in when the seat changes on the spot. */
  const sit = (n: number, dir: number) => {
    seat = n;
    const s = app.setup, ride = n ? secondRide(app, s) : { carId: s.carId || app.save.lastCar, liveryId: s.liveryId || app.save.lastLivery };
    head.set(two ? `Player ${n + 1}` : 'Garage'); sub.set(two ? 'Choose your car and paint' : '');
    if (two && dir) { kick(r.head, 'swap'); kick(r.sub, 'swap'); }
    okLabel.textContent = two ? (n ? 'Choose circuit' : 'Player 2 is next') : cx.toRace ? 'Choose circuit' : 'Drive this one';
    sw.forEach((e, k) => e.classList.toggle('p1', !!n && app.liveries[k].id === s.liveryId));
    ci = Math.max(0, app.cars.findIndex((c) => c.id === ride.carId));
    li = Math.max(0, app.liveries.findIndex((l) => l.id === ride.liveryId));
    setCar(ci, 0); setLivery(li);
    if (dir) { r.id.style.setProperty('--dir', String(dir)); kick(r.id, 'swap'); }
  };
  nav.bind(r.car, {
    ok: confirm,
    dir: (d) => { if (d === 'left' || d === 'right') { stepCar(d === 'left' ? -1 : 1); return true; } if (d === 'down' && sw[li]) nav.focus(sw[li], true); return true; },
  });
  r.prev.addEventListener('click', () => stepCar(-1));
  r.next.addEventListener('click', () => stepCar(1));
  return {
    el,
    enter(from) {
      cx.theme(cx.track());
      buildSwatches();
      r.stars.innerHTML = stars(app.save.stars);
      two = cx.toRace && app.setup.mode === 'versus';
      sit(two && from === 'tracks' ? 1 : 0, 0);
      // Stat rulers sweep up from zero like a watch hand self-check.
      el.querySelectorAll<HTMLElement>('.gr-stats .ruler').forEach((e, i) => { const v = e.style.getPropertyValue('--v'); e.style.setProperty('--v', '0'); sweep.push(window.setTimeout(() => e.style.setProperty('--v', v), 120 + i * 50)); });
      return r.car;
    },
    leave() { cancel.forEach((f) => f()); cancel = []; },
    back() { if (seat) { app.bus.emit('uiBack', {}); sit(0, -1); nav.focus(r.car, false); return; } const s = app.setup; app.preview(s.carId, s.liveryId); cx.go(cx.toRace ? 'mode' : 'menu'); },
  };
}
