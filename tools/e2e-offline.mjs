#!/usr/bin/env node
/**
 * Tests the offline build the way its owner uses it: unpacks dist/offline/AFTERGLOW-GP.zip into a folder with an awkward name and opens index.html from the file system.
 *   npm run build:offline && node tools/e2e-offline.mjs [--browser chrome|msedge] [--shots] [--quality low] [--compare <folder of a web build>]
 * Title, sound, garage with every car, a race on each circuit, podium, saves after a reload and after a restart of the browser, no request to any network address, no console
 * errors, every data file used. --compare serves a web build on this machine and prints its load times next to those from the file system.
 * The whole way through the menus over file://: node tools/e2e.mjs --url file:///…/index.html (and e2e-devices.mjs --url …).
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const val = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; }, has = (k) => process.argv.includes(`--${k}`);
const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), ZIP = join(ROOT, 'dist/offline/AFTERGLOW-GP.zip'), shots = join(ROOT, 'shots/offline'), q = val('quality', 'low'), TRACKS = ['meridian', 'shinkai', 'perihelion', 'boreal'];
if (!existsSync(ZIP)) { console.log('FAIL run `npm run build:offline` first'); process.exit(1); } if (has('shots')) mkdirSync(shots, { recursive: true });
let failed = 0; const ok = (c, m) => { if (!c) failed++; console.log(c ? 'ok  ' : 'FAIL', m); };
const tmp = mkdtempSync(join(tmpdir(), 'ag-offline-')), home = join(tmp, "Zoë's Spiele (1) #2 100%"); mkdirSync(home); execFileSync('unzip', ['-q', ZIP, '-d', home]);
const dir = join(home, 'AFTERGLOW-GP'), page0 = pathToFileURL(join(dir, 'index.html')).href, files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));
const odd = files(home).filter((f) => /__MACOSX|\.DS_Store/.test(f)); ok(!odd.length, 'the ZIP holds nothing from the Mac');

const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'], profile = join(tmp, 'profile');
const start = (p) => chromium.launchPersistentContext(p, { channel: val('browser', 'chrome'), headless: true, args, viewport: { width: 1280, height: 720 } });
const errors = [], asked = new Set(), outside = [];
const open = async (ctx, url) => { const p = await ctx.newPage(); p.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall/.test(m.text())) || /audio worklet/.test(m.text())) errors.push(m.text().slice(0, 300)); }); p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  p.on('request', (r) => { const u = r.url(); if (/^(https?|wss?):/.test(u) && !u.startsWith('http://127.0.0.1')) outside.push(u); if (u.includes('/data/')) asked.add(decodeURIComponent(u.split('/data/')[1])); }); p.t0 = Date.now(); await p.goto(url); return p; };
const ready = async (p) => { await p.waitForFunction(() => window.__ag?.ready, null, { timeout: 90000 }); return Date.now() - p.t0; }, wait = (p, f, a, ms = 40000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const shot = async (p, n) => { if (has('shots')) await p.screenshot({ path: join(shots, `${n}.png`) }); }, sound = (p) => p.evaluate(() => { const d = window.__ag.app.audio.debug; return { state: d.ctx?.state, worklet: d.cars?.host?.native, sprite: d.shots?.buffer?.duration ?? 0, playing: !!d.music?.playing, cue: d.music?.cue }; });
const times = {}, note = (where, what, ms) => { (times[what] ??= {})[where] = ms; };
const kill = setTimeout(() => { console.log('FAIL timeout'); process.exit(1); }, 560000);

/** Title and one race per circuit, each from a new page. */
async function tour(ctx, base, where) {
  for (const t of TRACKS) {
    const p = await open(ctx, `${base}?track=${t}&mode=single&skip=1&demo=1&seed=5&q=${q}`); await ready(p); await wait(p, () => window.__ag.app.screen === 'race'); note(where, `race on ${t}`, Date.now() - p.t0);
    if (where === 'file') {
      await p.keyboard.press('KeyW'); const heard = await wait(p, (id) => { const d = window.__ag.app.audio.debug; return d.music?.playing && d.music.cue === id && d.shots.buffer; }, t); await wait(p, () => window.__ag.race.time > 9, null, 60000);
      const s = await p.evaluate(() => { const r = window.__ag.race; return { m: r.cars[0].progress, n: r.cars.length, id: r.track.def.id, tris: window.__ag.engine.renderer.info.render.triangles }; }); ok(s.id === t && s.n === 8 && s.m > 300, `${t}: racing, ${Math.round(s.m)} m after 9 s`); ok(heard, `${t}: its own music and the effects are decoded and playing`); await shot(p, t);
    }
    await p.close();
  }
}
try {
  let ctx = await start(profile), p = await open(ctx, page0); note('file', 'title, first start', await ready(p)); ok((await p.evaluate(() => window.__ag.app.screen)) === 'title', 'title screen by opening index.html');
  await p.waitForTimeout(2500); await shot(p, 'title');
  await p.keyboard.press('Enter'); await wait(p, () => window.__ag.app.audio.debug.music?.playing); const a = await sound(p); ok(a.state === 'running' && a.worklet && a.sprite > 60 && a.playing, `sound: ${JSON.stringify(a)}`);
  await p.evaluate(() => { const g = window.__ag.app; g.go('garage'); }); await p.waitForTimeout(1500); await shot(p, 'garage'); for (let i = 0; i < 6; i++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(350); } ok((await p.evaluate(() => window.__ag.app.screen)) === 'garage', 'garage, all six cars');
  await p.evaluate(() => { const g = window.__ag.app; g.setSetting('music', 0.25); g.save.stars = 7; g.save.bestLap['meridian:pro'] = 71.5; g.setSetting('fov', 77); }); await p.waitForTimeout(1200);
  const saved = (x) => x.evaluate(() => { const s = window.__ag.app.save; return s.settings.music === 0.25 && s.settings.fov === 77 && s.stars === 7 && s.bestLap['meridian:pro'] === 71.5; });
  await p.reload(); await ready(p); ok(await saved(p), 'the save survives a reload'); await p.close();
  p = await open(ctx, page0); note('file', 'title, second start', await ready(p)); await p.close(); await ctx.close();
  ctx = await start(profile); p = await open(ctx, page0); await ready(p); ok(await saved(p), 'the save survives a restart of the browser'); await p.keyboard.press('Enter'); await wait(p, () => window.__ag.app.audio.debug.music?.playing);
  await wait(p, () => window.__ag.app.audio.debug.music.raw.size >= 16, null, 30000); await p.close(); // all music comes in quietly in the background
  await tour(ctx, page0, 'file');
  // a whole grand prix in one page, each round from 260 m before the end, up to the podium
  p = await open(ctx, `${page0}?track=meridian&mode=gp&skip=1&demo=1&seed=5&q=${q}`); await ready(p); const seen = [];
  for (let k = 0; k < TRACKS.length; k++) {
    if (!(await wait(p, (n) => { const a = window.__ag.app; return a.screen === 'race' && a.gp?.round === n && a.race.time > 1; }, k))) break; seen.push(await p.evaluate(() => window.__ag.race.track.def.id));
    await p.evaluate(() => { const r = window.__ag.race, i = r.playerIndex, c = r.cars[i], L = r.track.length, d = L * r.laps - 260 - c.progress; for (let n = Math.floor(c.progress / L) + 1; n < r.laps; n++) c.lapTimes.push(60); c.maxLap = r.laps; c.lap = r.laps; c.progress += d; c.s = r.track.wrap(c.s + d); r.place(i, c.s, 70); });
    if (!(await wait(p, () => window.__ag.app.screen === 'results'))) break; await p.waitForTimeout(300); await p.evaluate(() => window.__ag.app.nextRound()); if ((await p.evaluate(() => window.__ag.app.screen)) === 'podium') break;
  }
  await p.waitForTimeout(3500); ok((await p.evaluate(() => window.__ag.app.screen)) === 'podium', `a grand prix from ${seen.join(', ')} to the podium`); await shot(p, 'podium'); await p.close();
  p = await ctx.newPage(); await p.goto(page0); ok(await p.evaluate(() => fetch('data/cars/shrike.glb.js').then(() => false, () => true)), 'this browser does refuse to fetch files, as on any PC'); await ctx.close();
  const all = files(join(dir, 'data')).map((f) => relative(join(dir, 'data'), f).replaceAll('\\', '/')), idle = all.filter((f) => !asked.has(f)); ok(!idle.length, `all ${all.length} data files are used${idle.length ? `, except ${idle.join(', ')}` : ''}`);
  ok(!outside.length, `no request to any network address${outside.length ? `: ${outside.join(' ')}` : ''}`); ok(!errors.length, `no console errors or warnings${errors.length ? `:\n     ${[...new Set(errors)].slice(0, 8).join('\n     ')}` : ''}`);
  // opened inside the ZIP file, Windows unpacks only the page
  const alone = join(tmp, 'alone'); mkdirSync(alone); copyFileSync(join(dir, 'index.html'), join(alone, 'index.html')); ctx = await start(join(tmp, 'p3')); p = await ctx.newPage(); await p.goto(pathToFileURL(join(alone, 'index.html')).href); ok((await p.textContent('#ui')).includes('Extract All'), 'opened without its files, the page says what to do'); await shot(p, 'not-unpacked'); await ctx.close();
  if (val('compare')) {
    const web = resolve(val('compare')), mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', woff2: 'font/woff2' };
    const server = createServer((r, w) => { const f = join(web, normalize(decodeURIComponent(new URL(r.url, 'http://x').pathname)).replace(/\/$/, '/index.html')); if (!f.startsWith(web) || !existsSync(f)) { w.writeHead(404).end(); return; } w.writeHead(200, { 'content-type': mime[f.split('.').pop()] ?? 'application/octet-stream', 'content-length': statSync(f).size }).end(readFileSync(f)); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`; ctx = await start(join(tmp, 'p2')); p = await open(ctx, base); note('web', 'title, first start', await ready(p)); await p.close(); p = await open(ctx, base); note('web', 'title, second start', await ready(p)); await p.close(); await tour(ctx, base, 'web'); await ctx.close(); server.close();
  }
  console.log('\nload times, seconds'); for (const [k, v] of Object.entries(times)) console.log(`  ${k.padEnd(20)} file ${(v.file / 1000).toFixed(2)}${v.web ? `   web build on this machine ${(v.web / 1000).toFixed(2)}` : ''}`);
} catch (e) { ok(false, e.stack ?? e); }
clearTimeout(kill); rmSync(tmp, { recursive: true, force: true }); console.log(failed ? `${failed} FAILED` : 'ALL OK'); process.exit(failed ? 1 : 0);
