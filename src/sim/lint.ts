/** Layout linter: finds what would make a track undrivable or ugly before anyone builds scenery around it. */
import * as THREE from 'three';
import { TrackFlag, type TrackDef } from '../core/types';
import { createBus } from '../core/bus';
import { autopilot } from './ai';
import { FALLBACK_SPECS } from './fallbackSpecs';
import { createCar, stepCar, type World } from './vehicle';
import { createTrack, type TrackRuntimeEx } from './track';
import { ACCEL_REF, BRAKE_REF, CLASS_TOP, GRAVITY, latScale } from './tuning';

export interface LintIssue { level: 'error' | 'warn' | 'info'; s: number; node: number; msg: string }
export interface JumpReport { lip: number; kind: 'ramp' | 'crest'; speed: number; airTime: number; distance: number; landS: number; landForce: number; margin: number | null }
export interface LintReport {
  id: string; length: number; nodes: number;
  lap: { cadet: number; pro: number; apex: number };
  minSpeed: { s: number; kmh: number };
  /** Share of the lap below 75% of top speed at Pro. */
  cornering: number;
  climb: { min: number; max: number };
  jumps: JumpReport[];
  issues: LintIssue[];
  ok: boolean;
}

/** Forward/backward speed profile along the racing line: ideal lap without boosts. */
export function speedProfile(track: TrackRuntimeEx, top: number): Float64Array {
  const n = track.count, v = new Float64Array(n), ds = track.ds;
  for (let i = 0; i < n; i++) v[i] = track.line(i * ds, top).speed;
  for (let q = 0; q < 2 * n; q++) {
    const i = q % n, j = (i + 1) % n;
    const a = ACCEL_REF * Math.max(0.02, 1 - Math.pow(v[i] / (top * 1.02), 2.2));
    const vb = Math.sqrt(v[i] * v[i] + 2 * a * ds);
    if (v[j] > vb) v[j] = vb;
  }
  return v;
}
export function idealLap(track: TrackRuntimeEx, top: number): number {
  const v = speedProfile(track, top); let t = 0;
  for (let i = 0; i < v.length; i++) t += (track.ds * Math.max(0.3, 1 - track.lineX[i] * track.kappaAt(i * track.ds))) / Math.max(5, v[i]);
  return t;
}

/** Drive the real vehicle model over the lip at speed `v` (autopilot steers) and report where it comes down. */
export function simulateJump(track: TrackRuntimeEx, lip: number, v: number, x = 0, runup = 45, difficulty: 'cadet' | 'pro' = 'pro') {
  const car = createCar({ id: 0, name: '', code: '', isPlayer: false, carId: '', livery: null as never }, FALLBACK_SPECS[0], difficulty), bus = createBus(), w: World = { track, bus, time: 0, live: true };
  let force = 0; bus.on('land', (e) => { force = e.force; });
  car.s = track.wrap(lip - runup); car.x = x; car.V = v; car.h = track.rampHeight(car.s, x); let air = 0, peak = 0, off = 0, down = -1;
  for (let k = 0; k < 120 * 9; k++) {
    autopilot(track, car, 1); car.input.brake = 0; car.input.throttle = 1; if (track.delta(car.s, lip) > 0) car.V = v;
    stepCar(w, car, 1 / 120);
    if (car.respawnTime > 0) return { s: car.s, h: -9, t: air, vh: -40, distance: track.delta(lip, car.s), peak, fell: true };
    const past = track.delta(lip, car.s);
    if (!car.grounded) { air += 1 / 120; peak = Math.max(peak, car.h); off = car.s; } else if (past > 0 && air > 0.1) { down = car.s; break; } else if (past > 60 && air <= 0.1) { down = car.s; break; }
  }
  void off; return { s: down < 0 ? car.s : down, h: car.h, t: air, vh: -force, distance: track.delta(lip, down < 0 ? car.s : down), peak, fell: false };
}

