// The real game, from a build or a dev server: AI drives a two-lap race while the master bus is recorded.
// AG_APP=http://127.0.0.1:5332/sub/game/ node tools/audio/capture_app.mjs <track id>[:<cue id>] [...]   (a cue id replaces the track's own music)
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = 'shots/audio/cap', base = process.env.AG_APP ?? 'http://127.0.0.1:5332/'; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.AG_CHANNEL ?? 'chrome', headless: true, args: ['--disable-audio-output', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
for (const arg of process.argv.slice(2)) {
  const [track, cue] = arg.split(':');
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errs = [];
  await page.routeWebSocket(/./, () => {});
  if (cue) await page.route(/\.js$/, async (r) => { const a = await r.fetch(), t = await a.text(); await r.fulfill({ response: a, body: t.replace(new RegExp('music:\\s*([`"\'])' + track + '\\1'), `music:"${cue}"`) }); });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e))); page.on('requestfailed', (r) => errs.push('request failed ' + r.url()));
  await page.goto(`${base}?track=${track}&demo=1&seed=5&laps=2`); await page.waitForFunction(() => window.__ag?.ready, null, { timeout: 90000 });
  await page.keyboard.press('ShiftLeft'); await page.waitForFunction(() => window.__ag.app.audio.debug.ctx?.state === 'running' && window.__ag.app.audio.debug.mixer);
  await page.evaluate(() => { const d = window.__ag.app.audio.debug, n = d.ctx.createScriptProcessor(4096, 2, 2); window.__l = []; window.__log = []; d.mixer.out.connect(n); n.connect(d.ctx.destination);
    n.onaudioprocess = (e) => { const a = new Float32Array(8192), l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.getChannelData(1); for (let i = 0; i < 4096; i++) { a[2 * i] = l[i]; a[2 * i + 1] = r[i]; } window.__l.push(a); };
    const b = window.__ag.app.bus; for (const k of ['countdown', 'go', 'lap', 'finalLap', 'finish']) b.on(k, (e) => { const r = window.__ag.race; if (e.car === undefined || e.car === r.playerIndex) window.__log.push([k, +(window.__l.length * 4096 / 48000).toFixed(1), +d.music.time().toFixed(2)]); }); });
  const st = () => page.evaluate(() => { const a = window.__ag, r = a.race, c = r?.cars[r.playerIndex], d = a.app.audio.debug; return { screen: a.app.screen, phase: r?.phase, time: r?.time, lap: c?.lap, left: c && r ? r.laps * r.track.length - c.progress : 0, len: r?.track.length, v: c?.speed, cue: d.music.cue, song: +d.music.time().toFixed(2), level: +d.music.level.toFixed(2), lifted: d.music.lifted, cpu: +d.cpuMs.toFixed(3), beds: ['rain', 'sea', 'space', 'wind'].filter((k) => a.app.audio[k]?.src).join() }; });
  const until = async (f, ms, what) => { const t = Date.now(); for (;;) { const s = await st(); if (f(s)) return s; if (Date.now() - t > ms) { console.log('TIMEOUT', what, JSON.stringify(s)); return s; } await page.waitForTimeout(100); } };
  await until((s) => s.phase === 'racing', 60000, 'GO'); await page.waitForTimeout(+(process.env.AG_SEC ?? 18) * 1000); console.log(track, 'racing', JSON.stringify(await st()));
  let s = await st(); for (let i = 0; i < 60 && s.lap === 1 && s.left - s.len > 500; i++) { await page.evaluate(() => window.__ag.advance(2)); s = await st(); }
  s = await until((q) => q.lifted, 30000, 'lift'); await page.waitForTimeout(12000); console.log(track, 'final lap', JSON.stringify(await st()));
  s = await st(); for (let i = 0; i < 90 && s.left > 450; i++) { await page.evaluate(() => window.__ag.advance(1.5)); s = await st(); }
  await until((q) => q.phase === 'finished' || q.screen !== 'race', 30000, 'finish'); await until((q) => q.screen === 'results', 25000, 'results'); await page.waitForTimeout(8000); console.log(track, 'after', JSON.stringify(await st()));
  const b = await page.evaluate(() => { const l = window.__l, u = new Uint8Array(l.length * 32768); l.forEach((a, i) => u.set(new Uint8Array(a.buffer), i * 32768)); let o = ''; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(o); });
  writeFileSync(`${OUT}/app_${cue ?? track}.f32`, Buffer.from(b, 'base64')); console.log(track, 'events [name, capture s, song s]', JSON.stringify(await page.evaluate(() => window.__log))); console.log(errs.length ? 'CONSOLE ' + [...new Set(errs)].join('\n') : 'console clean'); await page.close();
}
await browser.close();
