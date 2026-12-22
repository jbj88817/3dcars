/** People, their phones, confetti and searchlights for the podium. All movement happens on the GPU. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '../../core/math';
import { PREMULT } from './common';

export interface Place { x: number; y: number; z: number; yaw: number }

/** A standing person, 1.72 m, about 170 triangles. aPart: 0 body, 1 and 2 arms hanging from the shoulders. */
function person(fine: boolean): THREE.BufferGeometry {
  const q = fine ? 2 : 1;
  const part = (g: THREE.BufferGeometry, id: number, tone: number) => { const n = g.attributes.position.count; g.deleteAttribute('uv'); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? tone : id)), 2)); return g; };
  const lathe = (p: [number, number][], n: number, sx: number, sz: number) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n).scale(sx, 1, sz);
  const torso = lathe([[0.15, 0.80], [0.165, 0.92], [0.15, 1.06], [0.178, 1.24], [0.190, 1.34], [0.176, 1.40], [0.135, 1.445], [0.085, 1.475], [0.055, 1.50], [0.05, 1.56]], 9 * q, 1.16, 0.70);
  const legs = lathe([[0.075, 0.0], [0.08, 0.1], [0.12, 0.5], [0.155, 0.86]], 7 * q, 1.1, 0.8), head = new THREE.IcosahedronGeometry(0.108, 1 + q).scale(0.92, 1.18, 1.04).translate(0, 1.625, 0.012);
  const arm = (s: number) => lathe([[0.0, 0.055], [0.040, 0.04], [0.056, 0], [0.054, -0.08], [0.043, -0.30], [0.031, -0.55], [0.040, -0.61], [0.036, -0.67], [0.0, -0.71]], 6 * q, 1, 1).translate(s * 0.215, 1.405, 0);
  return mergeGeometries([part(torso, 0, 0), part(legs, 0, 0.5), part(head.index ? head.toNonIndexed() : head, 0, 1), part(arm(-1), 1, 0.2), part(arm(1), 2, 0.2)].map((g) => (g.index ? g.toNonIndexed() : g)))!;
}
const POSE = /* glsl */`
attribute vec4 aI; attribute vec4 aJ; // position, heading; seed, cheer, phone, size
uniform float uCheer;
float cheer(vec4 j) { return clamp(j.y * (0.55 + uCheer), 0.0, 1.0); }
vec3 bob(vec4 j) { float t = agTime.x * mix(4.2, 5.6, j.x) + j.x * 40.0; return vec3(0.035 * sin(t * 0.5), 0.075 * abs(sin(t)) * cheer(j), 0.02 * cos(t * 0.5)); }
// arm swung up from the shoulder: a angle to the front, b to the side
vec3 armPose(vec3 p, float side, vec4 j) {
  vec3 s = vec3(side * 0.215, 1.405, 0.0); p -= s; float up = cheer(j) * step(side * 0.5 + 0.25, fract(j.x * 7.3)), t = agTime.x * mix(4.2, 5.6, j.x) + j.x * 40.0; up = side > 0.0 ? max(up, j.z) : up;
  float a = up * (2.55 + 0.28 * sin(t)) + (1.0 - up) * 0.12, b = side * mix(0.14, -0.10 - 0.34 * fract(j.x * 3.7) - 0.10 * sin(t * 0.5), up); float c = cos(a), n = sin(a); p = vec3(p.x, p.y * c + p.z * n, -p.y * n + p.z * c); c = cos(b); n = sin(b); p = vec3(p.x * c - p.y * n, p.x * n + p.y * c, p.z); return p + s;
}
vec3 place(vec3 p) { p *= aJ.w; float c = cos(aI.w), n = sin(aI.w); return vec3(p.x * c + p.z * n, p.y, -p.x * n + p.z * c) + aI.xyz; }
`;
export interface CrowdUniforms { uCheer: THREE.IUniform; uKey: THREE.IUniform; uRim: THREE.IUniform; uTeam: THREE.IUniform }

