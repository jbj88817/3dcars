// Bakes the two painted atlases of Meridian Bay with a headless canvas: leaves.webp (alpha) and signs.webp.
// node tools/blender/meridian/atlas.mjs
import { chromium } from 'playwright';
import { writeFileSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), OUT = join(ROOT, 'public/assets/meridian');
const find = (d, re, out = [], n = 0) => { if (n > 7 || !existsSync(d)) return out; for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) find(p, re, out, n + 1); else if (re.test(f)) out.push(p); } return out; };
const fonts = [...find(join(ROOT, 'node_modules/@fontsource'), /special-gothic.*latin.*\.woff2$/i), ...find(join(ROOT, 'node_modules/@fontsource-variable'), /special-gothic.*latin.*\.woff2$/i), ...find(join(ROOT, 'shots/ui/fonts'), /special-gothic.*latin.*\.woff2$/i), ...find(join(ROOT, 'public'), /gothic.*\.woff2$/i)].filter((f) => !/latin-ext/.test(f));
console.log(fonts.map((f) => f.replace(ROOT, '')).join('\n'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage(); p.on('console', (m) => console.log(m.text().slice(0, 600))); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.setContent('<body></body>');
const fdata = fonts.map((f) => ({ name: /expanded/i.test(f) ? 'SGX' : /condensed/i.test(f) ? 'SGC' : 'SG', data: readFileSync(f).toString('base64') }));
const res = await p.evaluate(async (fd) => {
  for (const f of fd) { const ff = new FontFace(f.name, `url(data:font/woff2;base64,${f.data})`, { weight: '100 900' }); await ff.load(); document.fonts.add(ff); }
  const F = (w, s, fam = 'SGX') => `${w} ${s}px ${fam}, SG, "Avenir Next", Helvetica, sans-serif`;
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r = (a, c) => a + (c - a) * R();
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

  // ───── leaves: 4 columns (leaf, leaf, flower, flower) x 2 rows (bush below, hanging vine above) ─────
  const S = 512, [lc, g] = mk(S * 4, S * 2);
  const leaf = (x, y, a, L, W, h, s, l, fold = 1) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const shape = () => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .25, -W, L * .7, -W * .8, L, 0); g.bezierCurveTo(L * .7, W * .8, L * .25, W, 0, 0); g.closePath(); };
    shape(); const q = g.createLinearGradient(0, 0, L, 0); q.addColorStop(0, `hsl(${h},${s}%,${l * .55}%)`); q.addColorStop(.6, `hsl(${h},${s}%,${l}%)`); q.addColorStop(1, `hsl(${h + 8},${s}%,${l * 1.18}%)`); g.fillStyle = q; g.fill();
    g.save(); shape(); g.clip(); g.fillStyle = `hsla(${h - 6},${s}%,${l * .55}%,${.5 * fold})`; g.fillRect(0, 0, L, W);
    g.strokeStyle = `hsla(${h + 14},${s * .8}%,${l * 1.7}%,.55)`; g.lineWidth = Math.max(1, W * .09); g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); g.restore(); g.restore();
  };
  const petal = (x, y, rad, h, s, l) => {
    const n = 5, a0 = r(0, 6); for (let i = 0; i < n; i++) { const a = a0 + (i * Math.PI * 2) / n; g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(0, 0, rad, 0); q.addColorStop(0, `hsl(${h - 12},${s}%,${l * .5}%)`); q.addColorStop(.45, `hsl(${h},${s}%,${l}%)`); q.addColorStop(1, `hsl(${h + 6},${s * .9}%,${l * 1.25}%)`); g.fillStyle = q; g.beginPath(); g.ellipse(rad * .55, 0, rad * .5, rad * .36, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = `hsl(44,95%,66%)`; g.beginPath(); g.arc(x, y, rad * .13, 0, 7); g.fill();
  };
  const bush = (cx, cy, flower, broad) => {
    g.save(); g.beginPath(); g.rect(cx, cy, S, S); g.clip();
    const mx = cx + S / 2, my = cy + S / 2, N = broad ? 95 : 150;
    for (let i = 0; i < N; i++) { const t = i / N, a = r(0, 6.283), d = Math.sqrt(R()) * S * .36 * (1.05 - .45 * t) - S * .07, x = mx + Math.cos(a) * d, y = my + Math.sin(a) * d, L = (broad ? r(70, 112) : r(48, 78)) * (1 - .15 * t);
      leaf(x, y, a + r(-.9, .9), L, L * (broad ? .30 : .24), r(74, 112), r(38, 58), 13 + 25 * t + r(-3, 3)); }
    if (flower) for (let i = 0; i < 46; i++) { const a = r(0, 6.283), d = Math.sqrt(R()) * S * .40, t = i / 46; petal(mx + Math.cos(a) * d, my + Math.sin(a) * d, r(26, 42), 0, 0, 34 + 40 * t); }
    g.restore();
  };
  const vine = (cx, cy, flower) => { // hangs from the top edge
    g.save(); g.beginPath(); g.rect(cx, cy, S, S); g.clip();
    for (let k = 0; k < 13; k++) { let x = cx + S * (.06 + .88 * (k + r(-.3, .3)) / 12), len = S * r(.55, .97), a = 0; const bend = r(-.05, .05);
      g.strokeStyle = 'hsl(80,30%,18%)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, cy);
      const pts = []; for (let y = 0; y < len; y += 12) { a += bend * .3; x += Math.sin(y * .03 + k) * 1.6 + a; pts.push([x, cy + y]); g.lineTo(x, cy + y); } g.stroke();
      pts.forEach(([px, py], i) => { const t = i / pts.length, L = r(26, 44) * (1.15 - .6 * t); for (const s of [-1, 1]) leaf(px, py, Math.PI / 2 + s * r(.4, 1.2), L, L * .3, r(76, 108), r(38, 56), 17 + 17 * R()); if (flower && R() < .42) petal(px + r(-14, 14), py, r(14, 25) * (1.1 - .4 * t), 0, 0, r(42, 74)); }); }
    g.restore();
  };
  // row 0 of the image is the top = v 1..2 (vines), row 1 = v 0..1 (bush)
  for (let i = 0; i < 4; i++) { vine(i * S, 0, i > 1); bush(i * S, S, i > 1, i % 2 === 0); }

  // ───── signs: 2048 x 2048 ─────
  const [sc, q] = mk(2048, 2048); q.fillStyle = '#f7efe2'; q.fillRect(0, 0, 2048, 2048); q.textBaseline = 'middle';
  const fit = (t, x, y, w, size, font = 'SGX', wt = 700, al = 'center', sp = 0) => { q.textAlign = al; q.letterSpacing = `${sp}px`; let s = size; do { q.font = F(wt, s, font); s *= .97; } while (q.measureText(t).width > w); q.fillText(t, x, y); q.letterSpacing = '0px'; };
  const marks = {
    sun: (x, y, s, c, d) => { q.fillStyle = c; q.beginPath(); q.arc(x, y, s, Math.PI, 0); q.fill(); for (let i = 0; i < 4; i++) q.fillRect(x - s * (1 - i * .2), y + s * (.14 + i * .22), 2 * s * (1 - i * .2), s * .11); void d; },
    wave: (x, y, s, c) => { q.strokeStyle = c; q.lineWidth = s * .26; q.lineCap = 'round'; for (let k = -1; k <= 1; k++) { q.beginPath(); for (let i = 0; i <= 30; i++) { const u = i / 30; q[i ? 'lineTo' : 'moveTo'](x - s + 2 * s * u, y + k * s * .55 + Math.sin(u * 6.28) * s * .2); } q.stroke(); } },
    shell: (x, y, s, c) => { q.strokeStyle = c; q.lineWidth = s * .13; q.lineCap = 'round'; for (let i = 0; i < 7; i++) { const a = Math.PI * (1.08 + .84 * (i / 6)); q.beginPath(); q.moveTo(x, y + s * .75); q.quadraticCurveTo(x + Math.cos(a) * s * .5, y + Math.sin(a) * s * .1, x + Math.cos(a) * s, y + Math.sin(a) * s * .95 + s * .1); q.stroke(); } },
    fin: (x, y, s, c) => { q.fillStyle = c; q.beginPath(); q.moveTo(x - s, y + s * .8); q.quadraticCurveTo(x - s * .1, y - s * .2, x + s * .8, y - s); q.quadraticCurveTo(x + s * .25, y, x + s * .7, y + s * .8); q.closePath(); q.fill(); },
    ring: (x, y, s, c) => { q.strokeStyle = c; q.lineWidth = s * .3; q.beginPath(); q.arc(x, y, s * .75, .7, 5.9); q.stroke(); q.fillStyle = c; q.beginPath(); q.arc(x + s * .66, y, s * .2, 0, 7); q.fill(); },
    kite: (x, y, s, c, d) => { q.fillStyle = c; q.beginPath(); q.moveTo(x, y - s); q.lineTo(x + s * .75, y); q.lineTo(x, y + s); q.closePath(); q.fill(); q.fillStyle = d; q.beginPath(); q.moveTo(x, y - s); q.lineTo(x - s * .75, y); q.lineTo(x, y + s); q.closePath(); q.fill(); },
    bird: (x, y, s, c) => { q.strokeStyle = c; q.lineWidth = s * .24; q.lineCap = 'round'; q.beginPath(); q.moveTo(x - s, y - s * .3); q.quadraticCurveTo(x - s * .4, y - s * .7, x, y + s * .3); q.quadraticCurveTo(x + s * .4, y - s * .7, x + s, y - s * .3); q.stroke(); },
    drop: (x, y, s, c) => { q.fillStyle = c; q.beginPath(); q.moveTo(x, y - s); q.bezierCurveTo(x + s * 1.1, y + s * .2, x + s * .5, y + s, x, y + s); q.bezierCurveTo(x - s * .5, y + s, x - s * 1.1, y + s * .2, x, y - s); q.fill(); },
  };
  // 10 boards 1024 x 160
  const B = [
    ['SOLENNE', 'sun', '#ff7a45', '#fff4e4', 'SGX', 'sparkling citrus'], ['MAREA', 'wave', '#0f7f86', '#f7efe2', 'SGX', 'hydrofoil lines'], ['CORALLO', 'shell', '#f7efe2', '#e2543c', 'SGX', 'grand hotel'], ['VELA AIR', 'fin', '#fdf9f0', '#0c5a63', 'SGX', 'sea to sky'], ['HALCYON', 'bird', '#0b3f4c', '#ffcf8a', 'SGX', 'mobile'],
    ['OSTRA', 'drop', '#ffb25a', '#3a1b10', 'SGX', 'batteries'], ['PALOMA', 'bird', '#e2543c', '#fff1dc', 'SGX', 'coffee roasters'], ['KITE', 'kite', '#fdf4e2', '#0f7f86', 'SGX', 'city shuttles'], ['LUMO', 'ring', '#134e57', '#ffa15e', 'SGX', 'light works'], ['MERIDIAN BAY GP', 'sun', '#1f1a17', '#ff8a4c', 'SGX', 'round one'],
  ];
  B.forEach(([n, m, bg, fg, fam, sub], i) => { const x = (i % 2) * 1024, y = Math.floor(i / 2) * 160; q.save(); q.beginPath(); q.rect(x, y, 1024, 160); q.clip(); q.fillStyle = bg; q.fillRect(x, y, 1024, 160);
    marks[m](x + 100, y + 82, 46, fg, '#ffb25a'); q.fillStyle = fg; fit(n, x + 190, y + 86, 560, 118, fam, 800, 'left', 2); q.globalAlpha = .85; fit(sub, x + 994, y + 88, 210, 34, 'SG', 500, 'right', 1); q.globalAlpha = 1; q.restore(); });
  // hero gantry screen 2048 x 352 at y 800 (aspect set by the piece)
  { const y = 800, h = 256, gr = q.createLinearGradient(0, y, 2048, y); gr.addColorStop(0, '#ff7a45'); gr.addColorStop(.45, '#ffb25a'); gr.addColorStop(1, '#0f7f86'); q.fillStyle = gr; q.fillRect(0, y, 2048, h);
    q.save(); q.beginPath(); q.rect(0, y, 2048, h); q.clip(); q.globalAlpha = .16; q.strokeStyle = '#fff'; q.lineWidth = 14; for (let i = 0; i < 24; i++) { q.beginPath(); q.arc(1024, y + h * 1.9, 240 + i * 60, Math.PI, 0); q.stroke(); } q.globalAlpha = 1;
    marks.sun(200, y + 138, 84, '#fff6e6'); q.fillStyle = '#fff6e6'; fit('MERIDIAN BAY', 340, y + 104, 1300, 168, 'SGX', 800, 'left', 4); fit('AFTERGLOW GRAND PRIX  /  HARBOUR CIRCUIT 6.6 KM', 344, y + 208, 1240, 46, 'SG', 500, 'left', 3); q.textAlign = 'right'; q.font = F(800, 190, 'SGX'); q.fillText('01', 1980, y + 132); q.restore(); }
  // timing tower 384 x 896 at (0, 1152)
  { const x = 0, y = 1152, w = 200, h = 896; q.fillStyle = '#0d2b31'; q.fillRect(x, y, w, h); q.fillStyle = '#ff8a4c'; q.fillRect(x, y, w, 96); q.fillStyle = '#1f1a17'; fit('LAP 1', x + w / 2, y + 52, w - 30, 56, 'SGX', 800);
    ['ISO', 'VEN', 'KAI', 'MIR', 'OLA', 'TAM', 'RHE', 'ZED'].forEach((n, i) => { const yy = y + 146 + i * 97; if (i % 2 === 0) { q.fillStyle = 'rgba(255,255,255,.07)'; q.fillRect(x, yy - 48, w, 97); } q.fillStyle = i === 0 ? '#ffb25a' : '#7fd0cc'; fit(String(i + 1), x + 34, yy + 4, 50, 58, 'SGX', 800); q.fillStyle = '#f7efe2'; fit(n, x + 68, yy + 4, 122, 58, 'SGX', 700, 'left'); }); }
  // 8 tall flags 256 x 896 at (384 + i * 208, 1152)
  { const cols = [['#ff7a45', '#fff4e4'], ['#f7efe2', '#e2543c'], ['#0f7f86', '#ffe2b8'], ['#ffb25a', '#7a2a18'], ['#e2543c', '#fff1dc'], ['#0b3f4c', '#ffa15e'], ['#fdf4e2', '#0f7f86'], ['#ff9a6b', '#0b3f4c']], names = ['SOLENNE', 'MERIDIAN', 'MAREA', 'KITE', 'CORALLO', 'LUMO', 'VELA', 'BAY GP'], m2 = ['sun', 'sun', 'wave', 'kite', 'shell', 'ring', 'fin', 'bird'];
    cols.forEach(([bg, fg], i) => { const x = 384 + i * 208, y = 1152, w = 208, h = 896; q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip(); q.fillStyle = bg; q.fillRect(x, y, w, h); q.globalAlpha = .14; q.strokeStyle = fg; q.lineWidth = 10; for (let k = 0; k < 14; k++) { q.beginPath(); q.arc(x + w / 2, y + h + 60, 90 + k * 46, Math.PI, 0); q.stroke(); } q.globalAlpha = 1; marks[m2[i]](x + w / 2, y + 120, 62, fg, '#fff1dc'); q.translate(x + w / 2, y + 540); q.rotate(-Math.PI / 2); q.fillStyle = fg; fit(names[i], 0, 6, 600, 128, 'SGX', 800, 'center', 2); q.restore(); }); }
  return [lc.toDataURL('image/png'), sc.toDataURL('image/png')];
}, fdata);
await b.close();
const T = join(ROOT, 'node_modules/.cache/meridian');
for (const [i, n, opt] of [[0, 'leaves', ['-q', '86', '-alpha_q', '90']], [1, 'signs', ['-q', '90']]]) { const f = join(T, n + '.png'); writeFileSync(f, Buffer.from(res[i].split(',')[1], 'base64')); execFileSync('cwebp', ['-quiet', '-m', '6', ...opt, f, '-o', join(OUT, n + '.webp')]); }
execFileSync('magick', [join(T, 'leaves.png'), '-background', '#7fa0b0', '-flatten', '-resize', '1024', join(ROOT, 'shots/meridian/leaves.jpg')]); execFileSync('magick', [join(T, 'signs.png'), '-resize', '1024', join(ROOT, 'shots/meridian/signs.jpg')]);
