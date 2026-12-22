/** Holograms: the dancer (skinned on the GPU, choreographed here), koi that bend along their path or chase each other round a wheel, opening lotuses, a pond of light and the moon. Nothing allocates per frame. */
import * as THREE from 'three';
import { PREMULT } from '../../render';
import { hex, PAL } from './city';

const V3 = (s: string, k = 1) => { const c = hex(s); return `vec3(${(c.r * k).toFixed(4)}, ${(c.g * k).toFixed(4)}, ${(c.b * k).toFixed(4)})`; };
const SHADE = /* glsl */`
uniform sampler2D agNoiseTex;
// light standing in the rain: rim, scanlines, a few parallax layers of grain, drop-outs. s = metres per scanline
vec4 hologram(vec3 P, vec3 N, vec3 core, vec3 rimc, float s, float dens) {
  vec3 V = cameraPosition - P; float d = length(V); V /= d; float t = agTime.x, nv = abs(dot(N, V)), f = pow(1.0 - nv, 2.0);
  float px = fwidth(P.y / s), scan = mix(0.62, 0.35 + 0.65 * smoothstep(0.15, 0.5, abs(fract(P.y / s - t * 0.9) - 0.5)), clamp(1.3 - px * 1.8, 0.0, 1.0)); float layers = 0.0;
  for (int i = 1; i <= 3; i++) { vec3 q = P - V * float(i) * s * 3.2; vec2 u = vec2(q.x + q.z, q.y - t * 0.8 * float(i)) / (s * 60.0); layers += smoothstep(0.42, 0.72, texture2D(agNoiseTex, u).r) / float(i); }
  float sweep = exp(-pow(fract(P.y / (s * 190.0) - t * 0.13) * 9.0 - 1.2, 2.0)), slice = agHash21(vec2(floor(P.y / (s * 6.0)), floor(t * 9.0))), drop = slice > 0.975 ? 0.25 : 1.0, fl = 0.93 + 0.07 * sin(t * 31.0) * sin(t * 17.3);
  vec3 c = core * (0.20 + 0.34 * layers + 0.45 * nv * nv) + rimc * (1.9 * f + 1.1 * sweep * (0.3 + f)); float a = clamp((0.16 + 0.30 * layers + 0.75 * f) * dens, 0.0, 1.0); return vec4(c * scan * drop * fl * dens, a * 0.55 * drop);
}
float glitch(float y) { float t = agTime.x, k = floor(t * 8.0); return (agHash21(vec2(floor(y), k)) > 0.985 ? agHash21(vec2(y * 0.13, k + 3.0)) - 0.5 : 0.0) * step(0.72, agHash11(floor(t * 0.7))); }
`;

/** The depth pre-pass sits a little behind the light, or the two fight over the same depth. */
const behind = (v: string, m: number) => v.replace('gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);', `gl_Position = projectionMatrix * viewMatrix * vec4(vP + normalize(vP - cameraPosition) * ${m.toFixed(2)}, 1.0);`);

