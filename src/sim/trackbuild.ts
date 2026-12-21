/**
 * Track authoring. `TrackPen` is a turtle that walks the centreline and drops nodes with correct ups:
 *
 *   const pen = new TrackPen({ p: [0, 4, 0], heading: 0 }, { w: 20 });
 *   pen.straight(200);
 *   const hill = pen.here;                       // node index: use it in zones, boosts, items...
 *   pen.turn(90, 110, { climb: 12, bank: 14 });  // + = right, 110 m minimum radius, eased in and out
 *   pen.loop({ r: 46, shift: 26 });
 *   pen.close();                                 // joins back to the first node
 *   export const def = { nodes: pen.nodes, zones: [{ kind: 'gap', from: hill, to: hill + 1 }], ... }
 *
 * Headings: degrees, 0 looks along -Z, positive turns right (towards +X). Lengths in metres.
 * `pen.unit(s)` converts "metres ago" into node units, `pen.mark('name')` / `pen.at('name', +metres)` keep names.
 * The standalone helpers at the bottom return plain TrackNode[].
 */
import type { TrackNode } from '../core/types';

type V3 = [number, number, number];
export interface Pose { p: V3; heading: number; /** dy per horizontal metre */ slope?: number }
export interface PenOptions { w?: number; /** max metres between nodes */ step?: number }

export interface MoveOpts {
  /** Total height change over the move. */
  climb?: number;
  /** Slope (dy/dl) at the end. Default 0 when climbing, else the current slope is kept level (0). */
  slope?: number;
  /** Width / curl at the end of the move (eased). */
  w?: number;
  curl?: number;
  /** Peak bank in degrees, always leaning into the turn for turns (positive number), signed for straights. */
  bank?: number;
  /** Turns: share of the arc used to ease curvature in and out (0..0.95). */
  ease?: number;
  /** Override easing separately. */
  easeIn?: number;
  easeOut?: number;
}

const rad = (d: number) => (d * Math.PI) / 180;
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
const r3 = (v: V3): V3 => [+v[0].toFixed(3), +v[1].toFixed(3), +v[2].toFixed(3)];

export class TrackPen {
  readonly nodes: TrackNode[] = [];
  /** Approximate metres at each node. */
  readonly dist: number[] = [];
  readonly marks: Record<string, number> = {};
  p: V3; heading: number; slope: number; w: number; curl = 0; step: number;
  readonly startPose: Required<Pose>;

  constructor(start: Pose, o: PenOptions = {}) {
    this.p = [...start.p]; this.heading = start.heading; this.slope = start.slope ?? 0; this.w = o.w ?? 20; this.step = o.step ?? 32;
    this.startPose = { p: [...start.p], heading: start.heading, slope: this.slope };
    this.push(0, {});
  }

  /** Index of the last node: the current position in node units. */
  get here() { return this.nodes.length - 1; }
  get pose(): Pose { return { p: [...this.p], heading: this.heading, slope: this.slope }; }
  get length() { return this.dist[this.dist.length - 1]; }
  mark(name: string) { this.marks[name] = this.here; return this; }
  /** Node units of a mark, moved by some metres. */
  at(name: string, metres = 0) {
    const m = this.marks[name];
    if (m === undefined) throw new Error(`TrackPen: no mark "${name}"`);
    return metres === 0 ? m : this.toUnit(this.dist[m] + metres);
  }
  /** Node units of the point `metres` before the current end. */
  unit(metresAgo: number) { return this.toUnit(this.length - metresAgo); }
  private toUnit(d: number) {
    const D = this.dist, n = D.length;
    if (d < 0) return d / Math.max(1, D[1]);
    for (let i = 0; i < n - 1; i++) if (D[i + 1] >= d) return i + (d - D[i]) / (D[i + 1] - D[i]);
    return n - 1 + (d - D[n - 1]) / this.step;
  }

