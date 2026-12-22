// Can every livery be told apart from 60 m behind? Renders each one exactly as a 1920x1080, 62 degree chase view would show it
// (cropped to 120x80 pixels), measures body and tail lamp colour, prints the closest pairs and writes an enlarged sheet.
// Usage: node liveries.mjs [out.png] [metres] [cars,comma]   (needs vite on 5311)
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path';
const out = process.argv[2] ?? 'shots/cars/liveries60.png', dist = +(process.argv[3] ?? 60), cars = (process.argv[4] ?? 'aurelle,basalto').split(',');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:5311/src/cars/preview.html?shot'); await p.waitForFunction(() => window.__cars?.ready, null, { timeout: 60000 });
const r = await p.evaluate(async ([dist, cars]) => {
  const C = window.__cars, W = 120, H = 80, fov = 2 * Math.atan(Math.tan(31 * Math.PI / 180) * H / 1080) * 180 / Math.PI, libs = C.lib.liveries, Z = 3;
  const read = async (shots) => { const im = new Image(); im.src = C.shot(shots, 1, W, H).url; await im.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H * shots.length; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return { c, d: g.getImageData(0, 0, W, c.height).data }; };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lab = ([r, g, b]) => { const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const envs = ['night', 'dusk'], cols = envs.length * cars.length, sheet = document.createElement('canvas'); sheet.width = 150 + cols * W * Z; sheet.height = libs.length * H * Z; const g = sheet.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#111'; g.fillRect(0, 0, sheet.width, sheet.height); g.font = '18px sans-serif';
  const res = libs.map((l) => ({ id: l.id, body: [], tail: [] }));
  for (const [ci, car] of cars.entries()) {
    const base = { car, az: 183, el: 2, dist, fov, ty: 0.7, lod: 1, fog: false, state: { speed: 60 } }, mask = (await read([{ ...base, black: true }])).d;
    for (const [ei, env] of envs.entries()) {
      const q = await read(libs.map((l) => ({ ...base, env, livery: l.id })));
      libs.forEach((l, i) => {
        const px = []; for (let k = 0; k < W * H; k++) if (mask[k * 4] < 90) { const o = (i * W * H + k) * 4, c = [lin(q.d[o]), lin(q.d[o + 1]), lin(q.d[o + 2])]; px.push([Math.max(...c), 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2], c]); }
        const mean = (a) => a.reduce((s, v) => [s[0] + v[2][0] / a.length, s[1] + v[2][1] / a.length, s[2] + v[2][2] / a.length], [0, 0, 0]);
        px.sort((a, b) => b[0] - a[0]); const n = px.length; res[i].n = n; res[i].tail.push(lab(mean(px.slice(0, n * 0.06)))); res[i].body.push(lab(mean(px.slice(n * 0.12, n * 0.5))));
        g.drawImage(q.c, 0, i * H, W, H, 150 + (ci * envs.length + ei) * W * Z, i * H * Z, W * Z, H * Z); if (!ci && !ei) { g.fillStyle = '#ddd'; g.fillText(l.id, 10, i * H * Z + 60); g.fillStyle = l.base; g.fillRect(10, i * H * Z + 80, 60, 40); g.fillStyle = l.glow; g.fillRect(75, i * H * Z + 80, 60, 40); }
      });
    }
  }
  return { url: sheet.toDataURL('image/png'), res };
}, [dist, cars]);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(r.url.split(',')[1], 'base64')); await b.close();
// chroma counts fully, lightness half: light changes along a lap, hue does not
const dE = (a, b) => Math.hypot((a[0] - b[0]) * 0.5, a[1] - b[1], a[2] - b[2]), avg = (A, B) => A.reduce((s, v, i) => s + dE(v, B[i]), 0) / A.length, pairs = [];
r.res.forEach((x, i) => r.res.forEach((y, j) => { if (j > i) pairs.push([x.id, y.id, avg(x.body, y.body), avg(x.tail, y.tail)]); }));
console.log(`${r.res[0].n} car pixels, ${out}`); for (const x of r.res) console.log(x.id.padEnd(12), 'body', x.body[0].map((v) => v.toFixed(0)).join(' ').padEnd(14), 'tail', x.tail[0].map((v) => v.toFixed(0)).join(' '));
const show = (t, f) => { console.log(t); for (const q of [...pairs].sort((a, b) => f(a) - f(b)).slice(0, 12)) console.log(' ', q[0].padEnd(12), q[1].padEnd(12), 'body', q[2].toFixed(0).padStart(3), ' tail', q[3].toFixed(0).padStart(3)); };
show('closest overall', (q) => Math.hypot(q[2], q[3])); show('closest bodies', (q) => q[2]); show('closest tails', (q) => q[3]);
