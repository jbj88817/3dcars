/** Track outlines for menus and the HUD, computed straight from TrackDef nodes (no runtime needed). */
import type { TrackDef } from '../core/types';

export interface Line3 { x: Float32Array; y: Float32Array; z: Float32Array; n: number; per: number; length: number }
const cache = new WeakMap<TrackDef, Line3>();

/** Closed centripetal Catmull-Rom through the nodes, same curve family as the sim. */
export function centreline(def: TrackDef, per = 14): Line3 {
  const hit = cache.get(def);
  if (hit) return hit;
  const P = def.nodes.map((n) => n.p), m = P.length, n = m * per;
  const out: Line3 = { x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), n, per, length: 0 };
  const kt = (a: number[], b: number[]) => Math.max(1e-3, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) ** 0.5);
  for (let i = 0; i < m; i++) {
    const p0 = P[(i - 1 + m) % m], p1 = P[i], p2 = P[(i + 1) % m], p3 = P[(i + 2) % m];
    const t1 = kt(p0, p1), t2 = t1 + kt(p1, p2), t3 = t2 + kt(p2, p3);
    for (let j = 0; j < per; j++) {
      const t = t1 + ((t2 - t1) * j) / per, k = i * per + j;
      for (let c = 0; c < 3; c++) {
        const a1 = p0[c] + ((p1[c] - p0[c]) * t) / t1, a2 = p1[c] + ((p2[c] - p1[c]) * (t - t1)) / (t2 - t1), a3 = p2[c] + ((p3[c] - p2[c]) * (t - t2)) / (t3 - t2);
        const b1 = a1 + ((a2 - a1) * t) / t2, b2 = a2 + ((a3 - a2) * (t - t1)) / (t3 - t1);
        (c === 0 ? out.x : c === 1 ? out.y : out.z)[k] = b1 + ((b2 - b1) * (t - t1)) / (t2 - t1);
      }
    }
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; out.length += Math.hypot(out.x[j] - out.x[i], out.y[j] - out.y[i], out.z[j] - out.z[i]); }
  cache.set(def, out);
  return out;
}
/** Lap length as it is written everywhere. One curve and one rounding, so no two screens disagree. */
export const trackKm = (def: TrackDef) => (centreline(def).length / 1000).toFixed(2) + ' km';

export interface Projection {
  w: number; h: number;
  /** World to map pixels, written into `out`. */
  to(x: number, y: number, z: number, out: { x: number; y: number }): void;
  yaw: number;
}

const yawCache = new WeakMap<TrackDef, number>();
/** Bounds of the projected track for one rotation. */
function bounds(L: Line3, yaw: number, st: number, ct: number): [x0: number, x1: number, y0: number, y1: number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < L.n; i += 2) {
    const X = L.x[i] * c - L.z[i] * s, Y = (L.x[i] * s + L.z[i] * c) * ct - L.y[i] * st;
    if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
  }
  return [x0, x1, y0, y1];
}
/** One rotation per track, chosen once, so the poster, the loading screen and the HUD all show the same shape. */
function bestYaw(def: TrackDef): number {
  const hit = yawCache.get(def);
  if (hit != null) return hit;
  const L = centreline(def), tilt = 0.3 * Math.PI / 2;
  let best = 0, bs = 0;
  for (let a = 0; a < 180; a += 5) {
    const [x0, x1, y0, y1] = bounds(L, (a * Math.PI) / 180, Math.sin(tilt), Math.cos(tilt)), sc = Math.min(1.16 / Math.max(1, x1 - x0), 1 / Math.max(1, y1 - y0));
    if (sc > bs) { bs = sc; best = (a * Math.PI) / 180; }
  }
  yawCache.set(def, best);
  return best;
}

/** Fit the track into w × h. `tilt` 0 = plan view, 1 = side view. `lift` exaggerates height. */
export function project(def: TrackDef, w: number, h: number, pad: number, tilt = 0, lift = 1): Projection {
  const L = centreline(def), st = Math.sin(tilt * Math.PI / 2) * lift, ct = Math.cos(tilt * Math.PI / 2), yaw = bestYaw(def);
  const [x0, x1, y0, y1] = bounds(L, yaw, st, ct), k = Math.min((w - pad * 2) / Math.max(1, x1 - x0), (h - pad * 2) / Math.max(1, y1 - y0));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, c = Math.cos(yaw), s = Math.sin(yaw);
  return {
    w, h, yaw,
    to(x, y, z, out) { out.x = w / 2 + (x * c - z * s - cx) * k; out.y = h / 2 + ((x * s + z * c) * ct - y * st - cy) * k; },
  };
}

const f = (v: number) => v.toFixed(1);

export interface MapPaths { road: string; ground: string; posts: string; grav: string; start: { x: number; y: number; nx: number; ny: number }; w: number; h: number }