  private push(d: number, extra: Partial<TrackNode>) {
    const last = this.dist.length ? this.length : 0;
    const n: TrackNode = { p: r3(this.p), w: +this.w.toFixed(3) };
    if (Math.abs(this.curl) > 1e-6) n.curl = this.curl;
    Object.assign(n, extra);
    this.nodes.push(n); this.dist.push(last + d);
  }

  /** Walk `len` metres (horizontal) with curvature profile k(u), u in 0..1. */
  private walk(len: number, k: (u: number) => number, o: MoveOpts, bank: (u: number) => number, step: number) {
    const N = Math.max(2, Math.round(len)), h = len / N;
    const count = Math.max(1, Math.ceil(len / step - 0.05));
    const y0 = this.p[1], g0 = this.slope * len, dy = o.climb ?? 0, g1 = (o.slope ?? 0) * len;
    const w0 = this.w, w1 = o.w ?? this.w, c0 = this.curl, c1 = o.curl ?? this.curl;
    let head = rad(this.heading), next = 1, acc = 0;
    for (let i = 0; i < N; i++) {
      const um = (i + 0.5) / N, mid = head + k(um) * h * 0.5;
      this.p[0] += Math.sin(mid) * h; this.p[2] -= Math.cos(mid) * h;
      head += k(um) * h;
      const u = (i + 1) / N, u2 = u * u, u3 = u2 * u;
      const y = y0 + (u3 - 2 * u2 + u) * g0 + (3 * u2 - 2 * u3) * dy + (u3 - u2) * g1;
      acc += Math.hypot(h, y - this.p[1]); this.p[1] = y;
      if (u >= next / count - 1e-9) {
        const e = smooth(u);
        this.w = w0 + (w1 - w0) * e; this.curl = c0 + (c1 - c0) * e; this.heading = (head * 180) / Math.PI;
        const b = bank(u);
        this.push(acc, Math.abs(b) > 0.01 ? { bank: +b.toFixed(2) } : {});
        acc = 0; next++;
      }
    }
    this.slope = o.slope ?? 0;
    return this;
  }

  /** Straight (or a crest / dip with `climb`). `bank` is the bank in the middle of the piece. */
  straight(len: number, o: MoveOpts = {}) {
    const b = o.bank ?? 0;
    return this.walk(len, () => 0, o, (u) => b * Math.sin(Math.PI * u), o.climb || o.slope !== undefined || this.slope ? Math.min(this.step, 26) : this.step * 1.4);
  }

  /** Arc of `deg` degrees (+ right). `radius` is the tightest radius; curvature is eased like a clothoid. */
  turn(deg: number, radius: number, o: MoveOpts = {}) {
    const sgn = Math.sign(deg), a = rad(Math.abs(deg));
    const ei = Math.min(0.95, o.easeIn ?? o.ease ?? 0.5), eo = Math.min(0.95, o.easeOut ?? o.ease ?? 0.5);
    const scale = ei + eo > 1.9 ? 1.9 / (ei + eo) : 1, e0 = (ei * scale) / 2 * 1, e1 = (eo * scale) / 2 * 1;
    // trapezoid with smooth shoulders: mean = 1 - (e0 + e1) / 2
    const mean = 1 - (e0 + e1) / 2, len = (a * radius) / mean;
    const sh = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    const prof = (u: number) => (u < e0 ? sh(u / e0) : u > 1 - e1 ? sh((1 - u) / e1) : 1);
    const bank = o.bank ?? Math.min(16, 900 / radius);
    return this.walk(len, (u) => (sgn * prof(u)) / radius, o, (u) => sgn * bank * prof(u), Math.min(this.step, radius * rad(24)));
  }

  /** Left-right wiggle: two eased arcs that leave the heading unchanged. */
  chicane(deg: number, radius: number, o: MoveOpts = {}) {
    const half = { ...o, climb: (o.climb ?? 0) / 2 };
    return this.turn(deg, radius, half).turn(-deg, radius, half);
  }

