/** Where everything stands. Reads top to bottom along the lap; `S('mark', metres)` are stations from layout.ts. */
import * as THREE from 'three';
import type { TrackRuntime } from '../../core/types';
import { Batch, BRASS, DARK, FACADE, GREEN, IVORY, LAMP, STONE, Sweeper, TRIM, WATER, WOOD, mix, type Kit, type Pt } from './kit';
import { ISLES, QUAY, fbm2, ss, type Site } from './site';

export type Station = (mark: string, m?: number) => number;
const V = THREE.Vector3, UP = new V(0, 1, 0);
export const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const tint = (hex: string, w = 0.5) => { const c = new THREE.Color(hex); return new THREE.Vector4(c.r, c.g, c.b, w); };
const WHITE = (w: number) => new THREE.Vector4(1, 1, 1, w);

export class World {
  big: Batch; prop: Batch; veg: Batch; low: Batch; far: Batch; sweep: Sweeper; private fr; private m = new THREE.Matrix4(); private X = new V(); private Y = new V(); private Z = new V(); private P = new V(); R = rng(77);
  constructor(readonly T: TrackRuntime, readonly S: Station, readonly site: Site, kit: Kit, readonly density: number) {
    this.big = new Batch('big', kit, { layer: 0, shadow: true }); this.prop = new Batch('prop', kit, { layer: 1, shadow: true }); this.veg = new Batch('veg', kit, { layer: 1, shadow: true }); this.low = new Batch('low', kit, { layer: 1 }); this.far = new Batch('far', kit, { layer: 0 }); this.sweep = new Sweeper(T); this.fr = T.makeFrame();
  }
  hw(s: number) { return this.T.frameAt(s, this.fr).width / 2; }
  /** Matrix at a track position: local +X points to the right of the road (or to the road when side > 0 mirrors it), -Z forward. */
  at(s: number, x: number, h: number, o: { yaw?: number; scale?: number; lean?: boolean; abs?: boolean; sy?: number } = {}) {
    const f = this.T.frameAt(s, this.fr); this.X.set(f.r.x, 0, f.r.z).normalize(); this.Y.copy(UP); this.Z.set(-f.t.x, 0, -f.t.z).normalize();
    this.P.set(f.pos.x, f.pos.y, f.pos.z).addScaledVector(this.X, x); if (o.abs) this.P.y = h; else this.P.y += h + f.r.y * Math.max(-f.width / 2, Math.min(f.width / 2, x));
    if (o.lean) { this.X.copy(f.r); this.Y.copy(f.u); this.Z.copy(f.t).negate(); this.P.copy(f.pos).addScaledVector(f.r, x).addScaledVector(f.u, h); }
    this.m.makeBasis(this.X, this.Y, this.Z); if (o.yaw) this.m.multiply(R1.makeRotationY((o.yaw * Math.PI) / 180)); const k = o.scale ?? 1; if (k !== 1 || o.sy) this.m.scale(this.X.set(k, k * (o.sy ?? 1), k)); return this.m.setPosition(this.P);
  }
  /** Matrix from world coordinates. yaw 0 = local -Z to the north. */
  w(x: number, y: number, z: number, yaw = 0, scale = 1, sy = 1) { return this.m.makeRotationY((yaw * Math.PI) / 180).scale(this.X.set(scale, scale * sy, scale)).setPosition(x, y, z); }
  /** Beside the road, facing it. off = metres from the road edge. */
  side(s: number, sd: number, off: number, h = 0, o: { yaw?: number; scale?: number; abs?: boolean } = {}) { return this.at(s, sd * (this.hw(s) + off), h, { ...o, yaw: (o.yaw ?? 0) + (sd > 0 ? 180 : 0) }); }
  each(s0: number, s1: number, step: number, f: (s: number, i: number) => void) { const n = Math.max(1, Math.round((s1 - s0) / step)); for (let i = 0; i < n; i++) f(mix(s0, s1, (i + 0.5) / n), i); }
  ground(x: number, z: number) { return this.site.at(this.site.h, x, z); }
  free(x: number, z: number, r: number) { return this.site.at(this.site.dRoad, x, z) > r; }
}
const R1 = new THREE.Matrix4();
/** Glass of the towers: gold leads, champagne, rose, pearl and lagoon green answer. */
const GLASSES = ['#ffffff', '#ffffff', '#f3d6b0', '#f0b79a', '#dfe3e2', '#7fc4c0', '#ffffff', '#e9c9a6'];
const PEAKS: [number, number, number][] = [[-330, -520, 330], [-120, -1010, 300], [-420, 160, 260]];

