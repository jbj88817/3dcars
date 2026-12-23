#!/usr/bin/env node
/**
 * Everything around the race that tools/e2e.mjs does not touch, headless:
 *   node tools/e2e-devices.mjs [--shots] [--only touch]
 * gamepad (menus, driving, dead zone, rumble, unplug → pause), touch driving on a phone-sized screen, blur → pause, quality and volume settings kept over a
 * reload, two players on one screen, photo filter and capture, a time trial against its own ghost, a two-round Grand Prix with good and crashing track modules, a whole four-round championship with
 * the same eight names from the first grid to the podium, an old save, a broken save, no WebGL.
 */
import { createServer as net } from 'node:net';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), shots = process.argv.includes('--shots'), out = join(ROOT, 'shots/devices'); mkdirSync(out, { recursive: true });
const port = await new Promise((ok) => { const s = net(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, logLevel: 'silent', server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null } }); await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let failed = 0; const ok = (c, m) => { if (c) console.log('ok  ', m); else { failed++; console.log('FAIL', m); } };
const kill = setTimeout(() => { console.log('FAIL timeout'); browser.close().finally(() => process.exit(1)); }, 600000);
const base = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : `http://127.0.0.1:${port}/`, url = (q = '&seed=5') => `${base}?${q.slice(1)}`; // any automation parameter (seed, skip, …) turns auto-pause off
const open = async (q, opt = {}, before) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opt }), page = await ctx.newPage(), errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  if (before) await page.addInitScript(before);
  await page.routeWebSocket(/token=/, () => {}); // a dummy for the test server's socket: when the real one drops, vite's client reloads the page
  await page.goto(url(q)); return { ctx, page, errors, ready: () => page.waitForFunction(() => window.__ag?.ready, null, { timeout: 60000 }).catch(async (e) => { throw new Error(`not ready: ${await page.evaluate(() => JSON.stringify({ screen: window.__ag?.app?.screen, fatal: document.querySelector('.ag-fatal')?.textContent })).catch(() => '?')} ${errors.slice(0, 3).join(' | ').slice(0, 500)} ${e.message.split('\n')[0]}`); }) };
};
const screen = (p) => p.evaluate(() => window.__ag.app.screen);
const me = (p) => p.evaluate(() => { const r = window.__ag.race, c = r.cars[r.playerIndex]; return { V: c.V, x: c.x, yaw: c.yaw, steer: c.steer, drift: c.drift, phase: r.phase, progress: c.progress, time: r.time, item: c.item }; });
const until = async (p, f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f)) return true; await p.waitForTimeout(50); } return false; };
const pic = (p, n) => (shots ? p.screenshot({ path: join(out, `${n}.png`) }) : null);
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const step = async (name, f) => { if (only && !name.includes(only)) return; console.log(name); try { await f(); } catch (e) { failed++; console.log('FAIL', name, e.message.split('\n')[0]); } };
const clean = (errors, what) => ok(errors.length === 0, `${what}: no console errors${errors.length ? ' ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 600) : ''}`);

