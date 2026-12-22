/**
 * The racing drivers and the cup (public/assets/stages/driver.glb, built by tools/blender/stages/driver.py).
 * One skinned mesh per driver. Poses are procedural: a few numbers per pose (hips, spine, head, where the hands go), blended and then solved with
 * two-bone IK, so feet stay planted and hands really hold the cup. Suit panels, helmet design and visor are drawn in the shader from the bind position.
 */
import * as THREE from 'three';
import type { Livery } from '../../core/types';
import { clamp, clamp01, lerp, smoothstep } from '../../core/math';
import { loadDecalFonts } from '../../cars/decals';
import { designOf } from '../../cars/liveries';
import { loadModel } from '../loader';
import { ease } from './common';

type V3 = [number, number, number];
interface Kit { body: THREE.BufferGeometry; cup: THREE.BufferGeometry; bones: [string, number, V3][]; hand: [V3, V3, V3]; head: V3; headSize: number }
let kit: Promise<Kit> | null = null;
/** Downloads the figure once. */
export function loadDrivers(): Promise<Kit> {
  return kit ??= (async () => {
    const [root] = await Promise.all([loadModel('stages/driver.glb'), loadDecalFonts().catch(() => {})]), geo = (n: string) => (root.getObjectByName(n) as THREE.Mesh).geometry;
    const body = geo('driver').clone(), m = body.attributes._mat, w = body.attributes._lit, n = m.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) { si[i * 4 + k] = Math.round(m.getComponent(i, k) * 255); s += sw[i * 4 + k] = w.getComponent(i, k); } for (let k = 0; k < 4; k++) sw[i * 4 + k] /= s || 1; }
    body.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); body.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); for (const k of ['_mat', '_lit', 'uv']) body.deleteAttribute(k);
    const u = root.userData as { bones: Kit['bones']; hand: Kit['hand']; head: V3; headSize: number }; return { body, cup: geo('cup'), bones: u.bones, hand: u.hand, head: u.head, headSize: u.headSize };
  })().catch((e) => { kit = null; throw e; });
}

// ───────────────────────── poses ─────────────────────────
/** Metres in the driver's own space (facing +z, left = +x), angles in radians. Hands are given in the space of the chest, as if the chest stood in its bind place. */
export interface Pose {
  hip: V3; /** hip turn, lean forward, lean to the left, chest turn against the hips */ yaw: number; lean: number; side: number; twist: number;
  head: V3; /** pitch, yaw, roll */
  L: Arm; R: Arm; /** feet: x, z, turn */ footL: V3; footR: V3;
}
/** Wrist, elbow direction, where the fingers point, back of the hand, and how far it is closed (0 flat, 1 fist). */
export interface Arm { p: V3; e: V3; x: V3; y: V3; c: number }
const mixV = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const mixArm = (a: Arm, b: Arm, k: number): Arm => ({ p: mixV(a.p, b.p, k), e: mixV(a.e, b.e, k), x: mixV(a.x, b.x, k), y: mixV(a.y, b.y, k), c: lerp(a.c, b.c, k) });
export const mixPose = (a: Pose, b: Pose, k: number): Pose => (k <= 0 ? a : k >= 1 ? b : { hip: mixV(a.hip, b.hip, k), yaw: lerp(a.yaw, b.yaw, k), lean: lerp(a.lean, b.lean, k), side: lerp(a.side, b.side, k), twist: lerp(a.twist, b.twist, k), head: mixV(a.head, b.head, k), L: mixArm(a.L, b.L, k), R: mixArm(a.R, b.R, k), footL: mixV(a.footL, b.footL, k), footR: mixV(a.footR, b.footR, k) });
const { sin, cos, abs, PI } = Math;

