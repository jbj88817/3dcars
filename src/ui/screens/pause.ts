/** Pause menu and photo mode. */
import { Txt, clamp, fmtClock, kick, ordinal, tpl } from '../dom';
import { glyph } from '../device';
import { ruler, setRuler, foot, DIFF, MODE_NAME, trackName, type Ctx, type View } from '../view';
import { CHEV } from '../icons';
import { FILTERS as RENDER_FILTERS } from '../../render/glsl/grade';

export function pauseView(cx: Ctx): View {
  const { app, nav } = cx;
  const items: [string, string, () => void][] = [
    ['resume', 'Resume', () => { cx.select(); app.resume(); }],
    ['restart', 'Restart', () => { cx.select(); app.restart(); }],
    ['photo', 'Photo mode', () => cx.go('photo')],
    ['settings', 'Settings', () => cx.go('settings')],
    ['quit', 'Leave race', () => { if (!armed) { armed = true; r.i_quit.querySelector('.mi-t')!.textContent = 'Leave for real?'; r.i_quit.classList.add('warn'); app.bus.emit('uiMove', {}); return; } cx.select(); app.quit(); }],
  ];
  let armed = false;
  const { el, r } = tpl(`<section class="scr pause"><i class="scrim dim"></i><i class="scrim left"></i><i class="scrim edges"></i>
<h1 class="hd">Paused</h1>
<nav class="mn-list sm">${items.map(([id, n], i) => `<div class="mi" data-r="i_${id}" style="--i:${i}"><span class="mi-t">${n}</span><i class="tr"></i></div>`).join('')}</nav>
<div class="ps-info" data-r="info"></div>
${foot([['ok', 'Select', 'ok'], ['back', 'Resume', 'back']])}</section>`);
  const disarm = () => { armed = false; r.i_quit.querySelector('.mi-t')!.textContent = 'Leave race'; r.i_quit.classList.remove('warn'); };
  items.forEach(([id, , go]) => nav.bind(r['i_' + id], { ok: go, focus: () => { if (id !== 'quit') disarm(); } }));
  let last = 'resume';
  return {
    el,
    enter(prev) {
      disarm();
      const race = app.race, v = race?.cars[race.playerIndex];
      if (race && v) {
        const trial = race.cars.length < 2;
        r.info.innerHTML = `<h2>${trackName(race.track.def)}</h2><p>${MODE_NAME[race.mode]}, ${DIFF[race.difficulty].name} class</p>
<dl>${trial ? '' : (race.mode === 'versus' ? race.cars.slice(0, 2) : [v]).map((c) => `<div><dt>${race.mode === 'versus' ? c.info.name : 'Position'}</dt><dd class="num">${c.rank}<sup>${ordinal(c.rank)}</sup></dd></div>`).join('')}<div><dt>Lap</dt><dd class="num">${clamp(v.lap, 1, race.laps)}<small>/${race.laps}</small></dd></div><div><dt>Time</dt><dd class="num">${fmtClock(Math.max(0, race.time))}</dd></div></dl>`;
      } else r.info.replaceChildren();
      last = prev === 'photo' ? 'photo' : prev === 'settings' ? 'settings' : 'resume';
      return r['i_' + last];
    },
    back() { app.resume(); },
  };
}

/** The renderer owns the list; the ids are plain words, so they double as labels. */
export const FILTERS: [id: string | null, name: string][] = [[null, 'None'], ...RENDER_FILTERS.map((f): [string, string] => [f, f[0].toUpperCase() + f.slice(1)])];