await step('gamepad', async () => {
  const s = await open('&seed=5', {}, () => {
    const pad = { id: 'Test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), vibrationActuator: { playEffect: (_t, o) => { window.__rumble.push(o); return Promise.resolve('complete'); } } };
    window.__rumble = []; window.__pad = pad; window.__on = false; navigator.getGamepads = () => (window.__on ? [pad, null, null, null] : [null, null, null, null]);
    window.__btn = (i, v) => { pad.buttons[i] = { pressed: v > 0.1, touched: v > 0, value: v }; };
  });
  await s.ready(); const p = s.page, tap = async (i, wait = 450) => { await p.evaluate((k) => window.__btn(k, 1), i); await p.waitForTimeout(90); await p.evaluate((k) => window.__btn(k, 0), i); await p.waitForTimeout(wait); };
  await p.evaluate(() => { window.__on = true; const e = new Event('gamepadconnected'); e.gamepad = window.__pad; dispatchEvent(e); });
  await p.waitForTimeout(200); await tap(0, 700); ok((await screen(p)) === 'menu', 'plugged in while running, A leaves the title');
  await tap(13); await tap(12); await tap(0, 800); ok(await until(p, () => ['loading', 'race'].includes(window.__ag.app.screen), 6000), 'the first entry is a quick race: d-pad down, up and A start it');
  await until(p, () => window.__ag.app.screen === 'race', 60000); await p.waitForTimeout(600); await tap(0, 200);
  await until(p, () => window.__ag.race.phase === 'racing', 15000); await p.evaluate(() => window.__btn(7, 1)); await p.waitForTimeout(2500); ok((await me(p)).V > 40, `trigger accelerates (${Math.round((await me(p)).V * 3.6)} km/h)`);
  await p.evaluate(() => { window.__pad.axes[0] = 0.1; }); await p.waitForTimeout(200); ok(Math.abs(await p.evaluate(() => window.__ag.app.playerInput.steer)) === 0, 'stick drift of 0.1 is ignored');
  await p.evaluate(() => { window.__pad.axes[0] = 0.6; }); await p.waitForTimeout(100); const st = await p.evaluate(() => window.__ag.app.playerInput.steer); ok(st > 0.3 && st < 0.6, `half stick gives a finer half steer (${st.toFixed(2)})`);
  await p.evaluate(() => { window.__pad.axes[0] = 0.9; window.__btn(5, 1); }); ok(await until(p, () => window.__ag.race.cars[window.__ag.race.playerIndex].drift === 1, 800), 'shoulder button drifts'); await p.waitForTimeout(300); ok((await p.evaluate(() => window.__rumble.length)) > 0, `rumbles (${await p.evaluate(() => window.__rumble.length)} effects)`);
  await p.evaluate(() => { window.__pad.axes[0] = 0; window.__btn(5, 0); window.__on = false; const e = new Event('gamepaddisconnected'); e.gamepad = window.__pad; dispatchEvent(e); }); await p.waitForTimeout(400); ok((await screen(p)) === 'pause', 'unplugging pauses');
  await p.evaluate(() => { window.__on = true; }); await tap(1, 600); ok((await screen(p)) === 'race', 'plugged back in, B resumes'); clean(s.errors, 'gamepad'); await s.ctx.close();
});

await step('keys and resume', async () => {
  const s = await open('&track=proving&mode=single&skip=1&seed=5'); await s.ready(); const p = s.page, keys = (f, ...a) => p.evaluate(([f, a]) => window.__ag.app.keys[f](...a), [f, a]);
  await until(p, () => window.__ag.race.phase === 'racing', 15000); await p.keyboard.press('Escape'); await p.waitForTimeout(400); ok((await screen(p)) === 'pause', 'pause');
  await p.evaluate(() => { window.__got = []; window.__ag.app.keys.capture((c) => window.__got.push(c)); }); await p.keyboard.press('Escape'); await p.waitForTimeout(150); ok((await screen(p)) === 'pause' && (await p.evaluate(() => window.__got[0])) === null, 'Escape while waiting for a key only cancels');
  await p.evaluate(() => { window.__ag.app.keys.capture((c) => window.__got.push(c)); }); await p.keyboard.press('Enter'); await p.waitForTimeout(150); ok((await screen(p)) === 'pause' && (await p.evaluate(() => window.__got[1])) === 'Enter', 'the captured key does nothing in the menu');
  ok((await keys('set', 'gas', 'KeyI')) === null && (await keys('get', 'gas')).join() === 'KeyI,ArrowUp', 'gas on I, arrow key kept'); ok((await keys('set', 'left', 'KeyE')) === 'item' && (await keys('get', 'item')).join() === 'Enter', 'taking E from the item key reports it'); await keys('set', 'right', 'KeyC');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250); const a = await p.evaluate(() => [window.__ag.app.screen, window.__ag.app.resumeIn, window.__ag.race.time]); await p.keyboard.down('KeyI'); await p.waitForTimeout(1500); const b = await p.evaluate(() => [window.__ag.app.resumeIn, window.__ag.race.time]);
  ok(a[0] === 'race' && a[1] > 2.4 && b[0] > 0.8 && b[0] < 1.7 && b[1] === a[2], `counts down after a pause while the race stands still (${a[1].toFixed(1)} -> ${b[0].toFixed(1)} s)`); await p.waitForTimeout(2600); const c = await me(p); ok(c.time > a[2] + 0.5 && c.V > 8, `then goes on, driving with I (${Math.round(c.V * 3.6)} km/h)`);
  const cam = await p.evaluate(() => window.__ag.app.stage.rig.mode); await p.keyboard.down('KeyC'); await p.waitForTimeout(120); ok((await p.evaluate(() => window.__ag.app.playerInput.steer)) > 0.2 && (await p.evaluate(() => window.__ag.app.stage.rig.mode)) === cam, 'C steers now and no longer changes the camera'); await p.keyboard.up('KeyC'); await p.keyboard.up('KeyI');
  await p.reload(); await s.ready(); ok((await keys('get', 'gas')).join() === 'KeyI,ArrowUp' && await p.evaluate(() => window.__ag.app.keys.changed), 'kept over a reload'); await keys('reset'); ok((await keys('get', 'gas')).join() === 'KeyW,ArrowUp' && !(await p.evaluate(() => window.__ag.app.keys.changed)), 'reset');
  await p.evaluate(() => { window.__ag.app.save.settings.keys = { gas: 5, left: [null], right: ['Escape'], drift: ['KeyX'] }; window.__ag.app.setSetting('fov', 63); }); await p.reload(); await s.ready(); ok((await keys('get', 'gas')).join() === 'KeyW,ArrowUp' && (await keys('get', 'right')).join() === 'KeyD,ArrowRight' && (await keys('get', 'drift')).join() === 'KeyX', 'damaged bindings fall back one by one'); clean(s.errors, 'keys'); await s.ctx.close();
});