export function populate(w: World, kit: Kit) {
  const { T, S, site, big, prop, veg, low, far, R } = w, fr = T.makeFrame(), hi = w.density;
    const taken: [number, number, number, number][] = [], lamp = (s: number, sd: number, off = 2.2) => { if (!taken.some(([q, side, len]) => side === sd && Math.abs(T.delta(q, s)) < len)) prop.put('lamp', w.side(s, sd, off, 0), WHITE(0.5), 45, 520); };
  const board = (s: number, sd: number, off = 1.7) => prop.put('board', w.side(s, sd, off, -0.1), WHITE(4 + R() * 0.99), 1e9, 420);
  const palm = (s: number, sd: number, off: number, h = 0, k = 1) => { if (R() > hi || taken.some(([q, side, len, o]) => side === sd && off < o && Math.abs(T.delta(q, s)) < len)) return; const a = R() < 0.72; veg.put(a ? 'palm_a' : 'palm_b', w.side(s, sd, off, h, { yaw: R() * 360, scale: k * (0.88 + R() * 0.3) }), WHITE(1 + R() * 0.99), 46, 800); };
  const flag = (s: number, sd: number, off: number) => prop.put('flag', w.side(s, sd, off, 0, { yaw: sd > 0 ? 180 : 0 }), WHITE(R() * 0.99), 1e9, 380);

  // ───────── A. grand boulevard ─────────
  const A0 = S('shellOut', 30) - T.length, A1 = S('t1'), start = S('start');
  const front = (s: number, hw: number): Pt[] => { const q = hw + QUAY; void s; return [
    { x: hw + 0.6, h: -0.55, m: STONE, abs: false }, { x: hw + 0.6, h: 0.10, m: STONE }, { x: hw + 4.4, h: 0.12, m: STONE, tag: 10 }, { x: hw + 4.4, h: 0.42, m: STONE }, { x: hw + 4.8, h: 0.42, m: GREEN }, { x: hw + 7.6, h: 0.50, m: GREEN }, { x: hw + 7.9, h: 0.42, m: STONE }, { x: hw + 7.9, h: 0.12, m: STONE },
    { x: q - 0.5, h: 0.12, m: STONE }, { x: q - 0.5, h: 0.34, m: IVORY }, { x: q + 0.35, h: 0.34, m: IVORY }, { x: q + 0.35, h: -0.25, m: STONE }, { x: q, h: -0.45, m: STONE }, { x: q, h: -14, m: STONE, abs: false }]; };
  const left = (width: number) => (s: number, hw: number): Pt[] => { void s; return [{ x: -hw - width, h: -1.2, m: STONE }, { x: -hw - width, h: 0.12, m: STONE }, { x: -hw - 0.6, h: 0.10, m: STONE }, { x: -hw - 0.6, h: -0.55 }]; };
  for (const [a, b] of [[Math.max(0, A0), A1 + 4], [T.length + A0, T.length]]) if (b > a) { w.sweep.run(a, b, 6, front, 150, false); w.sweep.run(a, b, 6, left(27), 150, false); }
  const bul = (s: number) => (s + T.length) % T.length;
  w.each(A0, S('t1x', 20), 6, (s) => prop.put('balustrade', w.at(bul(s), w.hw(bul(s)) + QUAY - 0.1, 0.34), WHITE(0.5), 40, 200));
  w.each(A0 + 20, A1 - 210, 13.5, (s) => palm(bul(s), 1, 6.2, 0.45));
  w.each(A0 + 26, S('t1x', -20), 40, (s) => lamp(bul(s), 1, 3.0));
  w.each(start - 110, start + 118, 12, (s) => flag(s, 1, 2.3)); w.each(start - 104, start + 100, 16, (s) => { board(s, 1, 1.6); });
  // grandstands on the city side, crowd added by life.ts from the same stations
  for (const s of STANDS(start)) big.put('stand', w.side(s, -1, 5.2, 0), WHITE(R() * 0.99), 110);
  big.put('gantry', w.at(start, 0, 0), WHITE(0.5)); prop.put('timing_tower', w.side(start - 33, 1, 5, 0, { yaw: 180 }), WHITE(0.5), 200); prop.put('timing_tower', w.side(start + 122, -1, 7, 0), WHITE(0.5), 200);
  // rib colonnade between the sun and the road: this is what flickers
  w.each(A1 - 196, A1 + 12, 11, (s, i) => big.put('sickle', w.side(s, 1, 3.4, 0, { scale: 1.08 + 0.1 * Math.sin(i * 0.7) }), WHITE(0.5), 140, 900));
  w.each(A1 - 196, A1 - 10, 22, (s) => { palm(s, 1, 9.5, 0.1); prop.put('planter', w.side(s + 11, 1, 9.6, 0.1, { yaw: 90 }), WHITE(0.5), 60, 260); });
  w.each(A0 + 4, start - 132, 14, (s) => { palm(bul(s), -1, 5.5 + 3 * R(), 0.1); }); w.each(A0 + 10, start - 132, 28, (s) => prop.put('planter', w.side(bul(s), -1, 3, 0.1, { yaw: 90 }), WHITE(0.5), 60, 260));
  w.each(start + 134, A1 + 40, 15, (s) => palm(s, -1, 6 + 4 * R(), 0.1)); w.each(start + 140, A1, 30, (s) => { prop.put('planter', w.side(s, -1, 3, 0.1, { yaw: 90 }), WHITE(0.5), 60, 260); lamp(s + 12, -1, 2.2); });
  big.put('arch_b', w.at(bul(A0 + 58), 0, 0), WHITE(0.5), 160); big.put('arch_a', w.at(start - 150, 0, 0), WHITE(0.5), 160); big.put('arch_b', w.at(A1 - 214, 0, 0, { scale: 1.02 }), WHITE(0.5), 160);
  // first row of the city: hanging gardens, one after another, never the same rhythm
  const row = ['terrace_a', 'terrace_d', 'terrace_b', 'terrace_a', 'terrace_c', 'terrace_d', 'terrace_b', 'terrace_a', 'terrace_d'];
  w.each(A0 - 150, A1 + 20, 74, (s, i) => big.put(row[i % row.length], w.side(bul(s), -1, 60 + (i % 3) * 7, -0.4, { yaw: 180 * (i % 2) + (R() - 0.5) * 24, scale: 0.92 + R() * 0.22 }), WHITE(R() * 0.99), 135));

  // ───────── B. marina sweeper ─────────
  w.sweep.run(A1 + 4, S('t1x', 34), 5, front, 150, false); w.sweep.run(A1 + 4, S('t1x', 60), 5, left(24), 150, false);
  w.each(A1 + 10, S('t1x', 30), 14, (s, i) => { palm(s, 1, 9, 0.45); if (i % 2) lamp(s, -1, 2.2); else palm(s, -1, 7, 0.1); });
  w.each(A1 + 14, S('t1x', -30), 10.6, (s) => board(s, -1, 1.5));
  big.put('arch_a', w.at(A1 + 62, 0, 0), WHITE(0.5), 160); big.put('arch_a', w.at(A1 + 142, 0, 0), WHITE(0.5), 160); big.put('arch_b', w.at(S('t1x', -18), 0, 0), WHITE(0.5), 160);
  w.each(A1 + 60, S('t1x', 60), 84, (s, i) => big.put(['terrace_b', 'terrace_a', 'terrace_d', 'terrace_a'][i % 4], w.side(s, -1, 56 + 8 * (i % 2), -0.4, { yaw: i * 70 }), WHITE(R() * 0.99), 135));

  // ───────── the city behind: three hills of towers, terraces run down between them ─────────
  const mids = ['terrace_a', 'terrace_c', 'terrace_b', 'terrace_d', 'tower_d', 'terrace_a'], talls = ['tower_a', 'tower_c', 'tower_b', 'tower_a', 'sail_a', 'tower_c'], placed: [number, number, number][] = [], glass = () => tint(GLASSES[Math.floor(R() * GLASSES.length)], R() * 0.99);
  T.frameAt(S('t1', 60), fr); const c0 = fr.pos.clone();
  for (let i = 0; i < 1400 && placed.length < 78 * (0.45 + hi * 0.55); i++) {
    const a = R() * Math.PI * 2, d = 90 + 1250 * Math.pow(R(), 1.5), x = c0.x - 60 + Math.cos(a) * d, z = c0.z + 200 + Math.sin(a) * d * 0.95; if (x < -690 || z < -1240 || z > 900) continue;
    if (site.at(site.land, x, z) < 34 || site.at(site.city, x, z) < 0.9 || !w.free(x, z, 52)) continue; let pk = 0; for (const [px, pz, r] of PEAKS) pk = Math.max(pk, Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / (r * r * 0.5)));
    const isT = R() < pk * 1.1 - 0.12, k = (isT ? talls : mids)[Math.floor(R() * 6)], r = isT ? 34 : 45;
    if (placed.some(([px, pz, pr]) => (px - x) ** 2 + (pz - z) ** 2 < (pr + r) ** 2) || nearRow(w, x, z)) continue; placed.push([x, z, r]);
    big.put(k, w.w(x, w.ground(x, z) - 1, z, R() * 360, 0.85 + R() * 0.35, isT ? 0.55 + pk * 0.95 + R() * 0.2 : 0.75 + R() * 0.4), glass(), 130);
  }
  // skyline across the water, in the haze: a few clusters with a clear summit, low rise between
  const lod = (n: string) => { const p = kit.get(n); return [p[2] ?? p[1]]; };
  for (const [cx, cz, n, sp, top] of [[620, -2050, 17, 330, 1.7], [-420, -2350, 15, 380, 1.35], [-1650, -900, 15, 420, 1.6], [-1750, 500, 11, 360, 1.15], [-900, 1750, 11, 360, 1.3]] as const) for (let i = 0; i < n * (0.4 + 0.6 * hi); i++) {
    const a = R() * 6.283, d = sp * Math.sqrt(R()) * 1.25, f = Math.exp(-(d * d) / (sp * sp * 0.42)), tall = R() < 0.25 + f * 0.6; far.put(lod(tall ? talls[Math.floor(R() * 6)] : mids[Math.floor(R() * 6)]), w.w(cx + Math.cos(a) * d * 1.5, 0, cz + Math.sin(a) * d * 0.8, R() * 360, 1.2 + R() * 0.7, tall ? 0.5 + f * top : 0.9 + R() * 0.6), glass(), 1e9);
  }
  for (const [x, z, r, h] of [[620, -2050, 560, 8], [-420, -2350, 620, 8], [-1650, -900, 640, 9], [-1750, 500, 560, 7], [-900, 1750, 560, 7]] as const) { const ring = (k: number, y: number) => Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * 6.2832, q = r * k * (1 + 0.16 * Math.sin(a * 3 + x) + 0.07 * Math.sin(a * 7)); return new V(x + Math.cos(a) * q * 1.35, y, z + Math.sin(a) * q * 0.85); }); w.sweep.loft([ring(1.02, -3), ring(1, h * 0.5), ring(0.96, h * 0.6), ring(0.5, h), ring(0.01, h * 1.4)], GREEN, 0, true); w.sweep.flush(); }
  for (let i = 0; i < 15; i++) { const a = 1.3 + (i / 15) * 2.7 + R() * 0.25, d = 2000 + 3600 * R(), k = 0.8 + 1.3 * R(); far.put(R() < 0.55 ? 'karst' : 'karst_b', w.w(900 + Math.sin(a) * d, -4, -100 - Math.cos(a) * d, R() * 360, k * 0.82, 1.15 + 1.0 * R()), WHITE(R()), 2600); }
  for (const [a, d, k] of [[0.62, 3900, 1.5], [0.80, 5200, 2.0], [1.24, 4600, 1.7], [0.42, 3000, 1.2]] as const) far.put('karst', w.w(900 + Math.sin(a) * d, -6, -100 - Math.cos(a) * d, a * 200, k), WHITE(0.3), 2600);

  // one landmark ahead of every sector: the Halo closes the view down the viaduct, three great sails stand over the way home
  big.put('halo', w.w(1236, 0, 1560, 12, 1.05), WHITE(0.35), 900); w.sweep.loft([[1.5, -3], [1.45, 4], [1.2, 6], [0.02, 7]].map(([k, y]) => Array.from({ length: 33 }, (_, i) => new V(1236 + Math.cos((i / 32) * 6.2832) * 92 * k, y, 1560 + Math.sin((i / 32) * 6.2832) * 64 * k))), GREEN, 0, true); w.sweep.flush();
  for (const [x, z, yaw, k, h] of [[-1210, 610, 100, 1.9, 1.15], [-1290, 720, 62, 1.5, 1.05], [-1270, 505, 138, 1.35, 0.95]] as const) { big.put('sail_b', w.w(x, 4, z, yaw, k, h), WHITE(0.5), 210); big.put('sail_base', w.w(x, 0, z, yaw, k), WHITE(0.5), 170); }

  // ───────── deck ribs and shade sails on the sunny flank: long shadows sweep over the road; balconies with people in the light opposite ─────────
  const SAILS = ['#f0704a', '#ffc06a', '#f7ead2', '#2a9d97'], sunSd = (s: number) => { T.frameAt(s, fr); return fr.r.x * 0.848 - fr.r.z * 0.53 > 0 ? 1 : -1; };
  const ribs = (s0: number, n: number, sd: number, step = 7.5) => { for (let i = 0; i < n; i++) { const q = i / Math.max(1, n - 1); taken.push([s0 + i * step, sd, 4.5, 7]); prop.put('fin', w.side(s0 + i * step, sd, 1.15, -0.1, { scale: 0.86 + 0.34 * Math.sin(Math.PI * (0.15 + 0.7 * q)) }), WHITE(0.5), 62, 620); } };
  const sails = (s0: number, n: number, sd: number, k = 0) => { for (let i = 0; i < n; i++) { taken.push([s0 + i * 13, sd, 11, 10]); prop.put('shade', w.side(s0 + i * 13, sd, 1.15, -0.1), tint(SAILS[(i + k) % 4], R() * 0.99), 60, 900); } };
  const run = (a: number, b: number, k0 = 0, gap = 26) => { let s = a, k = k0; while (s < b - 30) { const sd = sunSd(s); if (k % 3 === 2) { sails(s + 6, 3, sd, k); s += 39 + gap; } else { const n = Math.min(7, Math.floor((b - s) / 7.5)); ribs(s, n, sd); s += n * 7.5 + gap; } k++; } };
  run(S('t1x', 84), S('e1', 0), 0); run(S('e1', 40), S('helixIn', -20), 1); run(S('helixIn', 24), S('helixIn', 210), 0); run(S('helixIn', 330), S('helixIn', 386), 0); run(S('helixIn', 405), S('helixOut', 40), 3, 30); run(S('crest', 84), S('crest', 160), 0, 20); run(S('run', -76), S('jump.lip', -110), 2, 20);
  for (const [s, sd] of PODS(S)) big.put('pod', w.side(s, sd, 0.75, 0.1), WHITE(0.5), 60, 1100);

  // ───────── C. viaduct esses between the sail towers ─────────
  const C0 = S('t1x', 40), C1 = S('helixIn');
  w.each(C0 + 30, C1 + 20, 52, (s) => pier(w, s)); w.each(C0 + 10, C1, 34, (s, i) => lamp(s, i % 2 ? 1 : -1, 1.0));
  // ivory keel under every high deck, a light line along each edge
  const keel = (sd: number) => (s: number, hw: number): Pt[] => { const e = ss(C0 - 26, C0 + 6, s) * ss(S('jump.lip', -4), S('jump.lip', -40), s); return [{ x: sd * (hw + 0.55), h: -0.45, m: IVORY }, { x: sd * (hw + 1.25), h: -0.62, m: IVORY }, { x: sd * (hw + 1.3), h: -0.95, m: LAMP }, { x: sd * (hw + 1.22), h: -1.07, m: IVORY, tag: 20 }, { x: sd * hw * 0.62, h: -1.2 - 1.15 * e, m: IVORY, tag: 20, ao: 0.8 }, { x: sd * hw * 0.42, h: -1.25 - 1.25 * e, m: BRASS, ao: 0.8 }, { x: sd * hw * 0.39, h: -1.25 - 1.27 * e, m: IVORY, tag: 20, ao: 0.7 }, { x: 0, h: -1.3 - 1.5 * e, ao: 0.65 }]; };
  w.sweep.run(C0 - 26, S('jump.lip', -3), 5, keel(1), 130, true); w.sweep.run(C0 - 26, S('jump.lip', -3), 5, keel(-1), 130, false);
  w.each(S('esses', -10), S('helixIn', -20), 62, (s, i) => big.put(i % 3 === 1 ? 'arch_b' : 'arch_a', w.at(s, 0, 0, { yaw: i % 2 ? 180 : 0, scale: 0.98 }), WHITE(0.5), 170));
  for (const [m, d, sd, off, k, yaw, sc] of [['esses', 40, 1, 66, 'sail_a', 200, 1], ['e1', -10, -1, 62, 'sail_b', 40, 1.12], ['e1', 92, 1, 74, 'sail_b', 160, 1.05], ['e2', 30, -1, 78, 'sail_a', 20, 0.96], ['helixIn', -30, 1, 70, 'sail_b', 230, 0.9]] as const) {
    const s = S(m, d); T.frameAt(s, fr); const x = fr.pos.x + fr.r.x * sd * off, z = fr.pos.z + fr.r.z * sd * off; big.put('sail_base', w.w(x, 0, z, yaw), WHITE(0.5), 170); big.put(k, w.w(x, 6, z, yaw, sc), WHITE(0.5), 210);
  }
  w.each(S('e1', 20), S('e2', -20), 10.6, (s) => board(s, -1, 1.2));

  // ───────── D. the spire and its helix ─────────
  const H = helix(T, S); big.put('spire', w.w(H.x, 6, H.z, 20), WHITE(0.5), 260); big.put('spire_base', w.w(H.x, 0, H.z), WHITE(0.5), 300);
  w.each(S('helixIn', 30), S('helixOut', -10), 60, (s) => { T.frameAt(s, fr); const a = Math.atan2(-(fr.pos.z - H.z), fr.pos.x - H.x), hw = fr.width / 2, d = Math.hypot(fr.pos.x - H.x, fr.pos.z - H.z) - hw - 62; big.put('strut', w.w(H.x + Math.cos(a) * d, fr.pos.y - Math.abs(fr.r.y) * (hw + 1) - 0.15, H.z - Math.sin(a) * d, (a * 180) / Math.PI), WHITE(0.5), 260); });
  w.each(S('helixIn', 20), S('helixOut'), 30, (s) => lamp(s, -1, 1.0));
  for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, r = 58; veg.put('palm_a', w.w(H.x + Math.cos(a) * r, 2.6, H.z + Math.sin(a) * r, i * 77, 1.1), WHITE(1 + R() * 0.99), 46, 800); }

  // ───────── E. downhill, F. harbour jump ─────────
  for (const s of [S('crest', -46), S('crest', 62), S('crest', 170)]) big.put('pylon', w.at(s, 0, 0, { yaw: s > S('crest') ? 0 : 0 }), WHITE(0.5), 320);
  cables(w, [S('crest', -46), S('crest', 62), S('crest', 170)]);
  w.each(S('helixOut', 20), S('jump.lip', -10), 48, (s, i) => { if (Math.min(...[S('crest', -46), S('crest', 62), S('crest', 170)].map((q) => Math.abs(q - s))) > 14) pier(w, s); lamp(s, i % 2 ? 1 : -1, 1.0); });
  w.each(S('run', -60), S('jump.lip', -36), 10.6, (s) => { board(s, 1, 1.2); board(s, -1, 1.2); });
  big.put('tusk', w.at(S('jump.lip', -6), 0, 0), WHITE(0.5), 260); big.put('tusk', w.at(S('jump.land', 16), 0, 0, { yaw: 180 }), WHITE(0.5), 260); big.put('arch_b', w.at(S('jump.lip', -96), 0, 0), WHITE(0.5), 170);
  { T.frameAt(S('jump.land', 40), fr); const x = fr.pos.x + fr.r.x * -44, z = fr.pos.z + fr.r.z * -44; big.put('lighthouse', w.w(x, 1, z, 0, 1.15), WHITE(0.5), 300); for (let i = 0; i < 22; i++) { const a = R() * 6.28, r = 9 + R() * 14; prop.put('rock', w.w(x + Math.cos(a) * r, 0.2 + R() * 1.2, z + Math.sin(a) * r, R() * 360, 1 + R() * 1.6), WHITE(R()), 70, 700); } }

  bastion(w, S('jump.land', 1.5));

  // ───────── G. breakwater, trench, H. tunnel mouth ─────────
  const [t0, t1, t2, t3] = site.tun, wall = (a: number, b: number) => (s: number, hw: number, y: number): Pt[] => { const k = ss(a, a + 24, s) * ss(b + 0.1, b - 0.1, s), top = Math.max(y + 0.05, mix(y + 0.05, 4.2, k)); return [{ x: hw + 0.95, h: y - 3.4, abs: true, m: IVORY, tag: 200 }, { x: hw + 1.4, h: top, abs: true, m: IVORY }, { x: hw + 2.1, h: top + 0.35, abs: true, m: IVORY }, { x: hw + 3.8, h: top + 0.35, abs: true, m: STONE }, { x: hw + 11, h: top - 0.2, abs: true, m: STONE }, { x: hw + 11, h: top - 7, abs: true }]; };
  const mirror = (f: (s: number, hw: number, y: number) => Pt[]) => (s: number, hw: number, y: number) => f(s, hw, y).map((p) => ({ ...p, x: -p.x }));
  const wA = wall(S('landed', 20), t1 + 8), wB = (s: number, hw: number, y: number): Pt[] => { const k = ss(t3 + 26, t2 + 4, s), top = Math.max(y + 0.05, mix(y + 0.05, 5.6, k)); return [{ x: hw + 0.95, h: y - 3.4, abs: true, m: IVORY, tag: 200 }, { x: hw + 1.4, h: top, abs: true, m: IVORY }, { x: hw + 2.1, h: top + 0.35, abs: true, m: IVORY }, { x: hw + 3.8, h: top + 0.35, abs: true, m: STONE }, { x: hw + 11, h: top - 0.2, abs: true, m: STONE }, { x: hw + 11, h: top - 7, abs: true }]; };
  w.sweep.run(S('landed', 10), t1 + 6, 4, wA, 120, false); w.sweep.run(S('landed', 10), t1 + 6, 4, mirror(wA), 120, true); w.sweep.run(t2 - 6, t3 + 60, 4, wB, 120, false); w.sweep.run(t2 - 6, t3 + 60, 4, mirror(wB), 120, true);
  // fins and hanging gardens give the trench walls depth
  for (const [a, b, f] of [[S('landed', 26), t1 - 4, wA], [t2 + 4, t3 + 40, wB]] as const) {
    w.each(a, b, 5.2, (s, i) => { T.frameAt(s, fr); const hw = fr.width / 2, p = f(s, hw, fr.pos.y), top = p[1].h; if (top < fr.pos.y + 0.9) return; const at = (x: number, y: number, d: number) => new V(fr.pos.x + fr.r.x * x + fr.t.x * d, y, fr.pos.z + fr.r.z * x + fr.t.z * d);
      for (const sd of [-1, 1]) { const y0 = fr.pos.y - Math.abs(fr.r.y) * hw - 0.8, n = 6, L: THREE.Vector3[] = [], C: THREE.Vector3[] = [], Rr: THREE.Vector3[] = []; for (let k = 0; k <= n; k++) { const u = k / n, y = mix(y0, top + 0.5, u), o = hw + 0.95 + 0.45 * u - 0.30 - 0.42 * Math.pow(u, 3), tk = mix(0.34, 0.14, u); L.push(at(sd * (hw + 1.6), y, -tk)); C.push(at(sd * o, y, 0)); Rr.push(at(sd * (hw + 1.6), y, tk)); }
        w.sweep.loft([L, C, Rr], i % 4 === 0 ? BRASS : IVORY, 60, sd < 0);
        if (i % 4 === 2 && top > fr.pos.y + 2) { const o = (y: number) => hw + 0.90 + 0.45 * (y - fr.pos.y + 3.4) / (top - fr.pos.y + 3.4), y1 = fr.pos.y + 0.5, y2 = top - 0.5; w.sweep.loft([-0.11, 0.11].map((d) => [at(sd * o(y1), y1, 2.6 + d), at(sd * o(y2), y2, 2.6 + d)]), LAMP, 0, sd < 0); } }
      if (i % 5 === 4) w.sweep.flush(); }); w.sweep.flush();
    w.each(a + 8, b, 2.7, (s, i) => { T.frameAt(s, fr); const hw = fr.width / 2, p = f(s, hw, fr.pos.y); if (p[1].h < fr.pos.y + 1.2 || R() > hi) return; for (const sd of [-1, 1]) low.put((i >> 2) % 3 === 0 ? 'bush' : 'bush_f', w.at(s, sd * (hw + 2.7 + R() * 0.8), p[2].h - 0.1, { abs: true, yaw: R() * 360, scale: 1.0 + R() * 0.7 }), (i >> 2) % 3 === 1 ? tint('#ffd9ef', R() * 0.99) : WHITE(R() * 0.99), 40, 260); });
  }
  for (const [a, b, f] of [[S('landed', 40), t1 - 8, wA], [t2 + 8, t3 + 30, wB]] as const) w.each(a, b, 7.8, (s, i) => { T.frameAt(s, fr); const hw = fr.width / 2, p = f(s, hw, fr.pos.y), d = p[1].h - fr.pos.y; if (d < 2.4) return; for (const sd of [-1, 1]) if ((i + (sd > 0 ? 1 : 0)) % 3 !== 0) veg.put('vine', w.side(s, sd, 2.0, p[1].h + 0.1, { abs: true, scale: 0.8 + 0.12 * Math.min(4, d) + R() * 0.2 }), i % 2 ? WHITE(R() * 0.99) : tint('#ffd9ef', R() * 0.99), 60, 420); });
  for (let s = t1 - 22, i = 0; s > S('landed', 54); s -= 27, i++) big.put('louvre', w.at(s, 0, 0), WHITE(0.5), 70, 900); big.put('louvre', w.at(t2 + 26, 0, 0), WHITE(0.5), 70, 900); big.put('louvre', w.at(t2 + 52, 0, 0), WHITE(0.5), 70, 900);
  // light line at eye height leads into the dark
  const line = (sd: number) => (s: number, hw: number): Pt[] => { void s; return [{ x: sd * (hw + 0.98), h: 1.28, m: LAMP }, { x: sd * (hw + 0.99), h: 1.4, m: LAMP }]; };
  w.sweep.run(t0 - 30, t1, 4, line(1), 120); w.sweep.run(t0 - 30, t1, 4, line(-1), 120, true);
  big.put('portal', w.at(t1 + 1, 0, 0), WHITE(0.5), 150); big.put('portal', w.at(t2 - 1, 0, 0, { yaw: 180 }), WHITE(0.5), 150);
  w.each(S('jump.land', 60), t1 - 8, 15, (s, i) => { palm(s, i % 2 ? 1 : -1, 14 + 7 * R(), 0); if (i % 3 === 0) lamp(s, i % 2 ? -1 : 1, 2.2); }); w.each(S('jump.land', 70), t0 - 20, 10.6, (s, i) => { if (i % 5 < 3) board(s, 1, 1.6); });
  w.each(S('jump.land', 20), t1 + 10, 9, (s) => { for (const sd of [-1, 1]) { if (R() > 0.75 * hi + 0.2) continue; T.frameAt(s, fr); const o = sd * (fr.width / 2 + 19 + 9 * R()), x = fr.pos.x + fr.r.x * o, z = fr.pos.z + fr.r.z * o; prop.put('rock', w.w(x, Math.max(-0.6, w.ground(x, z) - 0.3), z, R() * 360, 0.6 + R() * 1.2), WHITE(R()), 60, 420); } });

  // ───────── I. exit, amphitheatre hairpin ─────────
  const hp = hairpin(T, S);
  for (let i = -8; i <= 8; i++) { const a = hp.a + (i * 11.25 * Math.PI) / 180; if (sunGap(a)) continue; // the arena opens towards the sun
    big.put(Math.abs(Math.atan2(Math.sin(a + 0.56), Math.cos(a + 0.56))) < 1.25 ? 'amphi_low' : 'amphi', w.w(hp.x + 0, hp.y - 0.6, hp.z, (-a * 180) / Math.PI, 1.06), WHITE(R() * 0.99), 170); }
  big.put('tide', w.w(hp.x, hp.y - 0.4, hp.z, 40, 1.25), WHITE(0.5), 260);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, r = 33 + 5 * (i % 2); palmAt(w, hp.x + Math.cos(a) * r, hp.z + Math.sin(a) * r, 1); }
  w.each(S('hairA', 4), S('hairX', -10), 10.6, (s) => board(s, -1, 1.4)); w.each(S('hairA', 6), S('hairX'), 26, (s) => { lamp(s, 1, 2.0); flag(s + 9, 1, 2.6); });
  w.each(t3 + 30, S('hairA', 30), 13, (s, i) => { palm(s, i % 2 ? 1 : -1, 6 + 5 * R(), -0.6); });
  big.put('arch_a', w.at(S('hairA', -14), 0, 0), WHITE(0.5), 170); big.put('arch_b', w.at(S('hairX', 34), 0, 0), WHITE(0.5), 170);

  // ───────── J. garden canyon ─────────
  for (const sd of [-1, 1]) for (let s = S('canyon', 14); s < S('canyonX', 6);) { const k = T.frameAt(s, fr).kappa * -sd, o = fr.width / 2 + 4.6; big.put('garden_wall', w.side(s, sd, 4.6 + 0.5 * Math.sin(s * 0.05), -0.75), WHITE(R() * 0.99), 75, 900); s += 17 / Math.max(0.72, 1 + k * o * 1.05); }
  w.each(S('canyon', 22), S('canyonX', 2), 11.5, (s) => big.put('cage', w.at(s, 0, 0), WHITE(0.5), 90)); ridge(w, S('canyon', 17), S('canyonX', 7)); w.each(S('canyon', 18), S('canyonX'), 24, (s, i) => prop.put('planter', w.side(s, i % 2 ? 1 : -1, 1.7, -0.1, { yaw: 90 }), WHITE(0.5), 50, 200));
  const ledge = (sd: number) => (s: number, hw: number): Pt[] => { void s; return [{ x: sd * (hw + 0.6), h: -0.5, m: IVORY }, { x: sd * (hw + 0.6), h: 0.14, m: STONE }, { x: sd * (hw + 6.5), h: 0.18, m: STONE }]; };
  for (const [a, b] of [[S('canyon', 4), S('canyonX', 14)]]) { w.sweep.run(a, b, 5, ledge(1), 150, false); w.sweep.run(a, b, 5, ledge(-1), 150, true); }

  // ───────── K. palm promenade, two lanes ─────────
  const K0 = S('split', 24), K1 = S('splitX', -14);
  w.each(K0, K1, 13, (s) => { const a = R() < 0.8; veg.put(a ? 'palm_a' : 'tree', w.at(s, 0, 0.8, { yaw: R() * 360, scale: a ? 1.0 : 0.8 }), WHITE(1 + R() * 0.99), 70, 900); });
  const pool = (sd: number) => (s: number, hw: number): Pt[] => { const u = ss(K0 + 4, K0 + 5, s) * ss(K1 - 4, K1 - 5, s); void u; return [{ x: sd * (hw + 0.6), h: -0.5, m: STONE }, { x: sd * (hw + 0.6), h: 0.12, m: STONE }, { x: sd * (hw + 2.6), h: 0.12, m: IVORY }, { x: sd * (hw + 2.6), h: 0.45, m: IVORY }, { x: sd * (hw + 3.1), h: 0.45, m: IVORY }, { x: sd * (hw + 3.1), h: 0.22, m: WATER }, { x: sd * (hw + 8.6), h: 0.22, m: IVORY }, { x: sd * (hw + 8.6), h: 0.45, m: IVORY }, { x: sd * (hw + 9.1), h: 0.45, m: IVORY }, { x: sd * (hw + 9.1), h: 0.12, m: STONE }, { x: sd * (hw + 14), h: 0.12, m: STONE }, { x: sd * (hw + 14), h: -1.6, m: STONE }]; };
  w.sweep.run(K0 - 10, K1 + 10, 6, pool(1), 150, false); w.sweep.run(K0 - 10, K1 + 10, 6, pool(-1), 150, true);
  w.each(K0, K1, 15, (s, i) => { for (const sd of [-1, 1]) { palm(s, sd, 11.6, 0.12, 1.08); if (i % 3 === 0) lamp(s + 6, sd, 1.6); if (i % 3 === 1) flag(s + 4, sd, 1.9); } });
  for (const [d, sd, off] of [[40, 1, 48], [150, 1, 52], [92, -1, 46], [214, -1, 50]] as const) { const s = S('split', d); T.frameAt(s, fr); const x = fr.pos.x + fr.r.x * sd * (fr.width / 2 + off), z = fr.pos.z + fr.r.z * sd * (fr.width / 2 + off); big.put('pavilion', w.w(x, Math.max(1.5, w.ground(x, z)) - 0.3, z, R() * 360, 1.05), WHITE(0.5), 150); }
  big.put('arch_b', w.at(S('split', 6), 0, 0, { scale: 1.16 }), WHITE(0.5), 170); big.put('arch_b', w.at(S('splitX', 14), 0, 0, { scale: 1.08 }), WHITE(0.5), 170); big.put('arch_a', w.at(S('split', 130), 0, 0, { scale: 1.2 }), WHITE(0.5), 170);

  // ───────── L. beach esses, causeway ─────────
  run(S('h2', 30), S('h2', 104), 1, 20); run(S('cause', -214), S('cause', -14), 2, 34); run(S('causeX', 6), S('shellIn', -26), 0, 24); run(S('h1', 66), S('h2', -20), 2, 16);
  w.each(S('home', 6), S('h2', 30), 12, (s, i) => { palm(s, i % 2 ? 1 : -1, 5 + 7 * R(), -0.7); if (i % 3 === 0) lamp(s, i % 2 ? -1 : 1, 1.4); }); w.each(S('home', 10), S('h1', -14), 10.6, (s) => board(s, -1, 1.4)); w.each(S('h1', 74), S('h2', -10), 10.6, (s) => board(s, 1, 1.4));
  big.put('arch_a', w.at(S('h1', 20), 0, 0), WHITE(0.5), 170);
  for (const [n, m, d, sd, off, k] of [['terrace_d', 'splitX', 30, 1, 62, 1], ['pavilion', 'home', 60, -1, 48, 1.1], ['terrace_d', 'home', 120, -1, 74, 1.05], ['pavilion', 'h1', 40, 1, 52, 1.1], ['terrace_a', 'h1', 96, 1, 84, 0.8], ['terrace_d', 'h1', 120, -1, 66, 0.95], ['pavilion', 'h2', 4, 1, 50, 1]] as const) { const s = S(m, d); T.frameAt(s, fr); const o = sd * (fr.width / 2 + off), x = fr.pos.x + fr.r.x * o, z = fr.pos.z + fr.r.z * o; if (w.free(x, z, 30)) big.put(n, w.w(x, Math.max(1.6, w.ground(x, z)) - 0.5, z, R() * 360, k), WHITE(R() * 0.99), 135); }
  const cw0 = S('h2', 24), cw1 = S('shellIn', 6), body = (s: number, hw: number, y: number): Pt[] => { const arch = Math.abs(((s / 13) % 1) - 0.5) * 2, lo = Math.max(-2.2, y - 1.7 - 3.4 * Math.pow(arch, 5)); return [{ x: hw + 0.5, h: -0.5, m: IVORY }, { x: hw + 1.6, h: -0.35, m: IVORY }, { x: hw + 1.9, h: -0.75, m: IVORY }, { x: hw + 1.1, h: -1.5, m: IVORY }, { x: hw + 0.5, h: lo, abs: true, m: IVORY, ao: 0.5 }, { x: 0, h: lo - 0.2, abs: true, ao: 0.4 }]; };
  w.sweep.run(cw0, cw1, 1.6, body, 110, true); w.sweep.run(cw0, cw1, 1.6, mirror(body), 110, false);
  w.each(cw0 + 10, cw1 - 10, 38, (s, i) => lamp(s, i % 2 ? 1 : -1, 1.0)); for (const [m, d] of [['bridge', -30], ['bridge', 30], ['cause', -210], ['h2', 110]] as const) big.put(d % 60 === 30 ? 'arch_a' : 'arch_b', w.at(S(m, d), 0, 0), WHITE(0.5), 170);
  for (const [m, d, sd, off] of [['h2', 60, 1, 34], ['h2', 96, 1, 42], ['h2', 150, -1, 36], ['h2', 190, -1, 44], ['cause', -170, 1, 32], ['cause', -96, -1, 34], ['cause', -60, -1, 42], ['bridge', 50, 1, 36], ['causeX', 20, 1, 34], ['causeX', 60, 1, 44], ['causeX', 40, -1, 36]] as const) { const s = S(m, d); T.frameAt(s, fr); const x = fr.pos.x + fr.r.x * sd * off, z = fr.pos.z + fr.r.z * sd * off; big.put('villa', w.w(x, 4.4, z, (Math.atan2(-fr.r.x * -sd, -fr.r.z * -sd) * 180) / Math.PI, 1.15), WHITE(0.5), 130, 1400); }
  w.each(S('bridge', -92), S('bridge', 96), 13.4, (s, i) => big.put('sickle', w.side(s, 1, 2.2, -0.2, { scale: 0.92 + 0.22 * Math.sin((i / 14) * Math.PI) }), WHITE(0.5), 140, 900));
  w.each(S('h2', 120), S('cause', -220), 12, (s) => flag(s, 1, 1.6)); w.each(S('causeX', 10), cw1 - 20, 12, (s) => flag(s, -1, 1.6)); w.each(S('cause', -200), S('cause', -30), 10.6, (s) => board(s, -1, 1.2));
  w.each(S('home', 4), S('h2', -4), 10, (s) => palm(s, sunSd(s), 3.6 + 1.6 * R(), -0.7, 1.05));
  // sand islands: villas on stilts, palms, rocks
  ISLES.forEach(([x, z, a, b, r], i) => {
    const cs = Math.cos((r * Math.PI) / 180), sn = Math.sin((r * Math.PI) / 180), n = Math.round(a * b * 0.012 * hi) + 5;
    for (let k = 0; k < n; k++) { const u = (R() * 2 - 1) * 0.8, v = (R() * 2 - 1) * 0.6, px = x + u * a * cs - v * b * sn, pz = z + u * a * sn + v * b * cs, y = w.ground(px, pz); if (y > 0.9 && w.free(px, pz, 5)) { if (R() < 0.12) low.put('bush_f', w.w(px, y, pz, R() * 360, 1.5 + R()), WHITE(R() * 0.99), 60, 300); else palmAt(w, px, pz, 0.9 + R() * 0.35); } }
    for (let k = 0; k < 3; k++) { const an = R() * 6.28, px = x + Math.cos(an) * (a + 9) * cs - Math.sin(an) * (b + 9) * sn, pz = z + Math.cos(an) * (a + 9) * sn + Math.sin(an) * (b + 9) * cs; if (w.free(px, pz, 26) && w.ground(px, pz) < 0.4 && i < 12) big.put('villa', w.w(px, 4.6, pz, R() * 360, 1.1), WHITE(0.5), 130, 1400); }
  });

  // ───────── planting on every green slope ─────────
  const n = Math.round(3000 * hi); let made = 0;
  for (let i = 0; i < n * 4 && made < n; i++) {
    const x = mix(1030, 2130, R()), z = mix(80, 640, R()), y = w.ground(x, z); if (y < 1.3 || site.at(site.dRoad, x, z) < 7.5) continue; const l = site.at(site.land, x, z), f = fbm2(x * 0.02 + 3, z * 0.02), s = site.at(site.sRoad, x, z);
    if (s > S('hairA', -10) && s < S('hairX', 10) && site.at(site.dRoad, x, z) < 56) continue; if (s > S('canyon') && s < S('canyonX', 20) && site.at(site.dRoad, x, z) < 13) continue; if (Math.hypot(x - hp.x, z - hp.z) < 118) continue;
    const yN = w.ground(x + 3, z), sl = Math.abs(yN - y) / 3; if (sl > 0.9) continue; made++;
    const q = R(); if (l < 12) { if (q < 0.55) palmAt(w, x, z, 0.8 + R() * 0.45); else if (q < 0.7) prop.put('rock', w.w(x, y - 0.4, z, R() * 360, 0.4 + R() * 0.8), WHITE(R()), 50, 300); continue; }
    if (f > 0.52 ? q < 0.42 : q < 0.14) veg.put('tree', w.w(x, y - 0.2, z, R() * 360, 0.75 + R() * 0.6), R() < 0.42 ? WHITE(1 + R() * 0.99) : tint(R() < 0.5 ? '#f3c14a' : '#e9d9ff', 1 + R() * 0.99), 55, 800); else if (q < 0.55) palmAt(w, x, z, 0.8 + R() * 0.45); else low.put(R() < 0.4 ? 'bush_f' : 'bush', w.w(x, y - 0.1, z, R() * 360, 1.4 + R() * 1.8), R() < 0.5 ? WHITE(R() * 0.99) : tint('#ffd9ef', R() * 0.99), 40, 300);
  }
  // flower beds follow the road through the gardens
  for (const [a, b, off] of [[S('out', 0), S('hairA', -4), 3.4], [S('hairX', 6), S('canyon', 0), 3.4], [S('splitX', 0), S('h2', 20), 3.6]] as const) w.each(a, b, 3.1, (s, i) => { for (const sd of [-1, 1]) { if (R() > hi) continue; const m = Math.floor(i / 9 + (sd > 0 ? 0 : 2)) % 4; low.put(m === 1 ? 'bush' : 'bush_f', w.side(s, sd, off + R() * 1.2, -0.7, { yaw: R() * 360, scale: 1.1 + R() * 0.7 }), m === 0 ? WHITE(R() * 0.99) : tint(['#ffffff', '#ffd9ef', '#ffcf6a', '#fff4e0'][m], R() * 0.99), 34, 230); } });
  // city greens
  for (let i = 0; i < 520 * hi; i++) { const x = mix(-330, 460, R()), z = mix(-900, 380, R()); if (site.at(site.city, x, z) < 0.95 || site.at(site.land, x, z) < 22 || !w.free(x, z, 30)) continue; if (R() < 0.6) palmAt(w, x, z, 1); else veg.put('tree', w.w(x, w.ground(x, z), z, R() * 360, 0.9 + R() * 0.5), WHITE(1 + R() * 0.99), 55, 800); }
  shell(w); void DARK; void FACADE; void TRIM; void WOOD;
}

