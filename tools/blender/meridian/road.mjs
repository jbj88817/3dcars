// Lettering set into the road of Meridian Bay: road.webp, one word per row, drawn to fill 1000 x 112 pixels (the road stretches it).
// node tools/blender/meridian/road.mjs
import { chromium } from 'playwright';
import { writeFileSync, readFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), OUT = join(ROOT, 'public/assets/meridian'), T = join(ROOT, 'node_modules/.cache/meridian'); mkdirSync(T, { recursive: true });
const find = (d, re, out = [], n = 0) => { if (n > 7 || !existsSync(d)) return out; for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) find(p, re, out, n + 1); else if (re.test(f)) out.push(p); } return out; };
const fonts = [...find(join(ROOT, 'node_modules/@fontsource'), /special-gothic.*latin.*\.woff2$/i), ...find(join(ROOT, 'node_modules/@fontsource-variable'), /special-gothic.*latin.*\.woff2$/i), ...find(join(ROOT, 'shots/ui/fonts'), /special-gothic.*latin.*\.woff2$/i), ...find(join(ROOT, 'public'), /gothic.*\.woff2$/i)].filter((f) => !/latin-ext/.test(f));
const data = fonts.map((f) => ({ name: /expanded/i.test(f) ? 'SGX' : /condensed/i.test(f) ? 'SGC' : 'SG', data: readFileSync(f).toString('base64') }));
const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage(); await p.setContent('<body></body>');
const url = await p.evaluate(async (fd) => {
  for (const f of fd) { const ff = new FontFace(f.name, `url(data:font/woff2;base64,${f.data})`, { weight: '100 900' }); await ff.load(); document.fonts.add(ff); }
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
  ['MERIDIAN BAY', 'MARINA', 'THE SPIRE', 'HARBOUR', 'GARDENS', 'LAGOON', 'THE SHELL', 'AFTERGLOW GP'].forEach((t, i) => {
    g.save(); g.beginPath(); g.rect(0, i * 128, 1024, 128); g.clip(); g.font = '800 200px SGX, SG, Helvetica, sans-serif'; g.textAlign = 'left'; g.letterSpacing = '6px'; const m = g.measureText(t), w = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, h = m.actualBoundingBoxAscent;
    g.translate(12, i * 128 + 120); g.scale(1000 / w, 112 / h); g.fillStyle = '#fff'; g.fillText(t, m.actualBoundingBoxLeft, 0); g.restore();
    // sunset slits towards the foot of the letters
    g.fillStyle = '#000'; for (let k = 0; k < 3; k++) g.fillRect(0, i * 128 + 120 - 13 - k * 17, 1024, 4.6 - k * 0.9);
  });
  return c.toDataURL('image/png');
}, data);
await b.close(); const f = join(T, 'road.png'); writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); execFileSync('cwebp', ['-quiet', '-m', '6', '-q', '88', f, '-o', join(OUT, 'road.webp')]); mkdirSync(join(ROOT, 'shots/meridian'), { recursive: true }); execFileSync('magick', [f, join(ROOT, 'shots/meridian/road_atlas.jpg')]);
