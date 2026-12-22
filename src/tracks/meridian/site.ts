/**
 * The ground plan of the bay: one height field for land and sea bed, built from the track itself plus a few shapes.
 * Everything else reads it: the land mesh, the sea (depth colour, foam, where to cut the tunnel out), planting and placement.
 */
import type { TrackRuntime } from '../../core/types';

export const X0 = -700, Z0 = -1250, NX = 641, NZ = 441, CELL = 5;
export const W = (NX - 1) * CELL, D = (NZ - 1) * CELL;
export const TUBE_R = 13.4, TUBE_Y = 2.6;

const fract = (v: number) => v - Math.floor(v);
export const hash2 = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const TAB = new Float32Array(65536); for (let i = 0; i < 65536; i++) TAB[i] = hash2(i & 255, i >> 8);
const len = (a: number, b: number) => Math.sqrt(a * a + b * b);
export function noise2(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), i0 = i & 255, i1 = (i + 1) & 255, j0 = (j & 255) << 8, j1 = ((j + 1) & 255) << 8;
  const a = TAB[i0 | j0], b = TAB[i1 | j0], c = TAB[i0 | j1], d = TAB[i1 | j1];
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export const fbm2 = (x: number, y: number) => noise2(x, y) * 0.55 + noise2(x * 2.1 + 5, y * 2.1 + 9) * 0.29 + noise2(x * 4.3 + 1, y * 4.3 + 7) * 0.16;
export const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Site {
  /** Height of land (> 0) or sea bed (< 0) per grid node. */
  h: Float32Array;
  /** Metres inside the land (> 0) or from the shore (< 0). */
  land: Float32Array;
  /** Metres from the edge of the nearest road, its height and station (1e3 when farther than 60 m). */
  dRoad: Float32Array; yRoad: Float32Array; sRoad: Float32Array;
  /** < 0 where the sea surface is cut away (trench, tunnel). */
  cut: Float32Array;
  /** 1 = city paving, 0 = nature. */
  city: Float32Array;
  at(f: Float32Array, x: number, z: number): number;
  /** Stations of the tunnel: trench start, tube start, tube end, trench end. */
  tun: [number, number, number, number];
}

type P2 = [number, number];
function polySdf(p: P2[], x: number, z: number) { // > 0 inside
  let d = 1e12, s = -1;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ex = p[j][0] - p[i][0], ez = p[j][1] - p[i][1], wx = x - p[i][0], wz = z - p[i][1], t = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez))), bx = wx - ex * t, bz = wz - ez * t;
    d = Math.min(d, bx * bx + bz * bz);
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) s = -s;
  }
  return s * Math.sqrt(d);
}

/** Sand islands in the lagoon: x, z, half length, half width, rotation (deg), height. */
export const ISLES: [number, number, number, number, number, number][] = [
  [560, -60, 74, 36, 25, 2.6], [430, 60, 38, 22, -40, 1.8], [690, 90, 60, 26, -15, 2.2], [640, 262, 74, 20, 6, 2.0], [470, 396, 66, 20, 14, 1.9], [300, 180, 44, 24, 60, 2.1], [830, 415, 60, 24, 24, 2.4], [330, -150, 30, 18, 10, 1.5],
  [1390, 96, 80, 30, -14, 3.0], [1200, -180, 58, 30, 70, 2.6], [1500, 700, 130, 46, 8, 3], [900, 640, 90, 34, -12, 2.6], [2180, 560, 120, 50, 40, 5],
];

