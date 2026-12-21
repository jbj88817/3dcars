#!/usr/bin/env node
/**
 * Screenshots of the real game in headless Chrome with the GPU.
 *
 *   node tools/shot.mjs --track proving --at 5,20,40           after 5, 20 and 40 s of an AI-driven race
 *   node tools/shot.mjs --track proving --s 0,500,1200         player placed at these metres, at race speed
 *   node tools/shot.mjs --screen garage                        a menu screen (title menu mode garage tracks settings pause results)
 *
 *   --cam chase|far|hood|cine|top|free:x,y,z,tx,ty,tz          default chase
 *   --size 1920x1080   --dpr 1   --q low|medium|high|ultra (high)
 *   --out shots/<track or screen>   --name prefix              files: <prefix><label>.png
 *   --ui 1             keep the HUD (default: off for track shots, on for --screen)
 *   --params "car=x&livery=y&diff=apex&seed=3"                 any extra URL parameter (docs/TOOLS.md)
 *   --settle 0.7       seconds of motion after placing with --s (0 = none)
 *   --frames 14        rendered frames before the picture, so reflections and temporal effects settle
 *   --eval "js"        run in the page before every shot (window.__ag is there); the result is printed
 *   --keys "ArrowDown,Enter"   press keys before the shot (menus)
 *   --wait 0.5         real seconds to wait before the shot
 *   --perf 5           also run 5 s in real time and report fps and GPU ms
 *   --url http://127.0.0.1:5173   use a running server instead of starting one
 *   --headed           show the window
 *
 * Starts its own vite on a free port with HMR and file watching off, so other people's edits cannot reload the page.
 * Prints console errors, page errors, failed requests and __ag.stats(). Exit code 1 if the page logged an error.
 */
import { mkdirSync } from 'node:fs';
import { createServer as net } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const A = {}; { const v = process.argv.slice(2); for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) { const k = v[i].slice(2); A[k] = v[i + 1] === undefined || v[i + 1].startsWith('--') ? '1' : v[++i]; } }
if (A.help || A.h) { console.log('See the comment at the top of tools/shot.mjs'); process.exit(0); }
const list = (s) => s.split(',').map(Number).filter(Number.isFinite), [W, H] = (A.size ?? '1920x1080').split('x').map(Number);
const track = A.track ?? (A.screen ? undefined : 'proving'), out = resolve(A.out ?? join(ROOT, 'shots', track ?? A.screen ?? 'misc')); mkdirSync(out, { recursive: true });

let server, browser, code = 0, closing = false;
async function cleanup() { if (closing) return; closing = true; const limit = new Promise((r) => setTimeout(r, 4000)); await Promise.race([Promise.allSettled([browser?.close(), server?.close()]), limit]); }
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => cleanup().then(() => process.exit(130)));
const watchdog = setTimeout(() => { console.error('shot: gave up after 5 minutes'); cleanup().then(() => process.exit(1)); }, 300000); watchdog.unref();

try {
  let base = A.url?.replace(/\/$/, '');
  if (!base) {
    const port = await new Promise((ok, no) => { const s = net(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
    const { createServer } = await import('vite');
    server = await createServer({ root: ROOT, logLevel: 'error', clearScreen: false, server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null, open: false } });
    await server.listen(); base = `http://127.0.0.1:${port}`;
  }
  browser = await chromium.launch({ channel: 'chrome', headless: !A.headed, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +(A.dpr ?? 1) });
  const seen = new Map(), note = (k, t) => { const m = `${k}: ${t}`; seen.set(m, (seen.get(m) ?? 0) + 1); if (seen.get(m) === 1) console.log(m.slice(0, 1600)); };
  page.on('console', (m) => { if (m.type() === 'error') { note('console.error', m.text()); code = 1; } else if (m.type() === 'warning') note('warning', m.text()); });
  page.on('pageerror', (e) => { note('page error', e.stack ?? e.message); code = 1; }); page.on('requestfailed', (r) => { if (!r.failure()?.errorText.includes('ABORTED')) note('request failed', `${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400) if (!r.url().endsWith('favicon.ico')) note('http', `${r.status()} ${r.url()}`); });

  const q = new URLSearchParams();
  if (track) { q.set('track', track); q.set('mode', 'single'); q.set('skip', '1'); q.set('demo', '1'); }
  if (A.screen) q.set('screen', A.screen);
  q.set('auto', '1'); q.set('seed', '1'); q.set('q', A.q ?? 'high'); if (!A.sound) q.set('mute', '1'); if (A.cam) q.set('cam', A.cam); if (!(A.ui ? A.ui !== '0' : !!A.screen)) q.set('ui', '0');
  for (const [k, v] of new URLSearchParams(A.params ?? '')) q.set(k, v);
  if (track) q.set('freeze', '1');
  const t0 = Date.now(); await page.goto(`${base}/?${decodeURIComponent(q.toString())}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ag?.ready || document.querySelector('.ag-fatal'), null, { timeout: +(A.timeout ?? 90) * 1000 });
  const fatal = await page.$eval('.ag-fatal', (e) => e.textContent).catch(() => null); if (fatal) throw new Error(`game failed: ${fatal}`);
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const snap = async (label) => {
    if (A.keys) for (const k of A.keys.split(',')) { await page.keyboard.press(k); await page.waitForTimeout(260); }
    if (A.eval) console.log('eval:', JSON.stringify(await page.evaluate(A.eval)));
    if (A.wait) await page.waitForTimeout(+A.wait * 1000);
    await frames(+(A.frames ?? 14));
    const file = join(out, `${A.name ?? ''}${label}.png`); await page.screenshot({ path: file }); console.log(file, JSON.stringify(await page.evaluate(() => window.__ag.stats())));
  };
  if (track && A.s) for (const s of list(A.s)) { await page.evaluate(([m, set]) => { window.__ag.at(m); if (set > 0.7) window.__ag.advance(set - 0.7); }, [s, +(A.settle ?? 0.7)]); await snap(`s${s}`); }
  else if (track) { let t = 0; for (const at of list(A.at ?? '4')) { await page.evaluate((d) => window.__ag.advance(d), Math.max(0, at - t) + (t === 0 ? 3.2 : 0)); t = at; await snap(`t${at}`); } }
  else { await page.waitForTimeout(900); await snap(A.screen ?? 'title'); }
  if (A.perf) {
    await page.evaluate(() => window.__ag.freeze(false)); await page.waitForTimeout(800);
    const r = await page.evaluate((ms) => new Promise((ok) => { const d = [], g = [], t = performance.now(); let l = t; const f = (n) => { d.push(n - l); l = n; g.push(window.__ag.stats().gpuMs); if (n - t < ms) requestAnimationFrame(f); else { d.shift(); d.sort((x, y) => x - y); const av = d.reduce((x, y) => x + y, 0) / d.length; ok({ fps: +(1000 / av).toFixed(1), p50: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1), worst: +d.at(-1).toFixed(1), gpuMs: +(g.reduce((x, y) => x + y, 0) / g.length).toFixed(2), ...((s) => ({ cpuMs: s.cpuMs, calls: s.calls, tris: s.tris }))(window.__ag.stats()) }); } }; requestAnimationFrame(f); }), +A.perf * 1000);
    console.log('perf:', JSON.stringify(r));
  }
  for (const [m, n] of seen) if (n > 1) console.log(`(×${n}) ${m.slice(0, 120)}`);
} catch (e) { console.error('shot:', e.message); code = 1; }
await cleanup(); process.exit(code);