type D3 = [number, number, number];
const REST: [D3, D3, number][] = [ // joint, end, parent
  [[0, 0.98, 0], [0, 1.1, 0], -1], [[0, 1.1, 0], [0, 1.27, 0], 0], [[0, 1.27, 0], [0, 1.47, 0], 1], [[0, 1.47, 0], [0, 1.74, 0], 2],
  [[0.17, 1.42, 0], [0.43, 1.3, 0], 2], [[0.43, 1.3, 0], [0.67, 1.19, 0], 4], [[0.67, 1.19, 0], [0.84, 1.11, 0], 5], [[-0.17, 1.42, 0], [-0.43, 1.3, 0], 2], [[-0.43, 1.3, 0], [-0.67, 1.19, 0], 7], [[-0.67, 1.19, 0], [-0.84, 1.11, 0], 8],
  [[0.09, 0.95, 0], [0.11, 0.5, 0.01], 0], [[0.11, 0.5, 0.01], [0.11, 0.09, -0.01], 10], [[0.11, 0.09, -0.01], [0.115, 0, 0.15], 11], [[-0.09, 0.95, 0], [-0.11, 0.5, 0.01], 0], [[-0.11, 0.5, 0.01], [-0.11, 0.09, -0.01], 13], [[-0.11, 0.09, -0.01], [-0.115, 0, 0.15], 14],
];
// a phrase of six figures: direction of every bone, then how far off the floor
const P: number[][] = [
  [0, 1, 0, 0, 1, 0, 0.05, 1, 0.04, -0.12, 1, 0.12, 0.7, 0.7, 0.15, 0.25, 1, 0.1, -0.2, 1, 0, -0.9, -0.15, 0.25, -0.95, 0.12, 0.25, -0.95, 0.35, 0.1, 0.04, -1, 0, 0, -1, -0.02, 0, -1, 0.4, -0.28, -0.95, 0.3, -0.12, -1, -0.35, -0.05, -1, 0.15, 0],
  [0, 1, 0.12, 0, 0.95, 0.4, 0, 0.9, 0.5, 0, 1, 0.42, 0.3, 0.35, 1, 0.08, 0.35, 1, -0.05, 0.2, 1, -0.9, 0.2, -0.4, -1, 0.1, -0.45, -1, -0.1, -0.4, 0, -1, 0.06, 0, -1, -0.03, 0, -1, 0.2, -0.16, 0.02, -1, -0.1, 0.18, -1, -0.05, 0.3, -1, 0],
  [0, 1, 0, 0.08, 1, -0.1, 0.12, 1, -0.24, 0.16, 1, -0.42, 0.5, 0.9, -0.05, -0.3, 1, 0.05, -0.8, 0.6, 0.05, -0.5, 0.9, -0.05, 0.3, 1, 0.05, 0.8, 0.6, 0.05, 0, -1, 0, 0, -1, 0, 0, -1, 0.15, -0.8, -0.28, 0.55, 0.55, -0.8, -0.3, 0.3, -1, 0, 0],
  [0, 1, 0.05, 0, 1, -0.05, 0, 1, -0.12, 0, 1, 0.1, 0.85, 0.42, 0.35, 0.92, 0.36, 0.3, 1, 0.1, 0.2, -0.85, 0.42, -0.3, -0.92, 0.32, -0.3, -1, 0.05, -0.2, 0.1, -0.2, 1, 0.05, -0.12, 1, 0, -0.1, 1, -0.1, -0.32, -1, -0.05, -0.15, -1, 0, -0.1, -1, 0.34],
  [0.12, 1, 0.05, 0.38, 0.92, 0.2, 0.5, 0.8, 0.28, 0.55, 0.8, 0.3, 0.65, -0.45, 0.6, 0.35, -0.35, 0.9, 0.05, -0.05, 1, -0.45, 0.88, 0.2, 0.15, 1, 0.2, 0.65, 0.78, 0.1, 0.32, -0.94, 0.22, 0.16, -1, -0.18, 0.1, -0.9, 0.4, -0.46, -0.9, -0.12, -0.36, -0.95, -0.1, -0.3, -0.9, 0.35, 0],
  [-0.05, 1, 0, -0.16, 1, 0.04, -0.25, 1, 0, -0.35, 1, 0.1, 0.95, 0.3, 0.1, 0.95, -0.1, 0.2, 0.9, -0.35, 0.1, -0.6, -0.75, 0.3, -0.2, -0.8, 0.6, 0.1, -0.5, 0.85, 0.35, -0.55, 0.75, -0.05, -1, -0.15, 0, -1, 0.1, 0, -1, -0.02, 0, -1, 0, 0, -1, 0.25, 0],
];
const BEAT = 3.1, NB = 16, TRAIL = 44;