await step('versus', async () => {
  const s = await open('&seed=5'); await s.ready(); const p = s.page, key = async (k, w = 450) => { await p.keyboard.press(k); await p.waitForTimeout(w); }, cars = () => p.evaluate(() => window.__ag.race.cars.slice(0, 2).map((c) => ({ V: c.V, yaw: c.yaw, steer: c.input.steer, drift: c.input.drift, name: c.info.name, me: c.info.isPlayer, finished: c.finished, car: c.info.carId, paint: c.info.livery.id })));
  const q0 = await p.evaluate(() => window.__ag.app.engine.quality), stars = await p.evaluate(() => JSON.stringify([window.__ag.app.save.bestLap, window.__ag.app.save.bestRank, window.__ag.app.save.stars]));
  await key('Enter', 900); await key('ArrowDown', 200); await key('Enter', 900); ok((await screen(p)) === 'mode', 'mode screen'); await pic(p, 'versus-mode'); for (let i = 0; i < 3; i++) await key('ArrowRight', 250); await key('Enter', 1500); await pic(p, 'versus-garage1'); await key('Enter', 1000); ok((await screen(p)) === 'garage', 'the garage is walked through twice'); await pic(p, 'versus-garage2'); await key('Enter', 1000); await key('Enter', 500);
  ok(await until(p, () => window.__ag.app.screen === 'race', 60000) && (await p.evaluate(() => window.__ag.race.mode)) === 'versus', 'reached through the menus'); let c = await cars();
  ok(c[0].me && c[1].me && c[0].car !== c[1].car && c[0].paint !== c[1].paint, `two people, different cars (${c.map((x) => `${x.name} ${x.car}/${x.paint}`).join(', ')})`); await p.waitForTimeout(900); await pic(p, 'versus-count');
  await until(p, () => window.__ag.race.phase === 'racing', 15000); await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); c = await cars(); ok(c[0].V > 25 && c[1].V < 5, `W drives only the first car (${c.map((x) => Math.round(x.V * 3.6)).join(' / ')} km/h)`);
  await p.keyboard.down('ArrowUp'); await p.waitForTimeout(1200); await p.keyboard.down('ArrowLeft'); await p.keyboard.down('ShiftRight'); await p.keyboard.down('KeyD'); await p.waitForTimeout(150); c = await cars(); ok(c[1].V > 20 && c[1].steer < -0.3 && c[0].steer > 0.3 && c[1].drift && !c[0].drift, `both steer at the same time (${c.map((x) => x.steer.toFixed(2)).join(' / ')}), right Shift drifts only the second`);
  await p.keyboard.up('ArrowLeft'); await p.keyboard.up('ShiftRight'); await p.keyboard.up('KeyD'); await p.waitForTimeout(500); await pic(p, 'versus-race');
  await p.setViewportSize({ width: 800, height: 900 }); await p.waitForTimeout(500); await pic(p, 'versus-tall'); await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(200);
  await key('Escape', 500); ok((await screen(p)) === 'pause', 'pause'); await pic(p, 'versus-pause'); await p.evaluate(() => window.__ag.app.go('photo')); await p.waitForTimeout(500); ok(await p.evaluate(() => !document.querySelector('.split.in') && getComputedStyle(document.querySelector('.sp-cut')).visibility === 'hidden'), 'photo mode has the whole screen, no line down the middle'); await key('Escape', 500); await p.evaluate(() => window.__ag.app.go('race')); await p.waitForTimeout(400); ok(await p.evaluate(() => !!document.querySelector('.split.in')), 'back to two halves');
  await p.keyboard.up('KeyW'); await p.keyboard.up('ArrowUp'); await p.evaluate(() => { const r = window.__ag.race; r.setAuto(0, true); r.setAuto(1, true); let n = 0; while (!r.cars[0].finished && !r.cars[1].finished && n++ < 120 * 400) r.step(); }); await p.waitForTimeout(300); await pic(p, 'versus-first');
  ok((await screen(p)) === 'race', 'the race goes on for the one still driving'); await p.evaluate(() => { const r = window.__ag.race; let n = 0; while (!(r.cars[0].finished && r.cars[1].finished) && n++ < 120 * 60) r.step(); });
  ok(await until(p, () => window.__ag.app.screen === 'results', 9000), 'results when both are home'); await p.waitForTimeout(2500); await pic(p, 'versus-results'); const end = await p.evaluate(() => ({ people: window.__ag.app.results.rows.filter((r) => r.isPlayer).map((r) => `${r.name} ${r.rank}`), q: window.__ag.app.engine.quality, stars: JSON.stringify([window.__ag.app.save.bestLap, window.__ag.app.save.bestRank, window.__ag.app.save.stars]), split: !!document.querySelector('.split.in') }));
  ok(end.people.length === 2 && !end.split && end.q === q0, `both in the table (${end.people.join(', ')}), full screen and quality back (${end.q})`); ok(end.stars === stars, 'no records or stars for a shared race');
  await p.evaluate(() => window.__ag.app.restart()); await p.waitForTimeout(400); ok(await until(p, () => window.__ag.app.screen === 'race', 30000) && await p.evaluate(() => document.querySelectorAll('.split').length === 1 && !!document.querySelector('.split.in')), 'rematch'); await key('Escape', 500); ok((await screen(p)) === 'pause' && await p.evaluate(() => getComputedStyle(document.querySelector('.sp-cut')).visibility === 'visible'), 'paused with both halves'); await p.evaluate(() => window.__ag.app.quit()); await p.waitForTimeout(1500);
  ok((await screen(p)) === 'menu' && await p.evaluate(() => !document.querySelector('.split.in') && !document.querySelector('.sp-cut.on')), 'quitting from the pause menu cleans up'); clean(s.errors, 'versus'); await s.ctx.close();
});

