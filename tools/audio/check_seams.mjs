// Decodes the shipped files in Chrome, loops every cue across its seam and saves 4 s with the seam in the middle.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('shots/audio/cap', { recursive: true });
const b = await chromium.launch({ channel: process.env.AG_CHANNEL ?? 'chrome', headless: true, args: ['--disable-audio-output'] }), p = await b.newPage();
await p.goto(process.env.AG_URL ?? 'http://127.0.0.1:5331/src/audio/preview.html'); await p.waitForFunction(() => window.__desk);
for (const id of await p.evaluate(() => Object.keys(window.__desk.CUES))) {
  const r = await p.evaluate((i) => window.__desk.seam(i), id); writeFileSync(`shots/audio/cap/seam_${id}.f32`, Buffer.from(r.pcm, 'base64'));
  console.log(id, `fetch ${r.fetchMs} ms, decode ${r.decodeMs} ms, ${r.mb} MB decoded, sync ${(r.sync * 1000).toFixed(2)} ms, audio after loop end ${r.tail.toFixed(3)} s`);
}
await b.close();