export function crowd(places: Place[], u: CrowdUniforms, fine = false, seed = 3): THREE.Group {
  const rng = createRng(seed), n = places.length, src = person(fine), g = new THREE.InstancedBufferGeometry(); for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4); places.forEach((p, i) => { a.set([p.x, p.y, p.z, p.yaw + (rng() - 0.5) * 0.5], i * 4); b.set([rng(), rng() < 0.62 ? 0.6 + 0.4 * rng() : 0.1, rng() < 0.36 ? 1 : 0, 0.92 + 0.16 * rng()], i * 4); });
  const ia = new THREE.InstancedBufferAttribute(a, 4), ib = new THREE.InstancedBufferAttribute(b, 4); g.setAttribute('aI', ia); g.setAttribute('aJ', ib); g.instanceCount = n;
  const body = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'stage-crowd', uniforms: { ...u },
    vertexShader: `#include <ag_common>
attribute vec2 aPart; varying vec3 vP; varying vec3 vN; varying vec3 vC; uniform vec3 uTeam[3];
${POSE}
void main() {
  vec3 p = position, q = position + normal * 0.01; if (aPart.x > 0.5) { float s = aPart.x < 1.5 ? -1.0 : 1.0; p = armPose(p, s, aJ); q = armPose(q, s, aJ); }
  vec3 w = place(p + bob(aJ)), w2 = place(q + bob(aJ)); vP = w; vN = normalize(w2 - w);
  float s = aJ.x, h = fract(s * 91.7); vec3 cloth = mix(vec3(0.030, 0.034, 0.045), vec3(0.16, 0.15, 0.15), step(0.72, fract(s * 13.1)) * fract(s * 5.0)); cloth = h < 0.16 ? uTeam[0] * 0.24 : h < 0.21 ? uTeam[1] * 0.20 : h < 0.26 ? uTeam[2] * 0.20 : cloth;
  vec3 skin = mix(vec3(0.30, 0.155, 0.095), vec3(0.050, 0.024, 0.014), pow(fract(s * 23.0), 0.7)); float hs = fract(s * 47.0); vec3 hair = hs < 0.55 ? vec3(0.014, 0.010, 0.008) : hs < 0.72 ? vec3(0.09, 0.045, 0.018) : hs < 0.86 ? cloth * 1.6 + 0.02 : vec3(0.22, 0.21, 0.20); // some wear caps
  vC = aPart.y > 0.9 ? (position.z < 0.035 || position.y > 1.655 ? hair : skin) : aPart.y > 0.4 ? vec3(0.022, 0.024, 0.032) : aPart.y > 0.1 && position.y < 0.93 ? skin : cloth;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: `#include <ag_common>
varying vec3 vP; varying vec3 vN; varying vec3 vC; uniform vec3 uKey; uniform vec3 uRim;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), L = vec3(0.0, 2.6, -1.5) - vP; float d2 = dot(L, L); L /= sqrt(d2); float at = 120.0 / (80.0 + d2);
  float wrap = max(0.0, dot(N, L) * 0.75 + 0.25), rim = pow(1.0 - max(dot(N, V), 0.0), 2.5) * max(0.0, dot(N, normalize(L + vec3(0.0, 0.7, 0.0))) * 0.7 + 0.3);
  vec3 c = vC * (uKey * wrap * at + vec3(0.050, 0.075, 0.12) * (0.5 + 0.5 * N.y)) + uRim * rim * at * 1.15; gl_FragColor = vec4(c, 0.0);
}` }));
  body.frustumCulled = false; body.layers.set(1); body.name = 'crowd';
  // phones: a lamp in the raised right hand; now and then a flash
  const h = new THREE.InstancedBufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); h.setIndex([0, 1, 2, 0, 2, 3]);
  const keep = places.map((_, i) => i).filter((i) => b[i * 4 + 2] > 0.5), a2 = new Float32Array(keep.length * 4), b2 = new Float32Array(keep.length * 4); keep.forEach((k, i) => { a2.set(a.subarray(k * 4, k * 4 + 4), i * 4); b2.set(b.subarray(k * 4, k * 4 + 4), i * 4); });
  h.setAttribute('aI', new THREE.InstancedBufferAttribute(a2, 4)); h.setAttribute('aJ', new THREE.InstancedBufferAttribute(b2, 4)); h.instanceCount = keep.length;
  const lamp = new THREE.Mesh(h, new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-phones', uniforms: { uCheer: u.uCheer, uTeam: u.uTeam },
    vertexShader: `#include <ag_common>
