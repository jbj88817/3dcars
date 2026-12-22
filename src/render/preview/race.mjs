#!/usr/bin/env node
/**
 * Hitch test on the real game: a whole race in real time with every item in use all the time.
 *   node src/render/preview/race.mjs [--tracks meridian,shinkai,perihelion,boreal] [--laps 1] [--q high] [--size 1920x1080] [--slow 25] [--params "mode=versus"]
 * Counts shader links and compiles after the start, and lists every frame longer than --slow ms with what the main thread did in it.
 * `js` = time inside the frame callback; a slow frame with a short `js` and no GL call waited for the GPU (often another program's work).
 * `others` = share of the race in which another browser or a Blender worked at the same time, or other programs used more than half of the processor;
 * every slow frame says whether that was so just then (macOS).
 *
 * `--repeat 4` answers the same question on a busy machine: the race runs frame by frame with fixed steps and fixed random numbers, each time in a fresh
 * page, and every frame waits for the GPU. Other programs disturb other frames each time, a hitch of ours comes back at the same frame. So the time of a
 * frame is the fastest of its repeats. `same` says whether the repeats really were the same race. `standsOut` = the largest step above its neighbours,
 * `each` = the repeats one by one: when they were not the same race, only these count.
 */
import { execFile } from 'node:child_process';
import { createServer as net } from 'node:net';
import { cpus } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), A = {}; { const v = process.argv.slice(2); for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) A[v[i].slice(2)] = v[i + 1]?.startsWith('--') || v[i + 1] === undefined ? '1' : v[++i]; }
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }), { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null, open: false } }); await server.listen();
const [W, H] = (A.size ?? '1920x1080').split('x').map(Number), slow = +(A.slow ?? 25), q = A.q ?? 'high'; let bad = 0;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
// who else is at work: GPU processes of other browsers, Blender, or programs that keep more than half of all processor cores busy (then the browser misses its turn), twice a second
const busy = [], look = () => execFile('ps', ['-Ao', 'pid=,ppid=,pcpu=,command='], { maxBuffer: 1e8 }, (e, out) => {
  if (e) return; const all = out.split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+(.*)$/.exec(l)).filter(Boolean), up = new Map(all.map((m) => [m[1], m[2]])), me = String(process.pid);
  const ours = (p) => { for (let i = 0; i < 9 && p; i++, p = up.get(p)) if (p === me) return true; return false; }, rest = all.filter((m) => !ours(m[1]));
  busy.push([Date.now(), rest.filter((m) => +m[3] > 6 && (/Helper \(.*GPU\)|--type=gpu-process/.test(m[4]) || /blender/i.test(m[4]) && !/driver\.py/.test(m[4]))).length + (rest.reduce((n, m) => n + +m[3], 0) > 50 * cpus().length ? 1 : 0)]);
}); if (process.platform === 'darwin') setInterval(look, 500).unref();
const other = (t0, t1) => { const v = busy.filter((x) => x[0] >= t0 && x[0] <= t1); return v.length ? v.filter((x) => x[1]).length / v.length : 0; };
const stepped = async (track, n) => {
  const runs = [], u = new URLSearchParams({ track, mode: 'single', skip: '1', demo: '1', mute: '1', q, seed: '3', auto: '1', freeze: '1', laps: A.laps ?? '1', ...Object.fromEntries(new URLSearchParams(A.params ?? '')) });
  for (let i = 0; i < n; i++) {
    const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
    await p.addInitScript(() => { let a = 12345; Math.random = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; const G = WebGL2RenderingContext.prototype; window.__made = 0; for (const n of ['linkProgram', 'compileShader']) { const f = G[n]; G[n] = function (x) { window.__made++; return f.call(this, x); }; } });
    await p.goto(`http://127.0.0.1:${port}/?${u}`); await p.waitForFunction('window.__ag?.ready', null, { timeout: 120000 });
    runs.push(await p.evaluate(async (max) => {
      const A = window.__ag, a = A.app, e = A.engine, race = a.race, gl = e.renderer.getContext(), px = new Uint8Array(4), tick = a.tick.bind(a), items = ['missile', 'mine', 'emp', 'aegis', 'comet', 'surge3', 'surge'], ms = [], js = [], used = {}; let k = 0, next = 0, after = 0, vis = 0;
      a.tick = () => {}; e.dynamicScale = false; a.adapt = () => {}; await new Promise((ok) => setTimeout(ok, 500)); window.__made = 0;
      for (const c of race.cars) { let v = false; Object.defineProperty(c.input, 'item', { configurable: true, get: () => v || !!c.__go, set: (x) => { v = x; if (!x) c.__go = false; } }); }
      (race.bus ?? a.bus)?.on?.('itemUse', (x) => { used[x.item] = (used[x.item] ?? 0) + 1; }); const me = race.cars[race.playerIndex];
      for (let i = 0; i < max * 60 && after < 240; i++) {
        if (race.time > next) { next = race.time + 0.45; const near = race.cars.filter((c) => !c.finished).sort((x, y) => Math.abs(x.progress - me.progress) - Math.abs(y.progress - me.progress)), c = near[k % 4] ?? me; c.item = items[k % items.length]; c.itemCount = c.item === 'surge3' ? 3 : 1; c.itemRoll = 0; c.__go = true; k++; }
        const t = performance.now(); tick(1 / 60, 1 / 60); const c = performance.now(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); js.push(c - t);
        if (me.finished) after++; vis = (vis * 31 + Math.round(me.s * 100)) % 1e9; if (i % 30 === 29) await new Promise((ok) => setTimeout(ok, 0));
      }
      return { ms, js, used, made: window.__made, end: vis, at: Math.round(race.time), finished: me.finished };
    }, +(A.max ?? 240))); await p.close();
  }
  const m = Math.min(...runs.map((r) => r.ms.length)), best = (key) => Array.from({ length: m }, (_, i) => Math.min(...runs.map((r) => r[key][i]))).slice(3), f = (x) => +x.toFixed(1), stat = (v) => { const o = [...v].sort((x, y) => x - y); return { p50: f(o[o.length >> 1]), p99: f(o[Math.floor(o.length * 0.99)]), max: f(o[o.length - 1]) }; };
  /** Largest step above the middle of the 60 frames around: a hitch sticks out, a steady load by other programs does not. */
  const peak = (v) => { let k = 0, at = 0; for (let i = 0; i < v.length; i++) { const w = v.slice(Math.max(0, i - 30), i + 30).sort((x, y) => x - y), d = v[i] - w[w.length >> 1]; if (d > k) { k = d; at = i + 3; } } return { ms: f(k), frame: at }; };
  const ms = best('ms'), over = ms.map((v, i) => [i + 3, f(v)]).filter((x) => x[1] > slow), links = Math.max(...runs.map((r) => r.made)); if (over.length || links) bad++;
  console.log(track, JSON.stringify({ frames: m, repeats: n, same: new Set(runs.map((r) => r.end)).size === 1, each: runs.map((r) => { const v = r.ms.slice(3); return `max ${f(Math.max(...v))}, ${v.filter((x) => x > slow).length} over ${slow}`; }), finished: runs[0].finished, linksAndCompiles: links, frameMs: stat(ms), jsMs: stat(best('js')), standsOut: peak(ms), [`over${slow}ms`]: over.length, first: over.slice(0, 6), used: runs[0].used }));
};
for (const track of (A.tracks ?? 'meridian,shinkai,perihelion,boreal').split(',')) {
  if (A.repeat) { await stepped(track, +A.repeat); continue; }
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 300)); });
  await p.addInitScript(() => {
    const G = WebGL2RenderingContext.prototype, ev = window.__ev = [], src = new Map();
    const wrap = (n, note, min) => { const f = G[n]; G[n] = function (...a) { const t = performance.now(), r = f.apply(this, a), d = performance.now() - t; if (d > min) ev.push([performance.now(), n, +d.toFixed(1), note?.(a) ?? '']); return r; }; };
    const text = window.__src = []; const ss = G.shaderSource; G.shaderSource = function (s, x) { if (window.__late) text.push(x.replace(/^[^]*?#include|^/, '').slice(-900)); src.set(s, /SHADER_NAME (\S+)/.exec(x)?.[1] ?? 'built-in'); return ss.call(this, s, x); }; const at = G.attachShader; G.attachShader = function (pr, s) { src.set(pr, src.get(s)); return at.call(this, pr, s); };
    wrap('linkProgram', (a) => src.get(a[0]), -1); wrap('compileShader', (a) => src.get(a[0]), -1); wrap('getProgramParameter', (a) => src.get(a[0]), 1); wrap('getProgramInfoLog', (a) => src.get(a[0]), 1); wrap('getActiveUniform', (a) => src.get(a[0]), 1);
    for (const n of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'compressedTexSubImage2D', 'generateMipmap', 'bufferData', 'bufferSubData', 'readPixels', 'drawElementsInstanced', 'drawElements', 'drawArrays', 'clientWaitSync', 'getBufferSubData', 'fenceSync', 'finish', 'getQueryParameter', 'getParameter', 'checkFramebufferStatus']) wrap(n, null, 2);
  });
  const u = new URLSearchParams({ track, mode: 'single', skip: '1', demo: '1', mute: '1', q, seed: '3', laps: A.laps ?? '1', ...Object.fromEntries(new URLSearchParams(A.params ?? '')) });
  await p.goto(`http://127.0.0.1:${port}/?${u}`); await p.waitForFunction('window.__ag?.ready', null, { timeout: 120000 }); await p.waitForTimeout(1500);
  const r = await p.evaluate(async ({ slow, max }) => {
    const A = window.__ag, ev = window.__ev, app = A.app, race = app.race, items = ['missile', 'mine', 'emp', 'aegis', 'comet', 'surge3', 'surge'], used = {}, seen = {}; let k = 0, next = 0; ev.length = 0; window.__late = true; const P = app.engine.renderer.info.programs, had = P.map((x) => x.cacheKey), mats = () => { const m = new Set(); app.engine.scene.traverse((o) => { for (const x of [o.material, o.customDepthMaterial].flat()) if (x) m.add(x); }); return [...m]; };
    const late = () => P.filter((x) => !had.includes(x.cacheKey)).map((x) => { const a = x.cacheKey.split(','); let best = null, n = 1e9; for (const h of had) { const b = h.split(','); if (b[0] !== a[0] || b.length !== a.length) continue; const d = a.map((v, i) => (v === b[i] ? null : `${i}: ${b[i].slice(0, 60)} -> ${v.slice(0, 60)}`)).filter(Boolean); if (d.length < n) { n = d.length; best = d; } } const props = app.engine.renderer.properties; return { name: x.name, used: x.usedTimes, users: mats().filter((m) => { const q = props.get(m).programs; return q && [...q.values()].includes(x); }).map((m) => m.name || m.type), differs: best ?? a.slice(0, 3).map((v) => v.slice(0, 80)) }; });
    for (const c of race.cars) { let v = false; Object.defineProperty(c.input, 'item', { configurable: true, get: () => v || !!c.__go, set: (x) => { v = x; if (!x) c.__go = false; } }); }
    const bus = race.bus ?? app.bus; for (const n of ['itemUse', 'hit', 'explode', 'boost', 'trick', 'land', 'wall', 'photon', 'itemBox', 'driftTier', 'finish']) bus?.on?.(n, (e) => { seen[n] = (seen[n] ?? 0) + 1; if (n === 'itemUse') used[e.item] = (used[e.item] ?? 0) + 1; });
    const raf = window.requestAnimationFrame.bind(window), dt = [], bad = [], js = []; let last = performance.now(), cb = 0; const t0 = last;
    window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); f(t); cb = performance.now() - a; });
    await new Promise((done) => { const tick = (n) => {
      const d = n - last; last = n; dt.push(d); js.push(cb);
      if (d > slow) bad.push({ wall: Date.now(), t: +((n - t0) / 1000).toFixed(2), ms: +d.toFixed(1), js: +cb.toFixed(1), s: Math.round(race.cars[race.playerIndex].s), gl: ev.filter((e) => e[0] > n - d - 20).map((e) => e.slice(1).join(' ')).slice(0, 6) });
      if (race.time > next) { next = race.time + 0.45; const me = race.cars[race.playerIndex], near = race.cars.filter((c) => !c.finished).sort((x, y) => Math.abs(x.progress - me.progress) - Math.abs(y.progress - me.progress)); const c = near[k % 4] ?? me; c.item = items[k % items.length]; c.itemCount = c.item === 'surge3' ? 3 : 1; c.itemRoll = 0; c.__go = true; k++; }
      if (race.cars[race.playerIndex].finished) { if (!window.__fin) window.__fin = n; if (n - window.__fin > 6000) return done(); }
      if (n - t0 > max * 1000) return done(); raf(tick);
    }; raf(tick); });
    dt.splice(0, 2); const s = [...dt].sort((x, y) => x - y), j = [...js].sort((x, y) => x - y), f = (x) => +x.toFixed(1), q = (a, x) => f(a[Math.floor((a.length - 1) * x)]);
    return { seconds: f((performance.now() - t0) / 1000), frames: dt.length, frameMs: { p50: q(s, 0.5), p99: q(s, 0.99), max: q(s, 1) }, jsMs: { p50: q(j, 0.5), p99: q(j, 0.99), max: q(j, 1) }, links: ev.filter((e) => e[1] === 'linkProgram').map((e) => e[3]), compiles: ev.filter((e) => e[1] === 'compileShader').length, slowFrames: bad.length, bad, used, seen, finished: !!window.__fin, late: late(), src: A.src };
  }, { slow, max: +(A.max ?? 240) });
  const end = Date.now(), { bad: list, ...rest } = r; for (const x of list) { x.others = other(x.wall - 1500, x.wall + 1000) > 0; delete x.wall; } const mine = list.filter((x) => !x.others).length;
  console.log(track, JSON.stringify({ size: `${W}x${H}`, others: +other(end - r.seconds * 1000, end).toFixed(2), slowFrames: rest.slowFrames, slowWithoutOthers: mine, ...rest })); for (const x of list.sort((x, y) => x.others - y.others || y.ms - x.ms).slice(0, 10)) console.log('   ', JSON.stringify(x)); if (r.links.length || r.slowFrames) bad++; await p.close();
}
await b.close(); await server.close(); process.exit(bad ? 1 : 0);
