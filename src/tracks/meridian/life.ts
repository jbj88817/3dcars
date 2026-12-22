/** Things that move or breathe above the water: crowds, boats, trains, airships, gulls. */
import * as THREE from 'three';
import type { EnvContext, TrackRuntime } from '../../core/types';
import { PREMULT } from '../../render';
import { Batch, IVORY, WOOD, mix, type Kit, type Sweeper } from './kit';
import { hairpin, PODS, rng, STANDS, sunGap, tint, type Station, type World } from './place';
import { QUAY } from './site';

const V = THREE.Vector3;

/** A curve as a table of points at equal distances: reading it allocates nothing. */
class Path {
  readonly length: number; private n: number; private p: Float32Array;
  constructor(c: THREE.CatmullRomCurve3, step = 6) { c.arcLengthDivisions = 600; c.updateArcLengths(); this.length = c.getLength(); this.n = Math.ceil(this.length / step); this.p = new Float32Array((this.n + 1) * 3); const v = new V(); for (let i = 0; i <= this.n; i++) c.getPointAt(i / this.n, v).toArray(this.p, i * 3); }
  /** u 0..1 → position and unit direction. */
  at(u: number, pos: THREE.Vector3, dir: THREE.Vector3) { const f = Math.min(0.99999, Math.max(0, u)) * this.n, i = Math.floor(f), k = f - i, a = i * 3, q = this.p, j = Math.min(this.n - 1, i + (k > 0.5 ? 1 : 0)) * 3, h = Math.max(0, i - (k > 0.5 ? 0 : 1)) * 3, w = k > 0.5 ? k - 0.5 : k + 0.5; pos.set(q[a] + (q[a + 3] - q[a]) * k, q[a + 1] + (q[a + 4] - q[a + 1]) * k, q[a + 2] + (q[a + 5] - q[a + 2]) * k);
    const x0 = q[h + 3] - q[h], y0 = q[h + 4] - q[h + 1], z0 = q[h + 5] - q[h + 2], x1 = q[j + 3] - q[j], y1 = q[j + 4] - q[j + 1], z1 = q[j + 5] - q[j + 2]; dir.set(x0 + (x1 - x0) * w, y0 + (y1 - y0) * w, z0 + (z1 - z0) * w).normalize(); }
}

const SWARM_VERT = /* glsl */`
#include <ag_common>
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
varying vec3 vW; varying vec3 vN; flat varying vec3 vC; varying float vPart; flat varying float vSeed;
mat3 face(vec3 f) { vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f); return mat3(r, u, -f); }
void main() {
  vec3 p = position, n = normal, o; mat3 R; float t = agTime.x; vPart = uv.x; vSeed = fract(iB.x * 37.0);
  #if MODE == 0 // crowd: iA = seat position + yaw, iB = seed, mood
    float s = iB.x, c = cos(iA.w), k = sin(iA.w), wave = pow(max(sin(t * 0.9 - iB.z), 0.0), 12.0), jump = max(0.0, sin(t * (4.0 + 3.0 * s) + s * 40.0)) * step(0.55, fract(s * 7.7)) + wave * 1.6;
    float up = clamp(jump, 0.0, 1.0) * uv.y; p.y += jump * 0.13; p.y -= (1.0 - up) * uv.y * 0.62; p.x *= 1.0 + 0.25 * (1.0 - up) * uv.y; p *= iB.y; R = mat3(c, 0.0, -k, 0.0, 1.0, 0.0, k, 0.0, c); o = iA.xyz;
  #elif MODE == 1 // gulls: iA = centre + radius, iB = seed, height amplitude, speed, size
    float a = iB.x * 6.283 + t * iB.z / iA.w, wd = iA.w * (1.0 + 0.3 * sin(a * 2.0 + iB.x * 9.0)); o = iA.xyz + vec3(cos(a) * wd, sin(a * 1.7 + iB.x * 20.0) * iB.y, sin(a) * wd * 0.8); vec3 f = normalize(vec3(-sin(a), 0.12 * cos(a * 1.7), cos(a) * 0.8) * sign(iB.z)); R = face(f);
    float fl = sin(t * (6.0 + 2.0 * iB.x) + iB.x * 50.0) * smoothstep(-0.3, 0.6, sin(t * 0.6 + iB.x * 31.0)); p.y += abs(p.x) * fl * 0.75; p *= iB.w; R = R * mat3(cos(0.35), sin(0.35), 0.0, -sin(0.35), cos(0.35), 0.0, 0.0, 0.0, 1.0);
  #else // fish: iA = school centre + radius, iB = offset in the school, phase, iC = speed, size
    float a = iB.w + t * iC.x / iA.w; vec3 c0 = iA.xyz + vec3(cos(a), 0.0, sin(a)) * iA.w; vec3 f = normalize(vec3(-sin(a), 0.10 * sin(t * 0.7 + iB.w * 9.0), cos(a)) * sign(iC.x)); R = face(f);
    o = c0 + iB.xyz * (0.8 + 0.3 * sin(t * 0.5 + iB.w)) + vec3(0.0, sin(t * 0.9 + iB.x) * 0.4, 0.0); p.x += sin(p.z * 5.0 - t * 11.0 * abs(iC.x) * 0.2 + iB.x * 7.0) * 0.07 * (p.z + 0.5); p *= iC.y;
  #endif
  vW = o + R * p; vN = R * n; vC = iC.rgb; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`;
