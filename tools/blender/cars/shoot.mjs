// Drives src/cars/preview.html. Usage: node shoot.mjs <out.png> '<json shots>' [cols] [w] [h]   (needs vite on 5311)
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path';
const [, , ...a] = process.argv; const jobs = [];
if (a[0] === '--jobs') jobs.push(...JSON.parse(fs.readFileSync(a[1], 'utf8'))); else jobs.push({ out: a[0], shots: JSON.parse(a[1]), cols: +(a[2] ?? 2), w: +(a[3] ?? 960), h: +(a[4] ?? 540) });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:5311/src/cars/preview.html?shot'); await p.waitForFunction(() => window.__cars?.ready, null, { timeout: 60000 });
for (const j of jobs) {
  const r = await p.evaluate(([s, c, w, h]) => window.__cars.shot(s, c, w, h), [j.shots, j.cols ?? 2, j.w ?? 960, j.h ?? 540]);
  fs.mkdirSync(path.dirname(j.out), { recursive: true }); fs.writeFileSync(j.out, Buffer.from(r.url.split(',')[1], 'base64')); console.log(j.out, JSON.stringify(r.info));
}
await b.close();
