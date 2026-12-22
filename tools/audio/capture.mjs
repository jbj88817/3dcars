// Drives the preview page in headless Chrome and saves what comes out of the master bus.
// node tools/audio/capture.mjs <scenario> [...]   scenarios: race:<cue>, cue:<id>[:intensity[:sec]], car:<id>, fx, pause, lift:<cue>, versus
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = 'shots/audio/cap'; mkdirSync(OUT, { recursive: true });
const url = process.env.AG_URL ?? 'http://127.0.0.1:5331/src/audio/preview.html';
const browser = await chromium.launch({ channel: process.env.AG_CHANNEL ?? 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output', '--use-angle=metal', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const page = await browser.newPage(); const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e)));
await page.routeWebSocket(/./, () => {}); // no hot reload in the middle of a take
await page.goto(url); await page.waitForFunction(() => window.__desk);
const info = await page.evaluate(async () => { const t = performance.now(); await window.__desk.audio.unlock(); return { unlock: Math.round(performance.now() - t), offset: window.__desk.audio.debug.shots.offset, sr: window.__desk.audio.debug.ctx.sampleRate }; });
console.log('unlock', info.unlock, 'ms, codec offset', (info.offset * 1000).toFixed(3), 'ms, rate', info.sr);
const save = async (name) => { const b = await page.evaluate(() => window.__desk.recStop()); writeFileSync(`${OUT}/${name}.f32`, Buffer.from(b, 'base64')); };
for (const sc of process.argv.slice(2)) {
  const [k, a, b, c] = sc.split(':');
  await page.evaluate(() => window.__desk.recStart());
  if (k === 'race') {
    await page.evaluate((m) => { window.__desk.start(m); }, a); await page.waitForTimeout(74000);
  } else if (k === 'cue') {
    await page.evaluate(([m, i]) => { const d = window.__desk; d.audio.setIntensity(+i); d.audio.music(m); }, [a, b ?? 1]); await page.waitForTimeout((+(c ?? 20)) * 1000);
  } else if (k === 'car') {
    await page.evaluate((id) => { const d = window.__desk; d.start('meridian', [[0.02, (m) => { m.p.input.throttle = 1; }], [10, (m) => { m.p.input.throttle = 0; m.p.input.brake = 0.6; }], [12.5, (m) => { m.p.input.throttle = 1; m.p.input.brake = 0; }]], -1, id); d.audio.setVolumes(1, 0, 1); }, a); await page.waitForTimeout(18000);
  } else if (k === 'fx') {
    const n = await page.evaluate(() => { const d = window.__desk; const ns = Object.keys(d.SPRITE).filter((x) => !d.SPRITE[x].loop); ns.forEach((x, i) => setTimeout(() => d.audio.debug.shots.play(x), i * 700)); return ns.length; }); await page.waitForTimeout(n * 700 + 2500);
  } else if (k === 'pause') {
    await page.evaluate(() => window.__desk.start('meridian', undefined, 2)); await page.waitForTimeout(5000); await page.evaluate(() => window.__desk.audio.setPaused(true)); await page.waitForTimeout(3000); await page.evaluate(() => window.__desk.audio.setPaused(false)); await page.waitForTimeout(3000);
  } else if (k === 'versus') {
    await page.evaluate(() => { const d = window.__desk; d.start('meridian', d.DUO, -3.2, 'aurelle', true); }); await page.waitForTimeout(50000);
  } else if (k === 'lift') {
    await page.evaluate((m) => { const d = window.__desk; d.audio.setIntensity(0.8); d.audio.music(m); }, a); await page.waitForTimeout(6000); await page.evaluate(() => window.__desk.audio.debug.music.finalLap(1)); await page.waitForTimeout(6000);
  }
  await save(sc.replaceAll(':', '_'));
  const st = await page.evaluate(() => { const d = window.__desk, x = d.audio.debug; const r = { cpu: x.cpuMs, song: x.music.time(), cue: x.music.cue }; d.stop(); d.audio.setVolumes(0.8, 0.7, 0.9); return r; });
  console.log(sc, 'main thread', st.cpu.toFixed(3), 'ms/frame, song', st.song.toFixed(2), st.cue); await page.waitForTimeout(700);
}
console.log(errs.length ? 'CONSOLE:\n' + [...new Set(errs)].join('\n') : 'console clean');
await browser.close();