await step('touch', async () => {
  const s = await open('&track=proving&mode=single&skip=1&seed=5', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await s.ready(); const p = s.page;
  await p.touchscreen.tap(600, 60); await p.waitForTimeout(400); const cdp = await s.ctx.newCDPSession(p), box = await p.locator('.t-drift').boundingBox(), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await until(p, () => window.__ag.race.phase === 'racing', 15000); await p.waitForTimeout(2500); ok((await me(p)).V > 35, `drives off by itself on a touch screen (${Math.round((await me(p)).V * 3.6)} km/h)`);
  await touch('touchStart', [{ x: 180, y: 250, id: 1 }]); for (const x of [195, 215, 240, 260]) await touch('touchMove', [{ x, y: 250, id: 1 }]); await p.waitForTimeout(60);
  ok((await p.evaluate(() => window.__ag.app.playerInput.steer)) > 0.6, 'dragging right steers right'); await touch('touchStart', [{ x: 260, y: 250, id: 1 }, { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 }]); ok(await until(p, () => window.__ag.race.cars[window.__ag.race.playerIndex].drift === 1, 800), 'second finger drifts'); await pic(p, 'touch');
  await touch('touchEnd', []); await p.waitForTimeout(200); ok((await p.evaluate(() => window.__ag.app.playerInput.steer)) === 0 && !(await p.evaluate(() => window.__ag.app.playerInput.drift)), 'letting go centres'); clean(s.errors, 'touch'); await s.ctx.close();
});

await step('window shapes', async () => {
  // nothing may be stretched: every camera's shape has to match the part of the picture it fills, without a resize event ever arriving
  for (const [n, width, height] of [['16x10', 1280, 800], ['21x9', 1720, 720]]) {
    for (const mode of ['single', 'versus']) {
      const s = await open(`&seed=5&track=shinkai&screen=race&skip=8&mode=${mode}`, { viewport: { width, height } }); await s.ready(); const p = s.page; ok(await until(p, () => window.__ag.app.screen === 'race' && !!window.__ag.race, 60000), `${n} ${mode}: race`);
      const look = () => p.evaluate(() => { const a = window.__ag.app, cv = document.querySelector('canvas'), b = cv.getBoundingClientRect(), of = (c) => c.projectionMatrix.elements[5] / c.projectionMatrix.elements[0], two = a.duo?.active; return { want: two ? (a.duo.rects[0].w / a.duo.rects[0].h) * ((b.width / b.height) / (cv.width / cv.height)) : b.width / b.height, full: Math.abs(b.width - innerWidth) < 2 && Math.abs(b.height - innerHeight) < 2, got: [of(a.stage.rig.state.camera), ...(two ? [of(a.duo.rig.state.camera)] : [])] }; });
      const fits = (v, what, count) => ok(v.full && v.got.length === count && v.got.every((g) => Math.abs(g / v.want - 1) < 0.01), `${n} ${mode}, ${what}: picture ${v.want.toFixed(2)}, camera ${v.got.map((g) => g.toFixed(2)).join(' and ')}`);
      await p.waitForTimeout(600); fits(await look(), 'racing', mode === 'versus' ? 2 : 1); await pic(p, `shape-${n}-${mode}`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.evaluate(() => window.__ag.app.go('photo')); await p.waitForTimeout(700); fits(await look(), 'photo mode', 1); await pic(p, `shape-${n}-${mode}-photo`);
      if (mode === 'single') { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.evaluate(() => window.__ag.app.photo.capture())]), f = join(out, `shape-${n}-capture.png`); await dl.saveAs(f); const h = readFileSync(f), w = h.readUInt32BE(16), v = h.readUInt32BE(20); ok(Math.abs(w / v / (width / height) - 1) < 0.01, `${n}: saved picture ${w}x${v}`); }
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.evaluate(() => window.__ag.app.go('race')); await p.waitForTimeout(400); fits(await look(), 'back in the race', mode === 'versus' ? 2 : 1); clean(s.errors, `${n} ${mode}`); await s.ctx.close();
    }
  }
});

