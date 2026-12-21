#!/usr/bin/env node
/**
 * Track authoring tool. The id is a folder under src/tracks (its layout.ts must export `def`), registered or not.
 *
 *   node tools/track.mjs lint <id>                 problems, jumps, lap estimate
 *   node tools/track.mjs png  <id> [out.png]       annotated map + height, curvature and speed charts (default shots/tracks/<id>.png)
 *   node tools/track.mjs json <id> [out.json] [--step 2]   dense frames for Blender: s, pos, t, r, u, width, curl, flags (world Y up)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { importTs, ROOT } from './lib/ts.mjs';
const [cmd = 'lint', id = 'proving', ...rest] = process.argv.slice(2);
const { def } = await importTs(`src/tracks/${id}/layout.ts`);
const { createTrack, lintTrack, speedProfile } = await importTs('src/sim/tools-entry.ts');
const track = createTrack(def);
if (process.env.POSE) { const f = track.makeFrame(); def.nodes.forEach((n, i) => console.log(i, n.p.map(Math.round).join(","), "s", Math.round(track.nodeToS(i)))); }
const pos = rest.find((a, i) => !a.startsWith('--') && rest[i - 1] !== '--step');
const out = (d) => { const f = pos ? resolve(pos) : join(ROOT, d); mkdirSync(dirname(f), { recursive: true }); return f; };

function lint() {
  const r = lintTrack(def, track);
  console.log(`${def.name}  ${r.length} m, ${r.nodes} nodes, height ${r.climb.min}..${r.climb.max} m`);
  console.log(`ideal lap without boosts: cadet ${r.lap.cadet}s  pro ${r.lap.pro}s  apex ${r.lap.apex}s   slowest corner ${r.minSpeed.kmh} km/h at s=${r.minSpeed.s}   cornering ${Math.round(r.cornering * 100)}%`);
  for (const j of r.jumps) console.log(`  jump(${j.kind}) lip s=${j.lip} ${j.speed} km/h → ${j.airTime}s, ${j.distance} m, lands s=${j.landS} at ${j.landForce} m/s down${j.margin === null ? '' : `, ${j.margin} m past the gap`}`);
  for (const i of r.issues) console.log(`  ${i.level.toUpperCase().padEnd(5)} s=${String(i.s).padStart(5)} node ${i.node}: ${i.msg}`);
  console.log(r.ok ? 'OK' : 'HAS ERRORS');
  return r;
}
if (cmd === 'lint') { if (!lint().ok) process.exitCode = 1; }
else if (cmd === 'json') {
  const k = rest.indexOf('--step'), step = k >= 0 ? +rest[k + 1] : 2, n = Math.round(track.length / step), f = track.makeFrame(), R = (v) => v.toArray().map((x) => +x.toFixed(4));
  const frames = Array.from({ length: n }, (_, i) => { track.frameAt((i * track.length) / n, f); return { s: +f.s.toFixed(3), pos: R(f.pos), t: R(f.t), r: R(f.r), u: R(f.u), width: +f.width.toFixed(3), curl: +f.curl.toFixed(5), flags: f.flags }; });
  const file = out(`shots/tracks/${id}.json`);
  writeFileSync(file, JSON.stringify({ id, length: track.length, startS: track.startS, features: track.features, nodeS: def.nodes.map((_, i) => track.nodeToS(i)), frames }, (q, v) => (v === Infinity ? null : v)));
  console.log(file, `${n} frames`);
} else if (cmd === 'png') {
  const r = lint();
  const W = 1700, H = 1250, MH = 860, step = 4, n = Math.floor(track.length / step), f = track.makeFrame(), pts = [];
  const L = [], Rr = [], ln = [], v3 = f.pos.clone();
  for (let i = 0; i < n; i++) {
    const s = i * step; track.frameAt(s, f); pts.push([f.pos.x, f.pos.z, f.pos.y, f.flags]);
    track.toWorld(s, -f.width / 2, 0, v3); L.push([v3.x, v3.z]); track.toWorld(s, f.width / 2, 0, v3); Rr.push([v3.x, v3.z]);
    track.toWorld(s, track.line(s, 89).x, 0, v3); ln.push([v3.x, v3.z]);
  }
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), x0 = Math.min(...xs) - 60, x1 = Math.max(...xs) + 60, z0 = Math.min(...zs) - 60, z1 = Math.max(...zs) + 60;
  const k = Math.min(W / (x1 - x0), MH / (z1 - z0)), X = (x) => ((x - x0) * k + (W - (x1 - x0) * k) / 2).toFixed(1), Y = (z) => ((z - z0) * k).toFixed(1);
  const ymin = r.climb.min, yr = Math.max(1, r.climb.max - ymin);
  let g = '';
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, fl = pts[i][3], c = fl & 1 ? '#ff2a4d' : fl & 2 ? '#b98cff' : fl & 16 ? '#49c3ff' : `hsl(${200 - 160 * ((pts[i][2] - ymin) / yr)} 55% 48%)`; g += `<polygon fill="${c}" opacity="${fl & 1 ? 0.25 : 0.75}" points="${[L[i], L[j], Rr[j], Rr[i]].map((p) => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`; }
  g += `<polyline fill="none" stroke="#fff" stroke-width="1.4" points="${[...ln, ln[0]].map((p) => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`;
  const dot = (s, x, c, rad = 3) => { track.toWorld(s, x, 0, v3); g += `<circle cx="${X(v3.x)}" cy="${Y(v3.z)}" r="${rad}" fill="${c}"/>`; };
  const F = track.features; F.boosts.forEach((b) => dot(b.s, b.x, '#ffd400', 5)); F.items.forEach((q) => q.xs.forEach((x) => dot(q.s, x, '#00ffa2', 3))); F.photons.forEach((p) => dot(p.s, p.x, '#ff9d2e', 1.8)); F.ramps.forEach((q) => dot(q.s1, 0, '#ff2a4d', 6));
  F.islands.forEach((q) => { for (let s = q.s0; s < q.s1; s += 6) dot(s, q.x, '#000', q.w * k * 0.5); });
  for (let s = 0; s < track.length; s += 250) { track.frameAt(s, f); g += `<text x="${X(f.pos.x + f.r.x * 24)}" y="${Y(f.pos.z + f.r.z * 24)}" font-size="13" fill="#9fb0c0">${s}</text>`; }
  def.nodes.forEach((q, i) => { track.frameAt(track.nodeToS(i), f); g += `<circle cx="${X(f.pos.x)}" cy="${Y(f.pos.z)}" r="1.6" fill="#0b0f14"/>`; if (i % 5 === 0) g += `<text x="${X(f.pos.x - f.r.x * 22)}" y="${Y(f.pos.z - f.r.z * 22)}" font-size="11" fill="#fff" text-anchor="middle">n${i}</text>`; });
  track.toWorld(track.startS, -14, 0, v3); g += `<text x="${X(v3.x)}" y="${Y(v3.z)}" fill="#fff" font-size="16" text-anchor="end">START</text>`;
  const prof = speedProfile(track, 320 / 3.6), chart = (y, h, name, fn, lo, hi, c) => { let d = ''; for (let i = 0; i < n; i++) d += `${(60 + ((W - 80) * i) / n).toFixed(1)},${(y + h - ((fn(i * step) - lo) / (hi - lo)) * h).toFixed(1)} `; g += `<rect x="60" y="${y}" width="${W - 80}" height="${h}" fill="#141b24"/><polyline points="${d}" fill="none" stroke="${c}" stroke-width="1.6"/><text x="4" y="${y + 14}" fill="#9fb0c0" font-size="12">${name}</text><text x="4" y="${y + h}" fill="#66788a" font-size="11">${lo.toFixed(0)}..${hi.toFixed(0)}</text>`; };
  chart(MH + 20, 80, 'height', (s) => track.frameAt(s, f).pos.y, ymin, ymin + yr, '#7fd4ff');
  chart(MH + 110, 80, '1000/R', (s) => Math.max(-30, Math.min(30, track.kappaAt(s) * 1000)), -30, 30, '#ffb35c');
  chart(MH + 200, 80, 'km/h', (s) => prof[Math.floor(s / track.ds)] * 3.6, 0, 340, '#8dff9a');
  chart(MH + 290, 80, 'width', (s) => track.widthAt(s), 0, 60, '#ff8de0');
  for (let s = 0; s < track.length; s += 250) g += `<text x="${60 + ((W - 80) * s) / track.length}" y="${H - 4}" font-size="11" fill="#66788a">${s}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" style="background:#0b0f14;font-family:Helvetica">${g}</svg>`;
  const { chromium } = await import('playwright');
  const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.setContent(`<body style="margin:0">${svg}`); const file = out(`shots/tracks/${id}.png`); await p.screenshot({ path: file }); await b.close(); console.log(file);
} else { console.error('usage: node tools/track.mjs lint|png|json <id>'); process.exit(2); }
