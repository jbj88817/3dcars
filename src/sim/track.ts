/**
 * TrackRuntime: turns a TrackDef (sparse nodes) into dense, arc-length uniform lookup tables.
 *
 * Pipeline: centripetal Catmull-Rom → resample by arc length → gentle low-pass (removes the curvature steps
 * Catmull-Rom has at nodes; "twicing" keeps radii exact to a few mm) → rotation-minimising frames → roll angle from
 * bank / explicit up → curvature → racing line → speed profile.
 *
 * All queries are allocation-free. `project()` and `line()` return objects from a small ring of scratch objects:
 * read them right away or copy the values, do not store the object.
 */
import * as THREE from 'three';
import { TrackFlag, type TrackDef, type TrackFeatures, type TrackFrame, type TrackRuntime, type ZoneKind } from '../core/types';
import { BRAKE_REF, GRAVITY, LAT_REF, gripScale, latScale } from './tuning';

const TAU = Math.PI * 2;
/** Target sample spacing in metres. */
const DS = 0.5;
/** Low-pass sigma in metres. */
const SMOOTH = 11;
/** Doubles per sample: pos3 t3 r3 u3 width curl kappa pitch twist */
const STRIDE = 17;
const O_T = 3, O_R = 6, O_U = 9, O_W = 12, O_C = 13, O_K = 14, O_P = 15, O_TW = 16;

export const ZONE_FLAG: Partial<Record<ZoneKind, TrackFlag>> = {
  gap: TrackFlag.Gap, grav: TrackFlag.Grav, norail: TrackFlag.NoRail, glass: TrackFlag.Glass, tunnel: TrackFlag.Tunnel, wet: TrackFlag.Wet,
};

/** Extra detail used by the sim, the AI and the linter. */
export interface TrackRuntimeEx extends TrackRuntime {
  readonly ds: number;
  readonly count: number;
  /** Raw tables, `count` entries each. */
  readonly lut: Float64Array;
  readonly flags: Uint8Array;
  readonly lineX: Float64Array;
  readonly lineK: Float64Array;
  readonly lineV: Float64Array;
  /** Curvature (1/m, + = right) of the racing line in world terms. */
  lineCurvature(s: number): number;
  /** Sideways slope of the racing line, dx/ds. */
  lineSlope(s: number): number;
  /** Rate of roll about the tangent, rad/m. */
  twistAt(s: number): number;
  kappaAt(s: number): number;
  pitchAt(s: number): number;
  widthAt(s: number): number;
  curlAt(s: number): number;
  /** True where the cross-section is a closed tube and x wraps. */
  isTube(s: number): boolean;
  /** Free lateral corridor at s around x, islands taken into account: [min, max]. */
  corridor(s: number, x: number, out: [number, number]): [number, number];
  /** Slope of the ramp surface along s (dh/ds). */
  rampSlope(s: number, x: number): number;
}

const mod = (a: number, n: number) => { const r = a % n; return r < 0 ? r + n : r; };

/** Ramp profile: flat start that straightens towards the lip. f(0)=0, f'(0)=0, f(1)=1, f'(1)=1.5. */
const rampCurve = (u: number) => (u * u * (3 - u)) * 0.5;
const rampCurveD = (u: number) => (6 * u - 3 * u * u) * 0.5;

/** Island half width at s: the nose is a wedge, so cars get deflected to a side and never stop dead. */
export function islandHalf(is: { s0: number; s1: number; w: number }, d: number): number {
  const len = is.s1 - is.s0;
  if (d < 0 || d > len) return 0;
  const nose = Math.min(10, len * 0.3);
  const k = Math.min(1, d / nose, (len - d) / nose);
  return (is.w * 0.5) * (0.12 + 0.88 * Math.sin(k * Math.PI * 0.5));
}

function smoothPeriodic(a: Float64Array, sigmaSamples: number, wrapOffset = 0, twice = true): Float64Array {
  const n = a.length;
  const rad = Math.max(1, Math.ceil(sigmaSamples * 3));
  const ker = new Float64Array(rad + 1);
  let sum = 0;
  for (let i = 0; i <= rad; i++) { ker[i] = Math.exp(-0.5 * (i / sigmaSamples) ** 2); sum += i ? 2 * ker[i] : ker[i]; }
  for (let i = 0; i <= rad; i++) ker[i] /= sum;
  const at = (src: Float64Array, i: number) => (i < 0 ? src[i + n] - wrapOffset : i >= n ? src[i - n] + wrapOffset : src[i]);
  const pass = (src: Float64Array) => {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let v = src[i] * ker[0];
      if (i >= rad && i < n - rad) for (let k = 1; k <= rad; k++) v += ker[k] * (src[i - k] + src[i + k]);
      else for (let k = 1; k <= rad; k++) v += ker[k] * (at(src, i - k) + at(src, i + k));
      out[i] = v;
    }
    return out;
  };
  const g = pass(a);
  if (!twice) return g;
  const gg = pass(g);
  for (let i = 0; i < n; i++) g[i] = 2 * g[i] - gg[i];
  return g;
}

