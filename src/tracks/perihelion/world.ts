/**
 * The station, sector by sector. Rules of the composition: the star is to the right of the launch deck and low, so mass stands on the left and only thin things on the right;
 * every sector has one landmark (habitat ring, docking loop, spindle, asteroid, sails, second ring, avenue); under everything runs the station's skeleton.
 */
import * as THREE from 'three';
import type { TrackRuntime } from '../../core/types';
import { marks } from './layout';
import { along, free, onRoad, type PutOptions, type Yard } from './place';
import anchors from './anchors.json';

type V3 = THREE.Vector3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export interface Lane { ids: number[]; a: V3; b: V3; speed: number; m: THREE.Matrix4; phase: number[]; plume: number; /** metres from the centre to the engines */ tail: number }
export interface Wheel { ids: number[]; local: THREE.Matrix4[]; frame: THREE.Matrix4; inv: THREE.Matrix4; speed: number }
export interface World { wheels: Wheel[]; lanes: Lane[]; ringA: THREE.Matrix4; ringB: THREE.Matrix4; sparks: V3[]; sails: { left: THREE.Matrix4; right: THREE.Matrix4 } }

export function compose(track: TrackRuntime, yard: Yard, fleet: Yard, rocks: Yard, density: number): World {
  // density < 1 (low quality) leaves out part of the dressing of the far trusses and some rocks; everything at the road stays

  const L = track.length, f = track.makeFrame(), S = (n: string, m = 0) => track.wrap(track.nodeToS(marks[n]) + m), R = mulberry(9), rr = (a: number, b: number) => a + (b - a) * R();
  const span = (a: number, b: number, step: number, fn: (s: number, i: number) => void) => { if (b < a) b += L; let i = 0; for (let s = a; s < b; s += step) fn(track.wrap(s), i++); };
  const hw = (s: number) => track.frameAt(s, f).width / 2, pos = (s: number, x = 0, h = 0) => track.toWorld(s, x, h, V(0, 0, 0));
  const heading = (s: number) => { track.frameAt(s, f); return (Math.atan2(f.t.x, -f.t.z) * 180) / Math.PI; };
  // ── clearance: nothing that is placed freely may touch the corridor of the road ──
  const lane: number[] = []; for (let s = 0; s < L; s += 6) { const w = hw(s); for (const x of [-w, 0, w]) for (const h of [0.5, 7]) { const p = pos(s, x, h); lane.push(p.x, p.y, p.z); } }
  const inv = new THREE.Matrix4(), q = V(0, 0, 0);
  const clear = (y: Yard, n: string, m: THREE.Matrix4, margin: number) => {
    const g = y.kit.get(n)!.near, b = g.boundingBox!, k = m.getMaxScaleOnAxis(), e = margin / k, c = g.boundingSphere!.center.clone().applyMatrix4(m), r = g.boundingSphere!.radius * k + margin; inv.copy(m).invert();
    for (let i = 0; i < lane.length; i += 3) { const dx = lane[i] - c.x, dy = lane[i + 1] - c.y, dz = lane[i + 2] - c.z; if (dx * dx + dy * dy + dz * dz > r * r) continue; q.set(lane[i], lane[i + 1], lane[i + 2]).applyMatrix4(inv); if (q.x > b.min.x - e && q.x < b.max.x + e && q.y > b.min.y - e && q.y < b.max.y + e && q.z > b.min.z - e && q.z < b.max.z + e) return false; }
    return true;
  };
  const road = (n: string, s: number, x: number, h: number, yaw = 0, k = 1, o?: PutOptions, level = false) => yard.put(n, onRoad(track, track.wrap(s), x, h, yaw, k, level), o);
  const thin = mulberry(77), tryPut = (n: string, m: THREE.Matrix4, margin = 9, o?: PutOptions, y = yard) => (density < 1 && margin >= 8 && thin() < 0.4 ? -1 : clear(y, n, m, margin) ? y.put(n, m, o) : -1);

  // ───────────── reusable phrases ─────────────
  /** Skeleton under a stretch of solid road. */
  const under = (a: number, b: number) => span(a, b, 24, (s, i) => { road('truss_bay', s, 0, -9.4, 0, 1, { shadow: true }); if (i % 9 === 4) tryPut('tanks', onRoad(track, s, 0, -30, 90, 0.8), 6); });
  const lamps = (a: number, b: number, step: number, side = 0) => span(a, b, step, (s, i) => { const w = hw(s) + 1.5; if (side >= 0) road('lamp', s, w, -0.4); if (side <= 0) road('lamp', s + (side ? 0 : step / 2 * (i % 2)), -w, -0.4, 180); });
  const gates = (list: number[], n = 'frame_gate') => list.forEach((s) => road(n, s, 0, 0));
  const board = (s: number, side: number, pic: number, out = 9, yaw = 16, h = 0, k = 1) => road('board', s, side * (hw(s) + out * k), h, side * yaw, k, { pic }, true);
  const aprons = (a: number, b: number, side: number) => span(a, b, 24, (s) => { const w = hw(s) + 1.0; if (side > 0) road('apron', s, w, -0.32); else road('apron', s + 24, -w, -0.32, 180); });
  /** Kilometres of station: a 34 m truss with modules, tanks, sails and dishes hanging off it. */
  const spine = (a: V3, b: V3, seed: number, dress = 1, k = 1) => {
    const n = Math.floor(a.distanceTo(b) / (60 * k)), d = V(0, 0, 0).subVectors(b, a).normalize(), side = V(0, 1, 0).cross(d).normalize(), u = d.clone().cross(side), r = mulberry(seed);
    for (let i = 0; i < n; i++) {
      const p = a.clone().addScaledVector(d, i * 60 * k), e = p.clone().addScaledVector(d, 10); tryPut('mega_bay', along(p, e, V(0, 1, 0), k), 8); if (r() > dress) continue;
      const t = r(), at = (x: number, y: number, z: number) => p.clone().addScaledVector(side, x * k).addScaledVector(u, y * k).addScaledVector(d, z * k), look = (c: V3, to: V3, up = u) => along(c, c.clone().add(to), up, k), sg = r() < 0.5 ? 1 : -1;
      if (t < 0.2) for (const z of [15, 45]) tryPut('hab_cyl', look(at(sg * 30, 6, z), d), 10);
      else if (t < 0.34) { tryPut('solar_wing', look(at(sg * 18, 0, 30), side.clone().multiplyScalar(sg), V(1, 0.2, 0)), 10); tryPut('solar_wing', look(at(-sg * 18, 0, 30), side.clone().multiplyScalar(-sg), V(1, 0.2, 0)), 10); }
      else if (t < 0.46) tryPut('radiator', look(at(sg * 18, 4, 30), side.clone().multiplyScalar(sg)), 10); else if (t < 0.58) tryPut('tanks', look(at(0, -30, 30), side), 10); else if (t < 0.68) tryPut('dish', look(at(0, 18, 30), d), 10, { seed: r() });
      else if (t < 0.8) tryPut('block_b', look(at(0, 17, 30), d), 12); else if (t < 0.88) tryPut('masts', look(at(0, 17, 30), d), 10); else tryPut('containers', look(at(sg * 24, -8, 30), d), 10);
    }
  };
  /** Buildings along the road: their feet are far below, so the road runs between facades like a street in the air. */
  const town = (a: number, b: number, side: number, gap: number, seed: number, tall = 0.35, rise = 0) => { const r = mulberry(seed); let s = a; const end = b < a ? b + L : b; while (s < end) { const t = r(), n = t < tall ? 'tower' : t < 0.7 ? 'block_a' : 'block_b', len = n === 'tower' ? 44 : n === 'block_a' ? 50 : 64, p = track.wrap(s + len / 2), out = hw(p) + gap + r() * 16 + (n === 'tower' ? 26 : 19); tryPut(n, onRoad(track, p, side * out, (n === 'tower' ? -52 - r() * 36 : -24 - r() * 18) + rise, side * (90 + (r() - 0.5) * 8), 1, true), 7, { seed: r() }); s += len + r() * 26; } };
  /** Markers on the outside of every real corner. */
  span(0, L - 1, 22, (s) => { track.frameAt(s, f); const k = f.kappa, w = f.width / 2; if (Math.abs(k) < 1 / 175 || Math.abs(f.curl) > 0.004 || f.u.y < 0.8) return; const si = k > 0 ? -1 : 1; const m = onRoad(track, s, si * (w + 3.4), 1.7, si * 20); if (k < 0) m.multiply(new THREE.Matrix4().makeRotationZ(Math.PI)); yard.put('chevron', m, { shadow: false }); });

  // ───────────── 1. launch deck ─────────────
  const st = S('start'); road('start_gate', st, 0, 0, 0, 1, { lod: 1e5 });
  aprons(L - 24, S('edge', -20), -1); aprons(L - 24, S('edge', -20), 1);
  for (const d of [-62, 0, 62]) road('stand', st + 6 + d, -(hw(st) + 7), 0, 180, 1, { lod: 260 });
  road('stand', st + 40, hw(st) + 9, 0); road('control', st + 112, -(hw(st) + 7), 0, 180, 1, { lod: 1e5 });
  span(st - 130, S('edge', -30), 31, (s, i) => { road('lamp', s, hw(s) + 1.7, -0.35); if (i % 4 === 3) road('flood', s + 8, -(hw(s) + 23), -0.3, 20); });
  [[-96, 4], [100, 1], [146, 9], [192, 6]].forEach(([d, p]) => board(st + d, 1, p, 12, 12)); [[-112, 10], [160, 5], [205, 0]].forEach(([d, p]) => board(st + d, -1, p, 13, 14));
  for (const [d, x, n, yaw] of [[-40, 21, 'containers', 0], [84, 23, 'containers', 90], [132, 22, 'shuttle', 200], [-20, 15, 'crew', 90], [74, 14, 'crew', 200], [174, 16, 'crew', 30], [178, 24, 'tug', 120], [214, 22, 'arm', 0]] as const) road(n, st + d, x + 11, n === 'shuttle' ? 2.4 : n === 'tug' ? 2 : -0.28, yaw);
  for (const [d, x] of [[126, -16], [22, -14.6], [-34, -14.6]] as const) road('crew', st + d, x, -0.28, 90);
  under(S('avenue', -10), S('edge', -4)); town(L - 30, S('edge', -40), -1, 34, 3, 0.45);
  span(st - 100, S('edge'), 76, (s, i) => { tryPut('masts', onRoad(track, s, hw(s) + 46, -8, 0, 1), 6); if (i % 2) tryPut('radiator', onRoad(track, s, hw(s) + 30, -9, -90, 1), 6); tryPut('hab_cyl', onRoad(track, s, -26, -34, 0, 1), 8); });
  spine(V(0, 258, 210), V(0, 258, -400), 21); spine(V(-150, 236, 120), V(-150, 260, -420), 22); spine(V(120, 210, 260), V(210, 214, -470), 25, 0.7);
  for (const x of [-15, 15]) for (const z of [-60, -240]) tryPut('tower', free(x * 3.4, 250, z, 0, 180), 6);

  // ───────────── 2. over the edge, through the habitat ring ─────────────
  gates([S('edge', 14), S('edge', 62), S('edge', 110), S('dive', 26), S('dive', 74), S('diveB', 0), S('diveB', 48), S('diveB', 96)]);
  spine(V(-62, 262, -420), V(-190, 20, -800), 31, 0.6); spine(V(70, 262, -420), V(230, -10, -820), 32, 0.6);
  const ringA = free(0, 236, -752, 0), ringB = new THREE.Matrix4();

  // ───────────── 3. the truss sweepers ─────────────
  under(S('floor', 20), S('loopIn', -30)); lamps(S('floor', 10), S('loopIn', -40), 42); gates([S('t1', 60), S('t1x', 22), S('t2', 40), S('t2x', 30)]);
  spine(V(560, 30, -1150), V(-1700, 70, -1230), 33); spine(V(-120, 40, -760), V(-640, 48, -690), 34); spine(V(-1500, -80, -1500), V(700, -120, -1560), 35, 0.5);
  town(S('t1', 60), S('t1x', 10), 1, 22, 41, 0.3); town(S('t1x', 30), S('t2x', 60), -1, 22, 42, 0.4); town(S('t2', 0), S('loopIn', -60), 1, 30, 43, 0.3);
  board(S('t1', 26), 1, 3, 8, 24); board(S('t1x', 34), -1, 1, 8); board(S('t2', 90), 1, 7, 8); board(S('t2x', 44), -1, 8, 8);

  // ───────────── 4. the docking loop ─────────────
  const lo = V(0, 0, 0), a4 = S('loopIn'), b4 = S('loopOut'), box = new THREE.Box3(); for (let s = a4; s < b4; s += 4) box.expandByPoint(pos(s)); box.getCenter(lo); const h4 = heading(a4 - 10);
  const side4 = V(Math.cos((h4 * Math.PI) / 180), 0, Math.sin((h4 * Math.PI) / 180)); // right of the road
  yard.put('berth', free(lo.x, lo.y, lo.z, h4), { lod: 500 }); for (const d of [-34, 34]) yard.put('loop_ring', free(lo.x + side4.x * d, lo.y, lo.z + side4.z * d, h4), { lod: 420 });
  for (const d of [-1, 1]) { tryPut('freighter', free(lo.x + side4.x * d * 150, lo.y + 30, lo.z + side4.z * d * 150, h4 + 90 * d + 90, 0, 0, 1), 8, { lod: 420 }); tryPut('cable', along(lo.clone().addScaledVector(side4, d * 40).setY(lo.y + 78), lo.clone().addScaledVector(side4, d * 400).setY(lo.y + 260)), 4); }
  gates([S('loopIn', -52)]); span(S('loopIn', 40), S('loopOut', -36), 34, (s) => { for (const d of [-1, 1]) road('buoy', s, d * (hw(s) + 2.4), 0.6, 0, 0.9); });

  // ───────────── 5. the turning spindle ─────────────
  const pa = pos(S('tubeB'), 0, 8), pb = pos(S('tubeC'), 0, 8), ax = pb.clone().sub(pa), len = ax.length(); ax.normalize(); const wheels: Wheel[] = [];
  const spin = (ids: number[], fr: THREE.Matrix4, speed: number) => { const i = fr.clone().invert(); wheels.push({ ids, frame: fr, inv: i, speed, local: ids.map((k) => i.clone().multiply(fleet.items[k].m)) }); };
  { // axis along model +Y in Blender = -Z here
    const mid = pa.clone().add(pb).multiplyScalar(0.5), n = Math.ceil((len + 30) / 24), start = mid.clone().addScaledVector(ax, -n * 12), ids: number[] = [], one = (n: string, d: number, roll: number, flip = false) => { const p = start.clone().addScaledVector(ax, d), m = along(p, p.clone().addScaledVector(ax, flip ? -1 : 1)); m.multiply(new THREE.Matrix4().makeRotationZ(roll)); ids.push(fleet.put(n, m, { lod: 170 })); return m; };
    for (let i = 0; i < n; i++) one('drum_seg', i * 24, (i * Math.PI) / 6); one('drum_cap', 0, 0); one('drum_cap', n * 24, 0, true);
    for (let i = 0; i < 6; i++) { const m = along(start.clone().addScaledVector(ax, -4), start.clone()); m.multiply(new THREE.Matrix4().makeRotationZ((i * Math.PI) / 3)); if (i % 2 === 0) ids.push(fleet.put('freighter', m.clone().multiply(free(0, 118, 40, 0, 0, 0, 0.62)), { lod: 300 })); else ids.push(fleet.put('shuttle', m.clone().multiply(free(0, 111, 0, 0, 90, 0, 1.5)), { lod: 200 })); }
    spin(ids, along(start, pb), 0.055);
  }
  span(S('tubeA', 20), S('tubeB', -30), 36, (s) => road('frame_ring', s, 0, -1.6, 0, 1.28)); span(S('tubeC', 40), S('tubeD', -10), 38, (s) => road('frame_ring', s, 0, -1.6, 0, 1.28));
  spine(V(-900, 40, -640), V(-1500, 60, -260), 51); spine(V(-1180, 210, -900), V(-1560, 230, -420), 52, 0.8);

  // ───────────── 6. hairpin yard and corkscrew ─────────────
  under(S('tubeD', 10), S('corkIn', -20)); under(S('corkOut', 20), S('hardBx', 40)); lamps(S('tubeD', 20), S('corkIn', -30), 34); lamps(S('corkOut', 24), S('hardBx', 30), 30);
  span(S('corkIn'), S('corkOut', 4), 35, (s) => road('frame_ring', s, 0, 0)); board(S('tubeD', 60), 1, 2, 8, 24); board(S('corkOut', 40), 1, 6, 8, 20); board(S('hardB', 20), 1, 10, 9, 26);
  spine(V(-1420, 96, -520), V(-1330, 60, 260), 53); spine(V(-1010, 40, 120), V(-560, 30, 60), 54); town(S('hardB', -20), S('hardBx', 20), 1, 24, 55, 0.35); town(S('tubeD', 40), S('hardA', 40), 1, 26, 56, 0.5);

  // ───────────── 7. the ribbon over the rings ─────────────
  span(S('hardBx', 50), S('rockA', 0), 30, (s, i) => { for (const d of [-1, 1]) road('buoy', s, d * (hw(s) + 2.0), 0.2 + (i % 2) * 0.3, 0, 1); }); gates([S('ribbonA', -10), S('ribbonB', 40)]);
  { const n = Math.floor(620 * density), a = S('hardBx', 20), b = S('rockA', 40), p = V(0, 0, 0); for (let i = 0; i < n; i++) { const s = a + R() * (b - a), k = Math.pow(R(), 6) * 2.4 + 0.04, far = 16 + k * 70 + Math.pow(R(), 1.6) * 330, th = rr(-2.7, -0.35) + (R() < 0.3 ? 2.6 : 0); track.frameAt(s, f); p.copy(f.pos).addScaledVector(f.r, Math.cos(th) * far); p.y += Math.sin(th) * far * 0.55; const m = free(p.x, p.y, p.z, R() * 360, R() * 360, R() * 360, k); if (clear(rocks, 'loose_0', m, 6)) rocks.put(`loose_${i % 3}`, m, { seed: R(), lod: 30 + k * 60, shadow: k > 0.35 }); } }
  spine(V(-1050, -40, -420), V(-60, -90, -760), 61, 0.8); spine(V(-760, 10, 260), V(420, -30, 330), 62, 0.8);

  // ───────────── 8. the hollow asteroid ─────────────
  for (const n of rocks.kit.keys()) if (n.startsWith('rock_')) rocks.put(n, new THREE.Matrix4(), { seed: 0, lod: 160 });
  const sparks: V3[] = []; let k8 = 0;
  for (const a of anchors as { s: number; side: number; wall: number | null; floor: (number[] | null)[]; roof: number | null }[]) {
    k8++; const base = a.floor[1] ?? a.floor[0]; if (!base || a.wall === null) continue; const h = heading(a.s), w = hw(a.s);
    const at = (p: number[], n: string, yaw: number, k = 1, sink = 0.4) => tryPut(n, free(p[0], p[1] - sink, p[2], h + yaw, 0, 0, k), 2.2, { lod: 140 });
    if (k8 % 5 === 0) at(base, 'flood', a.side * 30, 0.8); else if (k8 % 5 === 2 && a.wall > w + 14) { const j = at(a.floor[2] ?? base, 'rig', a.side * 120, 0.9); if (j >= 0) sparks.push(V((a.floor[2] ?? base)[0], (a.floor[2] ?? base)[1] + 1.2, (a.floor[2] ?? base)[2])); } else if (k8 % 5 === 3) at(a.floor[2] ?? base, a.wall > w + 18 ? 'containers' : 'arm', a.side * 80, 0.8); else if (k8 % 5 === 4 && a.wall > w + 7) { const j = at(base, 'arm', a.side * 90, 1.1); if (j >= 0) sparks.push(V(base[0], base[1] + 5, base[2])); }
    if (k8 % 3 === 0 && a.wall > w + 2) road('lamp', a.s, a.side * (w + 1.6), -0.4, a.side > 0 ? 0 : 180);
  }
  under(S('rockA', 14), S('rockB', 30)); gates([S('rockA', 34), S('rockB', 24)]); board(S('rockA', 6), 1, 8, 9, 18);
  { const c = V(-116, 118, -296), n = Math.floor(150 * density); for (let i = 0; i < n; i++) { const d = V(R() - 0.5, (R() - 0.5) * 0.5, R() - 0.5).normalize().multiplyScalar(rr(230, 520)).add(c), k = d.y > 200 ? 0.1 + 0.35 * R() : Math.pow(R(), 4) * 2.6 + 0.12, m = free(d.x, d.y, d.z, R() * 360, R() * 360, 0, k); if (clear(rocks, 'loose_0', m, 8)) rocks.put(`loose_${i % 3}`, m, { seed: R() * 0.4, lod: 40 + k * 60, shadow: k > 0.4 }); } }

  // ───────────── 9. between the sails ─────────────
  const lip = pos(S('sail.lip')), sh = 88, sx = lip.x + 60, sails = { left: free(sx + 40, lip.y + 62, lip.z - 208, sh - 16), right: free(sx + 40, lip.y + 62, lip.z + 208, sh + 16) };
  for (const m of [sails.left, sails.right]) { // booms from the hub to the corners; the hub is a small station in the middle
    const at = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(m); yard.put('sail_hub', m.clone().multiply(new THREE.Matrix4().makeScale(1.7, 1.7, 1.7)), { lod: 500 });
    for (const [bx, by] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const a = at(bx * 5, by * 5, -1), e = at(bx * 178, by * 178, -1), n = 12, u = V(0, 0, 1).transformDirection(m); for (let i = 0; i < n; i++) { const p = a.clone().lerp(e, i / n), t = a.clone().lerp(e, (i + 1) / n), bm = along(p, t, u); bm.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); bm.multiply(new THREE.Matrix4().makeScale(1.5, p.distanceTo(t) / 20, 1.5)); yard.put('boom', bm, { lod: 240 }); } tryPut('buoy', free(e.x, e.y, e.z, sh, 0, 0, 2.2), 4); }
  }
  gates([S('sailUp', -90), S('sailUp', -30), S('sailUp', 22)]); span(S('rockB', 60), S('sail.lip', -10), 26, (s) => { for (const d of [-1, 1]) road('buoy', s, d * (hw(s) + 2.0), 0.3); }); span(S('sail.land', 8), S('pipeA'), 28, (s) => { for (const d of [-1, 1]) road('buoy', s, d * (hw(s) + 2.0), 0.3); });
  spine(V(200, 0, -520), V(1500, 20, -700), 71); spine(V(340, -20, -60), V(560, -30, -40), 72, 0.9);

  // ───────────── 10. outside of the coolant main ─────────────
  { const a = S('pipeA', 2), b = S('pipeD', 4), n = Math.round((b - a) / 11.6), P = (i: number) => pos(a + ((b - a) * i) / n, 0, -11.5); let p0 = P(0); const put = (p: V3, e: V3, u: V3) => { const m = along(p, e, u); m.multiply(new THREE.Matrix4().makeTranslation(0, 11.5, 0)); m.multiply(new THREE.Matrix4().makeScale(1, 1, p.distanceTo(e) / 11.9)); yard.put('pipe_seg', m, { lod: 220 }); };
    for (let i = 0; i < n; i++) { const e = P(i + 1); track.frameAt(a + ((b - a) * i) / n, f); put(p0, e, f.u); if (i % 9 === 5) { const u = f.u.clone(); for (const d of [-1, 1]) tryPut('truss_bay', along(p0.clone().addScaledVector(u, -10).addScaledVector(f.r, d * 6), p0.clone().addScaledVector(u, -40).addScaledVector(f.r, d * 26), f.t, 0.7), 2); } p0 = e; }
    for (const [s0, dir] of [[a, -1], [b, 1]] as const) { let p = pos(s0, 0, -11.5); track.frameAt(s0, f); const d = f.t.clone().multiplyScalar(dir), u = f.u.clone(), turn = new THREE.Quaternion().setFromAxisAngle(f.r, -dir * 0.085); for (let i = 0; i < 26; i++) { if (i < 13) { d.applyQuaternion(turn); u.applyQuaternion(turn); } const e = p.clone().addScaledVector(d, 11.7); if (dir > 0) put(p, e, u); else put(e, p, u); p = e; } }
  }
  span(S('pipeA', 20), S('pipeD', -10), 60, (s, i) => { if (i % 2) road('frame_ring', s, 0, -14, 0, 1.75); }); spine(V(640, 20, -240), V(1300, 30, -250), 73); spine(V(720, 190, -560), V(1500, 210, -640), 74, 0.9);

  // ───────────── 11. up the inside of the second ring ─────────────
  { const c = V(0, 0, 0); let n = 0; for (let s = S('ringA', 60); s < S('ringB', -60); s += 12) { track.frameAt(s, f); const k = 1 / f.kappa; if (Math.abs(k) < 600) { c.add(f.pos).addScaledVector(f.r, k); n++; } } c.divideScalar(n);
    // fitted (tools: sampled against the whole lap): the body of the ring passes 24 m clear above the way in and below the way out, the terraces hang 50-90 m outside the climbing road
    const p0 = pos(S('ringA', 30)), p1 = pos(S('ringB', -30)), pm = pos((S('ringA') + S('ringB')) / 2), e1 = p1.clone().sub(p0).normalize(), e2 = pm.clone().sub(p0); e2.addScaledVector(e1, -e2.dot(e1)).normalize(); const nrm = e1.clone().cross(e2).normalize(); if (nrm.y < 0) nrm.negate(); c.copy(p0).add(p1).multiplyScalar(0.5).addScaledVector(e2, 60).addScaledVector(nrm, -20); nrm.addScaledVector(e2, Math.tan((-16 * Math.PI) / 180)).normalize();
    const z = nrm, x = V(1, 0, 0).addScaledVector(z, -z.x).normalize(), y = z.clone().cross(x); ringB.makeBasis(x, y, z).setPosition(c);
    // a hub city in the eye of the ring
    yard.put('berth', free(c.x, c.y + 10, c.z, 20, 90, 0, 2.6), { lod: 600 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 24 + i * 9; tryPut(i % 3 === 0 ? 'tower' : i % 3 === 1 ? 'block_a' : 'hab_cyl', free(c.x + Math.cos(a) * r, c.y - 60 + (i % 4) * 14, c.z + Math.sin(a) * r, (a * 180) / Math.PI), 14, { lod: 340 }); }
    for (let i = 0; i < 3; i++) tryPut('dish', free(c.x + 30 * Math.cos(i * 2.1), c.y + 78, c.z + 30 * Math.sin(i * 2.1), i * 90), 10); }
  lamps(S('ringA', 10), S('ringB', 10), 46, 1); span(S('ringA', 20), S('ringB'), 30, (s) => road('buoy', s, -(hw(s) + 2.2), 0.4)); gates([S('ringA', 60), S('ringA', 300), S('ringA', 540), S('ringA', 780), S('ringB', -10)]);
  board(S('ringA', 170), -1, 2, 9, 20); board(S('ringA', 430), -1, 9, 9, 20); board(S('ringA', 690), -1, 4, 9, 20);

  // ───────────── 12. the avenue ─────────────
  town(S('avenue', 20), S('lastA', 40), -1, 14, 81, 0.25, 8); town(S('avenue', 30), S('lastA', 0), 1, 18, 82, 0.2, 4); town(S('avenue', 0), S('lastA', 60), -1, 74, 86, 0.35, 30); town(S('avenue', 0), S('lastA', 20), 1, 80, 87, 0.3, 22); town(S('lastA', 20), L - 40, 1, 22, 83, 0.4, 6); town(S('lastA', 0), L - 40, 1, 84, 88, 0.4, 26); lamps(S('avenue'), S('lastB', -10), 40);
  span(S('avenue', 90), S('lastA', -60), 118, (s, i) => { road('frame_gate', s, 0, 0); board(s + 44, i % 2 ? 1 : -1, (i * 3 + 1) % 11, 10, 14); }); aprons(S('avenue', 200), S('avenue', 440), 1); aprons(S('lastA', -230), S('lastA', -40), -1);
  for (const d of [230, 290]) road('stand', S('avenue', d), hw(S('avenue', d)) + 8, 0, 0, 1, { lod: 240 }); road('stand', S('lastA', -150), -(hw(S('lastA')) + 8), 0, 180);
  spine(V(1020, 170, 40), V(60, 236, 330), 84); spine(V(1100, 330, -340), V(260, 390, 60), 85, 0.8);

  // ───────────── far: the rest of the station ─────────────
  spine(V(-2600, 420, -1500), V(-900, 520, -2300), 91, 0.9, 1.8); spine(V(-2500, -260, 900), V(1800, -340, 1500), 92, 0.7, 2); spine(V(1900, 260, -1700), V(2300, 120, 500), 93, 0.8, 1.8);
  for (let i = 0; i < 26; i++) { const a = i * 2.39996, d = rr(900, 2300), m = free(Math.cos(a) * d - 100, rr(-240, 520), Math.sin(a) * d - 300, R() * 360, 0, 0, rr(1.4, 2.6)); tryPut(['tower', 'dish', 'solar_wing', 'hab_cyl', 'block_a', 'radiator'][i % 6], m, 60); }
  // energy lines and tethers, long enough to lead the eye from one sector to the next
  const line = (a: V3, b: V3, n = 'tether') => { const d = a.distanceTo(b), k = Math.ceil(d / 100), e = b.clone().sub(a).divideScalar(k); for (let i = 0; i < k; i++) { const p = a.clone().addScaledVector(e, i), m = along(p, p.clone().add(e)); m.multiply(new THREE.Matrix4().makeScale(1, 1, d / k / 100)); tryPut(n, m, 5, { shadow: false, lod: 400 }); } };
  line(V(0, 236, -752), V(0, 236, -2600)); line(V(-1300, 420, -300), V(-1300, -900, -300)); line(V(-420, 240, -1190), V(-1240, 220, -1100)); line(V(lo.x, lo.y + 84, lo.z), V(-60, 270, -300)); line(V(1160, 260, -250), V(60, 420, -40)); line(V(700, 30, 310), V(700, 1400, 900), 'cable'); line(V(-560, 40, 160), V(-900, 900, 1100), 'cable'); line(V(330, 380, -360), V(1300, 330, -900));

  // ───────────── wheels and traffic ─────────────
  for (const [m, sp, seed] of [[ringA, 0.03, 0], [ringB, -0.024, 0.5]] as const) { const ids: number[] = []; for (let i = 0; i < 36; i++) ids.push(fleet.put('ring_seg', m.clone().multiply(new THREE.Matrix4().makeRotationZ((i * Math.PI) / 18)), { seed: (i * 0.618 + seed) % 1, lod: 270 })); spin(ids, m, sp); }
  const lanes: Lane[] = [], flow = (n: string, a: V3, b: V3, count: number, speed: number, k: number, plume: number) => { const m = along(a, b, V(0, 1, 0), k), ids: number[] = [], ph: number[] = []; for (let i = 0; i < count; i++) { ids.push(fleet.put(n, m, { lod: n === 'freighter' ? 380 : 200, seed: (i * 0.37) % 1 })); ph.push((i + 0.4 * R()) / count); } lanes.push({ ids, a, b, speed: speed / a.distanceTo(b), m, phase: ph, plume, tail: n === 'freighter' ? 96 : n === 'shuttle' ? 13 : 5 }); };
  flow('shuttle', V(-1500, 330, -520), V(900, 380, -640), 5, 46, 1.4, 1); flow('shuttle', V(1700, 270, -190), V(-1500, 60, -660), 5, 60, 1.4, 1); flow('tug', V(-420, 190, 260), V(-330, 240, -560), 4, 16, 1.6, 0.6); flow('freighter', V(-2100, 60, -1700), V(2100, 210, -1360), 3, 24, 1.5, 3); flow('freighter', V(1900, 40, 260), V(-1700, -10, 420), 3, 26, 1.3, 3);
  flow('shuttle', V(640, 390, 760), V(330, 290, -1400), 4, 52, 1.4, 1); flow('tug', V(240, 190, -470), V(1250, 170, -470), 4, 18, 1.6, 0.6); flow('freighter', V(900, 480, -2100), V(-1500, 560, -1100), 2, 22, 1.6, 3); flow('tug', V(-1290, 190, -760), V(-900, 150, 120), 3, 14, 1.6, 0.6);
  return { wheels, lanes, ringA, ringB, sparks, sails };
}
