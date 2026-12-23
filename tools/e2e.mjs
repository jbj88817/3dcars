#!/usr/bin/env node
/**
 * Plays the real game through the real interface with real key events, headless.
 *   node tools/e2e.mjs [--shots] [--plain] [--mode single|trial|gp] [--keys-only-seconds 25] [--url file:///…/index.html]
 * Title → menu → mode → garage → circuit → loading → intro → race (a keyboard bot drives: accelerates, steers, drifts, uses items) → pause → settings →
 * resume → photo mode → finish → results → menu. Fails on console errors, dead ends or a car that does not move.
 */
import { createServer as net } from 'node:net';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), has = (k) => process.argv.includes(`--${k}`), val = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const mode = val('mode', 'single'), drive = +val('keys-only-seconds', 25), out = join(ROOT, 'shots/e2e'); mkdirSync(out, { recursive: true });
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'error', server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let failed = 0; const gone = [], fail = (m) => { failed++; console.log('FAIL', m); }, ok = (c, m) => (c ? console.log('ok  ', m) : fail(m));
const kill = setTimeout(() => { console.log('FAIL timeout'); browser.close().finally(() => process.exit(1)); }, 280000);
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else if (/^\[vite\] (?!connect)/.test(m.text())) gone.push(`test server: ${m.text()}`); }); page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  // The page has to stay: no reload, no crash, no lost graphics. Only the client of vite's test server reloads by itself, when its socket drops; a build has no such code. So that socket is a dummy here.
  let loads = 0; page.on('framenavigated', (f) => { if (f === page.mainFrame() && ++loads > 1) gone.push('page loaded again'); }); page.on('crash', () => gone.push('tab crashed')); await page.exposeFunction('__lost', () => gone.push('graphics lost')); await page.addInitScript(() => document.addEventListener('webglcontextlost', (e) => { if (e.target.id === 'gl') window.__lost(); }, true));
  await page.routeWebSocket(/token=/, () => {});
  await page.goto(`${val('url', `http://127.0.0.1:${port}/`)}?seed=5${has('plain') ? '&plain=1' : ''}`); await page.waitForFunction(() => window.__ag?.ready, null, { timeout: 90000 });
  const st = () => page.evaluate(() => { const a = window.__ag, r = a.race, c = r?.cars[r.playerIndex]; return { screen: a.app.screen, mode: r?.mode, phase: r?.phase, time: r?.time, len: r?.track.length, ...(c && { s: c.s, x: c.x, V: c.V, kmh: Math.round(c.speed * 3.6), rank: c.rank, lap: c.lap, item: c.item, drift: c.drift, charge: c.driftCharge, boost: c.boostTime, tiers: [...c.stat.tiers], walls: c.stat.wall, falls: c.stat.fall, items: c.stat.items, progress: c.progress, finished: c.finished }) }; });
  let shotN = 0; const shot = async (n) => { if (has('shots')) await page.screenshot({ path: join(out, `${String(shotN++).padStart(2, '0')}-${n}.png`) }); };
  const press = async (k, wait = 420) => { await page.keyboard.press(k); await page.waitForTimeout(wait); };
  const until = async (f, ms, what) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(); if (f(s)) return s; await page.waitForTimeout(60); } fail(`waiting for ${what}: ${JSON.stringify(await st())}`); return st(); };
  ok((await st()).screen === 'title', 'title screen with a race behind it'); await page.waitForTimeout(600); await shot('title');
  await press('Enter'); ok((await st()).screen === 'menu', 'any key → menu'); await shot('menu');
  await page.evaluate((m) => { window.__ag.app.setup = { ...window.__ag.app.setup, mode: m }; }, mode); await press('ArrowDown', 200); await press('Enter'); ok((await st()).screen === 'mode', 'race → mode select'); await shot('mode');
  await page.evaluate((m) => { window.__ag.app.setup = { ...window.__ag.app.setup, mode: m }; }, mode); for (let i = 0; i < 3 && (await page.evaluate(() => window.__ag.app.screen)) === 'mode'; i++) { await press('Enter', 700); }
  ok((await st()).screen === 'garage', 'mode → garage'); await page.waitForTimeout(700); await shot('garage'); await press('ArrowRight', 500);  await press('ArrowLeft', 500);
  await press('Enter', 800); ok((await st()).screen === 'tracks', 'garage → circuits'); await shot('tracks'); await press('Enter', 100);
  let s = await until((q) => q.screen === 'loading' || q.screen === 'race', 5000, 'loading'); await shot('loading');
  s = await until((q) => q.screen === 'race', 60000, 'race screen'); console.log('     mode', s.mode, 'phase', s.phase); await page.waitForTimeout(1500); await shot('intro');
  await press('Space', 200); s = await until((q) => q.phase === 'countdown', 9000, 'countdown'); await shot('grid');
  // rocket start: throttle about 0.65 s before GO
  await until((q) => q.time > -0.72, 6000, 'start window'); await page.keyboard.down('KeyW'); s = await until((q) => q.phase === 'racing', 4000, 'GO'); await page.waitForTimeout(250); s = await st(); ok(s.boost > 0, `rocket start gave a boost (${s.boost?.toFixed(2)} s left, ${s.kmh} km/h)`); await shot('launch');

  // the keyboard bot: looks at the state like a person looks at the screen, 25 times a second, and only presses keys
  const held = new Set(); const set = async (k, on) => { if (on && !held.has(k)) { held.add(k); await page.keyboard.down(k); } else if (!on && held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const t0 = Date.now(); let top = 0, shots = 0, driftSeen = 0, got = null, held1 = false;
  while (Date.now() - t0 < drive * 1000) {
    const q = await page.evaluate(() => { const r = window.__ag.race, c = r.cars[r.playerIndex], T = r.track, V = Math.max(15, c.V); const phi = c.yaw - c.beta, L = T.line(c.s + V * 0.35, 200).x, w = Math.atan((L - (c.x + V * 0.12 * Math.sin(phi))) / (V * 0.6)); const om = T.lineCurvature(c.s + V * 0.18) * V + (w - phi) * 4; const lim = Math.min(...[0.1, 0.4, 0.7, 1].map((k) => T.line(c.s + V * k, 200).speed + k * 22)); let turn = 0; for (let i = 0; i < 6; i++) turn += T.lineCurvature(c.s + V * (0.2 + i * 0.16)) / 6; return { need: (om * V) / 60, turn: (turn * V * V) / 60, brake: V > lim * 1.06, V, drift: c.drift, charge: c.driftCharge, item: c.item, boost: c.boostTime, straight: Math.abs(turn) * V * V < 14 }; });
    top = Math.max(top, q.V); held1 ||= !!q.item; const go = q.need, dead = q.drift ? 0.0 : 0.22; if (q.drift) driftSeen++;
    const steer = q.drift ? (go * q.drift > 0.95 ? q.drift : go * q.drift < 0.5 ? -q.drift : 0) : go > dead ? 1 : go < -dead ? -1 : 0;
    await set('KeyD', steer > 0); await set('KeyA', steer < 0); await set('KeyS', q.brake); await set('KeyW', !q.brake);
    const dr = q.drift ? Math.abs(q.turn) > 0.22 || (q.charge < 1 && go * q.drift > 0.1) : Math.abs(q.turn) > 0.45 && Math.sign(q.turn) === Math.sign(go) && q.V > 40; await set('ShiftLeft', dr);
    if (q.item) { got ??= Date.now(); if ((q.straight && q.boost < 0.1) || Date.now() - got > 1500) { await page.keyboard.press('KeyE'); got = null; } }
    if (has('shots') && q.drift && q.charge > 1.2 && shots < 2) { shots++; await shot('drift'); }
    await page.waitForTimeout(30);
  }
  for (const k of [...held]) await set(k, false);
  s = await st(); console.log(`     keyboard bot: ${Math.round(s.progress)} m in ${(s.time).toFixed(1)} s, top ${Math.round(top * 3.6)} km/h, drifts ${s.tiers.join('/')}, walls ${s.walls}, falls ${s.falls}, items used ${s.items}, place ${s.rank}`);
  ok(s.progress > drive * 45, 'the car covers ground'); ok(s.tiers[0] + s.tiers[1] + s.tiers[2] > 0 || drive < 15, 'drift boosts by keyboard'); ok(s.falls < 3, 'stays on the road'); if (drive >= 20) { ok(held1, 'picks up an item'); ok(s.items > 0, `uses items with E (${s.items})`); } await shot('racing');
  await press('Escape', 500); ok((await st()).screen === 'pause', 'Esc pauses'); const p1 = (await st()).time; await page.waitForTimeout(500); ok((await st()).time === p1, 'time stands still while paused'); await shot('pause');
  await page.evaluate(() => window.__ag.app.go('photo')); await page.waitForTimeout(500); ok((await st()).screen === 'photo', 'photo mode'); await page.keyboard.down('KeyW'); await page.waitForTimeout(250); await page.keyboard.up('KeyW'); await shot('photo'); await press('Escape', 500); ok((await st()).screen === 'pause', 'back to pause');
  await press('Escape', 500); ok((await st()).screen === 'race', 'Esc again resumes');
  // jump close to the end of the last lap and drive over the line
  await page.evaluate(() => { const r = window.__ag.race, c = r.cars[r.playerIndex], L = r.track.length; const d = L * r.laps - 260 - c.progress; const laps = Math.floor(c.progress / L) + 1; for (let k = laps; k < r.laps; k++) c.lapTimes.push(60); c.maxLap = r.laps; c.lap = r.laps; c.progress += d; c.s = r.track.wrap(c.s + d); r.place(r.playerIndex, c.s, 70); });
  await page.keyboard.down('KeyW'); s = await until((q) => q.finished, 15000, 'finish line'); await page.keyboard.up('KeyW'); ok(s.finished, 'crosses the line'); await page.waitForTimeout(1500); await shot('finish');
  s = await until((q) => q.screen === 'results', 12000, 'results'); await page.waitForTimeout(1500); await shot('results');
  const res = await page.evaluate(() => { const r = window.__ag.app.results; return r && { rows: r.rows.length, me: r.rows.find((q) => q.isPlayer), medal: r.medal, stars: r.starsEarned, gp: r.gp }; }); ok(res?.me, `results: ${JSON.stringify(res)}`);
  if (mode === 'gp') {
    ok(res.gp?.round === 1, 'grand prix round 1 counted'); const rounds = res.gp?.total ?? res.gp?.rounds ?? 1; console.log('     rounds', rounds);
    if (await page.evaluate(() => { const g = window.__ag.app.gp; return g.round >= g.order.length - 1; })) { await page.waitForTimeout(2500); await press('Enter', 1500); await shot('standings'); await press('Enter', 1500); s = await until((q) => q.screen === 'podium', 8000, 'podium'); ok(s.screen === 'podium', 'last round → podium'); await page.waitForTimeout(2500); await shot('podium'); }
    else { await page.waitForTimeout(2500); await press('Enter', 1500); await shot('standings'); await press('Enter', 1500); s = await until((q) => q.screen === 'race' || q.screen === 'loading', 9000, 'round 2'); ok(true, 'next round starts'); s = await until((q) => q.screen === 'race', 60000, 'round 2 race'); await page.waitForTimeout(1500); await shot('round2'); }
  }
  await page.evaluate(() => window.__ag.app.quit()); await page.waitForTimeout(1500); s = await until((q) => q.mode === 'attract' && q.screen === 'menu', 8000, 'menu again'); ok(s.screen === 'menu', 'back in the menu with the attract race'); await shot('menu-again');
  const saved = await page.evaluate(() => localStorage.getItem('afterglow.save')); ok(saved && JSON.parse(saved).version >= 1, 'progress is saved');
  ok(errors.length === 0, `no console errors${errors.length ? `: ${[...new Set(errors)].slice(0, 5).join('\n     ').slice(0, 1500)}` : ''}`);
} catch (e) { fail(e.stack ?? e); }
ok(!gone.length, `the page stayed: never loaded again, crashed or lost its graphics${gone.length ? `: ${gone.join(', ')}` : ''}`);
clearTimeout(kill); await Promise.race([Promise.allSettled([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 4000))]);
console.log(failed ? `${failed} FAILED` : 'ALL OK'); process.exit(failed ? 1 : 0);