/** Weight on one leg, one hand on the hip, the other hanging loose. m = -1 mirrors it. */
export function idle(t: number, m: 1 | -1 = 1): Pose {
  const b = sin(t * 1.9), s = sin(t * 0.55), hang: Arm = { p: [0.315, 0.985 + 0.006 * b, 0.05 + 0.012 * s], e: [0.5, -0.1, -0.85], x: [0.05, -1, 0.16], y: [1, 0.05, 0.12], c: 0.45 }, rest: Arm = { p: [0.245, 1.075 + 0.004 * b, 0.035], e: [0.86, 0.1, -0.5], x: [-0.62, -0.42, 0.66], y: [0.35, 0.55, 0.76], c: 0.55 };
  const p: Pose = { hip: [0.034 + 0.008 * s, -0.012, 0], yaw: 0.10, lean: -0.02 + 0.012 * b, side: -0.055 - 0.012 * s, twist: -0.12, head: [-0.02 + 0.02 * sin(t * 0.8), 0.10 * sin(t * 0.43), 0.02], L: hang, R: mirror(rest), footL: [0.125, -0.02, 0.10], footR: [-0.185, 0.07, -0.42] }; return m > 0 ? p : flip(p);
}
const mirror = (a: Arm): Arm => ({ p: [-a.p[0], a.p[1], a.p[2]], e: [-a.e[0], a.e[1], a.e[2]], x: [-a.x[0], a.x[1], a.x[2]], y: [-a.y[0], a.y[1], a.y[2]], c: a.c });
export const flip = (p: Pose): Pose => ({ hip: [-p.hip[0], p.hip[1], p.hip[2]], yaw: -p.yaw, lean: p.lean, side: -p.side, twist: -p.twist, head: [p.head[0], -p.head[1], -p.head[2]], L: mirror(p.R), R: mirror(p.L), footL: [-p.footR[0], p.footR[1], -p.footR[2]], footR: [-p.footL[0], p.footL[1], -p.footL[2]] });
/** Big wave with the right arm to the people. */
export function wave(t: number, m: 1 | -1 = 1): Pose { const p = idle(t, 1), w = sin(t * 5.2), v = 0.5 + 0.5 * sin(t * 0.7); p.R = { p: [-0.40 - 0.085 * w, 1.915 + 0.02 * abs(w), 0.09], e: [-0.85, -0.55, 0.1], x: [-0.12 - 0.34 * w, 1, 0.10], y: [0.12, 0.10, -1], c: 0.02 }; p.side = 0.075 + 0.02 * w; p.lean = -0.07; p.head = [-0.16, 0.30 * (v - 0.5) - 0.12, -0.08]; p.hip[0] = -0.02 + 0.012 * w; return m > 0 ? p : flip(p); }
/** Both fists up, pumping. */
export function fists(t: number): Pose { const p = idle(t), q = t * 6.4, k = abs(sin(q * 0.5)), a = (m: number, z: number): Arm => ({ p: [m * (0.43 - 0.05 * k), 1.80 + 0.14 * k, 0.10 + z], e: [m * 0.9, -0.5, -0.12], x: [m * 0.10, 1, 0.05], y: [m * 0.25, 0.05, -1], c: 1 }); p.L = a(1, 0.02); p.R = a(-1, 0); p.side = 0.02 * sin(q * 0.5); p.yaw = 0; p.twist = 0.05 * sin(q * 0.25); p.lean = -0.11 + 0.03 * k; p.head = [-0.24, 0.12 * sin(t * 0.9), 0]; p.hip = [0, -0.028 * (1 - k), 0.01]; p.footL = [0.16, 0.0, 0.26]; p.footR = [-0.16, 0.0, -0.26]; return p; }
/** Applause in front of the chest, turned towards the winner by `look`. */
export function clap(t: number, look = 0): Pose { const p = idle(t), q = t * 14.5, g = 0.045 + 0.075 * Math.pow(0.5 + 0.5 * cos(q), 0.7), a = (m: number): Arm => ({ p: [m * (g + 0.042), 1.405 + m * 0.012, 0.335], e: [m * 0.86, -0.55, 0.05], x: [-m * 0.10, 0.72, 0.62], y: [m, 0.05, 0.10], c: 0.12 }); p.L = a(1); p.R = a(-1); p.twist = look * 0.45; p.head = [0.0, look * 0.75, 0.04 * sin(t)]; p.lean = 0.02; return p; }
/** Cup held up with both hands, pumped twice, then held. */
export function hoist(t: number, up: number): Pose {
  const p = idle(t), s = abs(sin(t * 3.3)) * 0.05 * smoothstep(0.85, 1, up), k = ease(clamp01(up)), y = lerp(1.09, 2.085 + s, k), z = lerp(0.34, 0.15, k) + 0.16 * sin(PI * k), f = lerp(0.35, 0.05, k);
  // hands round the stem from both sides, the right one lower
  p.R = { p: [-0.075, y - 0.035, z - 0.045], e: [-0.92, -0.30, lerp(-0.3, 0.12, k)], x: [0.52, 0.10, 0.85], y: [-0.85, 0.02, 0.52], c: 0.88 }; p.L = { p: [0.078, y + 0.045, z - 0.045], e: [0.92, -0.30, lerp(-0.3, 0.12, k)], x: [-0.52, 0.10, 0.85], y: [0.85, 0.02, 0.52], c: 0.88 };
  p.yaw = 0; p.twist = 0.04 * sin(t * 1.1); p.side = 0.015 * sin(t * 1.7); p.lean = lerp(0.06, -0.13, k); p.head = [lerp(0.24, -0.10, k), 0.16 * sin(t * 0.8), 0]; p.hip = [0, -0.03 * sin(PI * k) - 0.012 + s * 0.12, 0.015 * k]; p.footL = [0.215, 0.05, 0.34]; p.footR = [-0.195, -0.03, -0.36]; void f; return p;
}
/** Cup high in the right hand, the left arm salutes the stands. */
export function aloft(t: number): Pose {
  const p = idle(t), b = sin(t * 2.1), w = sin(t * 4.4); p.R = { p: [-0.34 + 0.012 * b, 1.965 + 0.018 * abs(w), 0.10], e: [-0.9, -0.42, 0.1], x: [-0.25, 0.32, 0.92], y: [-0.90, 0.28, -0.32], c: 0.92 };
  p.L = { p: [0.47 + 0.05 * w, 1.70 + 0.03 * abs(w), 0.20], e: [0.75, -0.65, 0.1], x: [0.30 + 0.22 * w, 1, 0.12], y: [-0.10, 0.10, -1], c: 0.05 }; p.side = 0.05 + 0.015 * b; p.lean = -0.08; p.yaw = -0.06; p.twist = 0.10 + 0.05 * sin(t * 0.6); p.head = [-0.17, 0.32 * sin(t * 0.6), -0.05]; p.hip = [-0.022, -0.012, 0.01]; p.footL = [0.18, 0.05, 0.34]; p.footR = [-0.12, -0.02, -0.16]; return p;
}

// ───────────────────────── rig ─────────────────────────
const a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), a3 = new THREE.Vector3(), a4 = new THREE.Vector3(), M0 = new THREE.Matrix4(), M1 = new THREE.Matrix4(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), eu = new THREE.Euler();
const V = (v: V3, o = new THREE.Vector3()) => o.set(v[0], v[1], v[2]);
/** Rotation that carries the frame (x0, n0) to (x1, n1); n is squared up against x. */
function carry(x0: THREE.Vector3, n0: THREE.Vector3, x1: THREE.Vector3, n1: THREE.Vector3, out: THREE.Quaternion) {
  const f = (x: THREE.Vector3, n: THREE.Vector3, m: THREE.Matrix4) => { const X = a3.copy(x).normalize(), N = a4.copy(n).addScaledVector(X, -n.dot(X)).normalize(); m.makeBasis(X, N, new THREE.Vector3().crossVectors(X, N)); return m; };
  f(x1, n1, M0); f(x0, n0, M1).transpose(); return out.setFromRotationMatrix(M0.multiply(M1));
}
interface Chain { a: THREE.Bone; b: THREE.Bone; c: THREE.Bone; d0: THREE.Vector3; e0: THREE.Vector3; n0: THREE.Vector3; la: number; lb: number }