const SWARM_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
varying vec3 vW; varying vec3 vN; flat varying vec3 vC; varying float vPart; flat varying float vSeed;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.0) N = -N; vec3 L = agSunDir.xyz; vec3 a = vC;
  #if MODE == 0
    a = vPart < 0.15 ? vec3(0.09, 0.10, 0.13) : vPart < 0.45 ? vC : vPart < 0.75 ? mix(vec3(0.24, 0.12, 0.07), vec3(0.70, 0.46, 0.33), vSeed) : vSeed < 0.35 ? vC.bgr * 0.9 + 0.05 : mix(vec3(0.03, 0.02, 0.018), vec3(0.22, 0.12, 0.05), fract(vSeed * 7.0));
  #elif MODE == 1
    a = vec3(0.86, 0.84, 0.82);
  #else
    a = mix(vC, vec3(0.85, 0.92, 0.9), smoothstep(0.0, -0.5, N.y));
  #endif
  vec3 c = a * (agAmbient(N) + AG_PI * agEnvIrradiance(N) + agSunColor.rgb * max(dot(N, L) * 0.8 + 0.2, 0.0) + agSunColor.rgb * 0.25 * pow(max(dot(-V, L), 0.0), 2.0)) / AG_PI;
  #if MODE == 2
    c += a * vec3(0.06, 0.20, 0.20) * (0.7 + 0.3 * N.y) + pow(max(dot(N, normalize(L + V)), 0.0), 24.0) * agSunColor.rgb * 0.5;
  #endif
  gl_FragColor = vec4(c, 0.0);
}
`;
export function swarm(ctx: EnvContext, mode: 0 | 1 | 2, base: THREE.BufferGeometry, a: number[], b: number[], c: number[], center: THREE.Vector3, radius: number) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, base.attributes[k]);
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(c), 4)); g.instanceCount = a.length / 4;
  g.boundingSphere = new THREE.Sphere(center, radius); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: `mbSwarm${mode}`, defines: { MODE: mode }, vertexShader: SWARM_VERT, fragmentShader: SWARM_FRAG, uniforms: { agEnv: ctx.shared.agEnv, agEnvLod: ctx.shared.agEnvLod }, side: THREE.DoubleSide })); m.name = `mb.swarm${mode}`; m.layers.set(1); return m;
}

/** Spectator from rings of points: 54 triangles, or 92 for the front rows. uv.x = body part (0 legs, 0.3 shirt, 0.6 skin, 1 hair or cap), uv.y = 1 on the arms. */
function figure(fine: boolean) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  /** rings: radius, height, x offset */
  const tube = (n: number, part: number, rings: [number, number, number?][], arm = 0, flat = 0.8) => { const b = pos.length / 3; for (const [r, y, x = 0] of rings) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + 0.4, c = Math.cos(a), k = Math.sin(a); pos.push(x + c * r, y, k * r * flat); nor.push(c, 0.15, k); uv.push(part, arm); } for (let q = 0; q + 1 < rings.length; q++) for (let i = 0; i < n; i++) { const u = b + q * n + i, v = b + q * n + ((i + 1) % n); idx.push(u, u + n, v, v, u + n, v + n); } };
  if (fine) {
    for (const x of [-0.095, 0.095]) tube(4, 0, [[0.075, 0.05, x], [0.095, 0.88, x]], 0, 1);
    tube(6, 0.3, [[0.17, 0.82], [0.225, 1.28], [0.07, 1.45]], 0, 0.7); tube(6, 0.6, [[0.06, 1.42], [0.125, 1.54], [0.12, 1.64]], 0, 1.05); tube(6, 1, [[0.135, 1.62], [0.115, 1.74], [0.0, 1.80]], 0, 1.05);
    for (const d of [-1, 1]) tube(3, 0.6, [[0.05, 1.36, d * 0.21], [0.04, 1.95, d * 0.33]], 1);
  } else { tube(4, 0, [[0.14, 0.1], [0.17, 0.85]]); tube(5, 0.3, [[0.17, 0.85], [0.22, 1.36]]); tube(5, 0.6, [[0.09, 1.42], [0.125, 1.56]], 0, 1); tube(5, 1, [[0.13, 1.56], [0.12, 1.70], [0, 1.78]], 0, 1); for (const d of [-1, 1]) tube(3, 0.6, [[0.05, 1.36, d * 0.22], [0.045, 1.95, d * 0.34]], 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const CLOTHES = ['#e2543c', '#ff8a4c', '#f7efe2', '#0f7f86', '#ffb25a', '#fdf4e2', '#134e57', '#c9402f', '#f2d7b0', '#2a9d97'].map((h) => new THREE.Color(h));

const WAKE_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
varying vec3 vP; varying vec2 vUv;
void main() { vec2 u = vUv; float e = abs(u.x - 0.5) * 2.0, n = agFbm(vec2(vP.x * 0.5, vP.z * 0.5)), v = smoothstep(0.42, 0.0, abs(e - 0.72) - 0.05) * (1.0 - u.y) + smoothstep(0.55, 0.0, e) * pow(1.0 - u.y, 2.0) * 0.9; float a = clamp(v * smoothstep(0.30, 0.75, n + 0.35 * (1.0 - u.y)), 0.0, 1.0) * smoothstep(1.0, 0.7, u.y) * 0.85;
  vec3 c = vec3(0.85, 0.80, 0.74) * (agAmbient(vec3(0, 1, 0)) + AG_PI * agEnvIrradiance(vec3(0, 1, 0)) + agSunColor.rgb * 0.22) / AG_PI; gl_FragColor = vec4(agApplyFog(c, vP) * a, a); }
`;

