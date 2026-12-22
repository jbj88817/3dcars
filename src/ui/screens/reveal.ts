/** Unveiling a car or a paint that stars have opened: its colour floods the screen, the star count lands, and the wipe leaves the real car in the garage. */
import { Txt, countTo, kick, tpl } from '../dom';
import { STAR } from '../icons';
import { contrast, parseHex } from '../theme';
import type { Unlock } from '../unlock';
import type { Ctx, View } from '../view';

const FINISH = { gloss: 'Gloss', metallic: 'Metallic', pearl: 'Pearl', satin: 'Satin', chrome: 'Chrome', carbon: 'Carbon' } as const;
const HOLD = 1500; // ms the colour stays before it opens

export function revealView(cx: Ctx): View {
  const { app, nav } = cx;
  const { el, r } = tpl(`<section class="scr reveal"><i class="scrim corner"></i>
<div class="rv-id" data-r="id"><p data-r="kind"></p><h1 data-r="name"></h1><i class="in-l"></i><p data-r="text"></p></div>
<div class="rs-act" data-r="act"><div class="btn" data-r="go"><span data-r="goT">Try it</span></div><div class="btn ghost" data-r="then"><span data-r="thenT"></span></div></div>
<div class="rv-c" data-r="cover"><div class="rv-n"><p>Unlocked at</p><div>${STAR}<b class="num" data-r="n">0</b></div></div></div></section>`);
  const n = new Txt(r.n, '0');
  let at = 0, open = false, timer = 0, stop: (() => void) | null = null;
  const last = () => at >= (cx.reveal?.items.length ?? 1) - 1;
  const show = () => {
    const u = cx.reveal?.items[at];
    if (!u) return;
    const paint = u.kind === 'livery' ? u.item : app.liveries.find((l) => l.id === app.setup.liveryId) ?? app.liveries[0], base = parseHex(paint.base);
    const light = contrast(base, [246, 241, 231]) > contrast(base, [12, 14, 17]);
    r.cover.setAttribute('style', `--b:${paint.base};--a:${paint.accent};--g:${paint.glow};color:${light ? 'var(--paper)' : 'var(--ink)'}`);
    r.kind.textContent = u.kind === 'car' ? 'New car' : 'New paint'; r.name.textContent = u.item.name;
    r.text.textContent = u.kind === 'car' ? u.item.tagline : FINISH[u.item.finish];
    r.goT.textContent = last() ? 'Try it' : 'What else?'; r.thenT.textContent = cx.reveal!.label;
    r.then.style.display = last() ? '' : 'none';
    app.preview(u.kind === 'car' ? u.item.id : app.setup.carId, paint.id);
    open = false; el.classList.remove('open'); void el.offsetWidth;
    stop?.(); stop = countTo(Math.max(0, u.stars - 5), u.stars, 700, 250, (v) => n.set(String(Math.round(v))));
    kick(r.cover, 'land');
    clearTimeout(timer); timer = window.setTimeout(uncover, HOLD);
  };
  function uncover() { if (open) return; clearTimeout(timer); stop?.(); stop = null; open = true; el.classList.add('open'); cx.select(); }
  /** The first press only opens the curtain, so nobody skips their own reward by accident. */
  const press = (f: () => void) => () => { if (open) f(); else uncover(); };
  const tryIt = () => {
    if (!last()) { at++; show(); return; }
    const v = cx.reveal!, s = { ...app.setup };
    // With several rewards the newest car wears the newest paint.
    for (const u of v.items as Unlock[]) if (u.kind === 'car') s.carId = u.item.id; else s.liveryId = u.item.id;
    app.setup = s; cx.toRace = v.toRace; cx.reveal = null; cx.select(); cx.refresh();
  };
  const go = () => { const v = cx.reveal; cx.reveal = null; v?.then(); };
  nav.bind(r.go, { ok: press(tryIt) }); nav.bind(r.then, { ok: press(go) });
  r.cover.addEventListener('click', uncover);
  return {
    el,
    enter() { at = 0; show(); return r.go; },
    leave() { clearTimeout(timer); stop?.(); stop = null; },
    back() { if (!open) uncover(); else if (cx.reveal) go(); },
  };
}