/** Tilted view: the ribbon in the air, its shadow on the ground, and posts that show how high it flies. */
export function mapPaths(def: TrackDef, w: number, h: number, pad: number, tilt = 0.46): MapPaths {
  const L = centreline(def), P = project(def, w, h, pad, tilt, 1.15), a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
  let minY = Infinity;
  for (let i = 0; i < L.n; i++) minY = Math.min(minY, L.y[i]);
  const start = Math.round(def.start * L.per) % L.n;
  let road = '', ground = '', posts = '', grav = '';
  const inGrav = (i: number) => {
    const u = i / L.per, m = def.nodes.length;
    return def.zones.some((z) => z.kind === 'grav' && ((u >= z.from && u <= z.to) || (z.to > m && u <= z.to - m) || (z.to < z.from && (u >= z.from || u <= z.to))));
  };
  let on = false;
  for (let q = 0; q <= L.n; q++) {
    const i = (start + q) % L.n;
    P.to(L.x[i], L.y[i], L.z[i], a);
    road += `${q ? 'L' : 'M'}${f(a.x)},${f(a.y)}`;
    P.to(L.x[i], minY, L.z[i], b);
    ground += `${q ? 'L' : 'M'}${f(b.x)},${f(b.y)}`;
    if (q % 3 === 0 && b.y - a.y > 5) posts += `M${f(a.x)},${f(a.y)}V${f(b.y)}`;
    const g = inGrav(i);
    if (g) grav += `${on ? 'L' : 'M'}${f(a.x)},${f(a.y)}`;
    on = g;
  }
  P.to(L.x[start], L.y[start], L.z[start], a);
  const j = (start + 1) % L.n;
  P.to(L.x[j], L.y[j], L.z[j], b);
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { road, ground, posts, grav, start: { x: a.x, y: a.y, nx: -(b.y - a.y) / d, ny: (b.x - a.x) / d }, w, h };
}

/** SVG of the tilted map. The road path has pathLength=1 so CSS can draw it from 0 to 1. */
export function mapSVG(def: TrackDef, w: number, h: number, pad: number, cls = ''): string {
  const m = mapPaths(def, w, h, pad), s = m.start, k = 13;
  return `<svg class="map ${cls}" viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor" aria-hidden="true">
<path class="map-ground" d="${m.ground}Z"/><path class="map-posts" d="${m.posts}"/>
<path class="map-road" pathLength="1" d="${m.road}"/><path class="map-grav" d="${m.grav}"/>
<path class="map-start" d="M${f(s.x - s.nx * k)},${f(s.y - s.ny * k)}L${f(s.x + s.nx * k)},${f(s.y + s.ny * k)}"/></svg>`;
}

/** Tone-on-tone artwork for the track posters. Known tracks get their own; anything else gets contour lines. */
export function emblem(id: string): string {
  const open = '<svg class="emblem" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';
  if (id.startsWith('meridian')) {
    let sea = '';
    for (let i = 0; i < 15; i++) { const y = 560 + i * i * 1.35, w = 300 - i * 9 + ((i * 53) % 70); sea += `<rect x="${330 - w + ((i * 37) % 60)}" y="${y.toFixed(0)}" width="${w * 1.7}" height="${2 + i * 0.55}"/>`; }
    return `${open}<circle cx="340" cy="330" r="210"/><g>${sea}</g></svg>`;
  }
  if (id.startsWith('shinkai')) {
    let r = '', seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let x = 6; x < 600; x += 13) { const y = rnd() * 420, len = 60 + rnd() * 380; r += `<rect x="${x}" y="${y.toFixed(0)}" width="${rnd() > 0.8 ? 6 : 2.2}" height="${len.toFixed(0)}"/>`; }
    return `${open}${r}</svg>`;
  }
  if (id.startsWith('perihelion')) {
    let r = '';
    for (let i = 0; i < 9; i++) r += `<ellipse cx="420" cy="300" rx="${330 + i * i * 4 + i * 18}" ry="${70 + i * i * 1.1 + i * 5}" fill="none" stroke="currentColor" stroke-width="${i % 3 === 0 ? 7 : 2}" transform="rotate(-24 420 300)"/>`;
    return `${open}<circle cx="420" cy="300" r="215"/>${r}</svg>`;
  }
  let r = '';
  for (let i = 0; i < 12; i++) r += `<circle cx="470" cy="180" r="${60 + i * 46}" fill="none" stroke="currentColor" stroke-width="${i % 4 === 0 ? 5 : 1.5}"/>`;
  return `${open}${r}</svg>`;
}

/** Plan view for the HUD minimap. */
export function drawPlan(def: TrackDef, ctx: CanvasRenderingContext2D, P: Projection, road: string, casing: string, start: string, widthPx: number): void {
  const L = centreline(def), a = { x: 0, y: 0 };
  // Draw in short chunks from low to high so bridges cut the road beneath them.
  const step = 5, chunks: { i: number; y: number }[] = [];
  for (let i = 0; i < L.n; i += step) chunks.push({ i, y: L.y[(i + 2) % L.n] });
  chunks.sort((p, q) => p.y - q.y);
  ctx.lineJoin = 'round';
  const run = (from: number, len: number, lw: number, style: string, cap: CanvasLineCap) => {
    ctx.beginPath();
    for (let k = 0; k <= len; k++) { const i = (from + k + L.n) % L.n; P.to(L.x[i], L.y[i], L.z[i], a); if (k) ctx.lineTo(a.x, a.y); else ctx.moveTo(a.x, a.y); }
    ctx.lineWidth = lw; ctx.strokeStyle = style; ctx.lineCap = cap; ctx.stroke();
  };
  for (const c of chunks) { run(c.i, step, widthPx * 2.1, casing, 'butt'); run(c.i - 1, step + 2, widthPx, road, 'butt'); }
  const s = Math.round(def.start * L.per) % L.n, b = { x: 0, y: 0 };
  P.to(L.x[s], L.y[s], L.z[s], a); P.to(L.x[(s + 1) % L.n], L.y[(s + 1) % L.n], L.z[(s + 1) % L.n], b);
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d, k = widthPx * 1.9;
  ctx.beginPath(); ctx.moveTo(a.x - nx * k, a.y - ny * k); ctx.lineTo(a.x + nx * k, a.y + ny * k);
  ctx.lineWidth = widthPx * 0.8; ctx.strokeStyle = start; ctx.lineCap = 'butt'; ctx.stroke();
}