export interface Life { update(dt: number, time: number, cam: THREE.Vector3): void; dispose(): void }

export function buildLife(ctx: EnvContext, w: World, kit: Kit, parent: THREE.Group): Life {
  const { T, S } = w, R = rng(5), fr = T.makeFrame(), start = S('start'), extra: THREE.Mesh[] = [], hi = w.density;
  // ───── crowds: they thin out with the distance ─────
  const crowds: { g: THREE.InstancedBufferGeometry; m: THREE.Mesh; c: THREE.Vector3; r: number; n: number }[] = [];
  const people = (list: [number, number, number, number, number][], c: THREE.Vector3, r: number, fine = false) => {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; } // any first part of the list is an even sample
    const a: number[] = [], b: number[] = [], k: number[] = []; for (const [x, y, z, yaw, ph] of list) { a.push(x, y, z, yaw); b.push(R(), 0.9 + R() * 0.2, ph, 0); const q = CLOTHES[Math.floor(R() * CLOTHES.length)]; k.push(q.r, q.g, q.b, 0); } const m = swarm(ctx, 0, figure(fine), a, b, k, c, r); parent.add(m); extra.push(m); crowds.push({ g: m.geometry as THREE.InstancedBufferGeometry, m, c, r, n: list.length }); return m;
  };
  const seats: [number, number, number, number, number][] = [], front: typeof seats = [], p = new V(), m4 = new THREE.Matrix4();
  for (const s of STANDS(start)) { m4.copy(w.side(s, -1, 5.2, 0)); T.frameAt(s, fr); const yaw = Math.atan2(-fr.r.x, -fr.r.z) + Math.PI; for (let i = 0; i < 9; i++) for (let j = 0; j < 27; j++) { if (R() > 0.78 * (0.4 + 0.6 * hi)) continue; p.set(0.9 - i * 1.0 - 0.45, 1.6 + i * 0.52, (j - 13) * 0.62 + (R() - 0.5) * 0.2).applyMatrix4(m4); (i < 3 ? front : seats).push([p.x, p.y, p.z, yaw, (s + j * 0.6) * 0.08]); } }
  const c1 = T.toWorld(start, -20, 5, new V()).clone(); people(seats, c1, 110); people(front, c1, 110, true);
  const hp = hairpin(T, S), ring: typeof seats = []; { let r = 78, z = 1.9; for (let i = 0; i < 16; i++) { const rr = (r + 0.6) * 1.06, y = hp.y - 0.6 + (z + 0.42) * 1.06, n = Math.round((rr * 3.34) / 1.15); for (let j = 0; j < n; j++) { if (R() > 0.62 * (0.35 + 0.65 * hi)) continue; const a = hp.a + ((j + R() * 0.4) / n - 0.5) * 3.30; if (sunGap(a - 0.1) || sunGap(a + 0.1)) continue; ring.push([hp.x + Math.cos(a) * rr, y, hp.z + Math.sin(a) * rr, Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI, a * 5]); } r += 1.25; z += 0.42 + 0.012 * i; if (i === 7) r += 1.6; } }
  people(ring, new V(hp.x, hp.y + 6, hp.z), 105);

  // near the road: balconies of the viaduct and the causeway, the edge of the trench, strollers on the quay. One swarm per sector, drawn only near by.
  const local = (list: typeof seats) => { if (!list.length) return; const c = new V(); for (const q of list) c.add(p.set(q[0], q[1], q[2])); c.divideScalar(list.length); let r = 0; for (const q of list) r = Math.max(r, c.distanceTo(p.set(q[0], q[1], q[2]))); people(list, c.clone(), r + 3); }, keep = 0.45 + 0.55 * hi;
  { const pods = PODS(S), sets: (typeof seats)[] = [[], [], [], []]; pods.forEach(([s, sd], i) => { const m = m4.copy(w.side(s, sd, 0.75, 0.1)), yaw = Math.atan2(-m.elements[0], -m.elements[2]), n = 13; for (let k = 0; k < n; k++) { if (R() > keep) continue; const a = (k / (n - 1) - 0.5) * 2.5, rr = k % 3 === 1 ? 0.45 : 0.82; p.set(-3.7 * Math.cos(a) * rr + 0.1, 0.40, 4.9 * Math.sin(a) * rr).applyMatrix4(m); sets[i < 5 ? 0 : i < 8 ? 1 : i < 12 ? 2 : 3].push([p.x, p.y, p.z, yaw + (R() - 0.5) * 0.9, R() * 6]); } }); sets.forEach(local); }
  { const list: typeof seats = []; for (let s = S('landed', 34); s < S('mouth', -66); s += 1.5) { T.frameAt(s, fr); const top = 4.55; if (top < fr.pos.y + 1.2) continue; for (const sd of [-1, 1]) { if (R() > 0.36 * keep) continue; const o = sd * (fr.width / 2 + 3.9 + R() * 1.6), l = Math.hypot(fr.r.x, fr.r.z); list.push([fr.pos.x + (fr.r.x / l) * o, top - 0.05, fr.pos.z + (fr.r.z / l) * o, Math.atan2(fr.r.x * sd, fr.r.z * sd), R() * 6]); } } local(list); }
  { const lists: (typeof seats)[] = [[], []]; for (let s = S('shellOut', 40) - T.length; s < S('t1x', 20); s += 2.1) { if (R() > 0.42 * keep) continue; const q = (s + T.length) % T.length; T.frameAt(q, fr); const o = fr.width / 2 + 8.6 + R() * (QUAY - 9.8), l = Math.hypot(fr.r.x, fr.r.z); lists[s < S('start', 60) ? 0 : 1].push([fr.pos.x + (fr.r.x / l) * o, fr.pos.y + 0.12, fr.pos.z + (fr.r.z / l) * o, R() < 0.6 ? Math.atan2(fr.r.x, fr.r.z) : R() * 6.28, R() * 6]); } lists.forEach(local); }

  // ───── gulls ─────
  { const a: number[] = [], b: number[] = [], c: number[] = []; for (const [x, y, z, r, n] of [[250, 26, -330, 60, 12], [1090, 40, -10, 46, 12], [600, 30, -90, 60, 8], [2000, 34, 220, 60, 9], [350, 22, 330, 70, 9], [1300, 30, 470, 50, 7], [1022, 46, -300, 20, 9], [1046, 30, -110, 18, 9], [1130, 14, 150, 24, 8], [880, 13, 372, 22, 8], [700, 12, 290, 20, 9], [500, 13, 352, 20, 8], [300, 13, 330, 24, 8], [560, 28, -560, 22, 8], [150, 15, -420, 18, 7]] as const) for (let i = 0; i < n; i++) { a.push(x + (R() - 0.5) * 30, y + (R() - 0.5) * 16, z + (R() - 0.5) * 30, r * (0.4 + 0.8 * R())); b.push(R(), 3 + 4 * R(), (9 + 4 * R()) * (R() < 0.5 ? -1 : 1), 1.0 + 0.5 * R()); c.push(1, 1, 1, 0); } const g = kit.get('gull')[0].solid!, m = swarm(ctx, 1, g, a, b, c, new V(1000, 30, 0), 5000); m.frustumCulled = false; parent.add(m); extra.push(m); }

  // ───── moored boats ─────
  const boats = new Batch('boats', kit, { layer: 0, shadow: true }), hulls = ['#0f7f86', '#e2543c', '#134e57', '#ffb25a', '#f7efe2', '#7a2a18'];
  const jetty = (x0: number, z0: number, dx: number, dz: number, len: number) => { const y = 1.5, nx = -dz, nz = dx, q = (d: number, o: number, h: number) => new V(x0 + dx * d + nx * o, h, z0 + dz * d + nz * o); const rows = [0, len * 0.5, len].map((d) => [q(d, -1.5, y - 0.6), q(d, -1.5, y), q(d, 1.5, y), q(d, 1.5, y - 0.6)]); for (let j = 0; j < 3; j++) w.sweep.loft(rows.map((r) => [r[j], r[j + 1]]), j === 1 ? WOOD : IVORY, 0, false); w.sweep.loft([[q(len, -1.5, y - 0.6), q(len, 1.5, y - 0.6)], [q(len, -1.5, y), q(len, 1.5, y)]], IVORY); };
  const T0 = S('shellOut', 40) - T.length, T1 = S('t1x', 10);
  for (let s = T0, i = 0; s < T1; i++) {
    T.frameAt((s + T.length) % T.length, fr); const tight = s > S('t1', 20), o = fr.width / 2 + QUAY, rx = fr.r.x, rz = fr.r.z, l = Math.hypot(rx, rz), dx = rx / l, dz = rz / l, x = fr.pos.x + dx * o, z = fr.pos.z + dz * o, far = tight ? (i % 3 === 0 ? 46 : 0) : 62;
    if (far && (s < start - 60 || s > start - 40)) { jetty(x, z, dx, dz, far); for (let d = 20; d < far; d += 19 + R() * 5) for (const sd of [-1, 1]) { if (R() > 0.82) continue; const big = R() < 0.35, off = big ? 20.5 : 12.5, bx = x + dx * d + -dz * sd * off, bz = z + dz * d + dx * sd * off, yaw = Math.atan2(-(-dz * sd), -(dx * sd)); boats.put(big ? 'yacht' : 'sailboat', w.w(bx, 0, bz, (yaw * 180) / Math.PI + (R() < 0.3 ? 180 : 0), big ? 0.82 + R() * 0.25 : 0.8 + R() * 0.3), tint(hulls[Math.floor(R() * hulls.length)], 2 + R() * 0.99), 110, 1500); } }
    s += tight ? 26 : 74;
  }
  w.sweep.flush();
  // under sail in the bay and out at sea
  for (const [x, z, y, k] of [[700, -330, 40, 1.2], [520, -250, 75, 1.1], [820, -210, 20, 1.25], [380, -40, 110, 1.1], [760, 180, 60, 1.1], [560, 160, 200, 1.2], [880, 250, 30, 1.2], [250, 120, 150, 1], [1190, 40, 30, 1.3], [1230, -70, 60, 1.3], [1330, -210, 40, 1.4], [1500, -60, 65, 1.4], [640, 480, 120, 1.2], [420, 520, 80, 1.3], [780, 560, 100, 1.4], [1700, -140, 30, 1.6], [1180, 700, 90, 1.5]] as const) boats.put('sailboat', w.w(x, 0, z, y, k), tint(R() < 0.45 ? '#ff8a5c' : R() < 0.5 ? '#fff2dc' : '#ffb84f', 2 + R() * 0.99), 130, 2600);
  for (const [x, z, y] of [[720, -120, 210], [470, 230, 100], [1160, -260, 340], [820, 300, 70]] as const) boats.put('yacht', w.w(x, 0, z, y, 1.15), tint(hulls[Math.floor(R() * 6)], 2 + R() * 0.99), 130, 2200);
  for (const [x, z, y, k] of [[2900, -1500, 70, 1], [3900, -900, 250, 1.1], [2300, -1700, 300, 0.9], [1800, 1300, 80, 1]] as const) boats.put('windship', w.w(x, 0, z, y, k), tint('#e2543c', 2 + R()), 0, 9000);
  for (const [m, d, sd, off, k] of [['h2', 80, -1, 70, 0], ['h2', 170, 1, 62, 0], ['h2', 230, -1, 90, 1], ['cause', -150, 1, 74, 0], ['cause', -90, 1, 110, 0], ['cause', -40, -1, 80, 0], ['cause', 30, 1, 66, 1], ['bridge', 0, -1, 74, 0], ['bridge', 60, 1, 92, 0], ['causeX', 30, -1, 86, 0], ['causeX', 90, 1, 72, 0], ['causeX', 120, -1, 60, 1], ['shellIn', 60, 1, 110, 0], ['shellIn', 140, 1, 84, 0]] as const) { T.toWorld(S(m, d), sd * off, 0, p); boats.put(k ? 'yacht' : 'sailboat', w.w(p.x, 0, p.z, 30 + R() * 90, 1 + R() * 0.25), tint(k ? '#0f7f86' : ['#ff8a5c', '#fff2dc', '#e2543c', '#ffb84f'][Math.floor(R() * 4)], 2 + R() * 0.99), 110, 1800); }
  boats.build(parent);

  // ───── movers ─────
  const mv = new Batch('movers', kit, { layer: 0, shadow: true }), I = new THREE.Matrix4();
  const loops = [[[300, -430], [560, -500], [800, -330], [985, -160], [900, -40], [720, -20], [690, -200], [440, -210]], [[1180, -520], [1600, -260], [2300, -200], [2500, -700], [1900, -1000], [1300, -900]], [[930, 286], [780, 278], [560, 268], [400, 262], [240, 268], [120, 240], [150, 160], [360, 120], [640, 130], [900, 180], [985, 250]]].map((pts) => new Path(new THREE.CatmullRomCurve3(pts.map(([x, z]) => new V(x, 0, z)), true)));
  const foils = [0, 1, 2, 3, 4, 5].map((i) => ({ id: mv.put('hydrofoil', I, tint(i > 2 ? '#0f7f86' : '#ff8a4c', 0.3 * (i % 3)), i > 2 ? 90 : 200, 4000), l: i > 2 ? 2 : i === 2 ? 1 : 0, u: i > 2 ? i * 0.333 : i * 0.47, v: i > 2 ? 26 : 17 }));
  const liner = mv.put('liner', I, tint('#0f7f86', 2.4), 260, 5000);
  const ships = ([[-0.6, 640, 175, 460, 0.05], [0.9, 1500, 230, 900, 0.03], [2.6, 420, 150, 620, 0.04]] as const).map(([a, r, y, d, sp]) => ({ id: mv.put('airship', I, tint('#ffffff', 0.4), 420, 9000), a, r, y, d, sp }));
  // maglev: city → over the boulevard → past the spire → out over the sea
  const t = new V(), rail = new Path(new THREE.CatmullRomCurve3([[-900, 21, 120], [-420, 21, -20], [-120, 21, -96], [30, 21, -112], [260, 20, -200], [520, 20, -310], [800, 20, -372], [1060, 20, -352], [1400, 20, -420], [2000, 20, -620], [2900, 20, -760], [4200, 20, -800]].map(([x, y, z]) => new V(x, y, z)))), RL = rail.length;
  for (let d = 12; d < RL - 12; d += 24) { rail.at(d / RL, p, t); w.big.put(w.free(p.x, p.z, 2.5) ? 'guideway' : 'guideway_span', w.w(p.x, p.y, p.z, (Math.atan2(-t.x, -t.z) * 180) / Math.PI), new THREE.Vector4(1, 1, 1, 0.5), 160, 2600); }
  const trains = [0, 1].map((k) => ({ ids: [0, 1, 2, 3].map(() => mv.put('maglev', I, tint('#ffffff', 0.4), 220, 3500)), u0: k * 0.5, dir: k ? -1 : 1 }));
  const taxis = Array.from({ length: Math.round(9 * hi) }, (_, i) => ({ id: mv.put('drone', I, tint('#ffffff', 0.4), 1e9, 700), a: R() * 6.28, r: 90 + 240 * R(), x: [120, 420, 930, 700][i % 4], z: [-420, -520, -510, -200][i % 4], y: 46 + 50 * R(), v: (0.05 + 0.05 * R()) * (i % 2 ? 1 : -1) }));
  mv.build(parent);
  // wakes
  const wg = new THREE.PlaneGeometry(13, 95, 1, 8); wg.rotateX(-Math.PI / 2); wg.translate(0, 0.32, 47); { const u = wg.attributes.uv, q = wg.attributes.position; for (let i = 0; i < u.count; i++) { const f = (q.getZ(i) + 0.5) / 95; q.setX(i, q.getX(i) * (0.35 + f * 1.5)); u.setY(i, f); } }
  const wm = new THREE.ShaderMaterial({ name: 'mbWake', ...PREMULT, uniforms: { agEnv: ctx.shared.agEnv, agEnvLod: ctx.shared.agEnvLod }, vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: WAKE_FRAG });
  const wakes = foils.map(() => { const m = new THREE.Mesh(wg, wm); m.layers.set(1); m.name = 'mb.wake'; m.renderOrder = 6; parent.add(m); return m; });
  const Y = new V(0, 1, 0), q = new THREE.Quaternion(), one = new V(1, 1, 1), M = new THREE.Matrix4(), look = (dir: THREE.Vector3) => q.setFromAxisAngle(Y, Math.atan2(-dir.x, -dir.z));
  let tick = 0;
  return {
    update(dt, time, cam) {
      void dt; tick++;
      foils.forEach((f, i) => { loops[f.l].at((f.u + (time * f.v) / loops[f.l].length) % 1, p, t); look(t); p.y = 0.15 * Math.sin(time * 1.3 + i * 2); mv.move(f.id, M.compose(p, q, one)); wakes[i].position.copy(p); wakes[i].quaternion.copy(q); });
      { const a = Math.sin(time * 0.011 + 0.4); p.set(1090 + a * 230, 0, 17 - a * 6); q.setFromAxisAngle(Y, -Math.PI / 2 + 0.026); mv.move(liner, M.compose(p, q, one)); }
      for (const s of ships) { const a = s.a + time * s.sp * 0.12; p.set(1000 + Math.cos(a) * s.r, s.y + 3 * Math.sin(time * 0.2 + s.r), -120 + Math.sin(a) * s.d); t.set(-Math.sin(a) * s.r, 0, Math.cos(a) * s.d).normalize(); look(t); mv.move(s.id, M.compose(p, q, one)); }
      for (const r of trains) for (let c = 0; c < 4; c++) { const d = (((r.u0 * RL + r.dir * time * 46 + c * 27.6) % RL) + RL) % RL; rail.at(d / RL, p, t); if (c < 2) t.negate(); look(t); p.y += 0.25; mv.move(r.ids[c], M.compose(p, q, one)); }
      for (const d of taxis) { const a = d.a + time * d.v; p.set(d.x + Math.cos(a) * d.r, d.y + 2 * Math.sin(time * 0.5 + d.a), d.z + Math.sin(a) * d.r); t.set(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(Math.sign(d.v)); look(t); mv.move(d.id, M.compose(p, q, one)); }
      const k = 0.6 + 0.4 * hi; mv.update(cam, k, tick < 3); boats.update(cam, k, tick < 3); for (const g of crowds) { const d = cam.distanceTo(g.c) - g.r; g.m.visible = d < 260; g.g.instanceCount = Math.ceil(g.n * Math.min(1, Math.max(0.3, 1.1 - d / 200))); }
    },
    dispose() { for (const m of extra) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } wg.dispose(); wm.dispose(); mv.dispose(); boats.dispose(); },
  };
  void mix; void (0 as unknown as Sweeper); void (0 as unknown as TrackRuntime);
}
