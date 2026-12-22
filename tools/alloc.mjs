#!/usr/bin/env node
/**
 * Garbage per frame in the real game, by file and function.
 *   node tools/alloc.mjs [--track proving] [--frames 600] [--warm 60 (seconds)] [--params "ui=0"]
 * Runs a race with AI at the wheel, deterministic frames, V8's sampling heap profiler with collected objects included. Start-up and the first seconds are not counted.
 */
import { createServer as net } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), val = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, N = +val('frames', 600);
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'silent', server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const kill = setTimeout(() => { console.log('timeout'); b.close().finally(() => process.exit(1)); }, 180000);
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), c = await p.context().newCDPSession(p);
  await p.goto(`http://127.0.0.1:${port}/?track=${val('track', 'proving')}&mode=single&skip=1&demo=1&seed=5&freeze=1&${val('params', '')}`); await p.waitForFunction(() => window.__ag?.ready, null, { timeout: 90000 });
  // whole frames through the real tick: sim, camera, visuals, interface, renderer
  const run = (n) => p.evaluate((k) => { const a = window.__ag.app; for (let i = 0; i < k; i++) a.tick(1 / 60, 1 / 60); }, n);
  for (let i = 0; i < +val('warm', 60); i++) await run(60); // the engine needs a while to compile the hot code
  await c.send('HeapProfiler.enable'); await c.send('HeapProfiler.startSampling', { samplingInterval: 1024, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  for (let i = 0; i < N / 20; i++) await run(20);
  const { profile } = await c.send('HeapProfiler.stopSampling'), by = new Map(), file = new Map(); let total = 0;
  const walk = (n) => { const f = n.callFrame, u = f.url.replace(/^.*?(src|deps)\//, '$1/').replace(/\?.*/, ''), k = `${f.functionName || '(anon)'}  ${u}:${f.lineNumber + 1}`, s = n.selfSize; total += s; by.set(k, (by.get(k) ?? 0) + s); file.set(u || '(native)', (file.get(u || '(native)') ?? 0) + s); n.children.forEach(walk); };
  walk(profile.head); const kb = (x) => (x / N / 1024).toFixed(2).padStart(8), top = (m, n) => [...m].sort((x, y) => y[1] - x[1]).slice(0, n).forEach(([k, v]) => console.log(kb(v), 'KB/frame ', k));
  console.log(kb(total), 'KB/frame total\n-- by file'); top(file, 16); console.log('-- by function'); top(by, 34);
} finally { clearTimeout(kill); await Promise.race([Promise.allSettled([b.close(), server.close()]), new Promise((r) => setTimeout(r, 3000))]); }
process.exit(0);