class Pose { // joints and rotations of one moment
  q = new Float32Array(NB * 4); a = new Float32Array(NB * 3); hands = new Float32Array(6); yaw = 0; spin = 0;
  private d = new Float32Array(NB * 3); private static R = REST.map(([p, e]) => { const v = [e[0] - p[0], e[1] - p[1], e[2] - p[2]], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l, l]; });
  private rot(i: number, x: number, y: number, z: number, o: number, out: Float32Array, base: number) { // out = q_i * v + a_base
    const q = this.q, b = i * 4, qx = q[b], qy = q[b + 1], qz = q[b + 2], w = q[b + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); out[o] = x + w * tx + qy * tz - qz * ty + this.a[base * 3]; out[o + 1] = y + w * ty + qz * tx - qx * tz + this.a[base * 3 + 1]; out[o + 2] = z + w * tz + qx * ty - qy * tx + this.a[base * 3 + 2];
  }
  set(time: number) {
    const u = time / BEAT, k = Math.floor(u), f = u - k, n = P.length, A = P[((k % n) + n) % n], B = P[(((k + 1) % n) + n) % n], e = Math.min(1, f * 1.35), t = e * e * e * (e * (e * 6 - 15) + 10), d = this.d;
    for (let i = 0; i < NB * 3; i++) d[i] = A[i] + (B[i] - A[i]) * t; const breath = Math.sin(time * 1.7) * 0.03; d[4 * 3 + 1] += breath; d[7 * 3 + 1] += breath; for (let i = 5; i < 10; i++) if (i !== 7) d[i * 3 + 1] += Math.sin(time * 1.9 - i * 0.6) * 0.09;
    const turn = (x: number) => { const w = Math.floor(x / 6), g = x - w * 6, s = (v: number) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }; return x * 0.42 + (w * 2 + s((g - 1.6) / 1.5) + s((g - 4.4) / 1.3)) * 6.2832; };
    this.yaw = turn(u); this.spin = (turn(u + 0.02) - turn(u - 0.02)) / 0.04 / BEAT; const a = this.a, q = this.q, R = Pose.R;
    for (let i = 0; i < NB; i++) {
      const o = i * 3, l = Math.sqrt(d[o] * d[o] + d[o + 1] * d[o + 1] + d[o + 2] * d[o + 2]) || 1, x = d[o] / l, y = d[o + 1] / l, z = d[o + 2] / l, r = R[i], b = i * 4; let w = 1 + r[0] * x + r[1] * y + r[2] * z; if (w < 1e-4) w = 1e-4; let cx = r[1] * z - r[2] * y, cy = r[2] * x - r[0] * z, cz = r[0] * y - r[1] * x; const m = 1 / Math.sqrt(cx * cx + cy * cy + cz * cz + w * w); cx *= m; cy *= m; cz *= m; q[b] = cx; q[b + 1] = cy; q[b + 2] = cz; q[b + 3] = w * m;
      const p = REST[i][2]; if (p < 0) { a[0] = 0; a[1] = 0.98; a[2] = 0; } else this.rot(p, REST[i][0][0] - REST[p][0][0], REST[i][0][1] - REST[p][0][1], REST[i][0][2] - REST[p][0][2], o, a, p);
    }
    let low = 9; for (const i of [12, 15]) { this.rot(i, REST[i][1][0] - REST[i][0][0], REST[i][1][1] - REST[i][0][1], REST[i][1][2] - REST[i][0][2], 0, this.hands, i); low = Math.min(low, this.hands[1], a[i * 3 + 1] - 0.02); }
    const lift = (A[48] + (B[48] - A[48]) * t) - low; for (let i = 0; i < NB; i++) a[i * 3 + 1] += lift;
    for (const [i, o] of HANDS) this.rot(i, REST[i][1][0] - REST[i][0][0], REST[i][1][1] - REST[i][0][1], REST[i][1][2] - REST[i][0][2], o, this.hands, i);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), h = this.hands; for (let o = 0; o < 6; o += 3) { const x = h[o], z = h[o + 2]; h[o] = x * c + z * s; h[o + 2] = -x * s + z * c; }
  }
}
const HANDS: [number, number][] = [[6, 0], [9, 3]];

/** Upright ring of koi seen from above: centre, axis towards the viewer, radius, fish length, metres per second. */
export interface Wheel { at: THREE.Vector3; axis: THREE.Vector3; r: number; len: number; speed: number; n: number }
export interface Discs { wheel: Wheel; moon: { at: THREE.Vector3; axis: THREE.Vector3; r: number }; /** xyz, scale */ lotus: THREE.Vector4 }

export class Holograms {
  readonly group = new THREE.Group(); readonly mats: THREE.Material[] = [];
  private pose = new Pose(); private past = new Pose(); private uQ: Float32Array; private uA: Float32Array; private uK = { value: new THREE.Vector4() }; private rib: THREE.BufferAttribute;
  constructor(body: THREE.BufferGeometry, at: THREE.Vector3, private scale: number, noise: THREE.IUniform, koi: number[], D: Discs) {
    this.uQ = new Float32Array(NB * 4); this.uA = new Float32Array(NB * 3); const rest = new Float32Array(NB * 3); REST.forEach((r, i) => rest.set(r[0], i * 3));
    const u = { uQ: { value: this.uQ }, uA: { value: this.uA }, uR: { value: rest }, uBase: { value: new THREE.Vector4(at.x, at.y, at.z, scale) }, uK: this.uK, agNoiseTex: noise };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number, name: string) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.layers.set(1); o.renderOrder = order; o.name = name; this.group.add(o); this.mats.push(m); return o; };
    const PLACE = 'uniform vec4 uBase, uK; vec3 place(vec3 p) { float c = cos(uK.x), s = sin(uK.x); return uBase.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * uBase.w; } vec3 turn(vec3 n) { float c = cos(uK.x), s = sin(uK.x); return vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); }';
    const vert = /* glsl */`
#include <ag_common>
attribute vec4 _mat; uniform vec4 uQ[16]; uniform vec3 uA[16]; uniform vec3 uR[16]; varying vec3 vP, vN; varying float vPart;
${PLACE}
vec3 rq(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
${SHADE.slice(SHADE.indexOf('float glitch'))}
void main() {
  int a = int(_mat.x + 0.5), b = int(_mat.y + 0.5); float w = _mat.z / 255.0; vec3 p = (rq(uQ[a], position - uR[a]) + uA[a]) * w + (rq(uQ[b], position - uR[b]) + uA[b]) * (1.0 - w), n = normalize(rq(uQ[a], normal) * w + rq(uQ[b], normal) * (1.0 - w));
  vP = place(p); vN = turn(n); vPart = _mat.w; vP.x += glitch(vP.y * 0.6) * 9.0; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
    const frag = (core: string, rim: string, dens: string) => /* glsl */`