const palmAt = (w: World, x: number, z: number, k: number) => { const y = w.ground(x, z); if (y < 0.7) return; w.veg.put(w.R() < 0.5 ? 'palm_a' : 'palm_b', w.w(x, y - 0.2, z, w.R() * 360, k), WHITE(1 + w.R() * 0.99), 46, 800); };
const nearRow = (w: World, x: number, z: number) => { const d = w.site.at(w.site.dRoad, x, z); return d < 100 && w.site.at(w.site.sRoad, x, z) < w.S('t1x', 80); };
/** The amphitheatre leaves a gate where the low sun comes in. */
export const sunGap = (a: number) => Math.abs(Math.atan2(Math.sin(a + 0.56), Math.cos(a + 0.56))) < 0.52;
export const STANDS = (start: number) => Array.from({ length: 11 }, (_, i) => start - 108 + i * 18.2);

/** Spectator balconies: station and side. life.ts fills them. */
export const PODS = (S: Station): [number, number][] => [[S('t1x', 66), 1], [S('esses', 60), 1], [S('e1', 96), -1], [S('essesX', 40), 1], [S('helixIn', 70), 1], [S('helixIn', 250), -1], [S('helixIn', 420), 1], [S('helixIn', 610), 1], [S('crest', 24), 1], [S('crest', 116), 1], [S('crest', 208), 1], [S('run', 10), 1], [S('h2', 70), -1], [S('h2', 150), -1], [S('cause', -226), -1], [S('cause', -18), -1], [S('bridge', 0), -1], [S('causeX', 36), -1], [S('causeX', 96), -1]];