  /** Vertical loop. Teardrop: `r` at the bottom, `r*top` at the top. `shift` = sideways move (+ right) so entry and exit don't collide. */
  loop(o: { r?: number; top?: number; shift?: number; w?: number } = {}) {
    const r = o.r ?? 48, top = o.top ?? 0.62, shift = o.shift ?? this.w + 6;
    const f = this.dir(), rt = this.right(), base: V3 = [...this.p];
    const n = 20, sub = 40;
    let x = 0, y = 0, acc = 0;
    const w0 = this.w, w1 = o.w ?? this.w;
    for (let i = 0; i < n; i++) {
      const y0 = y, x0 = x, sh0 = this.shiftAt(i / n);
      for (let j = 0; j < sub; j++) {
        const th = ((i + (j + 0.5) / sub) / n) * Math.PI * 2;
        const R = r * (1 + (top - 1) * 0.5 * (1 - Math.cos(th)));
        const dl = (R * Math.PI * 2) / (n * sub);
        x += Math.cos(th) * dl; y += Math.sin(th) * dl;
      }
      const u = (i + 1) / n, th = u * Math.PI * 2, sh = this.shiftAt(u);
      acc = Math.hypot(x - x0, y - y0, (sh - sh0) * shift);
      this.p = [base[0] + f[0] * x + rt[0] * sh * shift, base[1] + y, base[2] + f[2] * x + rt[2] * sh * shift];
      this.w = w0 + (w1 - w0) * smooth(u);
      const up: V3 = [-Math.sin(th) * f[0], Math.cos(th), -Math.sin(th) * f[2]];
      this.push(acc * 1.004, i === n - 1 ? {} : { up: r5(up) });
    }
    this.p[1] = base[1]; this.nodes[this.here].p[1] = +base[1].toFixed(3);
    this.slope = 0;
    return this;
  }
  private shiftAt(u: number) { return smooth(u); }

  /** Barrel roll on the inside of an imaginary cylinder of radius r. dir +1 rolls to the right (right edge drops first). */
  corkscrew(o: { len?: number; r?: number; dir?: 1 | -1; turns?: number } = {}) {
    const len = o.len ?? 260, r = o.r ?? 12, dir = o.dir ?? 1, turns = o.turns ?? 1;
    const f = this.dir(), rt = this.right(), base: V3 = [...this.p];
    const n = Math.max(14, Math.ceil(len / 18) * Math.ceil(turns));
    let prev: V3 = base;
    for (let i = 1; i <= n; i++) {
      const u = i / n, e = ease2(u), ph = e * Math.PI * 2 * turns;
      const lat = -dir * r * Math.sin(ph), y = r * (1 - Math.cos(ph));
      this.p = [base[0] + f[0] * len * u + rt[0] * lat, base[1] + y, base[2] + f[2] * len * u + rt[2] * lat];
      const up: V3 = [dir * Math.sin(ph) * rt[0], Math.cos(ph), dir * Math.sin(ph) * rt[2]];
      this.push(Math.hypot(this.p[0] - prev[0], this.p[1] - prev[1], this.p[2] - prev[2]) * 1.002, i === n ? {} : { up: r5(up) });
      prev = [...this.p];
    }
    this.slope = 0;
    return this;
  }

  /** Spiral with constant slope. `turns` may be fractional, + = clockwise (right). */
  helix(turns: number, radius: number, climb: number, o: MoveOpts = {}) {
    const deg = turns * 360, s0 = climb / (Math.abs(rad(deg)) * radius);
    const pre = 30; // slope transitions keep the pitch continuous
    this.turn(Math.sign(deg) * pre, radius, { ...o, climb: s0 * rad(pre) * radius * 0.5, slope: s0, easeIn: 0.9, easeOut: 0.02 });
    this.turn(Math.sign(deg) * (Math.abs(deg) - 2 * pre), radius, { ...o, climb: s0 * rad(Math.abs(deg) - 2 * pre) * radius, slope: s0, ease: 0.02 });
    return this.turn(Math.sign(deg) * pre, radius, { ...o, climb: s0 * rad(pre) * radius * 0.5, slope: 0, easeIn: 0.02, easeOut: 0.9 });
  }

