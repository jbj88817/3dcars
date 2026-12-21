// Step responses of the vehicle model on flat, straight and curved road.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './ts.mjs';
export async function feel(H, specs, png) {
  // a huge flat oval: 3 km straights, so nothing but the car shows in the traces
  const R = 700, L = 3000, nodes = [], N = 12;
  for (let i = 0; i < 6; i++) nodes.push({ p: [0, 0, -i * (L / 6)], w: 500 });
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI; nodes.push({ p: [R - R * Math.cos(a), 0, -L - R * Math.sin(a)], w: 500 }); }
  for (let i = 0; i < 6; i++) nodes.push({ p: [2 * R, 0, -L + i * (L / 6)], w: 500 });
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI; nodes.push({ p: [R + R * Math.cos(a), 0, R * Math.sin(a)], w: 500 }); }
  const def = { id: 'pad', name: 'pad', nodes, start: 1, zones: [], boosts: [], items: [], photons: [], ramps: [{ at: 3, len: 22, h: 2.6 }], islands: [], laps: 3, medals: [1, 1, 1, 1] };
  const t = H.createTrack(def), spec = specs[0], top = 320 / 3.6, deg = 57.2958, s0 = 700;
  const at = (S, T) => S[Math.min(S.length - 1, Math.round(T * 120))], first = (S, f) => S.find(f)?.t ?? NaN;
  const T = {};
  T.launch = H.trace(t, spec, 'pro', 400, 0, 0, 7, () => ({}));
  const v200 = first(T.launch, (q) => q.V * 3.6 > 200), v300 = first(T.launch, (q) => q.V * 3.6 > 300);
  console.log(`launch: 0-100 ${first(T.launch, (q) => q.V * 3.6 > 100).toFixed(2)} s, 0-200 ${v200.toFixed(2)} s, 0-300 ${v300.toFixed(2)} s, 7 s: ${(at(T.launch, 7).V * 3.6).toFixed(0)} km/h`);
  T.brake = H.trace(t, spec, 'pro', s0, top, 0, 3, () => ({ throttle: 0, brake: 1 }));
  console.log(`brake: 320→100 km/h in ${first(T.brake, (q) => q.V * 3.6 < 100).toFixed(2)} s over ${(T.brake.find((q) => q.V * 3.6 < 100).s - s0).toFixed(0)} m; coast 1 s: ${(at(H.trace(t, spec, 'pro', s0, top, 0, 1, () => ({ throttle: 0 })), 1).V * 3.6).toFixed(0)} km/h`);
  for (const v of [25, 50, 89]) {
    const S = T[`steer${v}`] = H.trace(t, spec, 'pro', s0, v, 0, 1.2, (q) => ({ steer: q < 0.7 ? 1 : 0, throttle: 0.8 })); const pk = Math.max(...S.filter((q) => q.t < 0.7).map((q) => q.omega));
    console.log(`steer step at ${Math.round(v * 3.6)} km/h: yaw rate ${(pk * deg).toFixed(0)}°/s, 63% after ${(first(S, (q) => q.omega > pk * 0.63) * 1000).toFixed(0)} ms, 2 m sideways after ${first(S, (q) => q.x > 2).toFixed(2)} s, slip ${(Math.max(...S.filter((q) => q.t < 0.7).map((q) => q.beta)) * deg).toFixed(1)}°, radius ${(v / pk).toFixed(0)} m, straight again ${(first(S, (q) => q.t > 0.7 && q.omega < pk * 0.1) - 0.7).toFixed(2)} s after release`);
  }
  const dr = (steer, T0 = 2.8, v = 80) => H.trace(t, spec, 'pro', s0, v, -60, T0 + 1.2, (q) => ({ steer: q < 0.22 ? 1 : q < T0 ? steer : 0, drift: q > 0.02 && q < T0 }));
  for (const st of [1, 0, -1]) {
    const S = T[`drift${st}`] = dr(st), i0 = S.findIndex((q) => q.drift), m = S[Math.min(S.length - 1, i0 + 110)], n = S[i0 + 60];
    const w = (m.phi - n.phi) / (m.t - n.t); console.log(`drift, steer ${st > 0 ? 'in' : st < 0 ? 'out' : 'neutral'}: slides ${(S[i0].t * 1000 - 20).toFixed(0)} ms after the button, angle ${(m.beta * deg).toFixed(0)}°, radius ${(m.V / w).toFixed(0)} m, speed after 2 s ${(at(S, 2).V * 3.6).toFixed(0)} km/h, tiers at ${[1, 2, 3].map((k) => first(S, (q) => q.charge >= k)).map((x) => (Number.isFinite(x) ? x.toFixed(2) : '-')).join('/')} s`);
  }
  { const S = T.drift1, r = 2.8, b = at(S, r), a = at(S, r + 0.35); console.log(`drift exit: nose ${(b.beta * deg).toFixed(0)}° → ${(a.beta * deg).toFixed(1)}° in 0.35 s, speed ${(b.V * 3.6).toFixed(0)} → ${(at(S, r + 0.6).V * 3.6).toFixed(0)} km/h with mini-turbo`); }
  for (const a of [6, 15, 30]) { const S = T[`wall${a}`] = H.trace(t, spec, 'pro', s0, 80, 247 - Math.tan(a / deg) * 40, 1.6, (q, c) => { if (q < 0.01) { c.yaw = a / deg; } return { steer: 0 }; }); const i = S.findIndex((q, k) => k && q.phi < 0 && S[k - 1].phi > 0), b = S[Math.max(0, i - 1)], e = S[Math.min(S.length - 1, i + 60)]; console.log(`wall at ${a}°: ${(b.V * 3.6).toFixed(0)} → ${(S[i].V * 3.6).toFixed(0)} km/h at once, ${(e.V * 3.6).toFixed(0)} after 0.5 s, nose ${(e.yaw * deg).toFixed(1)}°, ${(248.9 - e.x).toFixed(1)} m off the wall`); }
  { const S = T.jump = H.trace(t, spec, 'pro', t.nodeToS(3) - 60, top, 0, 4, () => ({})), a = S.filter((q) => !q.grounded); console.log(`jump: ${(a.length / 120).toFixed(2)} s in the air, ${(a.at(-1).s - a[0].s).toFixed(0)} m, peak ${Math.max(...S.map((q) => q.h)).toFixed(1)} m`); }
  { const S = T.boost = H.trace(t, spec, 'pro', s0, 80, 0, 5, (q, c, r) => { if (q < 0.01) { c.input.item = false; c.boostTime = 1.7; c.boostMul = 1.3; c.boostKind = 'surge'; } return {}; }); console.log(`surge: peak ${(Math.max(...S.map((q) => q.V)) * 3.6).toFixed(0)} km/h at ${first(S, (q) => q.V >= Math.max(...S.map((z) => z.V)) - 0.3).toFixed(2)} s, still ${(at(S, 3).V * 3.6).toFixed(0)} at 3 s, ${(at(S, 5).V * 3.6).toFixed(0)} at 5 s`); }
  if (!png) return;
  const W = 1500, CH = 190, rows = [['launch', 'V'], ['steer89', 'omega', 'beta', 'x'], ['steer50', 'omega', 'beta', 'x'], ['drift1', 'beta', 'V', 'charge'], ['drift-1', 'beta', 'V', 'charge'], ['wall15', 'phi', 'yaw', 'V'], ['jump', 'h', 'pitch', 'V'], ['boost', 'V']], col = ['#7fd4ff', '#ffb35c', '#8dff9a'];
  let g = ''; rows.forEach(([k, ...ch], i) => { const S = T[k], y = i * CH + 10, h = CH - 30, tm = S.at(-1).t; g += `<rect x="150" y="${y}" width="${W - 170}" height="${h}" fill="#141b24"/><text x="10" y="${y + 20}" fill="#fff" font-size="16">${k}</text>`; for (let q = 0; q <= tm; q += 0.2) g += `<line x1="${150 + ((W - 170) * q) / tm}" x2="${150 + ((W - 170) * q) / tm}" y1="${y}" y2="${y + h}" stroke="#223040"/>`; ch.forEach((c, j) => { const v = S.map((q) => q[c]), lo = Math.min(...v), hi = Math.max(...v); g += `<polyline fill="none" stroke="${col[j]}" stroke-width="2" points="${S.map((q, z) => `${(150 + ((W - 170) * q.t) / tm).toFixed(1)},${(y + h - 4 - ((v[z] - lo) / (hi - lo || 1)) * (h - 8)).toFixed(1)}`).join(' ')}"/><text x="10" y="${y + 44 + j * 20}" fill="${col[j]}" font-size="13">${c} ${lo.toFixed(2)}..${hi.toFixed(2)}</text>`; }); });
  const { chromium } = await import('playwright'); const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: W, height: rows.length * CH + 10 } });
  await p.setContent(`<body style="margin:0;background:#0b0f14"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${rows.length * CH + 10}" style="font-family:Helvetica">${g}</svg>`); mkdirSync(join(ROOT, 'shots/sim'), { recursive: true }); const f = join(ROOT, 'shots/sim/feel.png'); await p.screenshot({ path: f }); await b.close(); console.log(f); void writeFileSync;
}
