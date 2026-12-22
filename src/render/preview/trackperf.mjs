#!/usr/bin/env node
/**
 * Cost of whole frames (simulation, visuals, interface, renderer) on the real tracks.
 *   node src/render/preview/trackperf.mjs [--tracks a,b] [--scan 24] [--top 3] [--runs high@1920x1080,high@2560x1440] [--rounds 8] [--parts 1] [--s 100,900] [--params "mode=versus"]
 * Scans the lap for the heaviest places at the first setting, then measures those carefully at every setting. `frame` = wall time per frame with
 * the GPU kept busy (16 frames, then a one pixel read back); `cpu` = main thread share. `--parts 1` also switches parts of the pipeline off one by one.
 * Other programs on the GPU can only add time. So samples are taken until enough of them agree: the value is the middle of all samples within 8 % of the
 * fastest, `agree` says how many of how many that were. A value marked `<` has fewer than 5 such samples: an upper bound, not a measurement.
 */
import { createServer as net } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), A = {}; { const v = process.argv.slice(2); for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) A[v[i].slice(2)] = v[i + 1]?.startsWith('--') || v[i + 1] === undefined ? '1' : v[++i]; }
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); }), { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null, open: false } }); await server.listen();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const runs = (A.runs ?? 'high@1920x1080,high@2560x1440').split(',').map((r) => { const [q, wh] = r.split('@'), [w, h] = wh.split('x').map(Number); return { q, w, h, r }; });
for (const track of (A.tracks ?? 'meridian,shinkai,perihelion,boreal').split(',')) {
  let spots = A.s ? A.s.split(',').map(Number) : null;
  for (const { q, w, h, r } of runs) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
    await p.goto(`http://127.0.0.1:${port}/?track=${track}&mode=single&skip=1&demo=1&mute=1&seed=1&auto=1&freeze=1&q=${q}&${A.params ?? ''}`); await p.waitForFunction('window.__ag?.ready', null, { timeout: 120000 });
    await p.evaluate(() => {
      const A = window.__ag, a = A.app, e = A.engine, gl = e.renderer.getContext(), px = new Uint8Array(4), tick = a.tick.bind(a); a.tick = () => {}; e.dynamicScale = false; e.timer.profile = false;
      const sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; for (let i = 0; i < 60; i++) tick(1 / 60, 1 / 60);
      window.__cost = (s, n) => { A.at(s); for (let i = 0; i < 6; i++) tick(1 / 60, 1 / 60); sync(); const t = performance.now(); for (let i = 0; i < n; i++) tick(1 / 60, 1 / 60); const c = performance.now(); sync(); const x = A.stats(); return { ms: (performance.now() - t) / n, cpu: (c - t) / n, calls: x.calls, tris: x.tris }; };
    });
    const L = await p.evaluate('__ag.app.race.track.length');
    if (!spots) {
      const N = +(A.scan ?? 24), best = await p.evaluate(({ N, L }) => { const o = Array.from({ length: N }, (_, i) => ({ s: Math.round(i / N * L), ms: 1e9 })); for (let r = 0; r < 3; r++) for (const x of o) x.ms = Math.min(x.ms, window.__cost(x.s, 10).ms); return o; }, { N, L });
      console.log(`${track} scan ${r}: ${best.map((x) => `${x.s}:${x.ms.toFixed(1)}`).join(' ')}`); spots = best.sort((x, y) => y.ms - x.ms).slice(0, +(A.top ?? 3)).map((x) => x.s);
    }
    const o = spots.map((s) => ({ s, all: [], calls: 0, tris: 0, parts: {} })), names = A.parts ? (A.parts === '1' ? 'shadow,cube,ao,ssr,taa,motion,env,road,cars,vfx' : A.parts).split(',') : [], want = +(A.rounds ?? 8), end = Date.now() + 1000 * +(A.patience ?? 60);
    const agree = (list) => { const m = Math.min(...list.map((c) => c.ms)); return list.filter((c) => c.ms < m * 1.08); }, OK = 5;
    // rounds until every place has enough samples that agree, or patience runs out
    for (let r = 0; r < want || (Date.now() < end && o.some((x) => agree(x.all).length < OK)); r++) {
      for (const x of o) {
        const c = await p.evaluate(([s]) => window.__cost(s, 16), [x.s]); x.all.push(c); x.calls = Math.max(x.calls, c.calls); x.tris = Math.max(x.tris, c.tris);
        for (const k of names) (x.parts[k] ??= []).push(await p.evaluate(([s, k]) => {
          const e = window.__ag.engine, st = window.__ag.app.stage, g = { env: [st.env.group], road: [st.road.group], cars: st.visuals.map((v) => v.group), vfx: [st.vfx.group] }[k]; if (g) g.forEach((m) => { m.__p = m.parent; m.removeFromParent(); }); else e.skip.add(k);
          const c = window.__cost(s, 12); if (g) g.forEach((m) => m.__p.add(m)); else e.skip.delete(k); return c;
        }, [x.s, k]));
      }
      if (r >= want) await new Promise((ok) => setTimeout(ok, 700));
    }
    const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], value = (list) => { const c = agree(list); return [mid(c.map((x) => x.ms)), c.length]; };
    if (A.raw) for (const x of o) console.log(x.all.map((c) => c.ms.toFixed(1)).join(' '));
    for (const x of o) { const [ms, n] = value(x.all), cpu = Math.min(...x.all.map((c) => c.cpu)); console.log(`${track.padEnd(10)} ${r.padEnd(16)} s=${String(x.s).padEnd(5)} frame ${n >= OK ? ' ' : '<'}${ms.toFixed(1).padStart(5)} ms (agree ${n}/${x.all.length}), cpu ${cpu.toFixed(1)}, calls ${x.calls}, tris ${(x.tris / 1e6).toFixed(2)}M${names.length ? ' | saves ' + names.map((k) => { const [v, c] = value(x.parts[k]); return `${k} ${c >= 3 ? '' : '<'}${(ms - v).toFixed(1)}`; }).join(', ') : ''}`); }
    await p.close();
  }
}
await b.close(); await server.close(); process.exit(0);