  /** Road rolls up onto a wall on the given side, runs along it and comes back. `turn` bends the wall (degrees, + right). Mark it `grav`. */
  wallRide(o: { side: 'left' | 'right'; len?: number; ease?: number; angle?: number; turn?: number; climb?: number }) {
    const { side } = o, len = o.len ?? 260, ease = o.ease ?? 100, ang = o.angle ?? 82, total = len + 2 * ease;
    // riding a wall on the left: right edge drops → positive roll
    const sgn = side === 'left' ? 1 : -1, y0 = this.p[1], W = this.w;
    const base = this.p[1], kTot = rad(o.turn ?? 0) / total;
    const roll = (d: number) => ang * smooth(Math.max(0, Math.min(1, d < total / 2 ? d / ease : (total - d) / ease)));
    const n = Math.ceil(total / 22); let head = rad(this.heading), d = 0, prev: V3 = [...this.p];
    const sub = 24, h = total / (n * sub);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < sub; j++) {
        const kk = kTot * (1 - Math.cos((2 * Math.PI * (d + h / 2)) / total));
        const m = head + kk * h * 0.5;
        this.p[0] += Math.sin(m) * h; this.p[2] -= Math.cos(m) * h; head += kk * h; d += h;
      }
      const a = rad(roll(d)), c = Math.cos(head), s = Math.sin(head);
      this.p[1] = base + (W / 2) * Math.sin(a) + (o.climb ?? 0) * smooth(d / total);
      // right vector on the ground plane = (cos h, 0, sin h)
      const up: V3 = [sgn * Math.sin(a) * c, Math.cos(a), sgn * Math.sin(a) * s];
      this.heading = (head * 180) / Math.PI;
      this.push(Math.hypot(this.p[0] - prev[0], this.p[1] - prev[1], this.p[2] - prev[2]), i === n - 1 ? {} : { up: r5(up) });
      prev = [...this.p];
    }
    this.p[1] = y0 + (o.climb ?? 0); this.slope = 0;
    return this;
  }

  /** Road curls up into a closed tube over `len` metres. `w` is the circumference (radius = w / 2π, 50 → 8 m). Mark it `grav`. */
  tubeIn(len = 110, w = 50) {
    return this.walk(len * 0.35, () => 0, { w: Math.max(this.w, w * 0.62), curl: 0.6 / w }, () => 0, 14).walk(len * 0.65, () => 0, { w, curl: (Math.PI * 2) / w }, () => 0, 14);
  }
  /** Opens the tube back into a flat road of width `w`. */
  tubeOut(len = 110, w = 20) {
    const W = this.w;
    return this.walk(len * 0.65, () => 0, { w: W * 0.62, curl: 0.6 / W }, () => 0, 14).walk(len * 0.35, () => 0, { w, curl: 0 }, () => 0, 14);
  }

  /** Space for a jump: `gap` metres of air with the landing `drop` lower. Marks `${name}.lip` and `${name}.land`. */
  gap(name: string, len: number, drop = 2) {
    this.mark(`${name}.lip`); this.straight(len, { climb: -drop }); return this.mark(`${name}.land`);
  }

  /** Smooth 3D connection to a pose. `tension` scales the tangents. The pose itself becomes the last node unless `open`. */
  to(target: Pose, o: { tension?: number; w?: number; maxBank?: number; open?: boolean; step?: number } = {}) {
    const a: V3 = [...this.p], b = target.p, D = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), q = (o.tension ?? 1) * D;
    const fa = this.dir(), hb = rad(target.heading), fb: V3 = [Math.sin(hb), 0, -Math.cos(hb)];
    const ma: V3 = [fa[0] * q, this.slope * q, fa[2] * q], mb: V3 = [fb[0] * q, (target.slope ?? 0) * q, fb[2] * q];
    const N = 400, pts: V3[] = [], cum = [0], heads: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, t2 = t * t, t3 = t2 * t;
      const e = (k: number) => (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ma[k] + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * mb[k];
      const v: V3 = [e(0), e(1), e(2)]; pts.push(v);
      if (i) { const u = pts[i - 1]; cum.push(cum[i - 1] + Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2])); heads.push(Math.atan2(v[0] - u[0], -(v[2] - u[2]))); }
    }
    heads.push(heads[N - 1]);
    const len = cum[N], count = Math.max(2, Math.ceil(len / (o.step ?? this.step))), w0 = this.w, w1 = o.w ?? this.w;
    for (let c = 1, i = 0; c <= count; c++) {
      if (c === count && o.open) break;
      const d = (len * c) / count; while (i < N && cum[i + 1] < d) i++;
      const t = i >= N ? 0 : (d - cum[i]) / (cum[i + 1] - cum[i]), u = pts[i], v = pts[Math.min(N, i + 1)];
      this.p = [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
      const lo = Math.max(0, i - 6), hi = Math.min(N, i + 6); let dh = heads[hi] - heads[lo]; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const k = dh / Math.max(1, cum[hi] - cum[lo]);
      this.w = w0 + (w1 - w0) * smooth(c / count);
      const bk = Math.max(-(o.maxBank ?? 14), Math.min(o.maxBank ?? 14, k * 1000)) * Math.sin(Math.PI * Math.min(1, c / count));
      this.push(len / count, c < count && Math.abs(bk) > 0.3 ? { bank: +bk.toFixed(2) } : {});
    }
    this.heading = target.heading; this.slope = target.slope ?? 0;
    return this;
  }

  /** Join back to the first node (which is not repeated). */
  close(o: { tension?: number; maxBank?: number; step?: number } = {}) { return this.to(this.startPose, { ...o, w: this.nodes[0].w, open: true }); }

  private dir(): V3 { const h = rad(this.heading); return [Math.sin(h), 0, -Math.cos(h)]; }
  private right(): V3 { const h = rad(this.heading); return [Math.cos(h), 0, Math.sin(h)]; }
}
const r5 = (v: V3): V3 => [+v[0].toFixed(5), +v[1].toFixed(5), +v[2].toFixed(5)];
/** Mostly linear with soft ends: constant roll rate in the middle. */
const ease2 = (u: number) => { const a = 0.22, k = 1 / (1 - a); return u < a ? (k * u * u) / (2 * a) : u > 1 - a ? 1 - (k * (1 - u) ** 2) / (2 * a) : k * (u - a / 2); };

// ── standalone helpers: nodes that start one step after `from` ──
const run = (from: Pose, w: number, f: (p: TrackPen) => unknown) => { const pen = new TrackPen(from, { w }); f(pen); return pen.nodes.slice(1); };
export const loopNodes = (from: Pose, w: number, o?: Parameters<TrackPen['loop']>[0]) => run(from, w, (p) => p.loop(o));
export const corkscrewNodes = (from: Pose, w: number, o?: Parameters<TrackPen['corkscrew']>[0]) => run(from, w, (p) => p.corkscrew(o));
export const helixNodes = (from: Pose, w: number, turns: number, radius: number, climb: number, o?: MoveOpts) => run(from, w, (p) => p.helix(turns, radius, climb, o));
export const wallRideNodes = (from: Pose, w: number, o: Parameters<TrackPen['wallRide']>[0]) => run(from, w, (p) => p.wallRide(o));
export const tubeInNodes = (from: Pose, w: number, len?: number, tubeW?: number) => run(from, w, (p) => p.tubeIn(len, tubeW));
export const tubeOutNodes = (from: Pose, tubeW: number, len?: number, w?: number) => run(from, tubeW, (p) => { p.curl = (Math.PI * 2) / tubeW; p.tubeOut(len, w); });