await step('leaving by accident', async () => {
  // Ctrl sits under Shift: Ctrl W closes a tab, Alt Left goes back. Outside automation the browser has to ask while a race would be lost, and only then
  const s = await open('&player'); await s.ready(); const p = s.page, asked = []; let stay = true; p.on('dialog', (d) => { asked.push(d.type()); (stay ? d.dismiss() : d.accept()).catch(() => {}); });
  const leave = async () => { const n = asked.length; await p.evaluate(() => { setTimeout(() => location.reload(), 0); }); await p.waitForTimeout(700); return asked.length > n; };
  await p.keyboard.press('Enter'); await p.waitForTimeout(600); await p.evaluate(() => { const a = window.__ag.app; a.setup = { ...a.setup, mode: 'single', trackId: 'meridian' }; window.__mark = 1; void a.launch(a.setup, true); });
  ok(await until(p, () => window.__ag.app.screen === 'race' && window.__ag.race?.mode === 'single' && window.__ag.race.phase === 'racing', 60000), 'racing without automation parameters'); await p.evaluate(() => { window.__left = []; addEventListener('keydown', (e) => { window.__left.push([e.code, e.defaultPrevented]); }); });
  await p.keyboard.down('ControlLeft'); await p.keyboard.down('KeyW'); await p.waitForTimeout(1100); await p.keyboard.down('KeyD'); await p.waitForTimeout(150); const c = await p.evaluate(() => ({ V: window.__ag.race.cars[0].V, steer: window.__ag.app.playerInput.steer })); ok(c.V > 20 && c.steer > 0.3, `the car still obeys with Ctrl held down (${Math.round(c.V * 3.6)} km/h, steering ${c.steer.toFixed(2)})`);
  await p.keyboard.up('KeyD'); await p.keyboard.up('KeyW'); await p.keyboard.up('ControlLeft'); await p.evaluate(() => { for (const [code, m] of [['KeyS', 'ctrlKey'], ['KeyD', 'ctrlKey'], ['KeyE', 'ctrlKey'], ['ArrowLeft', 'altKey'], ['ArrowRight', 'altKey'], ['Backspace', ''], ['KeyR', 'ctrlKey']]) { const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...(m && { [m]: true }) }); document.body.dispatchEvent(e); document.body.dispatchEvent(new KeyboardEvent('keyup', { code })); } });
  const keys = await p.evaluate(() => window.__left.slice(-7)); ok(keys.slice(0, 6).every((k) => k[1]) && !keys[6][1], `browser shortcuts on driving keys are held back, reloading is not (${keys.map((k) => `${k[0]} ${k[1] ? 'held back' : 'passes'}`).join(', ')})`);
  ok((await leave()) && (await p.evaluate(() => window.__mark)) === 1 && !!(await p.evaluate(() => window.__ag.race)), `asks before a race is lost, and staying keeps it (${asked.join()})`);
  await p.evaluate(() => window.__ag.app.quit()); await p.waitForTimeout(1200); stay = false; const asks = await leave(); await s.ready(); ok(!asks && (await p.evaluate(() => window.__mark)) === undefined, 'no question in the menu'); clean(s.errors, 'leaving'); await s.ctx.close();
});

