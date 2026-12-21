// Usage: node shot.mjs out.png "look=night&s=300" [warmFrames=40] [w] [h] [extra frames as consecutive shots]
//        node shot.mjs --batch file.json   [{out, q, n, dt, w, h, seq, crop}]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
const a = process.argv.slice(2);
const jobs = a[0] === '--batch' ? JSON.parse(readFileSync(a[1], 'utf8')) : [{ out: a[0], q: a[1] ?? '', n: +(a[2] ?? 40), w: +(a[3] ?? 1920), h: +(a[4] ?? 1080), seq: +(a[5] ?? 0) }];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl-developer-extensions', '--enable-privileged-webgl-extension', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
for (const j of jobs) {
  const p = await b.newPage({ viewport: { width: j.w ?? 1920, height: j.h ?? 1080 } }); const log = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log.push(m.text().slice(0, 1800)); }); let dead = false; p.on('pageerror', (e) => { dead = true; log.push('PAGEERROR ' + e.message + '\n' + (e.stack ?? '').slice(0, 600)); });
  await p.goto(`http://localhost:5341/src/render/preview.html?${j.q}`);
  try { for (let i = 0; ; i++) { if (await p.evaluate('!!window.__ready')) break; if (dead || i > 300) throw 0; await new Promise((r) => setTimeout(r, 100)); } } catch { console.log('NOT READY', j.out, [...new Set(log)].slice(0, 5).join('\n---\n')); await p.close(); continue; }
  if (log.length) { console.log([...new Set(log)].slice(0, 6).join('\n---\n')); log.length = 0; }
  mkdirSync(dirname(j.out), { recursive: true });
  const total = 1 + (j.seq ?? 0); let st;
  for (let i = 0; i < total; i++) {
    st = await p.evaluate(async ([n, dt, js]) => { if (js) await (0, eval)(js); let s; for (let k = 0; k < n; k++) { s = window.__step(1, dt); if (k % 8 === 7) await new Promise((r) => requestAnimationFrame(r)); } return s; }, [i ? (j.gap ?? 1) : j.n ?? 40, j.dt ?? 1 / 60, i ? null : j.js]).catch((e) => String(e));
    const out = total > 1 ? j.out.replace('.png', `_${String(i).padStart(2, '0')}.png`) : j.out;
    // read the canvas in the same task as the draw: headless screenshots of WebGL can lag a frame
    const data = await p.evaluate(async () => { const e = window.__engine; const blob = await e.capture(); const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768)); return btoa(s); });
    (await import('node:fs')).writeFileSync(out, Buffer.from(data, 'base64'));
  }
  if (log.length) console.log([...new Set(log)].slice(0, 6).join('\n---\n'));
  console.log(j.out, JSON.stringify(st)); await p.close();
}
await b.close();