export class Driver {
  readonly group = new THREE.Group(); readonly mesh: THREE.SkinnedMesh; private bone: Record<string, THREE.Bone> = {}; private rest: Record<string, THREE.Vector3> = {};
  private arms: { s: 1 | -1; cl: THREE.Bone; ch: Chain; x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3; fa: THREE.Bone; fb: THREE.Bone; th: THREE.Bone }[]; private legs: { s: 1 | -1; ch: Chain }[]; private u = driverUniforms(); private mat: THREE.MeshPhysicalMaterial; private canvas = document.createElement('canvas'); private tex: THREE.CanvasTexture;
  /** Hips above the floor in the bind pose. */
  private hipY: number;
  constructor(private k: Kit, livery: Livery, code: string, seed: number, build = 1) {
    const list: THREE.Bone[] = [], inv: THREE.Matrix4[] = []; k.bones.forEach(([n, p, v]) => { const b = new THREE.Bone(), at = V(v); b.name = n; if (p >= 0) { list[p].add(b); b.position.copy(at).sub(V(k.bones[p][2])); } else b.position.copy(at); list.push(b); inv.push(new THREE.Matrix4().makeTranslation(-v[0], -v[1], -v[2])); this.bone[n] = b; this.rest[n] = at; });
    this.hipY = this.rest.hips.y; this.canvas.width = this.canvas.height = 1024; this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.u.tPrint.value = this.tex; this.u.uHead.value.set(...k.head, k.headSize); this.u.uHandY.value.set(...k.hand[1]);
    this.mat = driverMaterial(this.u); const m = this.mesh = new THREE.SkinnedMesh(k.body, this.mat); m.name = 'driver'; m.bind(new THREE.Skeleton(list, inv), new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(list[0], m); this.group.scale.setScalar(build);
    const chain = (a: string, b: string, c: string): Chain => { const A = this.rest[a], B = this.rest[b], C = this.rest[c], d0 = B.clone().sub(A), e0 = C.clone().sub(B), la = d0.length(), lb = e0.length(); d0.normalize(); e0.normalize(); return { a: this.bone[a], b: this.bone[b], c: this.bone[c], d0, e0, n0: d0.clone().cross(e0).normalize(), la, lb }; };
    this.arms = ([1, -1] as const).map((s) => { const q = s > 0 ? 'L' : 'R', f = (v: V3) => new THREE.Vector3(v[0] * s, v[1], v[2]); return { s, cl: this.bone['clav' + q], ch: chain('arm' + q, 'fore' + q, 'hand' + q), x: f(k.hand[0]), y: f(k.hand[1]), z: f(k.hand[2]), fa: this.bone['fingA' + q], fb: this.bone['fingB' + q], th: this.bone['thumb' + q] }; });
    this.legs = ([1, -1] as const).map((s) => { const q = s > 0 ? 'L' : 'R'; return { s, ch: chain('thigh' + q, 'shin' + q, 'foot' + q) }; }); this.dress(livery, code, seed);
  }

  /** Turns a chain so that its end reaches `goal`, bending towards `pole`. Everything in the space of the chain's parent, which has the turn `par` in the figure's space. */
  private reach(c: Chain, from: THREE.Vector3, goal: THREE.Vector3, pole: THREE.Vector3, par: THREE.Quaternion, end: THREE.Quaternion) {
    const d = a0.copy(goal).sub(from); const L = clamp(d.length(), abs(c.la - c.lb) + 0.02, (c.la + c.lb) * 0.9985); d.normalize(); const x = (c.la * c.la - c.lb * c.lb + L * L) / (2 * L), h = Math.sqrt(Math.max(0, c.la * c.la - x * x));
    const side = a1.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), mid = new THREE.Vector3().copy(d).multiplyScalar(x).addScaledVector(side, h), up = mid.clone().normalize(), lo = new THREE.Vector3().copy(d).multiplyScalar(L).sub(mid).normalize(), n = a2.copy(up).cross(lo); if (n.lengthSq() < 1e-6) n.copy(side).cross(d); n.normalize();
    const nn = n.clone(), qu = carry(c.d0, c.n0, up, nn, new THREE.Quaternion()), qf = carry(c.e0, c.n0, lo, nn, new THREE.Quaternion());
    c.a.quaternion.copy(qc.copy(par).invert()).multiply(qu); c.b.quaternion.copy(qu).invert().multiply(qf); c.c.quaternion.copy(qf).invert().multiply(end);
  }

