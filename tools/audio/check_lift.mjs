// The final-lap buffers as the browser builds them: memory, build time, slowest frame, and the wrap written out for check_lift.py.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('shots/audio/cap', { recursive: true });
const b = await chromium.launch({ channel: process.env.AG_CHANNEL ?? 'chrome', headless: true, args: ['--disable-audio-output', '--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage(); await p.routeWebSocket(/./, () => {});
p.on('console', (m) => { if (m.type() !== 'debug') console.log('  console:', m.text()); }); p.on('pageerror', (e) => console.log('  error:', String(e)));
await p.goto(process.env.AG_URL ?? 'http://127.0.0.1:5331/src/audio/preview.html'); await p.waitForFunction(() => window.__desk); await p.evaluate(() => window.__desk.audio.unlock());
for (const id of ['meridian', 'shinkai', 'perihelion', 'boreal']) {
  const r = await p.evaluate((i) => window.__desk.lift(i), id); writeFileSync(`shots/audio/cap/lift_${id}.wrap.f32`, Buffer.from(r.pcm, 'base64'));
  console.log(id.padEnd(11), `held MB: racing ${r.mb.race.toFixed(0)}, final lap ready ${r.mb.ready.toFixed(0)}, after the change ${r.mb.lifted.toFixed(0)} | built in ${r.ms} ms, slowest frame ${r.slowestFrame} ms, loop ${r.length.toFixed(2)} s`);
}
await b.close();