export function buildSite(T: TrackRuntime, S: (mark: string, m?: number) => number): Site {
  const N = NX * NZ, h = new Float32Array(N), land = new Float32Array(N).fill(-1e4), dRoad = new Float32Array(N).fill(1e3), yRoad = new Float32Array(N), sRoad = new Float32Array(N), cut = new Float32Array(N).fill(60), city = new Float32Array(N);
  const hug = new Float32Array(N).fill(1e3), brk = new Float32Array(N).fill(1e3), brkY = new Float32Array(N);
  const fr = T.makeFrame(), stamp = (x: number, z: number, r: number, f: (k: number, dx: number, dz: number) => void) => {
    const i0 = Math.max(0, Math.ceil((x - r - X0) / CELL)), i1 = Math.min(NX - 1, Math.floor((x + r - X0) / CELL)), j0 = Math.max(0, Math.ceil((z - r - Z0) / CELL)), j1 = Math.min(NZ - 1, Math.floor((z + r - Z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * NX + i, X0 + i * CELL - x, Z0 + j * CELL - z);
  };
  const tun: Site['tun'] = [S('mouth', -232), S('mouth', -60), S('out', -60), S('out', -30)];
  const gA = S('out', -20), gB = S('h2', 40), bA = S('jump.land'), bB = S('mouth', -26);
  for (let s = 0; s < T.length; s += 2.5) {
    T.frameAt(s, fr); const { x, z } = fr.pos, hw = fr.width / 2, y = fr.pos.y - Math.abs(fr.r.y) * hw * 0.9, fx = fr.t.x, fz = fr.t.z;
    const side = (dx: number, dz: number) => Math.abs(-dx * fz + dz * fx), along = (dx: number, dz: number) => dx * fx + dz * fz;
    stamp(x, z, 62, (k, dx, dz) => {
      if (Math.abs(along(dx, dz)) > 6) return; const d = Math.max(side(dx, dz) - hw, -hw);
      // two roads above each other: the lower one shapes the ground
      if (d < dRoad[k] - (y > yRoad[k] + 8 && dRoad[k] < 14 ? 100 : 0)) { dRoad[k] = d; yRoad[k] = y; sRoad[k] = s; }
    });
    if (s > tun[0] && s < tun[3]) {
      const open = s < tun[1] || s > tun[2], c = -(fr.pos.y + TUBE_Y), half = open ? hw + 1.75 : Math.abs(c) < TUBE_R ? Math.sqrt(TUBE_R * TUBE_R - c * c) - 0.2 : -1;
      if (half > 0) stamp(x, z, 30, (k, dx, dz) => { if (Math.abs(along(dx, dz)) < 7) cut[k] = Math.min(cut[k], side(dx, dz) - half); });
    }
    if (s > gA && s < gB && s % 5 === 0) stamp(x, z, 200, (k, dx, dz) => { hug[k] = Math.min(hug[k], len(dx, dz)); });
    if (s > bA && s < bB) stamp(x, z, 90, (k, dx, dz) => { const d = len(dx, dz); if (d < brk[k]) { brk[k] = d; brkY[k] = y; } });
  }
  // the city: its water front is the promenade edge itself
  const edge: P2[] = []; const v = { x: 0, y: 0, z: 0 } as never as import('three').Vector3;
  for (let s = -8; s <= S('t1x', 34); s += 24) { T.frameAt(s, fr); const o = fr.width / 2 + QUAY; edge.push([fr.pos.x + fr.r.x * o, fr.pos.z + fr.r.z * o]); }
  void v;
  const cityP: P2[] = [[130, 950], [70, 720], [104, 560], [70, 440], [96, 392], [40, 352], [-46, 300], [-78, 200], [-56, 110], [-14, 40], ...edge, [452, -640], [486, -730], [640, -880], [900, -1010], [1260, -1130], [1500, -1300], [-1400, -1300], [-1400, 950]];
  const isles = ISLES.map(([x, z, a, b, r, q]) => [x, z, a, b, Math.cos((r * Math.PI) / 180), Math.sin((r * Math.PI) / 180), q]);
  T.frameAt(bA, fr); const lx = fr.pos.x, lz = fr.pos.z, lfx = fr.t.x, lfz = fr.t.z; // the landing bastion stands clear of the mole behind it
  const cA = S('canyon', -30), cB = S('canyonX', 24);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, x = X0 + i * CELL, z = Z0 + j * CELL, n1 = fbm2(x * 0.011, z * 0.011), n2 = fbm2(x * 0.035 + 40, z * 0.035);
    const lc = polySdf(cityP, x, z);
    // garden peninsula hugs the road
    let lg = Math.max(84 - hug[k], 118 - len((x - 1960) * 0.85, z - 236), 120 - len((x - 1700) * 0.55, (z - 455) * 1.1), 112 - len((x - 1390) * 0.6, z - 505)) + (n1 - 0.5) * 44 + (n2 - 0.5) * 12;
    const lb = 34 - brk[k] + (n1 - 0.5) * 10 - 3 * Math.max(0, (lx - x) * lfx + (lz - z) * lfz);
    let li = -1e3, ih = 0; for (const [ix, iz, a, b, c, s, hh] of isles) { const px = (x - ix) * c + (z - iz) * s, pz = -(x - ix) * s + (z - iz) * c, q = len(px / a, pz / b), l = (1 - q) * b + (n1 - 0.5) * 22 + (n2 - 0.5) * 7; if (l > li) { li = l; ih = hh; } }
    // sea bed: bright shallows in the bay, a deep channel, falling away to the east and south
    const bay = ss(1130, 1000, x + n1 * 60) * ss(-900, -660, z + n1 * 90) * ss(520, 340, z), far = Math.min(1, len(Math.max(0, x - 900), (z + 100) * 0.7) / 1500);
    let bed = -mix(11 + 46 * far * far + 8 * n1, 3.4 + 5.2 * n1 + 1.6 * n2, bay);
    bed = Math.min(bed, mix(bed, -15, ss(70, 40, Math.abs(z - 17)) * ss(700, 900, x)));
    const deep = ss(1160, 1330, x) * ss(1850, 1700, x) * ss(-60, 90, z) * ss(430, 300, z); bed = mix(bed, -33 - 3 * n1 + 5 * ss(0.5, 0.75, n2), deep);
    const slope = (l: number, k1: number, top: number) => (l > 0 ? Math.min(top, l * 0.11) : Math.max(bed, l > -40 ? l * k1 : -40 * k1 + (l + 40) * 0.42));
    let H = bed;
    H = Math.max(H, slope(li, 0.085, ih));
    // hills
    const road = hug[k] < 1e3 ? sRoad[k] : 0;
    let gh = slope(lg, 0.16, 3.2) + ss(14, 52, lg) * (3.5 + 9 * Math.max(0, n1 - 0.32) * 1.6);
    const can = dRoad[k] < 60 && road > cA - 20 && road < cB + 30 ? ss(cA - 20, cA + 24, road) * ss(cB + 28, cB - 14, road) : 0;
    if (can > 0) gh = mix(gh, Math.max(gh, mix(yRoad[k] + 16.2 + 3 * n2, 4, ss(24, 60, dRoad[k]))), can);
    H = Math.max(H, gh);
    if (lb > -90) H = Math.max(H, lb > 0 ? Math.min(Math.max(3.4, Math.min(brkY[k] - 1.4, 13.5)), 0.6 + lb * 0.75) : Math.max(bed, lb * 0.55));
    // city terrace: steps up away from the water
    if (lc > -14) { const hc = lc > QUAY - 2 ? 4.55 + ss(120, 420, lc) * 9 : lc > 4 ? 2.5 : -7; if (hc > H || lc > 4) { H = Math.max(H, hc); city[k] = lc > 0 ? 1 : 0; } }
    // the road wins
    const dr = dRoad[k], s = sRoad[k];
    if (dr < 60) {
      const y = yRoad[k];
      if (s > tun[0] && s < tun[3]) H = Math.min(H, mix(y - 7.5 + n2 * 1.2, H, ss(5, 26, dr)));
      else if (y < 22) H = Math.min(H, dr < 7.5 ? y - 0.95 : y - 0.95 + (dr - 7.5) * (can > 0 ? 4 : 0.16));
    }
    h[k] = H; land[k] = Math.max(lc, lg, lb, li, H > 0 ? 0.5 : -1e3);
  }
  const at = (f: Float32Array, x: number, z: number) => {
    const u = Math.min(NX - 1.001, Math.max(0, (x - X0) / CELL)), w = Math.min(NZ - 1.001, Math.max(0, (z - Z0) / CELL)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * NX + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + NX] * (1 - a) + f[k + NX + 1] * a) * b;
  };
  return { h, land, dRoad, yRoad, sRoad, cut, city, at, tun };
}
/** Width of the promenade between the road edge and the quay wall. */
export const QUAY = 15;