export function photoView(cx: Ctx): View {
  const { app, nav } = cx;
  type P = { fov: number; roll: number; exposure: number; focus: number; aperture: number };
  const DEF: P = { fov: 45, roll: 0, exposure: 0, focus: 0.35, aperture: 0.3 };
  let st: P = { ...DEF }, fi = 0, hidden = false, busy = false;
  const rows: { k: keyof P; n: string; min: number; max: number; step: number; f: (v: number) => string }[] = [
    { k: 'fov', n: 'Lens', min: 15, max: 100, step: 1, f: (v) => Math.round(18 / Math.tan((v * Math.PI) / 360)) + ' mm' },
    { k: 'focus', n: 'Focus', min: 0, max: 1, step: 0.02, f: (v) => Math.round(v * 100) + '%' },
    { k: 'aperture', n: 'Aperture', min: 0, max: 1, step: 0.05, f: (v) => (v <= 0 ? 'Off' : 'f/' + (22 * (1.4 / 22) ** v).toFixed(1)) },
    { k: 'exposure', n: 'Exposure', min: -2, max: 2, step: 0.1, f: (v) => (Math.abs(v) < 0.05 ? '0' : v > 0 ? '+' + v.toFixed(1) : '−' + Math.abs(v).toFixed(1)) + ' EV' },
    { k: 'roll', n: 'Tilt', min: -45, max: 45, step: 1, f: (v) => (v < 0 ? '−' : '') + Math.abs(Math.round(v)) + '°' },
  ];
  const { el, r } = tpl(`<section class="scr photo"><i class="ph-fr" data-r="frame"></i>
<div class="ph-p" data-r="panel"><h1>Photo</h1>${rows.map((q, i) => `<div class="pr-r" data-r="p_${q.k}" style="--i:${i}"><span>${q.n}</span>${ruler('sm')}<b class="num"></b></div>`).join('')}
<div class="pr-r fl" data-r="p_filter"><span>Filter</span><i class="sr-a">${CHEV('l')}</i><b data-r="fname">None</b><i class="sr-a">${CHEV('r')}</i></div>
<div class="btn" data-r="shoot"><span>Save picture</span></div></div>
<p class="ph-done" data-r="done">Saved to your downloads</p>
<div class="ph-h">${foot([['move', 'Move camera'], ['alt', 'Hide panel', 'alt'], ['back', 'Back', 'back']])}</div></section>`);
  const fname = new Txt(r.fname, 'None');
  const paint = (q: typeof rows[number]) => { const e = r['p_' + q.k]; setRuler(e.querySelector('.ruler')!, (st[q.k] - q.min) / (q.max - q.min)); e.querySelector('b')!.textContent = q.f(st[q.k]); };
  for (const q of rows) {
    const e = r['p_' + q.k], ru = e.querySelector<HTMLElement>('.ruler')!;
    const set = (v: number) => { v = +clamp(Math.round(v / q.step) * q.step, q.min, q.max).toFixed(3); if (v === st[q.k]) return; st[q.k] = v; app.photo.set({ [q.k]: v }); paint(q); };
    nav.bind(e, { ok: () => { st[q.k] = DEF[q.k]; app.photo.set({ [q.k]: st[q.k] }); paint(q); cx.select(); }, dir: (d) => { if (d !== 'left' && d !== 'right') return false; set(st[q.k] + (d === 'left' ? -1 : 1) * q.step); return true; } });
    const drag = (ev: PointerEvent) => { const b = ru.getBoundingClientRect(); set(q.min + clamp((ev.clientX - b.left) / b.width, 0, 1) * (q.max - q.min)); };
    ru.addEventListener('pointerdown', (ev) => { ru.setPointerCapture(ev.pointerId); drag(ev); });
    ru.addEventListener('pointermove', (ev) => { if (ru.hasPointerCapture(ev.pointerId)) drag(ev); });
    ru.addEventListener('click', (ev) => ev.stopPropagation());
  }
  const filter = (d: number) => { fi = (fi + d + FILTERS.length) % FILTERS.length; fname.set(FILTERS[fi][1]); app.photo.set({ filter: FILTERS[fi][0] }); app.bus.emit('uiMove', {}); };
  nav.bind(r.p_filter, { ok: () => filter(1), dir: (d) => { if (d !== 'left' && d !== 'right') return false; filter(d === 'left' ? -1 : 1); return true; } });
  const shoot = () => {
    if (busy) return;
    busy = true; cx.select();
    kick(r.frame, 'snap');
    app.photo.capture().then(() => { kick(r.done, 'on'); }, () => cx.denied()).finally(() => { busy = false; });
  };
  nav.bind(r.shoot, { ok: shoot });
  const hide = (v: boolean) => { hidden = v; el.classList.toggle('bare', v); };
  return {
    el,
    enter() {
      st = { ...DEF, fov: clamp(app.save.settings.fov - 15, 25, 80) }; fi = 0; fname.set('None'); hide(false);
      rows.forEach(paint);
      app.photo.set({ ...st, filter: null });
      return r.p_fov;
    },
    alt() { hide(!hidden); },
    back() { if (hidden) { hide(false); return; } cx.go('pause'); },
  };
}
void glyph;