function pier(w: World, s: number) {
  const f = w.T.frameAt(s, w.T.makeFrame()), dip = -Math.abs(f.r.y) * Math.min(9.6, f.width / 2) - 1.1, y = f.pos.y; if (y < 9) return; const m = w.at(s, 0, dip).clone(), e = m.elements, x = e[12], z = e[14]; if (w.site.at(w.site.h, x, z) > y - 9 || !clearBelow(w, s)) return;
  w.big.put('pier_top', m, WHITE(0.5), 120); const top = y + dip - 14; if (top > 1) w.big.put('pier_shaft', w.at(s, 0, dip - 14, { sy: top - 0.2 }), WHITE(0.5), 200); w.big.put('pier_foot', w.at(s, 0, Math.min(0, top), { abs: true }), WHITE(0.5), 120);
}
/** No pier may land on a lower road. */
function clearBelow(w: World, s: number) { const f = w.T.frameAt(s, w.T.makeFrame()), g = w.T.makeFrame(); for (let q = 0; q < w.T.length; q += 6) { if (Math.abs(w.T.delta(q, s)) < 60) continue; w.T.frameAt(q, g); if (g.pos.y < f.pos.y && Math.hypot(g.pos.x - f.pos.x, g.pos.z - f.pos.z) < 20) return false; } return true; }