export function lintTrack(def: TrackDef, track: TrackRuntimeEx = createTrack(def)): LintReport {
  const issues: LintIssue[] = [], L = track.length, top = CLASS_TOP.pro;
  const add = (level: LintIssue['level'], s: number, msg: string) => issues.push({ level, s: Math.round(track.wrap(s)), node: +track.sToNode(s).toFixed(2), msg });
  /** Report runs of a condition once, at the worst point. */
  const runs = (step: number, f: (s: number) => number, limit: number, rep: (s: number, worst: number, len: number) => void) => {
    let start = -1, worst = 0, ws = 0;
    for (let s = 0; s <= L; s += step) {
      const v = f(s);
      if (v > limit && s < L) { if (start < 0) { start = s; worst = 0; } if (v > worst) { worst = v; ws = s; } }
      else if (start >= 0) { rep(ws, worst, s - start); start = -1; }
    }
  };
  const near = (s: number, list: { s0: number; s1: number }[], pad: number) => list.some((r) => track.wrap(s - r.s0 + pad) < r.s1 - r.s0 + 2 * pad);
  const F = track.features, gaps = F.zones.filter((z) => z.kind === 'gap');

  // geometry
  runs(2, (s) => Math.abs(track.kappaAt(s)), 1 / 24, (s, k) => add('error', s, `radius ${(1 / k).toFixed(0)} m is too tight (min 24, better 30+)`));
  runs(2, (s) => Math.abs(track.kappaAt(s)) * track.widthAt(s) / 2 * (Math.abs(track.curlAt(s)) * track.widthAt(s) > 2 ? 0.4 : 1), 0.62, (s, v) => add('error', s, `inside edge folds: half width × curvature = ${v.toFixed(2)} (max 0.62). Wider radius or narrower road`));
  runs(2, (s) => { const v = Math.min(top, track.lineV[Math.floor(s / track.ds) % track.count]); return Math.abs(track.kappaAt(s + 5) - track.kappaAt(s - 5)) * v * v; }, 48,
    (s, v) => add('warn', s, `abrupt bend: lateral load changes by ${v.toFixed(0)} m/s² within 10 m. Ease the curve in (clothoid) or move nodes apart`));
  runs(2, (s) => Math.abs(track.twistAt(s)), 0.065, (s, v) => add(v > 0.12 ? 'error' : 'warn', s, `road twists ${(THREE.MathUtils.radToDeg(v)).toFixed(1)}°/m (aim for < 3.7°/m)`));
  runs(2, (s) => Math.abs(track.widthAt(s + 4) - track.widthAt(s - 4)) / 8, 0.42, (s, v) => add('warn', s, `width changes ${v.toFixed(2)} m per metre (aim for < 0.42)`));
  let minW = Infinity, minWs = 0; for (let s = 0; s < L; s += 2) if (track.widthAt(s) < minW) { minW = track.widthAt(s); minWs = s; }
  if (minW < 13) add(minW < 10 ? 'error' : 'warn', minWs, `road is only ${minW.toFixed(1)} m wide (8 cars need 14+)`);
  runs(2, (s) => (track.flagsAt(s) & TrackFlag.Grav ? 0 : (track.toWorld(s, 0, 0, tmp, nrm), 0.5 - nrm.y)), 0, (s) => add('error', s, 'surface is steeper than 60° but there is no `grav` zone: cars would fall off'));
  runs(2, (s) => (track.flagsAt(s) & TrackFlag.Grav ? 0 : track.curlAt(s) * track.widthAt(s)), 2.6, (s) => add('error', s, 'closed cross-section (curl × w > 2.6) needs a `grav` zone'));
  runs(2, (s) => track.curlAt(s) * track.widthAt(s), Math.PI * 2 + 0.02, (s, v) => add('error', s, `tube overlaps itself: curl × w = ${v.toFixed(2)} > 2π`));
  def.nodes.forEach((n, i) => { const m = def.nodes[(i + 1) % def.nodes.length]; const d = Math.hypot(n.p[0] - m.p[0], n.p[1] - m.p[1], n.p[2] - m.p[2]); if (d < 6) add('warn', track.nodeToS(i), `nodes ${i} and ${(i + 1) % def.nodes.length} are only ${d.toFixed(1)} m apart`); });

  // compression
  runs(2, (s) => { const v = Math.min(top, track.line(s, top).speed); return track.flagsAt(s) & TrackFlag.Grav ? 0 : v * v * track.pitchAt(s); }, 190, (s, v) => add('warn', s, `hard compression (${(v / 9.8).toFixed(0)} g): soften the dip`));

  // self-intersection and clearance
  {
    const step = 4, n = Math.floor(L / step), A = Array.from({ length: n }, (_, i) => track.frameAt(i * step, track.makeFrame()));
    const p = new THREE.Vector3(), seen: number[] = [];
    let bad = -1, badMsg = '', worst = 0, badS = 0;
    const flush = () => { if (bad >= 0) add('error', badS, badMsg); bad = -1; worst = 0; };
    for (let i = 0; i < n; i++) {
      let hit = false;
      for (let j = 0; j < n; j++) {
        const a = Math.abs(i - j) * step; if (Math.min(a, L - a) < 60) continue;
        const reach = (A[i].width + A[j].width) / 2 + 8;
        if (A[i].pos.distanceToSquared(A[j].pos) > reach * reach) continue;
        for (let q = -2; q <= 2; q++) {
          track.toWorld(j * step, (q / 4) * A[j].width, 0, p).sub(A[i].pos);
          if (Math.abs(p.dot(A[i].t)) > 3) continue;
          const h = p.dot(A[i].u), x = p.dot(A[i].r);
          const inside = A[i].curl * A[i].width > 3 ? Math.hypot(x, h - 1 / A[i].curl) < A[i].width / 6.28 + 1.5 : Math.abs(x) < A[i].width / 2 + 1 && h > -1 && h < 6.5;
          if (inside) { const depth = 6.5 - Math.abs(h); if (depth > worst) { worst = depth; badS = i * step; badMsg = `road collides with itself at s=${j * step} (node ${track.sToNode(j * step).toFixed(1)}): only ${h.toFixed(1)} m above. Needs 6.5 m clearance`; } hit = true; }
        }
      }
      if (hit) { bad = i; seen.push(i); } else flush();
    }
    flush();
  }

  // jumps
  const jumps: JumpReport[] = [];
  const hits = (g: { s0: number; s1: number }, s: number) => track.wrap(s - g.s0) < g.s1 - g.s0;
  for (const r of F.ramps) {
    const gap = gaps.find((g) => Math.abs(track.delta(r.s1, g.s0)) < 12), slope = (1.5 * r.h) / (r.s1 - r.s0);
    if (slope > 0.42) add('warn', r.s1, `ramp is steep (${THREE.MathUtils.radToDeg(Math.atan(slope)).toFixed(0)}°)`);
    const prof = Math.min(top, track.line(r.s1, top).speed);
    for (const k of [0.7, 1, 1.28]) {
      const v = prof * k, j = simulateJump(track, r.s1, v, r.w === Infinity ? 0 : r.x);
      const margin = gap ? track.delta(gap.s1, j.s) : null;
      jumps.push({ lip: Math.round(r.s1), kind: 'ramp', speed: Math.round(v * 3.6), airTime: +j.t.toFixed(2), distance: Math.round(j.distance), landS: Math.round(j.s), landForce: +(-j.vh).toFixed(1), margin: margin === null ? null : Math.round(margin) });
      if (gap && (margin! < 0 || j.fell)) add(k < 1 ? 'warn' : 'error', r.s1, `jump at ${Math.round(v * 3.6)} km/h falls short of the landing`);
      const lk = track.lineCurvature(j.s + 40);
      if (k > 1 && Math.abs(lk) > 1 / 70) add('warn', j.s, `boosted jump lands right before a tight corner (R ${(1 / Math.abs(lk)).toFixed(0)} m)`);
      if (j.vh < -34) add('warn', j.s, `hard landing (${(-j.vh).toFixed(0)} m/s down): lower the ramp or slope the landing downhill`);
      if (track.flagsAt(j.s) & TrackFlag.Gap) add('error', j.s, 'jump lands in another gap');
      // slow cars of the Cadet class
      if (k === 1 && gap) { const vc = Math.min(CLASS_TOP.cadet, track.line(r.s1, CLASS_TOP.cadet).speed) * 0.93, c = simulateJump(track, r.s1, vc, r.w === Infinity ? 0 : r.x, 45, 'cadet'); if (c.fell || track.delta(gap.s1, c.s) < 0) add('error', r.s1, `Cadet cars (${Math.round(vc * 3.6)} km/h) fall short of the landing`); }
    }
  }
  for (const g of gaps) if (!F.ramps.some((r) => Math.abs(track.delta(r.s1, g.s0)) < 12)) {
    const j = simulateJump(track, g.s0, Math.min(top, track.line(g.s0, top).speed) * 0.85);
    if (j.fell || track.delta(g.s1, j.s) < 0) add('error', g.s0, 'gap without a ramp at its start cannot be cleared');
  }
  // natural crests that throw the car
  for (let s = 0; s < L;) {
    const v = Math.min(top, track.line(s, top).speed), pr = near(s, F.ramps, 6) || near(s, gaps, 4);
    if (!pr && !(track.flagsAt(s) & TrackFlag.Grav) && -track.pitchAt(s) * v * v > GRAVITY * track.frameAt(s, fr).u.y) {
      const j = simulateJump(track, s, v);
      if (j.t > 0.25) { jumps.push({ lip: Math.round(s), kind: 'crest', speed: Math.round(v * 3.6), airTime: +j.t.toFixed(2), distance: Math.round(j.distance), landS: Math.round(j.s), landForce: +(-j.vh).toFixed(1), margin: null }); if (j.t > 1) add('warn', s, `crest throws the car for ${j.t.toFixed(1)} s without a ramp`); }
      s += Math.max(10, j.distance);
    } else s += 2;
  }

  // features on the road
  const co: [number, number] = [0, 0];
  const onRoad = (s: number, x: number, half: number, what: string) => {
    if (track.flagsAt(s) & TrackFlag.Gap) add('warn', s, `${what} floats over a gap`);
    track.corridor(s, x, co);
    if (x - half < co[0] - 0.05 || x + half > co[1] + 0.05) add('warn', s, `${what} at x=${x.toFixed(1)} sticks into a wall or island (free: ${co[0].toFixed(1)}..${co[1].toFixed(1)})`);
  };
  for (const b of F.boosts) {
    onRoad(b.s, b.x, b.w / 2, 'boost pad');
    let worst = Infinity, ws = 0; for (let d = 20; d < 150; d += 5) { const v = track.line(b.s + d, 999).speed; if (v < worst) { worst = v; ws = d; } }
    if (worst < top * 0.9) add(ws < 110 ? 'warn' : 'info', b.s, `boost pad ${ws} m before a ${Math.round(worst * 3.6)} km/h corner`);
  }
  for (const it of F.items) for (const x of it.xs) onRoad(it.s, x, 0.8, 'item gate');
  for (const p of F.photons) onRoad(p.s, p.x, 0.5, 'photon');
  for (const is of F.islands) { const w = track.widthAt(is.s0); const l = is.x - is.w / 2 + w / 2, r = w / 2 - is.x - is.w / 2; if (Math.min(l, r) < 6) add('warn', is.s0, `island leaves a lane of only ${Math.min(l, r).toFixed(1)} m (need 6+)`); }

  // start grid
  for (let d = -75; d <= 40; d += 5) {
    const s = track.startS + d;
    if (Math.abs(track.kappaAt(s)) > 1 / 260) { add('warn', s, 'start grid area (75 m before to 40 m after the line) should be straight'); break; }
    if (track.flagsAt(s) & (TrackFlag.Gap | TrackFlag.Grav)) { add('error', s, 'gap or grav zone inside the start grid area'); break; }
  }
  if (track.widthAt(track.startS) < 16) add('warn', track.startS, 'start straight should be 16+ m wide');

  let mn = Infinity, mx = -Infinity, vs = Infinity, vsAt = 0, slow = 0;
  for (let i = 0; i < track.count; i++) { const y = track.lut[i * 17 + 1]; mn = Math.min(mn, y); mx = Math.max(mx, y); if (track.lineV[i] < vs) { vs = track.lineV[i]; vsAt = i * track.ds; } if (track.lineV[i] < top * 0.75) slow++; }
  const lap = { cadet: +idealLap(track, CLASS_TOP.cadet).toFixed(1), pro: +idealLap(track, top).toFixed(1), apex: +idealLap(track, CLASS_TOP.apex).toFixed(1) };
  if (lap.pro < 45 || lap.pro > 105) add('info', 0, `Pro lap estimate ${lap.pro} s (design target 70-100 s, i.e. 5.5-8 km)`);
  if (vs * Math.sqrt(latScale(top)) < 33) add('warn', vsAt, `slowest corner is ${(vs * 3.6).toFixed(0)} km/h: feels like a full stop`);
  const order = { error: 0, warn: 1, info: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level] || a.s - b.s);
  void BRAKE_REF;
  return { id: def.id, length: Math.round(L), nodes: def.nodes.length, lap, minSpeed: { s: Math.round(vsAt), kmh: Math.round(vs * 3.6) }, cornering: +(slow / track.count).toFixed(2), climb: { min: Math.round(mn), max: Math.round(mx) }, jumps, issues, ok: !issues.some((i) => i.level === 'error') };
}
const tmp = new THREE.Vector3(), nrm = new THREE.Vector3();
const fr = { s: 0, pos: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), width: 0, curl: 0, kappa: 0, pitch: 0, flags: 0 };
