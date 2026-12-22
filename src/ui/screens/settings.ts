/** Settings: tabs across the top, one row per setting, every value is a ruler or a short list. Changes apply at once. */
import type { KeyAction, Settings } from '../../core/types';
import { clamp, kick, tpl } from '../dom';
import { ARROWS, glyphSet, keyCaps, keyName, keycaps, padcap, syncKeys } from '../device';
import { CHEV } from '../icons';
import { foot, ruler, setRuler, type Ctx, type View } from '../view';

type Row =
  | { k: keyof Settings; n: string; d: string; min: number; max: number; step: number; fmt: (v: number) => string }
  | { k: keyof Settings; n: string; d: string; opts: [value: Settings[keyof Settings], label: string][] }
  | { fn: 'fullscreen'; n: string; d: string };

const pct = (v: number) => Math.round(v * 100) + '%';
const onOff: [boolean, string][] = [[false, 'Off'], [true, 'On']];
const TABS: { id: string; n: string; rows: Row[]; ref?: boolean }[] = [
  { id: 'gfx', n: 'Graphics', rows: [
    { k: 'quality', n: 'Quality', d: 'Auto picks a level that holds 60 frames per second.', opts: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']] },
    { k: 'renderScale', n: 'Resolution scale', d: 'Lower it if the picture stutters. Text stays sharp.', min: 0.5, max: 1, step: 0.05, fmt: pct },
    { k: 'fov', n: 'Field of view', d: 'Wider feels faster and shows more of the road.', min: 55, max: 95, step: 1, fmt: (v) => Math.round(v) + '°' },
    { fn: 'fullscreen', n: 'Full screen', d: 'Hides the browser around the race.' },
    { k: 'units', n: 'Speed unit', d: 'Used on the speedometer.', opts: [['kmh', 'km/h'], ['mph', 'mph']] },
    { k: 'showFps', n: 'Performance readout', d: 'Frame rate and GPU time in the corner while racing.', opts: onOff },
  ] },
  { id: 'snd', n: 'Sound', rows: [
    { k: 'master', n: 'Master', d: 'Everything.', min: 0, max: 1, step: 0.05, fmt: pct },
    { k: 'music', n: 'Music', d: 'The score follows the race and builds towards the final lap.', min: 0, max: 1, step: 0.05, fmt: pct },
    { k: 'sfx', n: 'Effects', d: 'Engines, tyres, items and the interface.', min: 0, max: 1, step: 0.05, fmt: pct },
  ] },
  { id: 'ctl', n: 'Controls', ref: true, rows: [
    { k: 'steerAssist', n: 'Steering help', d: 'Nudges the car away from walls and edges.', opts: onOff },
    { k: 'autoThrottle', n: 'Automatic throttle', d: 'The car accelerates by itself. Brake still works.', opts: onOff },
    { k: 'rumble', n: 'Controller rumble', d: 'Drift charge, impacts and boosts.', opts: onOff },
  ] },
  { id: 'acc', n: 'Accessibility', rows: [
    { k: 'cameraShake', n: 'Camera shake', d: 'Zero keeps the horizon steady.', min: 0, max: 1, step: 0.1, fmt: pct },
    { k: 'motionBlur', n: 'Motion blur', d: 'Zero keeps every frame crisp.', min: 0, max: 1, step: 0.1, fmt: pct },
    { k: 'reduceFlash', n: 'Reduced flashing', d: 'Softens bright flashes, pulses and strobing light.', opts: onOff },
  ] },
];

/** Every control: name, the action whose keys can be changed, keys that never change, and the buttons on the two kinds of controller. */
const REF: { n: string; a?: KeyAction; fixed?: string[]; k: string; x: string; p: string }[] = (() => {
  const g = glyphSet, st = g('steer');
  return [
    { n: 'Accelerate', a: 'gas', k: g('accel')[0], x: g('accel')[1], p: g('accel')[2] },
    { n: 'Brake, reverse', a: 'brake', k: g('brake')[0], x: g('brake')[1], p: g('brake')[2] },
    { n: 'Steer left', a: 'left', k: keycaps('A', ARROWS.left), x: st[1], p: st[2] },
    { n: 'Steer right', a: 'right', k: keycaps('D', ARROWS.right), x: st[1], p: st[2] },
    { n: 'Drift, hop, air trick', a: 'drift', k: g('drift')[0], x: g('drift')[1] + padcap('A'), p: g('drift')[2] + g('ok')[2] },
    { n: 'Use item', a: 'item', k: g('item')[0], x: g('item')[1] + padcap('LB', 'sh'), p: g('item')[2] + padcap('L1', 'sh') },
    { n: 'Look back', a: 'look', k: g('look')[0], x: g('look')[1], p: g('look')[2] },
    { n: 'Return to track', a: 'respawn', k: g('respawn')[0], x: g('respawn')[1], p: g('respawn')[2] },
    { n: 'Camera', fixed: ['KeyC'], k: g('camera')[0], x: g('camera')[1], p: g('camera')[2] },
    { n: 'Pause', fixed: ['Escape', 'KeyP'], k: keycaps('Esc', 'P'), x: g('pause')[1], p: g('pause')[2] },
  ];
})();

const TOUCH = [['Steer', 'Drag anywhere on the left half'], ['Accelerate', 'Always on, let go with Brake'], ['Drift, hop, air trick', 'Hold Drift, bottom right'], ['Use item', 'Tap the item']];

export function settingsView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr settings"><i class="scrim left wide"></i><i class="scrim edges"></i>
<h1 class="hd">Settings</h1>
<div class="se-tabs" data-r="tabs" role="tablist">${TABS.map((t) => `<span data-id="${t.id}" role="tab">${t.n}</span>`).join('')}<i class="tab-l" data-r="line"></i></div>
<div class="se-body" data-r="body"></div><p class="se-d" data-r="desc"></p>
${foot([['leftright', 'Adjust'], ['ok', 'Change key', 'ok'], ['alt', 'Next section', 'alt'], ['back', 'Done', 'back']])}</section>`);
  let tab = 0, from: 'menu' | 'pause' = 'menu';
  const tabEls = [...r.tabs.querySelectorAll<HTMLElement>('[data-id]')];
  const placeLine = () => { const t = tabEls[tab]; r.line.style.transform = `translateX(${t.offsetLeft}px) scaleX(${t.offsetWidth / 100})`; };
  const showTab = (i: number, sound = false) => {
    endCapture(); tab = (i + TABS.length) % TABS.length;
    if (sound) app.bus.emit('uiMove', {});
    tabEls.forEach((t, k) => { t.classList.toggle('on', k === tab); t.setAttribute('aria-selected', String(k === tab)); });
    placeLine();
    r.body.replaceChildren(...TABS[tab].rows.map((row, i2) => makeRow(row, i2)), ...(TABS[tab].ref ? [reference(), touchRef()] : []));
    r.desc.textContent = '';
  };
  const makeRow = (row: Row, i: number): HTMLElement => {
    const { el: e, r: q } = tpl(`<div class="sr" style="--i:${i}"><span class="sr-n">${row.n}</span><div class="sr-c" data-r="c"></div></div>`);
    let dir: (d: number) => void, ok: () => void;
    if ('min' in row) {
      q.c.innerHTML = `${ruler()}<b class="num"></b>`;
      const ru = q.c.querySelector<HTMLElement>('.ruler')!, out = q.c.querySelector('b')!;
      const paint = () => { const v = Number(app.save.settings[row.k]); setRuler(ru, (v - row.min) / (row.max - row.min)); out.textContent = row.fmt(v); };
      const set = (v: number) => {
        v = +clamp(Math.round(v / row.step) * row.step, row.min, row.max).toFixed(3);
        if (v === app.save.settings[row.k]) return false;
        app.setSetting(row.k, v as never); paint(); return true;
      };
      dir = (d) => { if (set(Number(app.save.settings[row.k]) + d * row.step)) app.bus.emit('uiMove', {}); else app.bus.emit('uiDenied', {}); };
      ok = () => {};
      const drag = (ev: PointerEvent) => { const b = ru.getBoundingClientRect(); set(row.min + clamp((ev.clientX - b.left) / b.width, 0, 1) * (row.max - row.min)); };
      ru.addEventListener('pointerdown', (ev) => { ru.setPointerCapture(ev.pointerId); drag(ev); });
      ru.addEventListener('pointermove', (ev) => { if (ru.hasPointerCapture(ev.pointerId)) drag(ev); });
      paint();
    } else {
      const opts: [unknown, string][] = 'opts' in row ? row.opts : onOff;
      const get = () => ('opts' in row ? app.save.settings[row.k] ?? false : !!document.fullscreenElement);
      const put = (v: unknown) => { if ('opts' in row) app.setSetting(row.k, v as never); else if (v) void document.documentElement.requestFullscreen?.().catch(() => cx.denied()); else if (document.fullscreenElement) void document.exitFullscreen(); };
      q.c.innerHTML = `<i class="sr-a">${CHEV('l')}</i><div class="opts">${opts.map((o) => `<span>${o[1]}</span>`).join('')}</div><i class="sr-a">${CHEV('r')}</i>`;
      const spans = [...q.c.querySelectorAll<HTMLElement>('.opts span')];
      let at = Math.max(0, opts.findIndex((o) => o[0] === get()));
      const paint = () => spans.forEach((s, k) => s.classList.toggle('on', k === at));
      const pick = (k: number) => { if (k === at || k < 0 || k >= opts.length) { app.bus.emit('uiDenied', {}); return; } at = k; put(opts[k][0]); app.bus.emit('uiMove', {}); paint(); };
      dir = (d) => pick(at + d);
      ok = () => { at = (at + 1) % opts.length; put(opts[at][0]); cx.select(); paint(); };
      spans.forEach((s, k) => s.addEventListener('click', (ev) => { ev.stopPropagation(); nav.focus(e, false); if (k !== at) pick(k); }));
      paint();
    }
    nav.bind(e, {
      ok: () => ok(),
      dir: (d) => { if (d === 'left' || d === 'right') { dir(d === 'left' ? -1 : 1); return true; } if (d === 'up' && i === 0) { nav.focus(r.tabs, true); return true; } return d === 'down' && i === TABS[tab].rows.length - 1 && !(TABS[tab].ref && app.keys); },
      focus: () => { endCapture(); el.classList.remove('on-key'); r.desc.textContent = row.d; kick(r.desc, 'swap'); },
    });
    return e;
  };
  // ───── keyboard: every row of the table can be given another key ─────
  let stop: (() => void) | null = null, waiting: HTMLElement | null = null;
  const endCapture = () => { stop?.(); stop = null; waiting?.classList.remove('wait'); waiting = null; };
  const tell = (html: string) => { r.desc.innerHTML = html; kick(r.desc, 'swap'); };
  const nameOf = (a: KeyAction) => REF.find((x) => x.a === a)!.n;
  const reference = () => {
    const keys = app.keys, cells = new Map<KeyAction, HTMLElement>(), rest: [string[], HTMLElement][] = [];
    const box = tpl(`<div class="se-ref"><div class="rf h"><span></span><span>Keyboard</span><span>Controller</span></div></div>`).el;
    const caps = (l: readonly string[]) => (l.length ? keyCaps(l) : '<em class="rf-none">No key</em>');
    const paint = () => {
      for (const [a, c] of cells) c.innerHTML = caps(keys!.get(a));
      const used = [...cells.keys()].flatMap((a) => [...keys!.get(a)]); for (const [l, c] of rest) c.innerHTML = caps(l.filter((k) => !used.includes(k)));
      reset?.classList.toggle('off', !keys!.changed); syncKeys(cx.root, keys);
    };
    for (const x of REF) {
      const e = tpl(`<div class="rf${x.a && keys ? ' key' : ''}"><span>${x.n}</span><span><span class="rf-k">${x.k}</span><em class="rf-w">Press a key</em></span><span><span class="rf-x">${x.x}</span><span class="rf-p">${x.p}</span></span></div>`).el;
      box.append(e);
      if (x.fixed) rest.push([x.fixed, e.querySelector<HTMLElement>('.rf-k')!]);
      if (!x.a || !keys) continue;
      const a = x.a; cells.set(a, e.querySelector<HTMLElement>('.rf-k')!);
      const listen = () => {
        const t0 = performance.now(); let dead = false;
        const quit = keys.capture((code) => {
          if (dead) return;
          // The very key that opened this row may still repeat under the finger.
          if (code === 'Enter' && performance.now() - t0 < 260) { listen(); return; }
          stop = null; endCapture();
          if (!code) { app.bus.emit('uiBack', {}); tell('Nothing changed.'); return; }
          const lost = keys.set(a, code), now = keys.get(a)[0] === code; paint();
          if (!now) { cx.denied(); tell(`${keyName(code)} cannot be used for driving. Try another key.`); return; }
          cx.select(); kick(e, 'set');
          const other = lost && keys.get(lost)[0];
          tell(`${x.n}: ${keyName(code)}.${!lost ? '' : other ? ` ${nameOf(lost)}: ${keyName(other)}.` : ` ${nameOf(lost)} has no key now.`}`);
        });
        stop = () => { dead = true; quit(); };
      };
      nav.bind(e, {
        ok: () => { if (waiting === e) { endCapture(); tell('Nothing changed.'); return; } endCapture(); app.bus.emit('uiMove', {}); waiting = e; e.classList.add('wait'); tell('Press the new key now. Escape keeps the old one.'); listen(); },
        focus: () => { if (waiting !== e) endCapture(); el.classList.add('on-key'); tell('Confirm, then press the key you want instead.'); },
      });
    }
    let reset: HTMLElement | null = null;
    if (keys) {
      reset = nav.bind(tpl('<div class="rf key rs"><span>Original keys</span></div>').el, { ok: () => { keys.reset(); cx.select(); paint(); const f = box.querySelector<HTMLElement>('.rf.key'); if (f) nav.focus(f, false); tell('Back to the original keys.'); }, focus: () => { endCapture(); el.classList.remove('on-key'); tell('Undo every change to the keyboard.'); } });
      box.append(reset); paint();
    }
    return box;
  };
  const touchRef = () => tpl(`<div class="se-ref tch">${TOUCH.map((x) => `<div class="rf"><span>${x[0]}</span><span>${x[1]}</span></div>`).join('')}</div>`).el;
  nav.bind(r.tabs, {
    ok: () => { const f = r.body.querySelector<HTMLElement>('.sr'); if (f) nav.focus(f, true); },
    dir: (d) => { if (d === 'left' || d === 'right') { const n = tab + (d === 'left' ? -1 : 1); if (n >= 0 && n < TABS.length) showTab(n, true); return true; } if (d === 'down') { const f = r.body.querySelector<HTMLElement>('.sr'); if (f) nav.focus(f, true); } return true; },
    focus: () => { endCapture(); el.classList.remove('on-key'); r.desc.textContent = ''; },
  });
  tabEls.forEach((t, k) => t.addEventListener('click', (e) => { e.stopPropagation(); nav.focus(r.tabs, false); if (k !== tab) showTab(k, true); }));
  addEventListener('resize', () => { if (el.classList.contains('in')) placeLine(); });
  document.addEventListener('fullscreenchange', () => { if (el.classList.contains('in') && TABS[tab].id === 'gfx') { const i = nav.cur ? [...r.body.children].indexOf(nav.cur) : -1; showTab(tab); if (i >= 0) nav.focus(r.body.children[i] as HTMLElement, false); } });
  return {
    el,
    enter(prev) {
      if (prev === 'pause' || prev === 'menu') from = prev;
      showTab(tab);
      requestAnimationFrame(placeLine); void document.fonts.ready.then(placeLine);
      return r.body.querySelector<HTMLElement>('.sr');
    },
    leave() { endCapture(); },
    back() { if (waiting) { endCapture(); tell('Nothing changed.'); return; } cx.go(from); },
    alt() { showTab(tab + 1, true); const f = r.body.querySelector<HTMLElement>('.sr'); if (f) nav.focus(f, false); },
  };
}