export function helix(T: TrackRuntime, S: Station) { const f = T.makeFrame(); let x = 0, z = 0, n = 0; const a = S('helixIn', 60), L = (S('helixOut', -60) - a) / 1.0; for (let i = 0; i < 200; i++) { T.frameAt(a + (L * i) / 200, f); const k = 1 / Math.max(1e-4, Math.abs(f.kappa)); x += f.pos.x + f.r.x * Math.sign(f.kappa) * k; z += f.pos.z + f.r.z * Math.sign(f.kappa) * k; n++; } return { x: x / n, z: z / n }; }
export function hairpin(T: TrackRuntime, S: Station) { const f = T.makeFrame(), m = (S('hairA') + S('hairX')) / 2; T.frameAt(m, f); const R = 1 / Math.abs(f.kappa), sg = Math.sign(f.kappa), x = f.pos.x + f.r.x * sg * R, z = f.pos.z + f.r.z * sg * R; return { x, z, y: f.pos.y, r: R, a: Math.atan2(f.pos.z - z, f.pos.x - x) }; }

/** Half-round bastion the jump lands on: scalloped ivory steps going down to the sea. */
function bastion(w: World, s: number) {
  const f = w.T.frameAt(s, w.T.makeFrame()), a = f.width / 2 + 9.5, b = 17, y = f.pos.y, n = 72, X = f.r.clone().setY(0).normalize(), F = f.t.clone().setY(0).normalize();
  const steps: [number, number, number, number?][] = [[-a, -0.62, STONE], [0, -0.62, IVORY], [0.35, -0.8, IVORY], [0.35, -1.2, LAMP], [0.33, -1.32, IVORY, 1], [0.0, -2.3, STONE], [3.4, -2.35, IVORY], [3.7, -2.5, IVORY, 1], [3.3, -4.6, STONE], [7.6, -4.65, IVORY], [7.9, -4.8, IVORY, 1], [7.4, -14, STONE]];
  const ring = ([o, h, , sc]: [number, number, number, number?]) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * Math.PI, k = o + (sc ? 0.42 * Math.abs(Math.sin(t * 18)) - 0.2 : 0), q = o < -5 ? 0.02 : 1; return f.pos.clone().addScaledVector(X, Math.cos(t) * (q * a + (o < -5 ? 0 : k))).addScaledVector(F, 3 - Math.sin(t) * (q * b + (o < -5 ? 0 : k))).setY(y + h); });
  for (let i = 0; i + 1 < steps.length; i++) { const lo = steps[i + 1]; w.sweep.loft([ring(steps[i]), ring(lo)], steps[i][2] as number, 0, false); }
  w.sweep.flush();
}

