// node tools/blender/shinkai/clear.mjs [--url http://127.0.0.1:5352]   (needs a vite dev server; exit code 1 on a real hit)
// Nothing may stand in the road. Two tests over every placed piece and every ground sheet of SHINKAI-9:
//  volume  every triangle sampled at 0.9 m against the space above the road (0.3 m .. 7.6 m, 6.2 m in the underpass, from -1.5 m where cars fly)
//  slabs   vertical rays, 1 m along and 0.4 m across, to 0.6 m beyond the edge: exact height of every surface over road, kerb and rail foot.
//          A flat slab beside a banked road cuts through it at an angle; the rays see that however low it lies.
import { chromium } from 'playwright';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] }), p = await b.newPage(); p.on('console', (m) => m.type() === 'error' && console.log('ERR', m.text().slice(0, 400)));
await p.goto(`${arg('url', 'http://127.0.0.1:5352')}/?track=shinkai&mode=single&skip=1&demo=1&auto=1&freeze=1&mute=1&q=low`); await p.waitForFunction(() => window.__ag?.ready, null, { timeout: 90000 });
const out = await p.evaluate(async () => {
  const [{ Field }, { Path }, { plan }] = await Promise.all(['field', 'path', 'plan'].map((n) => import(`/src/tracks/shinkai/${n}.ts`)));
  const live = window.__shinkai, track = live.plan.path.track, path = new Path(track), V = live.plan.path.v.constructor, f = new Field(live.field.kit, () => null, () => ({ d1: 1, d2: 2, far: 3 })), P = plan(path, f, { add() {}, lights: 0 }, 1), D = f.data; // a fresh plan at full density: the running one frees its numbers
  const L = track.length, F = track.makeFrame(), u0 = path.m('under', -27), u1 = path.m('underX', 3), fly = (s) => (s > path.m('jump.lip') && s < path.m('jump.land')) || (s > path.m('drop.lip') && s < path.m('drop.land')), tun = (s) => s > u0 && s < u1, grid = (C) => (x, z) => (Math.floor(x / C) + 4000) * 9000 + Math.floor(z / C) + 4000;
  // volume: road frames by cell
  const step = 1.5, C = 16, key = grid(C), cells = new Map(), near = new Map();
  for (let s = 0; s < L; s += step) { track.frameAt(s, F); const o = { s, p: F.pos.clone(), t: F.t.clone(), r: F.r.clone(), u: F.u.clone(), hw: F.width / 2, H: tun(s) ? 6.2 : 7.6, lo: fly(s) ? -1.5 : 0.3 }; for (const e of [-1, 0, 1]) { const q = o.p.clone().addScaledVector(o.r, e * o.hw), k = key(q.x, q.z); let c = cells.get(k); if (!c) cells.set(k, c = []); if (!c.includes(o)) c.push(o); } }
  for (const [k, c] of cells) for (const a of [-9000, 0, 9000]) for (const e of [-1, 0, 1]) { let n = near.get(k + a + e); if (!n) near.set(k + a + e, n = []); n.push(...c); }
  // slabs: rays by cell
  const C2 = 6, key2 = grid(C2), rays = new Map(); let nr = 0; const v = new V(); for (let s = 0; s < L; s += 1) { track.frameAt(s, F); if (F.u.y < 0.55) continue; const hw = F.width / 2, uy = F.u.y; for (let x = -hw - 0.6; x <= hw + 0.61; x += 0.4) { track.toWorld(s, x, 0, v); const k = key2(v.x, v.z); let c = rays.get(k); if (!c) rays.set(k, c = []); c.push([v.x, v.y, v.z, s, x, hw, uy]); nr++; } }
  const vol = {}, slab = {}; let tested = 0;
  const note = (o, k, x, h, hw) => { const e = o[k] ??= { n: 0, x, h0: h, h1: h, hw }; e.n++; if (Math.abs(x) < Math.abs(e.x)) e.x = x; e.h0 = Math.min(e.h0, h); e.h1 = Math.max(e.h1, h); };
  const tri = (a, c, d, name) => {
    const m = Math.max(a.distanceTo(c), c.distanceTo(d), a.distanceTo(d)), n = Math.min(60, Math.ceil(m / 0.9));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, w = j / n, q = 1 - u - w, x = a.x * q + c.x * u + d.x * w, y = a.y * q + c.y * u + d.y * w, z = a.z * q + c.z * u + d.z * w, l = near.get(key(x, z)); if (!l) continue; tested++;
      for (const o of l) { const dx = x - o.p.x, dy = y - o.p.y, dz = z - o.p.z; if (Math.abs(dx * o.t.x + dy * o.t.y + dz * o.t.z) > step * 0.55) continue; const lx = dx * o.r.x + dy * o.r.y + dz * o.r.z; if (Math.abs(lx) > o.hw + 0.15) continue; const h = dx * o.u.x + dy * o.u.y + dz * o.u.z; if (h >= o.lo && h <= o.H) note(vol, `${name}@${Math.round(o.s / 5) * 5}`, lx, h, o.hw); } }
    const den = (c.z - d.z) * (a.x - d.x) + (d.x - c.x) * (a.z - d.z); if (Math.abs(den) < 1e-6) return;
    for (let i = Math.floor(Math.min(a.x, c.x, d.x) / C2); i <= Math.floor(Math.max(a.x, c.x, d.x) / C2); i++) for (let j = Math.floor(Math.min(a.z, c.z, d.z) / C2); j <= Math.floor(Math.max(a.z, c.z, d.z) / C2); j++) { const l = rays.get((i + 4000) * 9000 + j + 4000); if (!l) continue;
      for (const [x, y, z, s, lx, hw, uy] of l) { const u = ((c.z - d.z) * (x - d.x) + (d.x - c.x) * (z - d.z)) / den, w = ((d.z - a.z) * (x - d.x) + (a.x - d.x) * (z - d.z)) / den; if (u < 0 || w < 0 || u + w > 1) continue; const h = (u * a.y + w * c.y + (1 - u - w) * d.y - y) * uy, off = Math.abs(lx) - hw, lo = fly(s) ? -1.5 : off > 0 ? 0.15 : 0.0, hi = off > 0 ? 1.0 : tun(s) ? 6.0 : 7.0; if (h > lo && h < hi) note(slab, `${name}@${Math.floor(s / 10) * 10}`, lx, h, hw); } } };
  for (let i = 0; i < f.count; i++) { const o = i * 20, r = f.bs[i * 4 + 3], bx = f.bs[i * 4], bz = f.bs[i * 4 + 2]; let hit = false; for (let x = bx - r; x <= bx + r + C && !hit; x += C) for (let z = bz - r; z <= bz + r + C; z += C) if (near.has(key(x, z))) { hit = true; break; } if (!hit) continue;
    const g = f.pieces[f.kind[i]].lods[0], pos = g.attributes.position, idx = g.index.array, W = []; for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k); W.push(new V(D[o] * x + D[o + 1] * y + D[o + 2] * z + D[o + 3], D[o + 4] * x + D[o + 5] * y + D[o + 6] * z + D[o + 7], D[o + 8] * x + D[o + 9] * y + D[o + 10] * z + D[o + 11])); } for (let k = 0; k < idx.length; k += 3) tri(W[idx[k]], W[idx[k + 1]], W[idx[k + 2]], f.names[f.kind[i]]); }
  let up = 0, down = 0; const wrong = []; P.sheets.forEach((sh) => { const at = (i) => new V().fromArray(sh.pos, i * 3); for (let k = 0; k < sh.idx.length; k += 3) { const a = at(sh.idx[k]), c = at(sh.idx[k + 1]), d = at(sh.idx[k + 2]), n = sh.idx[k] * 3, g = c.clone().sub(a).cross(d.clone().sub(a)); if (g.length() < 1e-6) continue; if (g.x * sh.nor[n] + g.y * sh.nor[n + 1] + g.z * sh.nor[n + 2] > 0) up++; else { down++; wrong.push(a.toArray().map(Math.round).join(',')); } tri(a, c, d, 'sheet'); } });
  const list = (o) => Object.entries(o).map(([k, e]) => [k, e.n, 'x', +e.x.toFixed(1), 'of', +e.hw.toFixed(1), 'h', +e.h0.toFixed(2), +e.h1.toFixed(2)]).sort((a, c) => a[0].split('@')[1] - c[0].split('@')[1]);
  return { tested, count: f.count, nr, up, down, wrong: wrong.slice(0, 6), vol: list(vol), slab: list(slab) };
});
// touching the 7.6 m ceiling or the last 0.7 m of width above head height is fine
const real = (l) => !(l[7] >= 6.8 || (Math.abs(l[3]) > l[5] - 0.7 && l[7] >= 5)); let bad = 0;
console.log(`${out.count} pieces, ${out.tested} samples, ${out.nr} rays; ground triangles ${out.up} face up, ${out.down} the wrong way`); if (out.down) { bad++; console.log('  e.g. at', out.wrong.join('  ')); }
for (const [n, l] of [['volume', out.vol], ['slabs', out.slab]]) { const r = l.filter(real); bad += r.length; console.log(`${n}: ${l.length} contacts, ${r.length} real`); for (const q of l.slice(0, 60)) console.log(`  ${real(q) ? 'HIT ' : 'edge'} ${q.join(' ')}`); }
await b.close(); process.exit(bad ? 1 : 0);
