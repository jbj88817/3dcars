#!/usr/bin/env node
/**
 * Pictures of the sets in the real game, many per page load.
 *   node tools/blender/stages/shoot.mjs out-prefix car:livery[:yaw] ... [--size 1600x900] [--ui 1] [--q high]   garage, everything settled
 *   node tools/blender/stages/shoot.mjs out-prefix --seq aurelle:signal,basalto:ochre --times 0,.2,.4 ...       frames of a car change
 *   node tools/blender/stages/shoot.mjs out-prefix --podium a:x,b:y,c:z --times 0,1,2,8                          frames of the podium move
 * Writes shots/stages/<prefix>_<n>.png and a contact sheet <prefix>.png is left to the caller.
 */
import { createServer as net } from 'node:net'; import { resolve } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright'; import { mkdirSync } from 'node:fs';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), argv = process.argv.slice(2), A = {}, items = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) A[argv[i].slice(2)] = argv[++i]; else items.push(argv[i]);
const prefix = items.shift(), [W, H] = (A.size ?? '1600x900').split('x').map(Number), out = resolve(ROOT, 'shots/stages'); mkdirSync(out, { recursive: true });
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', clearScreen: false, server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars'] });
const kill = setTimeout(() => { console.error('shoot: gave up'); process.exit(1); }, 280000); kill.unref();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } }); const seen = new Set();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text().slice(0, 1500); if (!seen.has(t)) { seen.add(t); console.log(m.type(), t); } } }); page.on('pageerror', (e) => console.log('page error', e.stack));
  await page.goto(`http://127.0.0.1:${port}/?screen=garage&auto=1&seed=1&mute=1&q=${A.q ?? 'high'}${A.ui === '1' ? '' : '&ui=0'}&${A.params ?? ''}`); await page.waitForFunction(() => window.__ag?.ready && window.__ag.app.garage?.loaded, null, { timeout: 90000 });
  const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const snap = async (n) => { const f = `${out}/${prefix}_${n}.png`; await page.screenshot({ path: f }); console.log(f); };
  // the clock of the sets is stepped by hand so every picture is reproducible
  const step = (dt, n) => page.evaluate(([d, k]) => { const g = window.__ag.app.garage; g.hold = false; for (let i = 0; i < k; i++) g.step(d); g.hold = true; }, [dt, n]);
  if (A.eval) await page.evaluate(A.eval);
  if (A.seq || A.podium) {
    const list = (A.seq ?? A.podium).split(',').map((s) => s.split(':')), times = (A.times ?? '0,0.3,0.6,0.9,1.2,1.6,2.2,3').split(',').map(Number);
    await page.evaluate(([l, pod, ui]) => { const a = window.__ag.app, g = a.garage, L = (id) => a.liveries.find((x) => x.id === id) ?? a.liveries[0], N = ['Mika Tanabe', 'Zuri Adeyemi', 'Ines Valcourt'], C = ['MIK', 'ZUR', 'INE']; g.hold = false; if (pod && ui) { const r = a.race; r.cars.forEach((c, i) => { if (i < 3) { c.info.livery = L(l[i][1]); c.spec = a.lib.specs.find((s) => s.id === l[i][0]) ?? c.spec; } }); a.setup = { ...a.setup, mode: 'gp' }; a.results = { rows: r.cars.map((c, i) => ({ car: i, rank: i + 1, name: N[i] ?? c.info.name, code: C[i] ?? c.info.code, color: c.info.livery.glow, isPlayer: i === 1, total: [28, 24, 19, 14, 11, 9, 6, 3][i] ?? 0, points: 0 })), mode: 'gp', trackId: a.stage.def.id, gp: { round: 3, rounds: 3, finished: true } }; a.go('podium'); } else if (pod) g.podium(l.map(([c, v], i) => ({ carId: c, livery: L(v), name: N[i], code: C[i] }))); else { g.show(l[0][0], L(l[0][1])); g.settle(); } }, [list, !!A.podium, A.ui === '1']); await page.waitForFunction(() => window.__ag.app.garage.loaded, null, { timeout: 60000 }); if (A.podium) await page.evaluate(() => window.__ag.app.garage.resume());
    if (A.seq) { await step(1 / 60, 30); await page.evaluate((l) => { const a = window.__ag.app; a.garage.show(l[1][0], a.liveries.find((x) => x.id === l[1][1])); }, list); }
    let t = 0; for (const [i, x] of times.entries()) { await step(1 / 60, Math.max(1, Math.round((x - t) * 60))); t = x; await frames(8); await snap(i); }
  } else for (const [i, s] of items.entries()) {
    const [c, l, y] = s.split(':'); await page.evaluate(([c, l, y]) => { const a = window.__ag.app, g = a.garage; g.hold = false; g.show(c, a.liveries.find((x) => x.id === l) ?? a.liveries[0]); g.settle(y ? +y : undefined); g.hold = true; }, [c, l, y]); await frames(24); await snap(i);
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__ag.stats())));
} catch (e) { console.error('shoot:', e.message); }
await Promise.race([Promise.allSettled([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 4000))]); process.exit(0);