await step('blur, settings, photo', async () => {
  const s = await open('&player'); await s.ready(); const p = s.page; await p.waitForTimeout(500); for (const k of ['Enter', 'Enter']) { await p.keyboard.press(k); await p.waitForTimeout(500); } // Quick race (automation links never pause on blur)
  await until(p, () => window.__ag.app.screen === 'race', 60000); await p.waitForTimeout(500); await p.keyboard.press('Space'); await until(p, () => window.__ag.race.phase === 'racing', 15000); await p.keyboard.down('KeyW'); await p.waitForTimeout(2500);
  await p.evaluate(() => dispatchEvent(new Event('blur'))); await p.waitForTimeout(400); ok((await screen(p)) === 'pause', 'losing focus pauses'); await p.keyboard.up('KeyW');
  for (const q of ['low', 'medium', 'ultra', 'high']) { await p.evaluate((v) => window.__ag.app.setSetting('quality', v), q); await p.waitForTimeout(700); } ok(true, 'all four quality levels switched in a running race');
  await p.evaluate(() => { window.__ag.app.setSetting('music', 0.25); window.__ag.app.setSetting('fov', 88); }); await p.waitForTimeout(900);
  await p.evaluate(() => window.__ag.app.go('photo')); await p.waitForTimeout(700); await pic(p, 'photo-plain'); await p.evaluate(() => window.__ag.app.photo.set({ filter: 'noir', aperture: 0.8 })); await p.waitForTimeout(400); await pic(p, 'photo-noir');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.evaluate(() => window.__ag.app.photo.capture())]); ok(/^afterglow-[a-z]+-\d{8}-\d{6}\.png$/.test(dl.suggestedFilename()), `picture saved as ${dl.suggestedFilename()}`); if (shots) await dl.saveAs(join(out, 'capture.png'));
  clean(s.errors, 'photo'); await p.goto(url('&player')); await s.ready(); const set = await p.evaluate(() => window.__ag.app.save.settings); ok(set.music === 0.25 && set.fov === 88 && set.quality === 'high', 'settings survive a reload'); await s.ctx.close();
});

await step('time trial ghost', async () => {
  const s = await open('&track=proving&mode=trial&skip=1&seed=5&cam=far'); await s.ready(); const p = s.page; await until(p, () => window.__ag.app.screen === 'race', 60000);
  // let the autopilot drive the player car for the whole trial, fast
  const drive = () => p.evaluate(async () => { const a = window.__ag, r = a.race, c = r.cars[r.playerIndex], T = r.track, inp = a.app.playerInput, poll = a.app.input.poll; a.app.input.poll = () => {}; let n = 0; while (!c.finished && n++ < 120 * 260) { const V = Math.max(15, c.V), phi = c.yaw - c.beta, L = T.line(c.s + V * 0.35, 300).x, w = Math.atan((L - (c.x + V * 0.12 * Math.sin(phi))) / (V * 0.6)), om = T.lineCurvature(c.s + V * 0.18) * V + (w - phi) * 4; inp.steer = Math.max(-1, Math.min(1, om / 0.9)); let lim = 999; for (const k of [0.1, 0.4, 0.7, 1]) lim = Math.min(lim, T.line(c.s + V * k, 300).speed + k * 22); inp.brake = V > lim * 1.04 ? 1 : 0; inp.throttle = inp.brake ? 0 : 1; r.step(); } a.app.input.poll = poll; return { t: c.finishTime, laps: c.lapTimes.length, falls: c.stat.fall }; });
  const run = await drive(); ok(run.t > 120 && run.t < 260 && run.laps === 3, `whole trial of three laps driven: ${run.t.toFixed(1)} s, ${run.falls} falls`);
  ok(await until(p, () => window.__ag.app.screen === 'results', 20000), 'results'); await p.waitForTimeout(1200); await pic(p, 'trial-results'); const kb = await p.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('afterglow.ghost')) return localStorage.getItem(k).length / 1024; } return 0; }); ok(kb > 3 && kb < 40, `ghost stored in ${kb.toFixed(1)} KB`);
  await p.goto(url('&track=proving&mode=trial&skip=1&seed=5&cam=far')); await s.ready(); await until(p, () => window.__ag.app.screen === 'race', 60000); await until(p, () => window.__ag.race.phase === 'racing', 15000); await p.keyboard.down('KeyW'); await p.waitForTimeout(700); await p.keyboard.up('KeyW'); // roll slowly: the ghost comes past
  ok(await until(p, () => { const r = window.__ag.race, c = r.cars[r.playerIndex], g = r.ghost, d = g.visible ? r.track.project(g.pos).s - c.s : -1; return d > 12 && d < 60; }, 9000), 'ghost overtakes a slow car'); await pic(p, 'trial-ghost');
  const g = await p.evaluate(() => { const r = window.__ag.race; return { cars: r.cars.length, ghost: !!(r.ghost ?? window.__ag.app.stage.ghost ?? window.__ag.app.stage.ghostCar) }; }); ok(g.ghost, `ghost on the road (${JSON.stringify(g)})`); clean(s.errors, 'trial'); await s.ctx.close();
});