/** Monotone (no overshoot) Hermite slopes for periodic data `y` at positions `x` with period `len`. */
function pchipSlopes(x: number[], y: number[], len: number): number[] {
  const n = x.length;
  const h = (i: number) => (i === n - 1 ? x[0] + len - x[n - 1] : x[i + 1] - x[i]);
  const d = (i: number) => (y[(i + 1) % n] - y[i]) / h(i);
  const m: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n;
    const d0 = d(p), d1 = d(i), h0 = h(p), h1 = h(i);
    if (d0 * d1 <= 0) m.push(0);
    else { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; m.push((w1 + w2) / (w1 / d0 + w2 / d1)); }
  }
  return m;
}
const hermite = (y0: number, m0: number, y1: number, m1: number, h: number, t: number) => {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
};

export function createTrack(def: TrackDef): TrackRuntimeEx {
  const nodes = def.nodes, M = nodes.length;
  if (M < 4) throw new Error(`track ${def.id}: needs at least 4 nodes`);

  // ── 1. centripetal Catmull-Rom, densely sampled ──
  const px: number[] = [], py: number[] = [], pz: number[] = [];
  const segStart: number[] = [];
  for (let i = 0; i < M; i++) {
    const a = nodes[(i + M - 1) % M].p, b = nodes[i].p, c = nodes[(i + 1) % M].p, d = nodes[(i + 2) % M].p;
    const dist = (u: number[], v: number[]) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    const chord = dist(b, c);
    if (chord < 0.5) throw new Error(`track ${def.id}: nodes ${i} and ${(i + 1) % M} coincide`);
    const k0 = Math.sqrt(Math.max(1e-3, dist(a, b))), k1 = Math.sqrt(chord), k2 = Math.sqrt(Math.max(1e-3, dist(c, d)));
    const m1 = [0, 0, 0], m2 = [0, 0, 0];
    for (let q = 0; q < 3; q++) {
      m1[q] = k1 * ((b[q] - a[q]) / k0 - (c[q] - a[q]) / (k0 + k1) + (c[q] - b[q]) / k1);
      m2[q] = k1 * ((c[q] - b[q]) / k1 - (d[q] - b[q]) / (k1 + k2) + (d[q] - c[q]) / k2);
    }
    segStart.push(px.length);
    const n = Math.max(8, Math.ceil(chord / 0.25));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      px.push(hermite(b[0], m1[0], c[0], m2[0], 1, t));
      py.push(hermite(b[1], m1[1], c[1], m2[1], 1, t));
      pz.push(hermite(b[2], m1[2], c[2], m2[2], 1, t));
    }
  }

  // ── 2. uniform resample, low-pass, uniform resample again ──
  /** Resample a closed polyline to n uniform points. Returns arrays and the cumulative length of the input points. */
  const resample = (X: ArrayLike<number>, Y: ArrayLike<number>, Z: ArrayLike<number>) => {
    const n = X.length;
    const cum = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      cum[i + 1] = cum[i] + Math.hypot(X[j] - X[i], Y[j] - Y[i], Z[j] - Z[i]);
    }
    const len = cum[n], N = Math.round(len / DS), step = len / N;
    const ox = new Float64Array(N), oy = new Float64Array(N), oz = new Float64Array(N);
    let k = 0;
    const cr = (A: ArrayLike<number>, i: number, t: number) => {
      const a = A[(i + n - 1) % n], b = A[i % n], c = A[(i + 1) % n], d = A[(i + 2) % n];
      return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    };
    for (let i = 0; i < N; i++) {
      const s = i * step;
      while (cum[k + 1] <= s) k++;
      const t = (s - cum[k]) / (cum[k + 1] - cum[k]);
      ox[i] = cr(X, k, t); oy[i] = cr(Y, k, t); oz[i] = cr(Z, k, t);
    }
    return { x: ox, y: oy, z: oz, len, step, cum };
  };
  const r1 = resample(px, py, pz);
  const sig = SMOOTH / r1.step;
  const r2 = resample(smoothPeriodic(r1.x, sig), smoothPeriodic(r1.y, sig), smoothPeriodic(r1.z, sig));
  const N = r2.x.length;
  // chord lengths under-measure by ~k²ds²/24: negligible at 0.5 m
  const L = r2.len, ds = L / N;
  /** Metres of each node on the final curve. */
  const nodeS: number[] = [];
  for (let i = 0; i < M; i++) {
    const f = r1.cum[segStart[i]] / r1.step;
    const a = Math.floor(f), t = f - a;
    nodeS.push(r2.cum[a] + (r2.cum[a + 1] - r2.cum[a]) * t);
  }
  nodeS[0] = 0;

  // ── 3. tangents ──
  const lut = new Float64Array(N * STRIDE);
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N, a2 = (i + N - 2) % N, b2 = (i + 2) % N, o = i * STRIDE;
    lut[o] = r2.x[i]; lut[o + 1] = r2.y[i]; lut[o + 2] = r2.z[i];
    let tx = 8 * (r2.x[b] - r2.x[a]) - (r2.x[b2] - r2.x[a2]);
    let ty = 8 * (r2.y[b] - r2.y[a]) - (r2.y[b2] - r2.y[a2]);
    let tz = 8 * (r2.z[b] - r2.z[a]) - (r2.z[b2] - r2.z[a2]);
    const l = Math.hypot(tx, ty, tz);
    lut[o + O_T] = tx / l; lut[o + O_T + 1] = ty / l; lut[o + O_T + 2] = tz / l;
  }

  // ── 4. rotation-minimising frames (double reflection), then roll angle ──
  const T = (i: number, v: THREE.Vector3) => v.fromArray(lut, (i % N) * STRIDE + O_T);
  const P = (i: number, v: THREE.Vector3) => v.fromArray(lut, (i % N) * STRIDE);
  const pt = new Float64Array((N + 1) * 3);
  const t0 = new THREE.Vector3(), t1 = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  const up = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), tl = new THREE.Vector3();
  T(0, t0);
  up.set(0, 1, 0);
  if (Math.abs(t0.y) > 0.98) up.set(1, 0, 0);
  up.addScaledVector(t0, -up.dot(t0)).normalize().toArray(pt, 0);
  for (let i = 0; i < N; i++) {
    T(i, t0); T(i + 1, t1); P(i, p0); P(i + 1, p1);
    v1.subVectors(p1, p0); const c1 = v1.lengthSq();
    up.addScaledVector(v1, (-2 / c1) * v1.dot(up));
    tl.copy(t0).addScaledVector(v1, (-2 / c1) * v1.dot(t0));
    v2.subVectors(t1, tl); const c2 = v2.lengthSq();
    if (c2 > 1e-18) up.addScaledVector(v2, (-2 / c2) * v2.dot(up));
    up.addScaledVector(t1, -up.dot(t1)).normalize().toArray(pt, (i + 1) * 3);
  }
  const ptU = new THREE.Vector3(), ptR = new THREE.Vector3(), want = new THREE.Vector3();
  /** Angle of a wanted up vector against the transported frame at sample i (0..N), positive towards the right. */
  const angleOf = (i: number, w: THREE.Vector3) => {
    T(i, t0); ptU.fromArray(pt, i * 3); ptR.crossVectors(t0, ptU);
    return Math.atan2(w.dot(ptR), w.dot(ptU));
  };
  const worldUpAngle = (i: number) => angleOf(i, want.set(0, 1, 0));
  const near = (a: number, ref: number) => a + TAU * Math.round((ref - a) / TAU);

  const bank = nodes.map((n) => THREE.MathUtils.degToRad(n.bank ?? 0));
  const bankM = pchipSlopes(nodeS, bank, L);
  const segLen = (i: number) => (i === M - 1 ? L - nodeS[i] : nodeS[i + 1] - nodeS[i]);
  const expl = (i: number) => !!nodes[(i % M)].up;
  const nodeIdx = (i: number) => (i === M ? N : Math.min(N, Math.round(nodeS[i] / ds)));
  // node angles, unwrapped along the lap
  const nodeTh = new Float64Array(M + 1);
  const theta = new Float64Array(N + 1);
  const nodeAngle = (i: number) => {
    const n = nodes[i % M], idx = nodeIdx(i);
    if (n.up) return angleOf(idx, want.fromArray(n.up));
    return worldUpAngle(idx) + bank[i % M];
  };
  nodeTh[0] = nodeAngle(0);
  for (let i = 0; i < M; i++) {
    const a = nodeIdx(i), b = nodeIdx(i + 1);
    if (!expl(i) && !expl(i + 1)) {
      let prev = nodeTh[i], base0 = nodeTh[i] - bank[i];
      for (let k = a; k <= b; k++) {
        const t = Math.min(1, Math.max(0, (k * ds - nodeS[i]) / segLen(i)));
        base0 = near(worldUpAngle(k), base0);
        prev = base0 + hermite(bank[i], bankM[i], bank[(i + 1) % M], bankM[(i + 1) % M], segLen(i), t);
        theta[k] = prev;
      }
      nodeTh[i + 1] = theta[b];
    } else nodeTh[i + 1] = near(nodeAngle(i + 1), nodeTh[i]);
  }
  const totalTurn = nodeTh[M] - nodeTh[0];
  const thSec = (i: number) => (nodeTh[i + 1] - nodeTh[i]) / segLen(i);
  const thSlope = (i: number) => {
    // slope at node i for explicit segments: match the neighbouring implicit segment, else monotone
    const p = (i + M - 1) % M, q = i % M;
    if (!expl(q)) {
      const k = nodeIdx(q);
      if (!expl(p) && k >= 4) return (theta[k] - theta[k - 4]) / (4 * ds);
      if (!expl(q + 1) && k + 4 <= N) return (theta[k + 4] - theta[k]) / (4 * ds);
    }
    const d0 = thSec(p), d1 = thSec(q);
    if (d0 * d1 <= 0) return 0;
    const h0 = segLen(p), h1 = segLen(q), w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / d0 + w2 / d1);
  };
  for (let i = 0; i < M; i++) {
    if (!expl(i) && !expl(i + 1)) continue;
    const a = nodeIdx(i), b = nodeIdx(i + 1), m0 = thSlope(i), m1 = thSlope(i + 1);
    for (let k = a; k <= b; k++) {
      const t = Math.min(1, Math.max(0, (k * ds - nodeS[i]) / segLen(i)));
      theta[k] = hermite(nodeTh[i], m0, nodeTh[i + 1], m1, segLen(i), t);
    }
  }
  const thS = smoothPeriodic(theta.subarray(0, N) as Float64Array, 5 / ds, totalTurn, true);

  // ── 5. width, curl, final frames ──
  const wN = nodes.map((n) => n.w), cN = nodes.map((n) => n.curl ?? 0);
  const wM = pchipSlopes(nodeS, wN, L), cM = pchipSlopes(nodeS, cN, L);
  for (let i = 0, seg = 0; i < N; i++) {
    const s = i * ds, o = i * STRIDE;
    while (seg < M - 1 && nodeS[seg + 1] <= s) seg++;
    const n1 = (seg + 1) % M, h = segLen(seg), t = (s - nodeS[seg]) / h;
    lut[o + O_W] = hermite(wN[seg], wM[seg], wN[n1], wM[n1], h, t);
    lut[o + O_C] = hermite(cN[seg], cM[seg], cN[n1], cM[n1], h, t);
    T(i, t0); ptU.fromArray(pt, i * 3); ptR.crossVectors(t0, ptU);
    const c = Math.cos(thS[i]), sn = Math.sin(thS[i]);
    up.copy(ptU).multiplyScalar(c).addScaledVector(ptR, sn).toArray(lut, o + O_U);
    v1.crossVectors(t0, up).toArray(lut, o + O_R);
  }

  // ── 6. curvature ──
  const kap = new Float64Array(N), pit = new Float64Array(N), twi = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = ((i + N - 1) % N) * STRIDE, b = ((i + 1) % N) * STRIDE, o = i * STRIDE;
    const dx = (lut[b + O_T] - lut[a + O_T]) / (2 * ds), dy = (lut[b + O_T + 1] - lut[a + O_T + 1]) / (2 * ds), dz = (lut[b + O_T + 2] - lut[a + O_T + 2]) / (2 * ds);
    kap[i] = dx * lut[o + O_R] + dy * lut[o + O_R + 1] + dz * lut[o + O_R + 2];
    pit[i] = dx * lut[o + O_U] + dy * lut[o + O_U + 1] + dz * lut[o + O_U + 2];
    twi[i] = ((lut[b + O_U] - lut[a + O_U]) * lut[o + O_R] + (lut[b + O_U + 1] - lut[a + O_U + 1]) * lut[o + O_R + 1] + (lut[b + O_U + 2] - lut[a + O_U + 2]) * lut[o + O_R + 2]) / (2 * ds);
  }
  const kS = smoothPeriodic(kap, 2 / ds, 0, false), pS = smoothPeriodic(pit, 2 / ds, 0, false), tS = smoothPeriodic(twi, 2 / ds, 0, false);
  for (let i = 0; i < N; i++) { const o = i * STRIDE; lut[o + O_K] = kS[i]; lut[o + O_P] = pS[i]; lut[o + O_TW] = tS[i]; }

  // ── 7. node units, zones, features in metres ──
  const nodeToS = (n: number) => {
    const i = Math.floor(n), f = n - i, j = mod(i, M);
    return mod(nodeS[j] + f * segLen(j), L);
  };
  const sToNode = (s: number) => {
    s = mod(s, L);
    let lo = 0, hi = M - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (nodeS[m] <= s) lo = m; else hi = m - 1; }
    return lo + (s - nodeS[lo]) / segLen(lo);
  };
  const range = (from: number, to: number): [number, number] => {
    const a = nodeToS(from); let b = nodeToS(to);
    if (b <= a) b += L;
    return [a, b];
  };
  const flags = new Uint8Array(N);
  const widthRaw = (s: number) => lut[(Math.floor(mod(s, L) / ds) % N) * STRIDE + O_W];
  const features: TrackFeatures = {
    zones: def.zones.map((z) => { const [s0, s1] = range(z.from, z.to); return { kind: z.kind, s0, s1, tag: z.tag }; }),
    boosts: def.boosts.map((b) => { const s = nodeToS(b.at), w = b.w ?? 5, len = b.len ?? 9; return { s, x: b.x, w, len }; }),
    ramps: def.ramps.map((r) => { const s1 = nodeToS(r.at); return { s0: s1 - r.len, s1, h: r.h, x: r.x ?? 0, w: r.w ?? Infinity }; }),
    islands: def.islands.map((r) => { const [s0, s1] = range(r.from, r.to); return { s0, s1, x: r.x, w: r.w }; }),
    items: def.items.map((it) => {
      const s = nodeToS(it.at), n = it.count ?? 5, spread = it.spread ?? widthRaw(s) * 0.68, x0 = it.x ?? 0;
      return { s, xs: Array.from({ length: n }, (_, i) => x0 + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread)) };
    }),
    photons: def.photons.flatMap((ph) => {
      const a = nodeToS(ph.from); let b = nodeToS(ph.to); if (b < a) b += L;
      return Array.from({ length: ph.count }, (_, i) => {
        const t = ph.count === 1 ? 0 : i / (ph.count - 1), e = t * t * (3 - 2 * t);
        return { s: mod(a + (b - a) * t, L), x: ph.x + ((ph.x2 ?? ph.x) - ph.x) * e };
      });
    }),
  };
  for (const z of features.zones) {
    const f = ZONE_FLAG[z.kind];
    if (!f) continue;
    for (let k = Math.ceil(z.s0 / ds); k * ds < z.s1; k++) flags[mod(k, N)] |= f;
  }

  const wrap = (s: number) => mod(s, L);
  const delta = (a: number, b: number) => { let d = (b - a) % L; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; return d; };

  const rampAt = (s: number, x: number, slope: boolean) => {
    let best = 0;
    for (let i = 0; i < features.ramps.length; i++) {
      const r = features.ramps[i], len = r.s1 - r.s0;
      const d = mod(s - r.s0, L);
      if (d >= len) continue;
      const e = r.w === Infinity ? 1 : (r.w * 0.5 + 0.5 - Math.abs(x - r.x)) / 1;
      if (e <= 0) continue;
      const side = Math.min(1, e), u = d / len;
      const v = slope ? (r.h / len) * rampCurveD(u) * side : r.h * rampCurve(u) * side;
      if (v > best) best = v;
    }
    return best;
  };

  // ── 8. racing line ──
  const { lineX, lineK, lineV } = solveLine();

  function solveLine() {
    const X = new Float64Array(N), K = new Float64Array(N), V = new Float64Array(N);
    // coarse grid, refined 32 → 4 m
    const lim = (s: number, m: number): [number, number] => {
      const w = widthRaw(s), i = Math.floor(mod(s, L) / ds) % N;
      const c = lut[i * STRIDE + O_C];
      let half = Math.max(0.5, w / 2 - m);
      if (c * w > 2.4) half = Math.min(half, w * 0.2);            // stay near the floor of a tube
      if (flags[i] & TrackFlag.NoRail) half = Math.max(0.5, half - 1);
      return [-half, half];
    };
    let prev: Float64Array | null = null, prevN = 0;
    let side: number[] = [];
    for (const target of [32, 16, 8, 4]) {
      const n = Math.max(24, Math.round(L / target)), h = L / n;
      const x = new Float64Array(n), lo = new Float64Array(n), hi = new Float64Array(n), k = new Float64Array(n), att = new Float64Array(n), attX = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const s = i * h;
        // average curvature over the cell so coarse levels see every bend
        let ks = 0, c = 0; const span = Math.max(1, Math.round(h / ds / 2));
        for (let j = -span; j <= span; j++) { ks += lut[mod(Math.round(s / ds) + j, N) * STRIDE + O_K]; c++; }
        k[i] = ks / c;
        const [a, b] = lim(s, 2.4); lo[i] = a; hi[i] = b;
        if (prev) { const f = (i / n) * prevN, a0 = Math.floor(f); x[i] = prev[a0 % prevN] * (1 - f + a0) + prev[(a0 + 1) % prevN] * (f - a0); }
      }
      if (target === 16) side = features.islands.map((is) => { // choose a side once the rough line is known
        let m = 0, c = 0; for (let s = is.s0; s < is.s1; s += h) { m += x[Math.round(mod(s, L) / h) % n]; c++; }
        return m / c >= is.x ? 1 : -1;
      });
      if (target <= 16) {
        features.islands.forEach((is, q) => {
          for (let s = is.s0 - 12; s < is.s1 + 6; s += h * 0.5) {
            const i = Math.round(mod(s, L) / h) % n;
            if (side[q] > 0) lo[i] = Math.min(hi[i] - 0.2, Math.max(lo[i], is.x + is.w / 2 + 1.9));
            else hi[i] = Math.max(lo[i] + 0.2, Math.min(hi[i], is.x - is.w / 2 - 1.9));
          }
        });
        for (const r of features.ramps) if (r.w !== Infinity) {
          for (let s = r.s0 - 10; s < r.s1 + 2; s += h * 0.5) {
            const i = Math.round(mod(s, L) / h) % n;
            lo[i] = Math.max(lo[i], r.x - r.w / 2 + 1.5); hi[i] = Math.min(hi[i], r.x + r.w / 2 - 1.5);
          }
        }
        for (const b of features.boosts) {
          for (let s = b.s - b.len / 2 - 4; s < b.s + b.len / 2; s += h * 0.5) {
            const i = Math.round(mod(s, L) / h) % n;
            att[i] = 6e-7 * (32 / target); attX[i] = b.x;
          }
        }
        for (const z of features.zones) if (z.kind === 'gap') { // fly straight over gaps
          for (let s = z.s0 - 20; s < z.s1 + 10; s += h * 0.5) { const i = Math.round(mod(s, L) / h) % n; lo[i] *= 0.6; hi[i] *= 0.6; }
        }
      }
      // minimise Σ (k + ½k²x + x'')² + a·x'² − b·k·x : curvature² per metre of path, plus a pull to the inside for the shorter way
      const ih2 = 1 / (h * h), A = 2e-6 / (h * h) * 16, B = 1.1e-4;
      const iters = target === 32 ? 1200 : 400;
      for (let it = 0; it < iters; it++) {
        const rev = it & 1;
        for (let q = 0; q < n; q++) {
          const i = rev ? n - 1 - q : q;
          const im = (i + n - 1) % n, ip = (i + 1) % n, imm = (i + n - 2) % n, ipp = (i + 2) % n;
          // residuals without x_i: each term is c_j·x_i + d_j
          const c0 = 0.5 * k[i] * k[i] - 2 * ih2, d0 = k[i] + (x[im] + x[ip]) * ih2, d1 = k[im] + 0.5 * k[im] * k[im] * x[im] + (x[imm] - 2 * x[im]) * ih2, d2 = k[ip] + 0.5 * k[ip] * k[ip] * x[ip] + (x[ipp] - 2 * x[ip]) * ih2;
          const num = -c0 * d0 - ih2 * d1 - ih2 * d2 + A * (x[im] + x[ip]) + B * k[i] + att[i] * attX[i];
          const den = c0 * c0 + 2 * ih2 * ih2 + 2 * A + att[i] + 1e-9;
          let nx = num / den;
          nx = x[i] + 1.5 * (nx - x[i]);
          x[i] = nx < lo[i] ? lo[i] : nx > hi[i] ? hi[i] : nx;
        }
      }
      prev = x; prevN = n;
    }
    const src = prev!, n = prevN;
    for (let i = 0; i < N; i++) {
      const f = (i / N) * n, a = Math.floor(f), t = f - a;
      const p0 = src[(a + n - 1) % n], p1 = src[a % n], p2 = src[(a + 1) % n], p3 = src[(a + 2) % n];
      // uniform B-spline: C2, stays inside the corridor
      X[i] = ((1 - t) ** 3 * p0 + (3 * t ** 3 - 6 * t * t + 4) * p1 + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * p2 + t ** 3 * p3) / 6;
    }
    // path curvature and speed limit
    const span = Math.round(3 / ds);
    for (let i = 0; i < N; i++) {
      const o = i * STRIDE, c = lut[o + O_K];
      const dd = (X[(i + span) % N] - 2 * X[i] + X[(i + N - span) % N]) / ((span * ds) ** 2);
      K[i] = c / Math.max(0.3, 1 - c * X[i]) + dd;
    }
    const Ks = smoothPeriodic(K, 4 / ds, 0, false);
    for (let i = 0; i < N; i++) {
      K[i] = Ks[i];
      const o = i * STRIDE;
      // two-step fixed point: grip depends on load, load depends on speed
      let v = 90;
      const grav = (flags[i] & TrackFlag.Grav) !== 0;
      const gN = grav ? GRAVITY * 1.4 : GRAVITY * lut[o + O_U + 1];
      const gR = grav ? 0 : -GRAVITY * lut[o + O_R + 1];
      for (let q = 0; q < 6; q++) {
        const a = LAT_REF * 0.94 * gripScale(gN + v * v * lut[o + O_P]) + 0.5 * gR * Math.sign(K[i]);
        v = 0.5 * v + 0.5 * Math.min(140, Math.sqrt(Math.max(12, a) / Math.max(1e-5, Math.abs(K[i]))));
      }
      V[i] = v;
    }
    for (let q = 0; q < 2 * N; q++) { // braking, two laps so the seam is right
      const i = N - 1 - (q % N), j = (i + 1) % N;
      const vb = Math.sqrt(V[j] * V[j] + 2 * BRAKE_REF * 0.82 * ds);
      if (V[i] > vb) V[i] = vb;
    }
    return { lineX: X, lineK: K, lineV: V };
  }

  // ── queries ──
  const lerpAt = (arr: Float64Array, s: number) => {
    const f = wrap(s) / ds; let i = Math.floor(f); const t = f - i; if (i >= N) i -= N;
    return arr[i] + (arr[i + 1 === N ? 0 : i + 1] - arr[i]) * t;
  };
  const chan = (s: number, ch: number) => {
    const f = wrap(s) / ds; let i = Math.floor(f); const t = f - i; if (i >= N) i -= N;
    const a = lut[i * STRIDE + ch], b = lut[(i + 1 === N ? 0 : i + 1) * STRIDE + ch];
    return a + (b - a) * t;
  };

  const makeFrame = (): TrackFrame => ({
    s: 0, pos: new THREE.Vector3(), t: new THREE.Vector3(0, 0, -1), r: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 1, 0),
    width: 0, curl: 0, kappa: 0, pitch: 0, flags: 0,
  });

  const frameAt = (s: number, out: TrackFrame): TrackFrame => {
    s = wrap(s);
    const f = s / ds; let i = Math.floor(f); const t = f - i; if (i >= N) i -= N;
    const a = i * STRIDE, b = (i + 1 === N ? 0 : i + 1) * STRIDE;
    const t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = (t3 - 2 * t2 + t) * ds, h01 = 3 * t2 - 2 * t3, h11 = (t3 - t2) * ds, q = 1 - t;
    out.s = s;
    out.pos.set(
      h00 * lut[a] + h10 * lut[a + 3] + h01 * lut[b] + h11 * lut[b + 3],
      h00 * lut[a + 1] + h10 * lut[a + 4] + h01 * lut[b + 1] + h11 * lut[b + 4],
      h00 * lut[a + 2] + h10 * lut[a + 5] + h01 * lut[b + 2] + h11 * lut[b + 5]);
    let x = q * lut[a + 3] + t * lut[b + 3], y = q * lut[a + 4] + t * lut[b + 4], z = q * lut[a + 5] + t * lut[b + 5];
    let l = 1 / Math.sqrt(x * x + y * y + z * z);
    x *= l; y *= l; z *= l; out.t.set(x, y, z);
    let ux = q * lut[a + 9] + t * lut[b + 9], uy = q * lut[a + 10] + t * lut[b + 10], uz = q * lut[a + 11] + t * lut[b + 11];
    const d = ux * x + uy * y + uz * z; ux -= d * x; uy -= d * y; uz -= d * z;
    l = 1 / Math.sqrt(ux * ux + uy * uy + uz * uz); ux *= l; uy *= l; uz *= l;
    out.u.set(ux, uy, uz);
    out.r.set(y * uz - z * uy, z * ux - x * uz, x * uy - y * ux);
    out.width = q * lut[a + O_W] + t * lut[b + O_W];
    out.curl = q * lut[a + O_C] + t * lut[b + O_C];
    out.kappa = q * lut[a + O_K] + t * lut[b + O_K];
    out.pitch = q * lut[a + O_P] + t * lut[b + O_P];
    out.flags = flags[i];
    return out;
  };

  const fr = makeFrame();
  const toWorld = (s: number, x: number, h: number, out: THREE.Vector3, normal?: THREE.Vector3, right?: THREE.Vector3) => {
    frameAt(s, fr);
    const c = fr.curl, a = c * x;
    let ox: number, oy: number, cs: number, sn: number;
    if (Math.abs(a) < 1e-4) { ox = x; oy = 0.5 * c * x * x; cs = 1; sn = a; }
    else { cs = Math.cos(a); sn = Math.sin(a); ox = sn / c; oy = (1 - cs) / c; }
    // normal = U cos − R sin
    const kr = ox - sn * h, ku = oy + cs * h, r = fr.r, u = fr.u;
    out.set(fr.pos.x + r.x * kr + u.x * ku, fr.pos.y + r.y * kr + u.y * ku, fr.pos.z + r.z * kr + u.z * ku);
    if (normal) normal.set(u.x * cs - r.x * sn, u.y * cs - r.y * sn, u.z * cs - r.z * sn);
    if (right) right.set(r.x * cs + u.x * sn, r.y * cs + u.y * sn, r.z * cs + u.z * sn);
    return out;
  };

  const projRing = Array.from({ length: 16 }, () => ({ s: 0, x: 0, h: 0 })); let projI = 0;
  const project = (p: THREE.Vector3, hintS?: number) => {
    let s: number;
    const dist2 = (i: number) => { const o = i * STRIDE; const dx = p.x - lut[o], dy = p.y - lut[o + 1], dz = p.z - lut[o + 2]; return dx * dx + dy * dy + dz * dz; };
    if (hintS === undefined || !Number.isFinite(hintS)) {
      const step = Math.max(1, Math.round(4 / ds)); let best = Infinity, bi = 0;
      for (let i = 0; i < N; i += step) { const d = dist2(i); if (d < best) { best = d; bi = i; } }
      s = bi * ds;
    } else {
      // coarse walk downhill around the hint, then Newton
      let i = Math.floor(wrap(hintS) / ds) % N, d = dist2(i);
      for (let st = Math.round(16 / ds); st >= 1; st >>= 1) {
        for (let guard = 0; guard < 64; guard++) {
          const a = (i + st) % N, b = (i + N - st) % N, da = dist2(a), db = dist2(b);
          if (da < d && da <= db) { d = da; i = a; } else if (db < d) { d = db; i = b; } else break;
        }
      }
      s = i * ds;
    }
    let a = 0, b = 0;
    for (let it = 0; it < 5; it++) {
      frameAt(s, fr);
      const dx = p.x - fr.pos.x, dy = p.y - fr.pos.y, dz = p.z - fr.pos.z;
      const e = dx * fr.t.x + dy * fr.t.y + dz * fr.t.z;
      a = dx * fr.r.x + dy * fr.r.y + dz * fr.r.z; b = dx * fr.u.x + dy * fr.u.y + dz * fr.u.z;
      const m = Math.max(0.25, 1 - a * fr.kappa - b * fr.pitch);
      if (Math.abs(e) < 1e-6) break;
      s = wrap(s + Math.max(-8, Math.min(8, e / m)));
    }
    const o = projRing[projI = (projI + 1) & 15], c = fr.curl;
    o.s = s;
    if (Math.abs(c) < 1e-5) { o.x = a; o.h = b; }
    else if (c > 0) { const q = 1 / c - b; o.x = Math.atan2(a, q) / c; o.h = 1 / c - Math.hypot(a, q); }
    else { const q = b - 1 / c; o.x = Math.atan2(-a, q) / c; o.h = 1 / c + Math.hypot(a, q); }
    return o;
  };

  const lineRing = Array.from({ length: 16 }, () => ({ x: 0, speed: 0 })); let lineI = 0;
  const line = (s: number, topSpeed: number) => {
    const o = lineRing[lineI = (lineI + 1) & 15];
    o.x = lerpAt(lineX, s);
    o.speed = Math.min(topSpeed, lerpAt(lineV, s) * Math.sqrt(latScale(topSpeed)));
    return o;
  };

  const corridor = (s: number, x: number, out: [number, number]) => {
    const w = chan(s, O_W); out[0] = -w / 2; out[1] = w / 2;
    for (let i = 0; i < features.islands.length; i++) {
      const is = features.islands[i], hw = islandHalf(is, mod(s - is.s0, L));
      if (hw <= 0) continue;
      if (x >= is.x) out[0] = Math.max(out[0], is.x + hw); else out[1] = Math.min(out[1], is.x - hw);
    }
    return out;
  };

  return {
    def, length: L, startS: nodeToS(def.start), features, ds, count: N, lut, flags, lineX, lineK, lineV,
    nodeToS, sToNode, makeFrame, frameAt, toWorld, project, line,
    flagsAt: (s) => flags[Math.floor(wrap(s) / ds) % N],
    rampHeight: (s, x) => rampAt(s, x, false),
    rampSlope: (s, x) => rampAt(s, x, true),
    wrap, delta, corridor,
    lineCurvature: (s) => lerpAt(lineK, s), lineSlope: (s) => (lerpAt(lineX, s + 2) - lerpAt(lineX, s - 2)) / 4,
    twistAt: (s) => chan(s, O_TW), kappaAt: (s) => chan(s, O_K), pitchAt: (s) => chan(s, O_P),
    widthAt: (s) => chan(s, O_W), curlAt: (s) => chan(s, O_C),
    isTube: (s) => chan(s, O_C) * chan(s, O_W) > TAU * 0.985,
  };
}