varying vec2 vQ; varying vec3 vK; uniform vec3 uTeam[3];
${POSE}
void main() { bool band = fract(aJ.x * 31.0) < 0.45; vec3 w = place(armPose(vec3(0.215, 0.70, 0.05), 1.0, aJ) + bob(aJ)); vec4 v = viewMatrix * vec4(w, 1.0); float d = -v.z, s = max(0.10, d * 0.0042); float f = step(0.996, agHash21(vec2(floor(agTime.x * 7.0), floor(aJ.x * 4096.0)))); 
  if (band) { // a band on the wrist: the stands breathe in the colour of the winner, one wave after the other
    f = 0.0; float a = atan(aI.x, aI.z), w0 = 0.5 + 0.5 * sin(a * 5.0 + agTime.x * 2.6), w1 = 0.5 + 0.5 * sin(a * 2.0 - agTime.x * 1.1 + 1.7); vec3 c = uTeam[0] / max(max(uTeam[0].r, max(uTeam[0].g, uTeam[0].b)), 0.05); vK = mix(vec3(1.0, 0.50, 0.20), c, 0.25 + 0.75 * w1) * (0.15 + 1.25 * w0 * w0) * smoothstep(2.5, 6.0, d) * (0.4 + 0.6 * uCheer); s *= 0.95;
  } else vK = vec3(0.86, 0.94, 1.0) * (0.6 + 0.4 * sin(agTime.x * 1.3 + aJ.x * 60.0)) * smoothstep(3.0, 7.0, d) * (1.0 + f * 7.0); v.xy += position.xy * s * (1.0 + f * 1.4); vQ = position.xy; gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying vec2 vQ; varying vec3 vK; void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; float k = exp(-r * 26.0) * 3.6 + exp(-r * 5.0) * 0.20 * (1.0 - r); gl_FragColor = vec4(vK * k, 0.0); }' }));
  lamp.frustumCulled = false; lamp.layers.set(1); lamp.renderOrder = 6; lamp.name = 'phones'; const out = new THREE.Group(); out.add(body, lamp); return out;
}

