#!/usr/bin/env node
/**
 * Pictures of the attract mode, evenly spaced or per shot.
 *   node tools/blender/stages/reel.mjs prefix --track perihelion --n 16 --every 1.3 [--only jump] [--ui 1] [--size 1280x720] [--seed 3] [--per 3]
 * With --per n every cut is photographed n times (start, middle, end). Prints shot, car and time of each frame.
 */
import { createServer as net } from 'node:net'; import { resolve } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright'; import { mkdirSync } from 'node:fs';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), argv = process.argv.slice(2), A = {}, items = []; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) A[argv[i].slice(2)] = argv[++i]; else items.push(argv[i]);
const prefix = items[0] ?? 'reel', [W, H] = (A.size ?? '1280x720').split('x').map(Number), out = resolve(ROOT, 'shots/stages'); mkdirSync(out, { recursive: true });
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }); const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', clearScreen: false, server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] }); const kill = setTimeout(() => { console.error('reel: gave up'); process.exit(1); }, 290000); kill.unref();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } }), seen = new Set(); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text().slice(0, 500); if (!seen.has(t)) { seen.add(t); console.log(m.type(), t); } } }); page.on('pageerror', (e) => console.log('page error', e.stack));
  await page.goto(`http://127.0.0.1:${port}/?track=${A.track ?? 'proving'}&mode=attract&auto=1&mute=1&freeze=1&seed=${A.seed ?? 3}&q=${A.q ?? 'high'}${A.ui === '1' ? `&screen=${A.screen ?? 'title'}` : '&ui=0'}&${A.params ?? ''}`); await page.waitForFunction(() => window.__ag?.ready, null, { timeout: 120000 });
  const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  await page.evaluate((o) => { const a = window.__ag.app; a.world(0, true, 0); if (o && a.director) a.director.only = o; }, A.only ?? null); let k = 0; const N = +(A.n ?? 12), every = +(A.every ?? 1.2);
  // the game stands still; time is advanced by hand in 1/60 s steps with rendered frames at the end so blur and history are real
  if (A.set) for (const id of A.set.split(',')) for (let j = 0; j < +(A.per ?? 3); j++, k++) {
    const info = await page.evaluate(async ([id, j]) => { const a = window.__ag.app, d = a.director; const step = () => a.world(1 / 60, true, 1 / 60); if (j === 0) { d.only = id; d.live = null; for (let i = 0; i < 2400 && d.shot !== id; i++) { step(); if (d.shot !== id) d.live = null; } }
      const L = d.live, c = L.story.c, goal = L.def.fixed ? [0.25, 0.62, 0.9][j] ?? 1 : [0.08, 0.5, 0.92][j] ?? 1; const far = L.d0 ??= Math.abs(a.race.track.delta(c.view.s, L.s)); let i = 0;
      while (i++ < 400 && d.live === L && (L.def.fixed ? 1 - a.race.track.delta(c.view.s, L.s) / far < goal : L.t / L.dur < goal)) step();
      await new Promise((r) => { let n = 0; const f = () => { step(); a.fx.fade = 0; a.engine.render(a.stage.rig.state.camera, a.fx, 1 / 60, a.time); if (++n < 5) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); const url = document.querySelector('canvas').toDataURL('image/png'); return { url, shot: d.shot, t: +d.live.t.toFixed(2), s: Math.round(c.s), same: d.live === L, fov: +a.stage.rig.state.camera.fov.toFixed(1) }; }, [id, j]);
    (await import('node:fs')).writeFileSync(`${out}/${prefix}_${k}.png`, Buffer.from(info.url.split(',')[1], 'base64')); delete info.url; console.log(k, JSON.stringify(info));
  }
  else for (; k < N; k++) {
    const steps = Math.round(every * 60); await page.evaluate((n) => { const a = window.__ag.app; for (let i = 0; i < n; i++) { a.world(1 / 60, true, 1 / 60); } }, Math.max(0, steps - 8));
    await page.evaluate(() => new Promise((r) => { const a = window.__ag.app; let i = 0; const f = () => { a.world(1 / 60, true, 1 / 60); a.fx.fade = 0; a.engine.render(a.stage.rig.state.camera, a.fx, 1 / 60, a.time); if (++i < 8) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }));
    if (A.ui === '1') await frames(3);
    const f = `${out}/${prefix}_${k}.png`; const url = A.ui === '1' ? null : await page.evaluate(() => { const a = window.__ag.app; a.world(1 / 60, true, 1 / 60); a.engine.render(a.stage.rig.state.camera, a.fx, 1 / 60, a.time); return document.querySelector('canvas').toDataURL('image/png'); });
    if (url) (await import('node:fs')).writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); else await page.screenshot({ path: f });
    console.log(k, JSON.stringify(await page.evaluate(() => { const a = window.__ag.app, d = a.director, c = a.race.cars[a.focusCar]; return { shot: d?.shot, t: +(d?.live?.t ?? 0).toFixed(2), car: a.focusCar, s: Math.round(c.s), V: Math.round(c.V), fov: +a.stage.rig.state.camera.fov.toFixed(1) }; })));
  }
} catch (e) { console.error('reel:', e.message); }
await Promise.race([Promise.allSettled([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 4000))]); process.exit(0);