  pose(p: Pose) {
    const B = this.bone, R = this.rest; B.hips.position.set(p.hip[0], this.hipY + p.hip[1], p.hip[2]); B.hips.quaternion.setFromEuler(eu.set(p.lean * 0.2, p.yaw, -p.side * 0.6, 'YXZ'));
    B.spine.quaternion.setFromEuler(eu.set(p.lean * 0.4, p.twist * 0.45, p.side * 0.9, 'YXZ')); B.chest.quaternion.setFromEuler(eu.set(p.lean * 0.6, p.twist * 0.55, p.side * 0.7, 'YXZ'));
    B.neck.quaternion.setFromEuler(eu.set(p.head[0] * 0.35, p.head[1] * 0.35, p.head[2] * 0.4 - p.side * 0.5, 'YXZ')); B.head.quaternion.setFromEuler(eu.set(p.head[0] * 0.65, p.head[1] * 0.65, p.head[2] * 0.6 - p.side * 0.5, 'YXZ'));
    const chest = new THREE.Quaternion().copy(B.hips.quaternion).multiply(B.spine.quaternion).multiply(B.chest.quaternion);
    const at = (n: 'chest') => { void n; const o = new THREE.Vector3().copy(B.spine.position).applyQuaternion(B.hips.quaternion).add(B.hips.position); qa.copy(B.hips.quaternion).multiply(B.spine.quaternion); return o.add(a0.copy(B.chest.position).applyQuaternion(qa)); }; const C = at('chest');
    for (const r of this.arms) {
      const w = r.s > 0 ? p.L : p.R, goal = V(w.p).sub(R.chest).applyQuaternion(chest).add(C);
      // the collar bone follows the hand up and forward
      const up = smoothstep(1.35, 2.05, w.p[1]), fwd = smoothstep(0.12, 0.36, w.p[2]) * (1 - up); qa.setFromEuler(eu.set(0, -r.s * 0.22 * fwd, r.s * 0.40 * up, 'YXZ')); r.cl.quaternion.copy(qa); const par = qb.copy(chest).multiply(qa).clone();
      const cl = a0.copy(r.cl.position).applyQuaternion(chest).add(C).clone(), sh = a1.copy(r.ch.a.position).applyQuaternion(par).add(cl).clone(), pole = V(w.e, new THREE.Vector3()).applyQuaternion(chest).normalize();
      const x = V(w.x, new THREE.Vector3()).normalize(), y = V(w.y, new THREE.Vector3()).applyQuaternion(chest), end = carry(r.x, r.y, x.applyQuaternion(chest), y, new THREE.Quaternion()); this.reach(r.ch, sh, goal, pole, par, end);
      const f = lerp(-0.42, 0.95, w.c); r.fa.quaternion.setFromAxisAngle(r.z, -r.s * f); r.fb.quaternion.setFromAxisAngle(r.z, -r.s * lerp(-0.45, 1.05, w.c)); r.th.quaternion.setFromAxisAngle(r.x, r.s * lerp(-0.15, 0.75, w.c));
    }
    for (const l of this.legs) {
      const f = l.s > 0 ? p.footL : p.footR, turn = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, f[2]), hip = a0.copy(l.ch.a.position).applyQuaternion(B.hips.quaternion).add(B.hips.position).clone(), goal = new THREE.Vector3(f[0], R[l.s > 0 ? 'footL' : 'footR'].y, f[1] + R.footL.z);
      this.reach(l.ch, hip, goal, new THREE.Vector3(sin(f[2] * 0.8) * 0.9 + l.s * 0.10, 0, 1), B.hips.quaternion, turn);
    }
  }
  /** Puts an object into the right hand (or between both): its up axis runs along the fist, `at` metres above its foot. */
  hold(o: THREE.Object3D, at: number, hand: 'L' | 'R' = 'R') {
    this.group.updateWorldMatrix(true, true); const r = this.arms[hand === 'L' ? 0 : 1], b = r.ch.c, z = r.z.clone().transformDirection(b.matrixWorld), y = r.y.clone().transformDirection(b.matrixWorld), g = a0.copy(this.rest[b.name]).addScaledVector(r.x, 0.072).addScaledVector(r.y, -0.036).sub(this.rest[b.name]).applyMatrix4(b.matrixWorld).clone(); return { grip: g, up: z, back: y, at };
  }

  dress(l: Livery, code: string, seed: number) {
    const u = this.u, d = designOf(l), lum = (c: THREE.Color) => 0.3 * c.r + 0.6 * c.g + 0.1 * c.b, base = new THREE.Color(l.base), acc = new THREE.Color(l.accent), ink = new THREE.Color(d.ink); u.uBase.value.copy(base); u.uAccent.value.copy(acc); u.uGlow.value.set(l.glow);
    const dark = [base, acc, ink].sort((a, b) => lum(a) - lum(b))[0], light = [base, acc, ink].sort((a, b) => lum(b) - lum(a))[0]; u.uDark.value.copy(dark).lerp(new THREE.Color(0.012, 0.013, 0.016), lum(dark) > 0.05 ? 0.75 : 0.35); u.uLight.value.copy(light); u.uKind.value.set(seed % 5, l.finish === 'carbon' ? 1 : 0, l.finish === 'chrome' || l.finish === 'metallic' || l.finish === 'pearl' ? 1 : 0, 0);
    // prints: sponsor on the front, code on the back plate, number, code on the visor strip
    const c = this.canvas.getContext('2d')!, css = (x: THREE.Color) => `#${x.getHexString()}`, T = 'AGCarText', N = 'AGCarNumber'; c.clearRect(0, 0, 1024, 1024); c.textAlign = 'center'; c.textBaseline = 'middle'; const on = (bg: THREE.Color) => (lum(bg) > 0.22 ? css(u.uDark.value) : css(lum(light) > 0.3 ? light : new THREE.Color('#f3efe6')));
    const fit = (s: string, f: string, px: number, w: number, x: number, y: number, col: string) => { c.font = `${px}px ${f}`; const m = c.measureText(s).width, k = Math.min(1, w / m); c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = col; c.fillText(s, 0, px * 0.04); c.restore(); };
    fit(d.sponsors[0], T, 96, 372, 256, 150, on(base)); fit(d.sponsors[1], T, 48, 270, 256, 232, on(base)); fit(code, N, 210, 440, 768, 180, css(lum(light) > 0.25 ? light : new THREE.Color('#f3efe6'))); fit(d.sponsors[2], T, 60, 330, 768, 330, css(new THREE.Color(l.glow)));
    fit(String(l.number ?? 1), N, 380, 430, 256, 768, '#fff'); fit(code, N, 78, 460, 768, 580, '#fff'); this.tex.needsUpdate = true;
  }
  setEnv(t: THREE.Texture | null, k: number) { if (this.mat.envMap !== t) { const had = !!this.mat.envMap; this.mat.envMap = t; if (had !== !!t) this.mat.needsUpdate = true; } this.mat.envMapIntensity = k; }
  set time(t: number) { this.u.uTime.value = t; }
  /** Lamps: the key from the front left and the glow behind, linear colour times strength. */
  get key() { return this.u.uKey.value; } get back() { return this.u.uBack.value; }
  dispose() { this.mat.dispose(); this.tex.dispose(); this.mesh.skeleton.dispose(); }
}