/** Backbone of the garden canyon, one curve over all ribs. */
function ridge(w: World, a: number, b: number) {
  const f = w.T.makeFrame(), n = Math.round((b - a) / 3), rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= n; i++) { w.T.frameAt(mix(a, b, i / n), f); const X = f.r.clone().setY(0).normalize(), e = i === 0 || i === n ? 0.1 : 0.46; rows.push(Array.from({ length: 11 }, (_, k) => { const t = (k / 10) * 6.28318; return f.pos.clone().addScaledVector(X, Math.cos(t) * e).add(new V(0, 16.95 + Math.sin(t) * e * 1.15, 0)); })); }
  w.sweep.loft(rows, IVORY, 40, true); w.sweep.flush();
}

/** The Shell: a fluted ivory conch that carries the wall-ride and curls over it. Lofted along the banked road. */
function shell(w: World) {
  const { T, S } = w, s0 = S('shellIn', 26), s1 = S('shellOut', -26), f = T.makeFrame(), n = 150, chunk = 15, rows: THREE.Vector3[][] = [], back: THREE.Vector3[][] = [], lip: THREE.Vector3[] = [], lipR: number[] = [];
  const pt = (x: number, h: number) => new V(f.pos.x + f.r.x * x + f.u.x * h, f.pos.y + f.r.y * x + f.u.y * h, f.pos.z + f.r.z * x + f.u.z * h);
  for (let i = 0; i <= n; i++) {
    const g = i / n, s = mix(s0, s1, g); T.frameAt(s, f); const hw = f.width / 2, e = Math.pow(Math.sin(Math.PI * Math.min(1, g * 0.94 + 0.02)), 0.75), grow = e * (0.72 + 0.5 * g), R = 3 + 25 * grow, turn = 0.5 + 2.15 * Math.min(1, grow), fl = Math.abs(Math.sin((g * n * Math.PI) / 7.5)), row: THREE.Vector3[] = [], bk: THREE.Vector3[] = [];
    const edge = -hw - 0.75; row.push(pt(edge, -0.9), pt(edge, -0.1)); // rises from the outer edge and rolls inwards, the flutes deepen towards the lip
    for (let j = 0; j <= 20; j++) { const q = j / 20, a = q * turn, r = R * (1 - 0.30 * q * Math.min(1, grow)), d = (fl - 0.5) * (1.5 + 1.3 * q) * Math.min(1, grow * 1.6); row.push(pt(edge - 0.3 - Math.sin(a) * (r - d) * 1.12, (1 - Math.cos(a)) * (r - d) * 0.98)); }
    for (let j = 20; j >= 0; j--) { const q = j / 20, a = q * turn, r = R * (1 - 0.30 * q * Math.min(1, grow)), d = (fl - 0.5) * (1.5 + 1.3 * q) * Math.min(1, grow * 1.6), th = mix(2.6, 0.35, Math.pow(q, 0.7)); bk.push(pt(edge - 0.3 - Math.sin(a) * (r - d + th) * 1.12, (1 - Math.cos(a)) * (r - d) * 0.98 - Math.cos(a) * th)); }
    const under = pt(-hw * 0.4, -5.5 - 3 * grow), foot = pt(hw + 1.2, -4 - 2 * grow); bk.push(under, foot, new V(foot.x, Math.min(foot.y - 1, -5), foot.z)); rows.push(row); back.push(bk); lip.push(row[row.length - 1].clone().lerp(bk[0], 0.5)); lipR.push(0.32 + 0.5 * grow);
  }
  for (let a = 0; a < n; a += chunk) {
    w.sweep.loft(rows.slice(a, a + chunk + 1), IVORY, 130, false, (i, j) => [j * 1.6, (a + i) * 3.2 * 0.8], (i, j) => { const v = Math.abs(Math.sin(((a + i) * Math.PI) / 7.5)); return (0.30 + 0.70 * Math.pow(v, 0.6)) * Math.min(1, 0.5 + j * 0.07); }); w.sweep.loft(back.slice(a, a + chunk + 1), IVORY, 60, false, (i, j) => [j * 1.6, (a + i) * 3.2 * 0.8]);
    const seg = lip.slice(a, a + chunk + 1); w.sweep.loft(seg.map((c, i) => { const p = lip[Math.min(n, a + i + 1)].clone().sub(lip[Math.max(0, a + i - 1)]).normalize(), u = new V().crossVectors(p, UP).normalize(), v = new V().crossVectors(u, p); return [0, 1, 2, 3, 4, 5, 6, 7, 0].map((k) => c.clone().addScaledVector(u, lipR[a + i] * Math.cos(k * 0.7854)).addScaledVector(v, lipR[a + i] * Math.sin(k * 0.7854))); }), BRASS); w.sweep.flush();
  }
  for (let i = 0; i <= n; i += 7.5) { const k = Math.min(n, Math.round(i)), r = rows[k]; if (k < 6 || k > n - 6) continue; const t = rows[Math.min(n, k + 1)][8].clone().sub(rows[Math.max(0, k - 1)][8]).normalize(); w.sweep.loft([-1, 1].map((sd) => r.slice(1).map((p, j) => { const c = r[Math.min(r.length - 1, j + 2)].clone().sub(r[j]).normalize(), nn = new V().crossVectors(t, c).normalize(); return p.clone().addScaledVector(t, sd * 0.16 * (1 - (j / 22) * 0.6)).addScaledVector(nn, 0.12); })), k % 15 === 0 ? LAMP : BRASS); if (k % 15 === 0) w.sweep.flush(); }
  w.sweep.flush();
}

/** Stay cables of the downhill viaduct. */
function cables(w: World, at: number[]) {
  const f = w.T.makeFrame(), top = new V(), p = new V();
  for (const s of at) { w.T.frameAt(s, f); top.copy(f.pos); top.y += 56; for (const sd of [-1, 1]) for (const d of [-44, -34, -24, 24, 34, 44]) { w.T.toWorld(s + d, sd * (w.hw(s + d) + 1.75), -0.3, p); const a = top.clone().setY(top.y - (44 - Math.abs(d)) * 0.35), n = p.clone().sub(a).normalize(), u = new V().crossVectors(n, UP).normalize(), v = new V().crossVectors(u, n); w.sweep.loft([a, p.clone()].map((c) => [0, 1, 2, 3, 0].map((q) => c.clone().addScaledVector(u, 0.09 * Math.cos(q * 1.5708)).addScaledVector(v, 0.09 * Math.sin(q * 1.5708)))), TRIM); } w.sweep.flush(); }
}