if (process.argv.includes('--url')) console.log('two-round grand prix: skipped, it swaps in test circuits from the source, which a finished build does not have'); else await step('two-round grand prix', async () => {
  // two temporary circuits registered in the page only: one with an environment module, one whose module crashes while building
  const s = await open('&seed=5'); await s.ready(); const p = s.page;
  await p.evaluate(async () => {
    const reg = await import('/src/tracks/index.ts'), fb = await import('/src/app/fallback.ts'), base = reg.trackDefs.find((t) => t.id === 'proving'); window.__env = { built: 0, updates: 0, disposed: 0 };
    const alpha = { ...base, id: 'alpha', name: 'ALPHA' }, beta = { ...base, id: 'beta', name: 'BETA' }; reg.trackDefs.push(alpha, beta);
    reg.trackModules.alpha = async () => ({ def: alpha, build: async (ctx) => { const e = await fb.fallbackEnvironment(ctx), u = e.update.bind(e), d = e.dispose.bind(e); window.__env.built++; e.update = (...a) => { window.__env.updates++; u(...a); }; e.dispose = () => { window.__env.disposed++; d(); }; return e; } });
    reg.trackModules.beta = async () => ({ def: beta, build: async () => { throw new Error('test: broken environment'); } });
    const a = window.__ag.app; a.tracks = [alpha, beta]; a.setup = { ...a.setup, mode: 'gp', trackId: 'alpha' }; void a.startRace(a.setup);
  });
  for (const round of [1, 2]) {
    ok(await until(p, () => window.__ag.app.screen === 'race', 60000), `round ${round} on ${await p.evaluate(() => window.__ag.app.stage.def.name)}`); await p.waitForTimeout(900); await pic(p, `gp-round${round}`);
    await p.evaluate(() => { const r = window.__ag.race; while (r.phase === 'intro' || r.phase === 'countdown') r.step(); for (let i = 0; i < 2400; i++) r.step(); const c = r.cars[r.playerIndex], L = r.track.length, d = L * r.laps - 160 - c.progress; for (let k = c.lapTimes.length; k < r.laps - 1; k++) c.lapTimes.push(60); c.maxLap = c.lap = r.laps; c.progress += d; c.s = r.track.wrap(c.s + d); r.place(r.playerIndex, c.s, 80); });
    await p.keyboard.down('KeyW'); const done = await until(p, () => window.__ag.app.screen === 'results', 25000); await p.keyboard.up('KeyW'); const g = await p.evaluate(() => { const q = window.__ag.app.results; return { gp: q?.gp, me: q?.rows.find((r) => r.isPlayer) }; });
    ok(done && g.gp?.round === round && g.gp.rounds === 2, `results after round ${round}: place ${g.me?.rank}, ${g.me?.total} points`); await p.waitForTimeout(2600); await pic(p, `gp-results${round}`); await p.keyboard.press('Enter'); await p.waitForTimeout(1200); await pic(p, `gp-standings${round}`); await p.keyboard.press('Enter');
  }
  ok(await until(p, () => window.__ag.app.screen === 'podium', 10000), 'podium after the last round'); await p.waitForTimeout(1500); await pic(p, 'gp-podium');
  const e = await p.evaluate(() => window.__env); ok(e.built === 1 && e.updates > 10 && e.disposed === 1, `environment built once, updated, disposed once (${JSON.stringify(e)})`);
  const rest = s.errors.filter((t) => !/broken environment/.test(t)); clean(rest, 'grand prix');
});