/** Paper in the air: a steady light fall and one burst. `uBurst` = seconds since the cannons fired. */
export function confetti(n: number, u: { uTeam: THREE.IUniform; uBurst: THREE.IUniform; uAmount: THREE.IUniform }): THREE.Mesh {
  const rng = createRng(77), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a.set([rng(), rng(), rng(), rng()], i * 4); b.set([rng(), rng(), rng(), i / n], i * 4); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'stage-confetti', side: THREE.DoubleSide, uniforms: { ...u },
    vertexShader: `#include <ag_common>
attribute vec4 aA; attribute vec4 aB; uniform vec3 uTeam[3]; uniform float uBurst; uniform float uAmount; varying vec3 vC; varying vec3 vN; varying vec3 vP; varying float vF;
void main() {
  float s = aA.w, t = agTime.x; vec3 c, X; float fall = mix(0.55, 0.95, aB.x);
  if (aB.w < 0.55) { // cannons left and right of the winner
    float side = s < 0.5 ? -1.0 : 1.0, q = uBurst - aB.y * 0.35; vec3 v = vec3(-side * mix(0.2, 4.6, aA.x), mix(7.0, 13.0, aA.y), mix(-2.0, 4.2, aA.z)); float k = 1.35, e = (1.0 - exp(-k * max(q, 0.0))) / k;
    c = vec3(side * 3.6, 0.6, 1.2) + v * e; c.y -= fall * max(q, 0.0) * 0.95; if (q < 0.0 || c.y < 0.012) c.y = -9.0;
  } else { float y = fract(aA.y - t * fall / 11.0); c = vec3(mix(-9.0, 9.0, aA.x), y * 11.0, mix(-7.0, 8.5, aA.z)); if (aB.y > uAmount) c.y = -9.0; }
  float w = t * mix(1.6, 4.4, aB.z) + s * 40.0; c.x += 0.28 * sin(w * 0.7 + s * 9.0); c.z += 0.22 * cos(w * 0.6 + s * 5.0);
  vec3 r = normalize(vec3(cos(s * 50.0), sin(w * 0.31), sin(s * 50.0))), u0 = normalize(cross(r, vec3(0.13, 1.0, 0.27))); float cs = cos(w * 1.7), sn = sin(w * 1.7); vec3 v0 = cross(r, u0), U = u0 * cs + v0 * sn;
  vec3 p = c + (r * position.x * mix(0.018, 0.034, aB.x) + U * position.y * 0.017); vN = cross(r, U); vP = p; vF = step(0.55, fract(s * 71.0)); float h = aB.z; vC = h < 0.34 ? uTeam[0] : h < 0.58 ? vec3(0.95, 0.62, 0.22) : h < 0.82 ? vec3(0.85, 0.84, 0.80) : h < 0.91 ? uTeam[1] : uTeam[2]; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `#include <ag_common>
varying vec3 vC; varying vec3 vN; varying vec3 vP; varying float vF; // vF: 0 paper, 1 foil
void main() { vec3 V = normalize(cameraPosition - vP), N = normalize(vN); N *= sign(dot(N, V)); vec3 L = normalize(vec3(-0.45, 0.75, 0.6)), L2 = normalize(vec3(0.6, 0.5, -0.7)); float d = 0.18 + 0.85 * max(dot(N, L), 0.0) + 0.45 * abs(dot(N, L2)), e = mix(14.0, 46.0, vF), g = pow(max(dot(reflect(-L, N), V), 0.0), e) + pow(max(dot(reflect(-L2, N), V), 0.0), e) * 1.4; vec3 pap = vC * d * 0.95 + g * 0.35, foil = (0.08 + vC) * (0.16 + 0.35 * d) + (0.35 + vC) * g * 7.0; gl_FragColor = vec4(mix(pap, foil, vF), 0.0); }` }));
  m.frustumCulled = false; m.layers.set(1); m.name = 'confetti'; return m;
}

/** Beams that sweep the sky. Each: foot, and how far it swings. */
export function searchlights(feet: { p: [number, number, number]; tilt: number; swing: number; speed: number; phase: number }[], shared: Record<string, THREE.IUniform>, k: THREE.IUniform): THREE.Mesh {
  const n = feet.length, src = new THREE.CylinderGeometry(1, 1, 1, 28, 6, true).translate(0, 0.5, 0), g = new THREE.InstancedBufferGeometry(); g.index = src.index; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4); feet.forEach((f, i) => { a.set([...f.p, f.phase], i * 4); b.set([f.tilt, f.swing, f.speed, 0], i * 4); }); g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULT, side: THREE.BackSide, name: 'stage-beams', uniforms: { uK: k, agSceneDepth: shared.agSceneDepth, agProjZ: shared.agProjZ },
    vertexShader: `#include <ag_common>
attribute vec4 aA; attribute vec4 aB; varying vec3 vN; varying vec3 vP; varying float vY; varying vec3 vD;
void main() { float t = agTime.x * aB.z + aA.w; float a = aB.x + aB.y * sin(t), b = aB.y * 0.7 * cos(t * 0.73); vec3 d = normalize(vec3(sin(a), cos(a) * cos(b), sin(b))), x = normalize(cross(d, vec3(0.0, 0.0, 1.0))), z = cross(x, d); float L = 95.0, r = mix(0.10, 2.9, position.y); vY = position.y; vN = x * normal.x + z * normal.z; vD = d; vP = aA.xyz + d * position.y * L + (x * position.x + z * position.z) * r; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `#include <ag_common>
#include <ag_soft>
varying vec3 vN; varying vec3 vP; varying float vY; varying vec3 vD; uniform vec3 uK;
void main() { vec3 V = normalize(cameraPosition - vP), S = normalize(V - vD * dot(V, vD)); float f = abs(dot(normalize(vN), S)); f = pow(f, 4.0); float n = 1.3 + 1.4 * agNoise(vP * 0.15 + vec3(0.0, -agTime.x * 0.18, 0.0)); float k = f * n * exp(-vY * 3.6) * smoothstep(1.0, 0.55, vY) * agSoft(1.2); gl_FragColor = vec4(uK * k * 0.5, 0.0); }` }));
  m.frustumCulled = false; m.layers.set(1); m.renderOrder = 7; m.name = 'beams'; return m;
}