// ───────────────────────── look ─────────────────────────
const driverUniforms = () => ({ uBase: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uLight: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uKind: { value: new THREE.Vector4() }, uHead: { value: new THREE.Vector4() }, uHandY: { value: new THREE.Vector3() }, tPrint: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uKey: { value: new THREE.Vector3(1.0, 0.90, 0.78) }, uBack: { value: new THREE.Vector3(1.0, 0.55, 0.28) }, uLamp: { value: new THREE.Vector3(0, 4.6, -9) } });
const PARS = /* glsl */`
varying vec3 vB; varying vec3 vBN; varying vec3 vC; varying vec3 vW; uniform vec3 uKey; uniform vec3 uBack; uniform vec3 uLamp;
uniform vec3 uBase; uniform vec3 uAccent; uniform vec3 uDark; uniform vec3 uLight; uniform vec3 uGlow; uniform vec4 uKind; uniform vec4 uHead; uniform vec3 uHandY; uniform sampler2D tPrint; uniform float uTime;
float drAO; vec3 drEmi; float drCoat; float drRough; float drMetal; float drBump; float drSheen; float drVisor;
float drIn(float d, float w) { return smoothstep(-w, w, d); }                      // coverage: 1 where d > 0
float drBand(float x, float a, float b, float w) { return drIn(x - a, w) * drIn(b - x, w); }
float drHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 drPrint(vec2 c, vec2 size, vec2 uv) { vec2 q = uv - c; if (abs(q.x) > size.x * 0.5 || abs(q.y) > size.y * 0.5) return vec4(0.0); return vec4(1.0); }
void drSurface(inout vec3 col) {
  int part = int(vC.z * 255.0 + 0.5); vec3 P = vB, N = normalize(vBN); float fw = max(length(fwidth(P)), 1e-5), w = fw * 0.75, s = P.x < 0.0 ? -1.0 : 1.0, ax = abs(P.x); drAO = clamp(vC.x, 0.0, 1.0); drEmi = vec3(0.0); drCoat = 0.0; drRough = 0.78; drMetal = 0.0; drBump = 0.0; drSheen = 1.0; drVisor = 0.0; float cre = vC.y;
  float near = 1.0 - smoothstep(0.0004, 0.0016, fw); vec3 deep = uDark, fab = uBase * 0.80, seam = vec3(0.0); float cut = 0.0; // cut = stitched seams
  #define SEAM(d) cut = max(cut, 1.0 - smoothstep(0.0011, 0.0011 + w * 1.6, abs(d)));
  if (part == 0) {
    col = fab; vec3 S = vec3(0.203, 1.500, -0.010), A = normalize(vec3(0.8387, -0.5446, -0.02)); vec3 q = vec3(ax, P.yz) - S; float t = dot(q, A); bool arm = ax > 0.225 && P.y > 1.0 && t > -0.01;
    if (arm) {
      float top = dot(N * vec3(s, 1.0, 1.0), vec3(0.5446, 0.8387, 0.0)), z = P.z + 0.008 - 0.20 * max(0.0, t - 0.30);
      float st = abs(z) - 0.021, k = drIn(-st, w) * drIn(top - 0.05, 0.02); col = mix(col, uAccent, k); float hl = drBand(abs(z), 0.0255, 0.0295, w) * drIn(top - 0.05, 0.02); col = mix(col, deep, hl);
      float under = drIn(-top - 0.42, 0.02); col = mix(col, deep, under); SEAM((top + 0.42) * 0.06)
      float el = smoothstep(0.075, 0.03, abs(t - 0.30)) * under; drBump += el * sin(t * 900.0) * 0.5 * near;
      float ring = drBand(t, 0.105, 0.135, w); col = mix(col, uAccent, ring * (1.0 - under)); float r2 = drBand(t, 0.142, 0.148, w); col = mix(col, deep, r2);
    } else if (P.y > 1.0905) {
      float edge = ax - mix(0.092, 0.150, smoothstep(1.10, 1.40, P.y)) + 0.03 * smoothstep(1.36, 1.5, P.y); float pn = drIn(edge, w); col = mix(col, deep, pn); SEAM(edge) SEAM(edge + 0.006)
      drBump += pn * sin(P.y * 820.0) * 0.45 * near; float e2 = drBand(edge, -0.020, -0.010, w); col = mix(col, uAccent, e2);
      if (N.z > 0.0) { SEAM(ax - 0.0016) vec2 uv = vec2(P.x / 0.27 + 0.5, (P.y - 1.115) / 0.2025); if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 d = texture2D(tPrint, vec2(uv.x * 0.5, 1.0 - (1.0 - uv.y) * 0.375)); col = mix(col, d.rgb / max(d.a, 0.02), d.a * step(0.02, d.a)); } }
      col = mix(col, deep, drIn(P.y - 1.545, w));
    } else if (P.y > 1.0475) { col = deep * 0.8; drRough = 0.5; float bk = drIn(0.031 - ax, w) * step(0.0, P.z); col = mix(col, vec3(0.62), bk); drMetal = bk; drRough = mix(drRough, 0.28, bk); drBump += (1.0 - bk) * sin(P.y * 1500.0) * 0.4 * near; }
    else {
      float zc = mix(0.004, 0.018, smoothstep(1.0, 0.55, P.y)) - 0.03 * smoothstep(0.5, 0.25, P.y), out_ = N.x * s, z = abs(P.z - zc); float g = drIn(out_ - 0.10, 0.02) * step(0.05, ax);
      float wd = mix(0.034, 0.020, smoothstep(1.0, 0.35, P.y)); col = mix(col, uAccent, drIn(wd - z, w) * g); col = mix(col, deep, drBand(z, wd + 0.006, wd + 0.011, w) * g);
      float inn = drIn(-out_ - 0.30, 0.02) * smoothstep(0.30, 0.34, P.y); col = mix(col, deep, inn); SEAM((out_ + 0.30) * 0.06)
      float kn = smoothstep(0.10, 0.06, abs(P.y - 0.545)) * drIn(-N.z - 0.1, 0.05); drBump += kn * sin(P.y * 800.0) * 0.5 * near; col = mix(col, col * 0.8, kn);
      float pad = max(abs(P.y - 0.555) - 0.055, abs(ax - 0.111) - 0.036); float pk = drIn(-pad, w) * step(0.2, N.z); col = mix(col, deep * 1.35, pk); SEAM(pad * step(0.2, N.z) + step(N.z, 0.2)) drBump += pk * (abs(fract((P.y + abs(ax - 0.111) * 0.6) * 55.0) - 0.5) - 0.25) * 1.2 * near;
      if (N.z > 0.15 && P.y > 0.70 && P.y < 0.86 && P.x > 0.0) { vec2 uv = vec2((P.x - 0.098) / 0.15 + 0.5, (P.y - 0.71) / 0.15); if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { float d = texture2D(tPrint, vec2(uv.x * 0.5, uv.y * 0.5)).a; col = mix(col, agLuma(uBase) > 0.22 ? uDark : uLight, d); } }
    }
    col *= 1.0 - 0.55 * cut * near; drBump -= cut * near; col *= mix(0.62, 1.16, smoothstep(0.22, 0.72, cre)); // worn ridges, dark valleys
    { // cloth gathers where the body bends: elbows, waist, hips, knees, above the boots
      vec3 A2 = normalize(vec3(0.8387, -0.5446, -0.02)); float ta = dot(vec3(ax, P.yz) - vec3(0.203, 1.500, -0.010), A2); bool sl = ax > 0.225 && P.y > 1.0; float al = sl ? ta : P.y; vec3 f3 = sl ? vec3(al * 44.0, P.z * 15.0, dot(vec3(ax, P.yz), vec3(0.5446, 0.8387, 0.0)) * 15.0) : vec3(P.x * 13.0 + s * P.y * 9.0, P.y * 40.0, P.z * 13.0);
      float zone = sl ? 0.35 + 0.65 * smoothstep(0.11, 0.02, abs(ta - 0.29)) : 0.16 + 0.70 * smoothstep(0.13, 0.03, abs(P.y - 0.50)) + 0.75 * smoothstep(0.12, 0.02, abs(P.y - 0.315)) + 0.65 * smoothstep(0.10, 0.02, abs(P.y - 0.90)) + 0.55 * smoothstep(0.09, 0.02, abs(P.y - 1.15));
      float fo = 1.0 - abs(2.0 * agNoise(f3 + s * 7.0) - 1.0), fi = 1.0 - abs(2.0 * agNoise(f3 * 1.9 + 11.0) - 1.0); float fd = (fo * fo * 0.75 + fi * fi * 0.25) * min(zone, 1.0) * (1.0 - smoothstep(0.004, 0.012, fw)) * (P.y > 1.0475 && P.y < 1.0905 && !sl ? 0.0 : 1.0); drBump += fd * 9.0; col *= mix(0.80, 1.10, fd / max(zone, 0.2)) ; drAO *= 1.0 - 0.28 * min(zone, 1.0) * (1.0 - fo); }
    vec2 wv = vec2(P.x + P.z, P.y) * 1400.0; drBump += sin(wv.x + wv.y) * sin(wv.x - wv.y) * 0.18 * (1.0 - smoothstep(0.0002, 0.0007, fw));
  } else if (part == 1) {
    col = deep * 1.1; drCoat = 1.0; drRough = 0.42; drSheen = 0.0; float tw = sin((P.x + P.y) * 900.0) * sin((P.x - P.y) * 900.0); col *= 1.0 + 0.5 * tw * near;
    float top = 1.598 + 0.032 * smoothstep(0.04, -0.10, P.z), r = length(vec2(P.x / 0.108, (P.z + 0.008) / 0.112)); float ln = drBand(P.y, top - 0.0165, top - 0.0125, w) * step(r, 1.35) * step(0.80, r); drEmi += uGlow * ln * 1.5;
    if (N.z < -0.1) { vec2 uv = vec2(0.5 - P.x / 0.27, (P.y - 1.255) / 0.27); if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { vec4 d = texture2D(tPrint, vec2(0.5 + uv.x * 0.5, 0.5 + uv.y * 0.5)); col = mix(col, d.rgb / max(d.a, 0.02), d.a * step(0.02, d.a)); } }
    col = mix(col, uAccent, drIn(cre - 0.80, 0.05) * 0.5);
  } else if (part == 2) {
    vec3 hy = uHandY * vec3(s, 1.0, 1.0); float bk = dot(N, hy); vec3 A = normalize(vec3(0.8, -0.56, 0.2)); float t = dot(vec3(ax, P.yz) - vec3(0.4529, 1.3377, -0.016), A); col = mix(deep, uAccent * 0.95, drIn(bk - 0.15, 0.03)); drRough = 0.62; drSheen = 0.6; float cuff = drIn(0.262 - t, w); col = mix(col, uBase, cuff); col = mix(col, deep, drBand(t, 0.180, 0.187, w)); col *= mix(0.6, 1.12, smoothstep(0.2, 0.7, cre));
  } else if (part == 3) {
    float sole = drIn(0.0255 + 0.012 * smoothstep(0.10, 0.20, P.z) - P.y, w); col = mix(uAccent, uLight, 0.25); drRough = 0.45; drSheen = 0.3; drCoat = 0.25; float strap = drBand(P.y + P.z * 0.35, 0.094, 0.120, w); col = mix(col, deep, strap); col = mix(col, deep, drIn(P.z - 0.115 + P.y * 0.6, w) * 0.0); float shaft = drIn(P.y - 0.165, w); col = mix(col, uBase, shaft); col = mix(col, deep, drIn(P.y - 0.262 - 0.16 * max(P.z, 0.0), w * 2.0));
    col = mix(col, vec3(0.022), sole); drCoat *= 1.0 - sole; drRough = mix(drRough, 0.8, sole); col *= mix(0.6, 1.1, smoothstep(0.2, 0.7, cre));
  } else if (part == 4) {
    vec3 h = (P - uHead.xyz) / uHead.w; float hw = w / uHead.w, az = degrees(atan(abs(h.x), h.z)), k = az / 98.0, lo = -0.046 + 0.046 * pow(k, 2.2), hi = 0.050 - 0.004 * k * k, dv = min(min(h.y - lo, hi - h.y), (98.0 - az) * 0.0024); drCoat = 1.0; drRough = 0.32; drSheen = 0.0; int kind = int(uKind.x + 0.5);
    vec3 shell = uBase, c2 = uAccent; col = shell; float crown = length(h.xz);
    if (kind == 0) { col = mix(c2, shell, drIn(h.y - 0.052 + 0.30 * abs(h.x) * 0.0, hw)); float r = crown; col = mix(col, c2, step(0.0, h.y) * max(drBand(r, 0.070, 0.088, hw), drBand(r, 0.030, 0.050, hw))); col = mix(col, uDark, drBand(h.y, 0.050, 0.055, hw)); }
    else if (kind == 1) { float d = dot(h, vec3(0.62, 0.55, -0.56)); col = mix(c2, shell, drIn(d, hw)); col = mix(col, uDark, drBand(d, -0.010, -0.004, hw)); col = mix(col, uLight, drBand(d, -0.030, -0.016, hw)); }
    else if (kind == 2) { float d = -h.z + abs(h.x) * 1.15 + h.y * 0.35, q = fract(d / 0.066); col = mix(shell, c2, step(-0.02, d) * drIn(0.5 - abs(q - 0.5) - 0.24, hw / 0.066)); col = mix(col, uDark, drIn(-0.055 - h.y, hw)); }
    else if (kind == 3) { float x = abs(abs(h.x) - 0.046); col = mix(shell, c2, drIn(0.0165 - x, hw)); col = mix(col, uDark, drBand(x, 0.0215, 0.0245, hw)); col = mix(col, c2, drIn(-0.050 - h.y - 0.16 * max(-h.z, 0.0), hw)); }
    else { float n = sin(h.x * 21.0 + 2.0 * sin(h.z * 17.0)) + sin(h.z * 23.0 + 2.2 * sin(h.y * 19.0)) + sin(h.y * 18.0 + 1.6 * sin(h.x * 25.0)), q = abs(fract(n * 1.5) - 0.5), fq = max(fwidth(n) * 1.5, 0.02); col = mix(shell, c2, smoothstep(0.15 + fq, 0.15 - fq, q)); col = mix(col, uDark, drIn(-0.058 - h.y, hw)); }
    // number on the ear side, dial, vents
    float dial = length(vec2(h.y - 0.004, h.z + 0.030)); if (ax > 0.09 * uHead.w && dial < 0.0312) { col = uDark; float g = drBand(dial, 0.0165, 0.0205, hw); drEmi += uGlow * g * 1.3; drRough = 0.35; }
    vec2 nu = vec2((h.z + 0.098) * -s, h.y - 0.000) / 0.088 + 0.5; if (h.z < -0.05 && nu.x > 0.0 && nu.x < 1.0 && nu.y > 0.0 && nu.y < 1.0) { float d = texture2D(tPrint, nu * 0.5).a; col = mix(col, agLuma(col) > 0.25 ? uDark : uLight, d); }
    col = mix(col, uDark * 0.6, drIn(0.42 - cre, 0.05));
    // light line under the visor, rubber seal, visor
    float ln = drBand(dv, -0.0095, -0.0060, hw) * smoothstep(0.012, 0.0, h.y - lo) * smoothstep(97.0, 88.0, az); drEmi += uGlow * ln * 1.6; col = mix(col, vec3(0.012), drIn(dv + 0.0042, hw)); float vz = drIn(dv - 0.0006, hw); drVisor = vz;
    float strip = drIn(h.y - (hi - 0.0165), hw) * vz; vec3 vis = vec3(0.020, 0.018, 0.024) + uGlow * 0.012; vec3 sv = uDark; vec2 vu = vec2(h.x / 0.21 + 0.5, (h.y - hi + 0.0165) / 0.0155); if (h.z > 0.0 && vu.x > 0.0 && vu.x < 1.0) { float d = texture2D(tPrint, vec2(0.5 + vu.x * 0.5, 0.395 + (vu.y - 0.5) * 0.085 + 0.0386)).a; sv = mix(sv, uLight, d); }
    col = mix(col, mix(vis, sv, strip), vz); drRough = mix(drRough, mix(0.07, 0.4, strip), vz); drMetal = vz * (1.0 - strip) * 0.0; drVisor = vz * (1.0 - strip);
  } else { col = vec3(0.018); drRough = 0.7; }
}
`;
/** Extra light: cloth sheen towards the edge and a coloured mirror coat on the visor. */
export function driverMaterial(u: ReturnType<typeof driverUniforms>): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ name: 'stage-driver', color: 0xffffff, roughness: 0.7, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }); m.defines = { ...m.defines, AG_GLOSS: '0.0' }; // its own lamps, not the camera-side rig of the cars: a figure needs a dark side
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); const sw = (t: string, a: string, b: string) => { if (!t.includes(a)) throw new Error(`driver: missing chunk ${a}`); return t.replace(a, b); };
    s.vertexShader = sw(sw(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 _col; varying vec3 vB; varying vec3 vBN; varying vec3 vC; varying vec3 vW;'), '#include <begin_vertex>', '#include <begin_vertex>\nvB = position; vBN = normal; vC = _col.xyz;'); s.vertexShader = sw(s.vertexShader, '#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let f = s.fragmentShader; f = sw(f, '#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + PARS); f = sw(f, '#include <color_fragment>', 'drSurface(diffuseColor.rgb);');
    f = sw(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = drRough;'); f = sw(f, '#include <metalnessmap_fragment>', 'float metalnessFactor = drMetal;');
    f = sw(f, '#include <normal_fragment_maps>', `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); vec2 dh = vec2(dFdx(drBump), dFdy(drBump)) * 0.0006; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`);
    f = sw(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = drCoat; material.clearcoatRoughness = 0.06 + min(geometryRoughness, 0.25);');
    f = sw(f, '#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= drAO; reflectedLight.directDiffuse *= mix(1.0, drAO, 0.55); reflectedLight.indirectSpecular *= smoothstep(0.1, 0.8, drAO); clearcoatSpecularIndirect *= smoothstep(0.05, 0.7, drAO); reflectedLight.directSpecular *= smoothstep(0.05, 0.6, drAO);`);
    f = sw(f, '#include <opaque_fragment>', `{ float nv = saturate(dot(geometryNormal, geometryViewDir)), e = pow(1.0 - nv, 3.0); vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix), wv = inverseTransformDirection(geometryViewDir, viewMatrix), lb = normalize(uLamp - vW), lk = normalize(vec3(-0.62, 0.52, 0.58));
      float lam = saturate((dot(wn, lk) + 0.12) / 1.12), edge = pow(1.0 - nv, 1.6), bk = smoothstep(-0.15, 0.75, dot(wn, lb)); outgoingLight += diffuseColor.rgb * uKey * lam * lam * (0.35 + 0.65 * drAO) + uBack * bk * edge * (0.16 + 0.9 * diffuseColor.rgb) * smoothstep(0.1, 0.6, drAO) * (drCoat > 0.5 ? 0.8 : 1.6);
      if (drCoat > 0.5) { vec3 rr = reflect(-wv, wn); bool shell = vC.z * 255.0 > 3.5; float so = shell ? 0.0 : 0.30, bx = smoothstep(0.70 - so, 0.78 + so * 0.6, dot(rr, normalize(vec3(-0.55, 0.62, 0.52)))) + 0.6 * smoothstep(0.86 - so, 0.91 + so * 0.3, dot(rr, normalize(vec3(0.75, 0.40, 0.45)))); outgoingLight += uKey * bx * (shell ? 0.42 : 0.14) * drAO * (drVisor > 0.0 ? 1.4 : 1.0); }
      outgoingLight += diffuseColor.rgb * (reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(0.02))) * e * drSheen * 0.9 * drAO;
      if (drVisor > 0.0) { vec3 R = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); float h = R.y; vec3 tint = mix(uGlow, vec3(1.0, 0.75, 0.45), 0.35) * 0.9 + 0.12; vec3 sky = mix(vec3(0.30, 0.13, 0.06), vec3(0.03, 0.05, 0.10), smoothstep(-0.05, 0.45, h)) * smoothstep(-0.35, 0.02, h); float card = smoothstep(0.30, 0.34, h) * smoothstep(0.50, 0.46, h) * smoothstep(0.75, 0.55, abs(R.x + 0.15)); outgoingLight += (tint * (sky * 1.5 + card * 1.1) + tint * reflectedLight.indirectSpecular * 2.0) * drVisor * (0.35 + 0.65 * drAO); }
      outgoingLight = min(outgoingLight, vec3(5.0)) + drEmi; }\n#include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'stage-driver-2'; return m;
}

/** The cup: gold with its own soft boxes, tread cut into the two tracks, a photon that breathes. */
export function cupMesh(k: Kit): THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial> {
  const g = k.cup.clone(); for (const n of ['_mat', '_lit']) g.deleteAttribute(n); const u = { uGlow: { value: new THREE.Color(1, 0.6, 0.3) }, uTime: { value: 0 }, uPow: { value: 1 } };
  const m = new THREE.MeshPhysicalMaterial({ name: 'stage-cup', color: 0xffffff, roughness: 0.2, metalness: 1, clearcoat: 0.02 }); m.defines = { ...m.defines, AG_GLOSS: '0.0', AG_CAR_RIG: '1.0' }; m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _col; varying float vK; varying vec2 vT; varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = _col.z * 255.0; vT = uv; vB = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nvarying float vK; varying vec2 vT; varying vec3 vB; uniform vec3 uGlow; uniform float uTime; uniform float uPow; float cuT; int cuK;')
      .replace('#include <color_fragment>', `cuK = int(vK + 0.5); float px = fwidth(vT.x) * 74.0; float q = vT.x * 74.0 + abs(vB.z) * 34.0; cuT = cuK == 0 ? smoothstep(0.10, 0.16, abs(fract(q) - 0.5)) : 1.0; cuT = mix(cuT, 0.85, smoothstep(0.3, 0.9, px)); diffuseColor.rgb = cuK <= 1 ? vec3(1.0, 0.66, 0.27) * mix(0.45, 1.0, cuT) : vec3(0.012);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cuK == 0 ? mix(0.5, 0.17, cuT) : cuK == 1 ? 0.34 : 0.14;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cuK <= 1 ? 1.0 : 0.0;')
      .replace('#include <opaque_fragment>', `{ vec3 R = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); float a = atan(R.x, R.z), rr = roughnessFactor * 0.5; float top = smoothstep(0.45 - rr, 0.75, R.y), sd = exp(-pow((a - 1.0) / (0.24 + rr), 2.0)) + 0.8 * exp(-pow((a + 1.3) / (0.2 + rr), 2.0)), bk = exp(-pow((abs(a) - 2.7) / 0.4, 2.0)); if (cuK <= 1) outgoingLight += diffuseColor.rgb * (vec3(1.0, 0.95, 0.86) * (top * 1.3 + sd * 2.6) + vec3(1.0, 0.55, 0.3) * bk * 1.2 + 0.07);
        if (cuK == 3) outgoingLight = uGlow * 2.2 * uPow; if (cuK == 4) { float fr = saturate(dot(geometryNormal, geometryViewDir)); outgoingLight = mix(uGlow, vec3(1.0), 0.35 + 0.4 * fr) * (3.2 + 1.2 * sin(uTime * 3.0)) * uPow; } }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'stage-cup-1'; const c = new THREE.Mesh(g, m); c.name = 'cup'; c.castShadow = true; c.receiveShadow = false; c.frustumCulled = false; return c;
}