#include <ag_common>
${SHADE}
varying vec3 vP, vN; varying float vPart;
void main() { vec4 h = hologram(vP, normalize(vN), ${core}, ${rim}, 0.34, ${dens}); float f = sqrt(agFog(vP).a); gl_FragColor = h * f; }`;
    const skin = V3(PAL.mint, 0.95), rim = V3(PAL.ivory, 1.25);
    const pre = add(body, new THREE.ShaderMaterial({ name: 'shinkaiDancerDepth', uniforms: u, vertexShader: behind(vert, 0.05), fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', transparent: true, colorWrite: false }), 9, 'dancerDepth'); void pre;
    add(body, new THREE.ShaderMaterial({ name: 'shinkaiDancer', ...PREMULT, side: THREE.FrontSide, uniforms: u, vertexShader: vert, fragmentShader: frag(`mix(${skin}, ${V3(PAL.jade, 0.5)}, vPart)`, rim, '1.0') }), 12, 'dancer');

    { // skirt: hem lags behind the turn and makes room for the legs
      const nu = 72, nv = 14, pos: number[] = [], idx: number[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(i / nu, j / nv, 0); if (i < nu && j < nv) { const o = j * (nu + 1) + i; idx.push(o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const sv = /* glsl */`
#include <ag_common>
uniform vec4 uQ[16]; uniform vec3 uA[16]; varying vec3 vP, vN; varying float vPart;
${PLACE}
vec3 rq(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 cloth(float u, float v) {
  float t = agTime.x, sp = clamp(uK.y * 0.32, 0.0, 1.5), a = u * 6.28318 + uK.y * v * v * 0.16, layer = 0.5 + 0.5 * sin(u * 6.28318 * 3.0); float len = 0.66 + 0.10 * layer; float r = 0.118 + v * (0.20 + 0.42 * sp * v) + 0.05 * v * sin(u * 6.28318 * 9.0 + t * 1.3) + 0.03 * v * sin(u * 6.28318 * 17.0 - t * 2.1);
  float drop = v * len * (1.0 - 0.42 * min(sp, 1.2) * v); vec3 p = vec3(sin(a) * r, -drop, cos(a) * r); vec3 kl = (uA[11] + uA[14]) * 0.5 - uA[0]; float reach = v * v * 1.05; p.xz += kl.xz * reach * 0.9;
  vec3 dl = uA[12] - uA[0], dr = uA[15] - uA[0]; for (int i = 0; i < 2; i++) { vec3 l = i == 0 ? dl : dr; vec3 h = i == 0 ? uA[11] - uA[0] : uA[14] - uA[0]; float al = max(dot(normalize(p.xz + 1e-3), normalize(h.xz + 1e-3)), 0.0) * smoothstep(0.1, 0.45, length(h.xz)); p = mix(p, vec3(p.x, max(p.y, h.y * v * 1.2 - 0.05), p.z) + vec3(h.x, 0.0, h.z) * v * 0.35, al * 0.8 * v); }
  return uA[0] + rq(uQ[0], vec3(0.0, 0.10, 0.0)) + p;
}
void main() { vec3 p = cloth(position.x, position.y), pu = cloth(position.x + 0.004, position.y), pv = cloth(position.x, position.y + 0.02); vP = place(p); vN = turn(normalize(cross(pu - p, pv - p))); vPart = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
      add(g, new THREE.ShaderMaterial({ name: 'shinkaiSkirt', ...PREMULT, uniforms: u, vertexShader: sv, fragmentShader: frag(`mix(${V3(PAL.jade, 0.55)}, ${V3(PAL.mint, 0.5)}, vPart)`, `mix(${V3(PAL.jade, 1.2)}, ${V3(PAL.ivory, 1.6)}, vPart * vPart)`, '(0.38 + 0.5 * smoothstep(0.86, 1.0, vPart)) * (1.0 - 0.25 * vPart)') }), 13, 'skirt');
    }
    { // two long ribbons follow the hands
      const n = TRAIL * 2 * 2, idx: number[] = [], uv: number[] = []; for (let r = 0; r < 2; r++) for (let i = 0; i < TRAIL; i++) { uv.push(i / (TRAIL - 1), 0, i / (TRAIL - 1), 1); if (i < TRAIL - 1) { const o = (r * TRAIL + i) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
      const g = new THREE.BufferGeometry(); this.rib = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.rib.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.rib); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
      add(g, new THREE.ShaderMaterial({ name: 'shinkaiRibbon', ...PREMULT, uniforms: u, vertexShader: 'varying vec3 vP; varying vec2 vUv; void main() { vP = position; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: /* glsl */`
#include <ag_common>
${SHADE}
varying vec3 vP; varying vec2 vUv;
void main() { vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); vec4 h = hologram(vP, N, ${V3(PAL.jade, 0.8)}, ${V3(PAL.ivory, 1.0)}, 0.34, 0.8); float e = smoothstep(0.5, 0.40, abs(vUv.y - 0.5)), edge = smoothstep(0.30, 0.46, abs(vUv.y - 0.5)) * e; float k = pow(1.0 - vUv.x, 0.8) * smoothstep(0.0, 0.02, vUv.x); gl_FragColor = (h * e + vec4(${V3(PAL.ivory, 1.4)} * edge, 0.2 * edge)) * k * agFog(vP).a; }` }), 14, 'ribbons');
    }
    { // lotus under her feet: three rings of petals that open and close
      const pos: number[] = [], pet: number[] = [], idx: number[] = []; [9, 13, 17].forEach((n, ring) => { for (let k = 0; k < n; k++) { const b = pos.length / 3; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 4; i++) { pos.push(i / 4 - 0.5, j / 8, 0); pet.push(ring, (k / n) * 6.28318 + ring * 0.21); if (i < 4 && j < 8) { const o = b + j * 5 + i; idx.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); } } } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('petal', new THREE.Float32BufferAttribute(pet, 2)); g.setIndex(idx);
      for (const base of [u.uBase, { value: D.lotus }]) add(g, new THREE.ShaderMaterial({ name: 'shinkaiLotus', ...PREMULT, uniforms: { ...u, uBase: base }, vertexShader: /* glsl */`
#include <ag_common>
attribute vec2 petal; uniform vec4 uBase; varying vec3 vP, vN; varying vec2 vUv;
vec3 leaf(float u, float v, float ring, float a) { float open = 0.35 + 0.42 * ring + 0.22 * sin(agTime.x * 0.42 - ring * 0.6), L = 0.34 + 0.12 * ring; float th = open * (0.35 + 0.9 * v), y = 0.0, x = 0.05 + 0.03 * ring; x += L * v * sin(th); y += L * v * cos(th) * 0.8; float w = 0.17 * (1.0 + 0.2 * ring) * pow(sin(3.14159 * pow(clamp(v * 0.93 + 0.04, 0.0, 1.0), 0.8)), 0.75); float s = u * w; y += u * u * 0.10; x -= u * u * 0.09; float c = cos(a), n = sin(a); return vec3(c * s + n * x, y, -n * s + c * x); }
void main() { float a = petal.y + agTime.x * (0.05 + 0.03 * petal.x) * (petal.x == 1.0 ? -1.0 : 1.0); vec3 p = leaf(position.x, position.y, petal.x, a), px = leaf(position.x + 0.05, position.y, petal.x, a), pv = leaf(position.x, position.y + 0.04, petal.x, a); vN = normalize(cross(px - p, pv - p)); vUv = vec2(position.x, position.y); vP = uBase.xyz + (p - vec3(0.0, 0.06, 0.0)) * uBase.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`, fragmentShader: /* glsl */`
#include <ag_common>
${SHADE}
varying vec3 vP, vN; varying vec2 vUv;
void main() { vec4 h = hologram(vP, normalize(vN), mix(${V3(PAL.orange, 0.42)}, ${V3(PAL.candle, 0.5)}, vUv.y), ${V3(PAL.candle, 1.1)}, 0.30, 0.55); float ed = smoothstep(0.38, 0.5, abs(vUv.x)) + smoothstep(0.93, 1.0, vUv.y), vein = smoothstep(0.03, 0.0, abs(abs(vUv.x) - 0.2 * (1.0 - vUv.y))) * 0.4; gl_FragColor = (h + vec4(${V3(PAL.candle, 0.9)} * (min(ed, 1.0) + vein), 0.1) * (0.3 + 0.7 * vUv.y)) * agFog(vP).a; }` }), 11, 'lotus');
    }
    { // koi: centre xyz, radii x z, rise, start angle, metres per second, length; the wheel's fish carry its axis as well
      const W = D.wheel; koi = [...koi]; for (let i = 0; i < W.n; i++) koi.push(W.at.x, W.at.y, W.at.z, W.r, W.r, 0, (i / W.n) * 6.28318, W.speed, W.len); const wheels = W.n;
      const NX = 30, NR = 14, pos: number[] = [], part: number[] = [], idx: number[] = [], prof = (x: number) => { const s = 0.5 - x; return [0.115 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(s * 1.04 + 0.012, 0.62))), 0.8), 0.15 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(s * 1.03 + 0.012, 0.66))), 0.8)]; };
      for (let i = 0; i <= NX; i++) { const x = 0.5 - i / NX * 0.86, [w, h] = prof(x); for (let k = 0; k <= NR; k++) { const a = (k / NR) * 6.28318; pos.push(x, Math.cos(a) * Math.max(h, 0.012), Math.sin(a) * Math.max(w, 0.006)); part.push(0, k / NR); if (i < NX && k < NR) { const o = i * (NR + 1) + k; idx.push(o, o + 1, o + NR + 1, o + 1, o + NR + 2, o + NR + 1); } } }
      const fin = (f: (u: number, v: number) => D3, nu: number, nv: number) => { const b = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv)); part.push(1 + j / nv, i / nu); if (i < nu && j < nv) { const o = b + j * (nu + 1) + i; idx.push(o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1); } } };
      fin((u, v) => { const s = (u - 0.5) * 2; return [-0.33 - v * (0.13 + 0.17 * Math.abs(s)), s * (0.02 + 0.21 * v), 0]; }, 10, 6); fin((u, v) => [0.16 - u * 0.30 - v * 0.09, 0.125 - 0.05 * u + v * 0.12 * Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.9)), 0], 8, 3); fin((u, v) => [-0.16 - u * 0.09 - v * 0.05, -0.075 + 0.02 * u - v * 0.07, 0], 4, 2);
      for (const s of [-1, 1]) { fin((u, v) => [0.24 - u * 0.09 - v * 0.17, -0.06 - v * 0.06, s * (0.085 + v * (0.20 - 0.10 * u))], 5, 5); fin((u, v) => [0.0 - u * 0.06 - v * 0.09, -0.11 - v * 0.04, s * (0.05 + v * 0.10)], 3, 3); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 2)); g.setIndex(idx); const n = koi.length / 9, A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n), X = new Float32Array(n * 4); for (let i = 0; i < n; i++) { if (i >= n - wheels) X.set([W.axis.x, W.axis.y, W.axis.z, 1], i * 4); A.set(koi.slice(i * 9, i * 9 + 4), i * 4); B.set(koi.slice(i * 9 + 4, i * 9 + 8), i * 4); C[i] = koi[i * 9 + 8]; }
      g.setAttribute('kA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('kB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('kC', new THREE.InstancedBufferAttribute(C, 1)); g.setAttribute('kD', new THREE.InstancedBufferAttribute(X, 4)); g.instanceCount = n;
      const kv = /* glsl */`
#include <ag_common>
attribute vec2 part; attribute vec4 kA, kB, kD; attribute float kC; varying vec3 vP, vN; varying vec4 vK; varying float vSeed;
vec3 path(float th) { if (kD.w > 0.5) { vec3 e = normalize(cross(vec3(0.0, 1.0, 0.0), kD.xyz)); return kA.xyz + (e * cos(th) + cross(kD.xyz, e) * sin(th)) * kA.w; } return kA.xyz + vec3(cos(th) * kA.w, sin(th * 2.0 + kB.z) * kB.y, sin(th) * kB.x); }
vec3 body(vec3 p, float th0, float R) { float L = kC, s = 0.5 - p.x, th = th0 + sign(kB.w) * p.x * L / R; vec3 c = path(th), t = normalize(path(th + 0.01) - path(th - 0.01)) * sign(kB.w), r = normalize(cross(t, kD.w > 0.5 ? kD.xyz + normalize(c - kA.xyz) * 0.62 : vec3(0.0, 1.0, 0.0))), u = cross(r, t); float w = agTime.x * 2.6 + kB.z * 5.0, sway = sin(w - s * 5.2) * 0.085 * s * s * 1.6, flap = p.z * p.z * sin(w * 0.8) * 0.9; return c + r * (p.z + sway) * L + u * (p.y + flap) * L; }
void main() {
  float R = 0.5 * (kA.w + kB.x), th = kB.z + agTime.x * kB.w / R; vec3 e = vec3(0.012, 0.0, 0.0); vP = body(position, th, R); vec3 c = body(vec3(position.x, 0.0, 0.0), th, R); vN = part.x < 0.5 ? normalize(vP - c) : normalize(cross(body(position + e, th, R) - vP, body(position + e.yxz + e.yyx, th, R) - vP)); vK = vec4(position.x, part, atan(position.z, position.y)); vSeed = kB.z; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
      const kf = /* glsl */`
#include <ag_common>
${SHADE}
varying vec3 vP, vN; varying vec4 vK; varying float vSeed;
void main() {
  float fin = step(0.5, vK.y), pat = texture2D(agNoiseTex, vec2(vK.x * 0.30 + vSeed, vK.w * 0.045 + vSeed * 0.7)).r, red = smoothstep(0.455, 0.485, pat) * step(cos(vK.w) * -1.0, 0.55); vec3 core = mix(${V3(PAL.ivory, 0.75)}, ${V3(PAL.orange, 1.15)}, red * (1.0 - fin)); core = mix(core, ${V3(PAL.amber, 0.5)}, fin);
  vec4 h = hologram(vP, normalize(vN), core, mix(${V3(PAL.ivory, 1.1)}, ${V3(PAL.amber, 1.4)}, red), 0.30, mix(1.0, 0.5, fin));
  if (fin < 0.5) { vec2 s = vec2(vK.x * 34.0, vK.z * 16.0); s.y += 0.5 * mod(floor(s.x), 2.0); vec2 q = fract(s) - vec2(0.0, 0.5); float arc = smoothstep(0.12, 0.0, abs(length(q * vec2(1.0, 0.9)) - 0.55)); h.rgb += core * arc * 0.9 * step(vK.x, 0.30); vec2 ey = vec2(vK.x - 0.405, abs(vK.w) - 1.25); float eye = length(ey * vec2(1.0, 0.045)); h.rgb = mix(h.rgb, vec3(0.0), smoothstep(0.016, 0.012, eye)); h.rgb += ${V3(PAL.ivory, 3.0)} * smoothstep(0.003, 0.0, abs(eye - 0.017)); }
  else h.rgb += ${V3(PAL.amber, 0.9)} * smoothstep(0.25, 0.0, abs(fract(vK.z * 7.0) - 0.5)) * 0.5;
  gl_FragColor = h * agFog(vP).a;
}`;
      add(g, new THREE.ShaderMaterial({ name: 'shinkaiKoiDepth', uniforms: { agNoiseTex: noise }, vertexShader: behind(kv, 0.10), fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }', transparent: true, colorWrite: false, side: THREE.DoubleSide }), 9, 'koiDepth'); add(g, new THREE.ShaderMaterial({ name: 'shinkaiKoi', ...PREMULT, uniforms: { agNoiseTex: noise }, vertexShader: kv, fragmentShader: kf }), 12, 'koi');
    }
    { // the pond the wheel turns on, and the moon over the roofs: two discs of light
      const g = new THREE.PlaneGeometry(2.6, 2.6), basis = (o: { at: THREE.Vector3; axis: THREE.Vector3; r: number }) => { const e = new THREE.Vector3(0, 1, 0).cross(o.axis).normalize(), f = o.axis.clone().cross(e); return { uC: { value: o.at }, uE: { value: e.multiplyScalar(o.r) }, uF: { value: f.multiplyScalar(o.r) }, agNoiseTex: noise }; };
      const dv = 'uniform vec3 uC, uE, uF; varying vec3 vP; varying vec2 vQ; void main() { vQ = position.xy; vP = uC + uE * vQ.x + uF * vQ.y; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }', disc = (name: string, body2: string, order: number, o: { at: THREE.Vector3; axis: THREE.Vector3; r: number }) => add(g, new THREE.ShaderMaterial({ name, ...PREMULT, side: THREE.DoubleSide, uniforms: basis(o), vertexShader: dv, fragmentShader: `#include <ag_common>\nuniform sampler2D agNoiseTex; varying vec3 vP; varying vec2 vQ;\nvoid main() { float q = length(vQ), t = agTime.x, a = atan(vQ.y, vQ.x), e = fwidth(q) + 1e-4; if (q > 1.29) discard;\n${body2}\n}` }), order, name);
      disc('shinkaiPond', /* glsl */`
  vec4 n = texture2D(agNoiseTex, vQ * 0.35 + vec2(t * 0.008, -t * 0.006)); float w = q * 9.0 - t * 0.55 + (n.r - 0.5) * 1.1, ring = smoothstep(0.80, 1.0, abs(fract(w) - 0.5) * 2.0) * smoothstep(0.98, 0.35, q), caust = smoothstep(0.10, 0.0, abs(n.g - 0.5)) * smoothstep(0.95, 0.2, q);
  float rim = smoothstep(0.012 + e, 0.004, abs(q - 1.0)) + 0.5 * smoothstep(0.006 + e, 0.002, abs(q - 1.05)), tick = step(1.075, q) * step(q, 1.12) * step(0.55, agHash11(floor((a + t * 0.05) * 38.2))) * smoothstep(0.5, 0.35, abs(fract((a + t * 0.05) * 38.2) - 0.5));
  vec3 c = ${V3(PAL.jade, 0.30)} * ring + ${V3(PAL.jade, 0.12)} * caust + ${V3(PAL.jade, 0.035)} * smoothstep(1.0, 0.3, q) + ${V3(PAL.candle, 1.5)} * rim + ${V3(PAL.amber, 0.7)} * tick; float scan = 0.7 + 0.3 * smoothstep(0.2, 0.5, abs(fract(vP.y * 0.9 - t * 0.7) - 0.5)); gl_FragColor = vec4(c * scan, 0.30 * smoothstep(1.0, 0.9, q)) * agFog(vP).a;`, 10, { ...D.wheel, r: D.wheel.r * 1.42 });
      disc('shinkaiMoon', /* glsl */`
  float haze = smoothstep(-0.95, 0.35, vQ.y) * (0.55 + 0.45 * agFog(vP).a); vec3 c = vec3(0.0); float cover = 0.0;
  if (q < 1.0 + e) { vec3 N = vec3(vQ, sqrt(max(1.0 - q * q, 0.0))); float lon = atan(N.x, N.z) + t * 0.02, lat = asin(clamp(N.y, -1.0, 1.0)); vec2 m = vec2(lon * 0.19, lat * 0.21); float sea = texture2D(agNoiseTex, m).r * 0.62 + texture2D(agNoiseTex, m * 2.7 + 0.3).g * 0.28 + texture2D(agNoiseTex, m * 7.0).b * 0.10, mare = smoothstep(0.42, 0.60, sea);
    vec2 k = vec2(lon * 2.6, lat * 3.0), id = floor(k), f = fract(k) - 0.5; vec2 o2 = (agHash22(id) - 0.5) * 0.5; float cr = length(f - o2), R = 0.10 + 0.20 * agHash21(id + 3.0), crater = smoothstep(0.05, 0.0, abs(cr - R)) * 0.5 - smoothstep(R, 0.0, cr) * 0.25; float bands = 0.55 + 0.45 * smoothstep(0.06, 0.22, abs(fract(vQ.y * 23.0 - t * 0.12) - 0.5)), slice = step(0.94, agHash21(vec2(floor(vQ.y * 23.0), floor(t * 3.0)))) * step(0.6, agHash11(floor(t * 0.4)));
    float limb = pow(1.0 - N.z, 2.4); c = mix(${V3(PAL.ivory, 0.62)}, ${V3(PAL.amber, 0.34)}, mare) * (0.75 + crater) * (0.35 + 0.65 * N.z) + ${V3(PAL.candle, 1.25)} * limb; c *= bands * (1.0 - 0.6 * slice) * smoothstep(1.0 + e, 1.0 - e, q); cover = 0.72 * smoothstep(1.0 + e, 1.0 - e, q); }
  float ang = a * 57.2958 + t * 0.6, glyph = step(1.13, q) * step(q, 1.19) * step(0.42, agHash21(vec2(floor(ang / 2.4), floor((q - 1.13) / 0.02)))) * step(abs(fract(ang / 2.4) - 0.5), 0.34) * step(0.35, agHash11(floor(ang / 19.2))); c += ${V3(PAL.candle, 0.55)} * glyph + ${V3(PAL.amber, 0.5)} * (smoothstep(0.004 + e, 0.0015, abs(q - 1.10)) + smoothstep(0.004 + e, 0.0015, abs(q - 1.22))) + ${V3(PAL.amber, 0.05)} * smoothstep(1.29, 0.9, q) * step(1.0, q);
  gl_FragColor = vec4(c, cover) * haze;`, 6, D.moon);
    }
    this.at = at;
  }
  private at: THREE.Vector3;
  /** hands of the last TRAIL + 2 ticks of 0.05 s: the ribbons read them, only new ticks are posed */
  private hist = new Float32Array((TRAIL + 2) * 6); private tick = -1e9;
  update(time: number) {
    const p = this.pose, r = this.rib.array as Float32Array, S = this.scale, at = this.at, H = this.hist, n = TRAIL + 2; p.set(time); this.uQ.set(p.q); this.uA.set(p.a); this.uK.value.set(p.yaw, p.spin, 0, 0);
    const k1 = Math.floor(time / 0.05) + 1, f = time / 0.05 - (k1 - 1), from = this.tick < k1 && this.tick > k1 - n ? this.tick + 1 : k1 - n + 1; if (this.tick !== k1) { for (let k = from; k <= k1; k++) { this.past.set(k * 0.05); H.set(this.past.hands, (((k % n) + n) % n) * 6); } this.tick = k1; }
    for (let i = 0; i < TRAIL; i++) {
      const age = i * 0.05, a = ((((k1 - 1 - i) % n) + n) % n) * 6, b = ((((k1 - i) % n) + n) % n) * 6, sag = -0.05 * age * age - 0.04 * age, w = 0.085 * Math.sin(Math.PI * Math.min(1, 0.12 + i / TRAIL * 0.95)) + 0.012, out = 1 + 0.09 * age;
      for (let k = 0; k < 2; k++) {
        const o = (k * TRAIL + i) * 6, c = k * 3, wob = Math.sin(age * 5 - time * 2 + k * 2) * 0.05 * age, X = at.x + (H[a + c] + (H[b + c] - H[a + c]) * f) * out * S, Y = at.y + (H[a + c + 1] + (H[b + c + 1] - H[a + c + 1]) * f + sag + wob) * S, Z = at.z + (H[a + c + 2] + (H[b + c + 2] - H[a + c + 2]) * f) * out * S, tw = Math.sin(age * 2.3 + k) * 0.6 * w * S * 0.5;
        r[o] = X - tw; r[o + 1] = Y - w * S; r[o + 2] = Z; r[o + 3] = X + tw; r[o + 4] = Y + w * S; r[o + 5] = Z;
      }
    }
    this.rib.needsUpdate = true;
  }
}