await step('championship names', async () => {
  // the real circuits, all four rounds and every lap driven by the sim (the player's car on autopilot, fast forward): who starts the first race must be who stands on the podium
  const s = await open('&seed=11&q=low'); await s.ready(); const p = s.page; await p.waitForTimeout(500);
  await p.evaluate(() => { const a = window.__ag.app; void a.startRace({ ...a.setup, mode: 'gp', difficulty: 'pro' }); }); let first = ''; const order = [], points = {};
  for (let round = 1; round <= 4; round++) {
    await until(p, () => window.__ag.app.screen === 'race', 90000);
    const g = await p.evaluate(() => { const r = window.__ag.race; return { track: r.track.def.id, laps: r.laps, names: r.cars.map((c) => c.info.name), who: r.cars.map((c) => `${c.info.name}/${c.info.code}/${c.spec.id}/${c.info.livery.id}`).join(' ') }; });
    order.push(g.track); first ||= g.who; ok(new Set(g.names).size === 8 && g.who === first, `round ${round} on ${g.track}: ${round === 1 ? g.names.join(', ') : 'the same eight, same cars and paints'}`); await pic(p, `cup-grid${round}`);
    const laps = await p.evaluate(async () => { const r = window.__ag.race, i = r.playerIndex; r.setAuto(i, true); let n = 0; while (!r.cars.every((c) => c.finished) && n++ < 400) { for (let k = 0; k < 120; k++) r.step(); await new Promise((f) => setTimeout(f)); } return r.cars[i].lapTimes.length; });
    ok(await until(p, () => window.__ag.app.screen === 'results', 30000), `round ${round}: ${laps} laps driven, results`); const q = await p.evaluate(() => { const v = window.__ag.app.results; return { gp: v.gp, rows: v.rows.map((w) => ({ name: w.name, points: w.points, total: w.total })) }; });
    for (const w of q.rows) points[w.name] = (points[w.name] ?? 0) + w.points; ok(new Set(q.rows.map((w) => w.name)).size === 8 && q.rows.every((w) => g.names.includes(w.name) && w.total === points[w.name]), `round ${round} table: same eight names, totals add up (${q.rows.slice(0, 3).map((w) => `${w.name} ${w.total}`).join(', ')})`);
    await p.waitForTimeout(2600); await p.keyboard.press('Enter'); await p.waitForTimeout(1400); await pic(p, `cup-standings${round}`);
    const text = await p.evaluate(() => document.body.innerText.toLowerCase()); ok(g.names.filter((n) => text.includes(n.toLowerCase())).length === 8, `round ${round} standings show all eight`); await p.keyboard.press('Enter');
  }
  ok(await until(p, () => window.__ag.app.screen === 'podium', 15000), 'podium'); await p.waitForTimeout(5000); await pic(p, 'cup-podium');
  const best = Object.entries(points).sort((a, b) => b[1] - a[1]).slice(0, 3), text = await p.evaluate(() => document.body.innerText.toLowerCase()); ok(best.every(([n]) => text.includes(n.toLowerCase())), `on the podium: ${best.map(([n, v]) => `${n} ${v}`).join(', ')}`); ok(new Set(order).size === 4, `four different circuits (${order.join(', ')})`); clean(s.errors, 'championship'); await s.ctx.close();
});

await step('old save', async () => {
  const s = await open('&seed=5', {}, () => { if (sessionStorage.getItem('put')) return; sessionStorage.setItem('put', '1'); localStorage.setItem('afterglow.save', JSON.stringify({ version: 2, stars: 9, bestLap: { 'meridian:pro': 60 }, bestTotal: { 'meridian:pro': 180 }, bestRank: { 'meridian:pro': 2 }, medals: { 'meridian:pro': 3 }, settings: { fov: 80 } })); localStorage.setItem('afterglow.ghost.meridian:pro', '{}'); });
  await s.ready(); const v = await s.page.evaluate(() => ({ ...window.__ag.app.save, ghost: localStorage.getItem('afterglow.ghost.meridian:pro') })); ok(!Object.keys(v.bestTotal).length && !Object.keys(v.bestLap).length && v.ghost === null, 'times and ghosts from older circuits and rules are dropped'); ok(v.stars === 9 && v.medals['meridian:pro'] === 3 && v.bestRank['meridian:pro'] === 2 && v.settings.fov === 80, 'stars, medals, places and settings stay'); clean(s.errors, 'old save'); await s.ctx.close();
});

await step('broken save and no WebGL', async () => {
  let s = await open('&seed=5', {}, () => { localStorage.setItem('afterglow.save', '{"version":99,"settings":{"fov":"x"},"best":'); }); await s.ready(); ok((await screen(s.page)) === 'title', 'starts with an unreadable save'); clean(s.errors, 'broken save'); await s.ctx.close();
  s = await open('&seed=5', {}, () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; }); await s.page.waitForSelector('.ag-fatal', { timeout: 20000 }); ok(/WebGL 2/.test(await s.page.locator('.ag-fatal').last().innerText()), 'explains missing WebGL 2'); await pic(s.page, 'no-webgl'); await s.ctx.close();
});
clearTimeout(kill); await Promise.race([Promise.allSettled([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 4000))]);
console.log(failed ? `${failed} FAILED` : 'ALL OK'); process.exit(failed ? 1 : 0);
