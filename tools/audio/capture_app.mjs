// The real game, from a build or a dev server: the AI drives a race while the buses are recorded separately and every sound start is logged.
// AG_APP=http://127.0.0.1:5332/ node tools/audio/capture_app.mjs <track id>[:<cue id>] [...]   (a cue id replaces the track's own music)
// AG_SEC=18 live seconds after GO, AG_SKIP=0 no fast-forward (whole race in real time), AG_Q=mode=versus extra url parameters, AG_TAG file suffix
// Writes shots/audio/cap/app_<cue>.f32 (master, stereo) and .bus.f32 (mono: music, engines, foley, shots, recorder clock) plus .json (log).
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const OUT = 'shots/audio/cap', base = process.env.AG_APP ?? 'http://127.0.0.1:5332/', skip = process.env.AG_SKIP !== '0'; mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.AG_CHANNEL ?? 'chrome', headless: true, args: ['--disable-audio-output', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
/** Recorder on the audio thread: a busy main thread cannot punch holes into it. */
const REC = `registerProcessor('rec', class extends AudioWorkletProcessor { constructor() { super(); this.b = null; this.n = 0; this.on = true; this.port.onmessage = () => { this.on = false; if (this.b) this.port.postMessage([this.t, this.b.slice(0, this.n * 6)]); this.port.postMessage(null); }; }
  process(ins) { if (!this.on) return false; if (!this.b) { this.b = new Float32Array(16384 * 6); this.n = 0; this.t = currentFrame; } const x = ins[0], b = this.b; for (let i = 0; i < 128; i++) for (let c = 0; c < 6; c++) b[(this.n + i) * 6 + c] = x[c] ? x[c][i] : 0; this.n += 128; if (this.n === 16384) { this.port.postMessage([this.t, b], [b.buffer]); this.b = null; } return true; } });`;
for (const arg of process.argv.slice(2)) {
  const [track, cue] = arg.split(':'), name = `app_${cue ?? track}${process.env.AG_TAG ?? ''}`;
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errs = [];
  await page.routeWebSocket(/./, () => {});
  if (cue) await page.route(/\.js$/, async (r) => { const a = await r.fetch(), t = await a.text(); await r.fulfill({ response: a, body: t.replace(new RegExp('music:\\s*([`"\'])' + track + '\\1'), `music:"${cue}"`) }); });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e))); page.on('requestfailed', (r) => errs.push('request failed ' + r.url()));
  await page.goto(`${base}?track=${track}&demo=1&seed=5&laps=2${process.env.AG_Q ? '&' + process.env.AG_Q : ''}`); await page.waitForFunction(() => window.__ag?.ready, null, { timeout: 120000 });
  await page.keyboard.press('ShiftLeft'); await page.waitForFunction(() => window.__ag.app.audio.debug.ctx?.state === 'running' && window.__ag.app.audio.debug.mixer && window.__ag.app.audio.up);
  await page.evaluate(async (src) => {
    const A = window.__ag.app.audio, d = A.debug, c = d.ctx, m = d.mixer; await c.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const n = window.__rec = new AudioWorkletNode(c, 'rec', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 6, channelCountMode: 'explicit', channelInterpretation: 'discrete' }), mg = window.__mg = c.createChannelMerger(6), sp = c.createChannelSplitter(2);
    m.out.connect(sp); sp.connect(mg, 0, 0); sp.connect(mg, 1, 1);
    m.ambience.connect(window.__amb = c.createGain()); [m.musicVol, m.enginesOut ?? m.engines, m.foley, m.shots].forEach((b, i) => { const g = c.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; b.connect(g); g.connect(mg, 0, 2 + i); if (i === 2) window.__amb.connect(g); }); mg.connect(n);
    window.__l = []; n.port.onmessage = (e) => { if (e.data) window.__l.push(e.data); else window.__done = true; };
    const L = window.__log = { events: [], shots: [], frames: [], advance: [] }, now = () => +c.currentTime.toFixed(4), play = d.shots.play.bind(d.shots);
    d.shots.play = (nm, o = {}) => { L.shots.push([now(), nm, +(o.gain ?? 1).toFixed(2), +(o.pan ?? 0).toFixed(2)]); return play(nm, o); };
    const adv = window.__ag.advance; window.__adv = (s) => { const t = now(); adv(s); L.advance.push([t, now()]); };
    for (const k of ['countdown', 'go', 'lap', 'finalLap', 'finish', 'boost', 'explode', 'hit', 'itemUse', 'nearMiss', 'wall', 'bump', 'respawn', 'land', 'driftTier']) window.__ag.app.bus.on(k, (e) => { const r = window.__ag.race; if (L.events.length < 6000) L.events.push([now(), k, e.car ?? e.a ?? -1, e.kind ?? e.item ?? e.tier ?? e.n ?? +(e.force ?? 0).toFixed(1), e.car === undefined ? -1 : +(e.car === r?.playerIndex)]); });
    const f = () => { const r = window.__ag.race, p = r?.cars[r.playerIndex], k = d.music.take; if (p) L.frames.push([now(), +d.music.time().toFixed(3), +(m.duckNow ?? 1).toFixed(3), ...(k ? k.knobs.map((_, i) => +d.music.stemGain(i, k.knobs.length).toFixed(2)) : [0]).concat([0, 0, 0]).slice(0, 3), +(p.speed / p.topSpeed).toFixed(2), +p.boostVis.toFixed(2), d.music.lifted ? 1 : 0]); requestAnimationFrame(f); }; f();
  }, REC);
  const st = () => page.evaluate(() => { const a = window.__ag, r = a.race, c = r?.cars[r.playerIndex], d = a.app.audio.debug; return { screen: a.app.screen, phase: r?.phase, time: +(r?.time ?? 0).toFixed(1), lap: c?.lap, left: c && r ? Math.round(r.laps * r.track.length - c.progress) : 0, len: r?.track.length, cue: d.music.cue, song: +d.music.time().toFixed(2), level: +d.music.level.toFixed(2), lifted: d.music.lifted, cpu: +d.cpuMs.toFixed(3), beds: ['rain', 'sea', 'space', 'wind'].filter((k) => a.app.audio[k]?.src).join() }; });
  const until = async (f, ms, what) => { const t = Date.now(); for (;;) { const s = await st(); if (f(s)) return s; if (Date.now() - t > ms) { console.log('TIMEOUT', what, JSON.stringify(s)); return s; } await page.waitForTimeout(100); } };
  await until((s) => s.phase === 'racing', 60000, 'GO'); await page.waitForTimeout(+(process.env.AG_SEC ?? 18) * 1000); console.log(track, 'racing', JSON.stringify(await st()));
  let s = await st();
  if (skip) for (let i = 0; i < 60 && s.lap === 1 && s.left - s.len > 500; i++) { await page.evaluate(() => window.__adv(2)); s = await st(); }
  s = await until((q) => q.lifted, 240000, 'lift'); await page.waitForTimeout(12000); console.log(track, 'final lap', JSON.stringify(await st()));
  s = await st(); if (skip) for (let i = 0; i < 90 && s.left > 450; i++) { await page.evaluate(() => window.__adv(1.5)); s = await st(); }
  await until((q) => q.phase === 'finished' || q.screen !== 'race', 240000, 'finish'); await until((q) => q.screen === 'results', 60000, 'results'); await page.waitForTimeout(6000); console.log(track, 'after', JSON.stringify(await st()));
  await page.evaluate(() => window.__rec.port.postMessage(0)); await page.waitForFunction(() => window.__done);
  const n = await page.evaluate(() => window.__l.length), t0 = await page.evaluate(() => window.__l[0][0]), parts = [], lost = []; let want = t0;
  for (let i = 0; i < n; i++) { const [t, b] = await page.evaluate((k) => { const [t, a] = window.__l[k], u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let o = ''; for (let j = 0; j < u.length; j += 32768) o += String.fromCharCode(...u.subarray(j, j + 32768)); window.__l[k] = 0; return [t, btoa(o)]; }, i); const q = Buffer.from(b, 'base64'); if (t !== want) lost.push([want, t]); want = t + q.length / 24; parts.push(q); }
  const all = Buffer.concat(parts), x = new Float32Array(all.buffer, all.byteOffset, all.length >> 2), N = x.length / 6, a = new Float32Array(N * 2), bus = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { a[2 * i] = x[6 * i]; a[2 * i + 1] = x[6 * i + 1]; for (let k = 0; k < 4; k++) bus[4 * i + k] = x[6 * i + 2 + k]; }
  writeFileSync(`${OUT}/${name}.f32`, Buffer.from(a.buffer)); writeFileSync(`${OUT}/${name}.bus.f32`, Buffer.from(bus.buffer));
  const log = await page.evaluate(() => window.__log); writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ track, cue: s.cue, t0: t0 / 48000, lost, ...log }));
  console.log(track, 'recorder gaps', lost.length, 'main', JSON.stringify(log.events.filter((e) => ['go', 'finalLap', 'finish'].includes(e[1]) && e[4] !== 0).map((e) => [e[1], +(e[0] - t0 / 48000).toFixed(2)]))); console.log(errs.length ? 'CONSOLE ' + [...new Set(errs)].slice(0, 6).join('\n') : 'console clean'); await page.close();
}
await browser.close();
