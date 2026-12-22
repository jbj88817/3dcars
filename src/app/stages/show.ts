/**
 * The celebration on the podium: fireworks, sparks on the plinth, ribbons of light painted through the ring, floods that find the champion.
 * The CPU only moves a few uniforms; every particle is a function of time.
 */
import * as THREE from 'three';
import { clamp01, createRng, lerp } from '../../core/math';
import { PREMULT } from './common';

type V3 = [number, number, number];
const QUAD = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const put = (m: THREE.Mesh, name: string, order: number) => { m.name = name; m.frustumCulled = false; m.layers.set(1); m.renderOrder = order; return m; };
/** A glowing thread from a (head) to b (tail), at least a pixel or so wide. position.x runs from head to tail. */
const STREAK = /* glsl */`
vec4 streak(vec3 a, vec3 b, float w, float minW, out float thin) {
  vec3 A = (viewMatrix * vec4(a, 1.0)).xyz, B = (viewMatrix * vec4(b, 1.0)).xyz; vec3 d = A - B; float l = length(d.xy / max(-A.z, 0.1)) * -A.z; d = l > 1e-4 ? d / length(d) : vec3(0.0, 1.0, 0.0);
  float px = max(w, -A.z * minW); thin = w / px; vec3 s = cross(d, normalize(A)); float sl = length(s); s = sl > 0.05 ? s / sl : vec3(1.0, 0.0, 0.0); vec3 p = mix(A + d * px, B - d * px, position.x) + s * position.y * px; return projectionMatrix * vec4(p, 1.0);
}
`;

// ───────────────────────── fireworks ─────────────────────────
const SHELLS = 7, RISE = 1.15;
/** Time of the burst, place, radius, kind (0 two colours, 1 golden willow, 2 ring round a photon, 3 glitter), colour (0..2 the top three, 3 gold, 4 white). */
type Cue = [number, number, number, number, number, number, number];
const SCRIPT: Cue[] = [
  [1.25, -15, 17, -74, 11, 0, 0], [2.05, 13, 14, -88, 10, 3, 3], [2.8, -3, 19, -80, 13, 2, 0], [3.7, 20, 17, -82, 11, 0, 1], [4.5, -20, 14, -84, 10, 0, 2], [5.45, 2, 18, -78, 15, 1, 3], [5.7, -17, 19, -90, 11, 2, 0],
  [6.5, 17, 16, -80, 11, 0, 0], [7.4, -9, 14, -92, 10, 3, 4], [8.3, 8, 19, -86, 12, 0, 1], [9.2, -19, 18, -80, 14, 1, 3], [10.1, 15, 13, -84, 9, 2, 0], [10.9, -2, 19, -84, 12, 0, 2], [11.7, -14, 13, -90, 9, 3, 3],
];
const cueAt = (i: number, out: Cue): Cue => {
  const n = SCRIPT.length; if (i < n) { for (let k = 0; k < 7; k++) out[k] = SCRIPT[i][k]; return out; }
  const h = (k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, side = i % 2 ? 1 : -1; out[0] = SCRIPT[n - 1][0] + (i - n + 1) * 0.95 + h(0) * 0.7; out[1] = i % 3 ? side * lerp(1, 9, h(1)) - 1 : side * lerp(14, 24, h(1)); out[2] = lerp(11, 20, h(2)); out[3] = lerp(-94, -76, h(3)); out[4] = lerp(9, 13.5, h(4)); out[5] = Math.floor(h(5) * 4); out[6] = out[5] === 1 ? 3 : Math.floor(h(6) * 5); return out;
};
export class Fireworks {
  readonly group = new THREE.Group();
  /** Light of the bursts on the scene: colour times strength, and from which side. */
  readonly flash = new THREE.Vector3(); readonly from = new THREE.Vector3();
  private shell = Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 0, 0, 99)); private kind = Array.from({ length: SHELLS }, () => new THREE.Vector4(10, 0, 0, 0)); private colA = Array.from({ length: SHELLS }, () => new THREE.Vector3()); private colB = Array.from({ length: SHELLS }, () => new THREE.Vector3());
  private born = new Float32Array(SHELLS).fill(-1e3); private next = 0; private cue: Cue = [0, 0, 0, 0, 0, 0, 0];

  constructor(per: number, private team: { value: THREE.Vector3[] }) {
    const rng = createRng(99), g = QUAD(), n = per * SHELLS, a = new Float32Array(n * 4), b = new Float32Array(n * 4), u = { uShell: { value: this.shell }, uKind: { value: this.kind }, uA: { value: this.colA }, uB: { value: this.colB } };
    for (let i = 0; i < n; i++) { const k = i % per, y = 1 - (2 * (k + 0.5)) / per, r = Math.sqrt(1 - y * y), f = k * 2.399963 + rng() * 0.25; a.set([Math.cos(f) * r, y, Math.sin(f) * r, rng()], i * 4); b.set([Math.floor(i / per), rng(), rng(), k / per], i * 4); }
    g.setAttribute('aD', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
    const stars = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-fireworks', uniforms: u, vertexShader: `#include <ag_common>
attribute vec4 aD; attribute vec4 aS; uniform vec4 uShell[${SHELLS}]; uniform vec4 uKind[${SHELLS}]; uniform vec3 uA[${SHELLS}]; uniform vec3 uB[${SHELLS}]; varying vec3 vC; varying vec2 vQ;
${STREAK}
vec3 flight(vec3 d, float R, float fall, float t) { float k = 2.1, e = (1.0 - exp(-k * t)) / k; return d * R * k * e - vec3(0.0, fall * (t - e), 0.0); }
void main() {
  int i = int(aS.x + 0.5); vec4 s = uShell[i], q = uKind[i]; float t = s.w, thin; vQ = position.xy; vC = vec3(0.0); gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (t > 4.6 || t < -${RISE.toFixed(2)}) return;
  if (t < 0.0) { // the shell climbs and drops sparks
    if (aS.w > 0.12) return; float lag = aS.w / 0.12 * 0.42, x = 1.0 + (t - lag) / ${RISE.toFixed(2)}; if (x < 0.0) return; float y = 1.0 - (1.0 - x) * (1.0 - x); vec3 p = vec3(s.x + 1.8 * (1.0 - x), mix(-26.0, s.y, y), s.z) + (vec3(aD.x, aD.w - 0.8, aD.z)) * lag * 1.6;
    gl_Position = streak(p, p - vec3(-0.05, 1.5 * (1.0 - x) + 0.25, 0.0), 0.05, 0.0009, thin); vC = vec3(1.0, 0.62, 0.30) * (lag < 0.02 ? 5.0 : 1.8 * exp(-lag * 5.0)) * thin; return;
  }
  vec3 d = aD.xyz; float R = q.x, fall = 1.5, life = 1.9 + 0.7 * aD.w, trail = 0.16; vec3 col = uA[i];
  if (q.y < 0.5) { if (aS.y < 0.34) { R *= 0.52; col = uB[i]; } }
  else if (q.y < 1.5) { fall = 3.4; life = 3.4 + 1.1 * aD.w; trail = 0.55; R *= 0.92 + 0.16 * aS.z; if (aS.y < 0.35) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } }
  else if (q.y < 2.5) { if (aS.w < 0.16) { R *= 0.16; col = uB[i]; } else { float a = aS.w * 47.0 * 6.2832; vec3 ax = normalize(vec3(sin(q.z * 9.0) * 0.55, 0.75, 0.62)), x = normalize(cross(ax, vec3(0.0, 0.0, 1.0))), y = cross(ax, x); d = (x * cos(a) + y * sin(a)) * (0.97 + 0.06 * aS.z); trail = 0.10; } }
  else { R *= 0.55 + 0.5 * aS.z; trail = 0.05; life = 2.5 + 0.9 * aD.w; }
  float x = t / life; if (x >= 1.0) return; d *= 0.95 + 0.1 * aS.z; vec3 p = s.xyz + flight(d, R, fall, t), o = s.xyz + flight(d, R, fall, max(0.0, t - trail * (0.7 + 0.6 * aS.z)));
  float k = pow(1.0 - x, 1.3) * mix(1.0, 0.45, smoothstep(0.0, 0.8, t)); float tw = agHash11(floor(t * 17.0 + aD.w * 91.0) + aS.w * 517.0);
  if (q.y > 2.5) k *= tw > 0.62 ? 3.0 : 0.22; else k *= mix(1.0, 0.25 + 1.3 * tw, smoothstep(0.45, 0.8, x));
  col = mix(vec3(1.5, 1.35, 1.15), col, smoothstep(0.02, 0.30, t)); if (q.y > 0.5 && q.y < 1.5) col = mix(col, vec3(1.0, 0.36, 0.10), smoothstep(0.35, 0.9, x));
  gl_Position = streak(p, o, 0.11, 0.00105, thin); vC = col * k * (q.y > 0.5 && q.y < 1.5 ? 7.0 : 11.0) * mix(0.6, 1.0, thin);
}`, fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main() { float a = 1.0 - vQ.x, k = exp(-vQ.y * vQ.y * 3.5) * a * (0.35 + 0.65 * a) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vC * k, 0.0); }' }));
    // glow and lit smoke at each burst
    const h = QUAD(), c = new Float32Array(SHELLS).map((_, i) => i); h.setAttribute('aS', new THREE.InstancedBufferAttribute(c, 1)); h.instanceCount = SHELLS;
    const glow = new THREE.Mesh(h, new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-firework-smoke', uniforms: u, vertexShader: `attribute float aS; uniform vec4 uShell[${SHELLS}]; uniform vec4 uKind[${SHELLS}]; uniform vec3 uA[${SHELLS}]; varying vec2 vQ; varying vec3 vC; varying float vT; varying float vI;
void main() { int i = int(aS + 0.5); vec4 s = uShell[i]; vT = s.w; vI = aS + s.x; vC = uA[i]; vQ = vec2(position.x * 2.0 - 1.0, position.y); if (s.w < 0.0 || s.w > 5.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } vec4 v = viewMatrix * vec4(s.xyz - vec3(0.0, s.w * 0.7, 2.0), 1.0); v.xy += vQ * uKind[i].x * 1.75; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `#include <ag_common>
varying vec2 vQ; varying vec3 vC; varying float vT; varying float vI; void main() { float r = length(vQ); if (r > 1.0) discard; float f = 1.0 - r; f *= f; float n = agFbm(vQ * 2.3 + vec2(vI * 7.0, vT * 0.10)); float smoke = smoothstep(0.30, 0.80, n + 0.30 * f) * f * smoothstep(0.0, 0.5, vT) * (exp(-vT * 1.1) * 0.55 + 0.035 * smoothstep(5.0, 2.0, vT)); vec3 c = mix(vC, vec3(1.0, 0.9, 0.8), 0.25); gl_FragColor = vec4(c * (f * f * 1.5 * exp(-vT * 6.0) + f * 0.10 * exp(-vT * 1.6) + smoke * 0.55), smoke * 0.12); }` }));
    this.group.add(put(glow, 'firework-smoke', -8), put(stars, 'fireworks', -7));
  }
  restart() { this.next = 0; this.born.fill(-1e3); }
  private tint(i: number, out: THREE.Vector3) { if (i > 2) return i === 3 ? out.set(1, 0.58, 0.22) : out.set(0.95, 0.92, 1); const c = this.team.value[i], m = Math.max(c.x, c.y, c.z, 0.05); return out.copy(c).divideScalar(m).addScalar(0.03); }
  update(t: number) {
    const c = this.cue; while (cueAt(this.next, c)[0] - RISE <= t) { const i = this.next++ % SHELLS; this.born[i] = c[0]; this.shell[i].set(c[1], c[2], c[3], 0); this.kind[i].set(c[4], c[5], this.next * 0.37, 0); this.tint(c[6], this.colA[i]); this.tint(c[6] === 3 ? 4 : c[6] === 4 ? 0 : 3, this.colB[i]); }
    this.flash.set(0, 0, 0); let sx = 0, sw = 1e-4; for (let i = 0; i < SHELLS; i++) { const q = (this.shell[i].w = t - this.born[i]); if (q < 0 || q > 3) continue; const k = Math.exp(-q * 3.2) * (this.kind[i].x / 11); this.flash.addScaledVector(this.colA[i], k); sx += this.shell[i].x * k; sw += k; } this.from.set(clamp01(0.5 + sx / sw / 44) * 2 - 1, 0, 0);
  }
}

// ───────────────────────── cold sparks on the plinth ─────────────────────────
export function sparks(feet: V3[], per: number, uOn: THREE.IUniform): THREE.Mesh {
  const rng = createRng(5), n = feet.length * per, g = QUAD(), a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const f = feet[i % feet.length]; a.set([...f, rng()], i * 4); b.set([rng(), rng(), rng(), rng()], i * 4); }
  g.setAttribute('aD', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  return put(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-sparks', uniforms: { uOn }, vertexShader: `#include <ag_common>
attribute vec4 aD; attribute vec4 aS; uniform vec2 uOn; varying vec3 vC; varying vec2 vQ; // seconds since they were lit, seconds they burn
${STREAK}
void main() { float life = 0.55 + 0.45 * aS.x, c = uOn.x / life + aD.w, n = floor(c), t = fract(c) * life, lit = uOn.x - t, thin; vQ = position.xy; vC = vec3(0.0); gl_Position = vec4(0.0, 0.0, 2.0, 1.0); if (lit < 0.0 || lit > uOn.y) return;
  float h = agHash11(n * 3.1 + aS.y * 77.0), k = agHash11(n * 5.7 + aS.z * 91.0), r = 0.62 * sqrt(h), f = k * 6.2832, pw = smoothstep(0.0, 0.35, lit) * smoothstep(uOn.y, uOn.y - 0.4, lit); vec3 v = vec3(cos(f) * r, (6.4 + 1.6 * aS.w) * mix(0.45, 1.0, pw), sin(f) * r); float t0 = max(0.0, t - 0.075);
  vec3 p = aD.xyz + v * t - vec3(0.0, 4.9 * t * t, 0.0), o = aD.xyz + v * t0 - vec3(0.0, 4.9 * t0 * t0, 0.0); float x = t / life; gl_Position = streak(p, o, 0.0060, 0.0006, thin); vC = mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.42, 0.14), smoothstep(0.3, 1.0, x)) * (1.0 - x) * 6.0 * thin * (0.5 + aS.w); }`,
    fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main() { gl_FragColor = vec4(vC * exp(-vQ.y * vQ.y * 3.0) * (1.0 - vQ.x * 0.8), 0.0); }' })), 'sparks', 8);
}

// ───────────────────────── ribbons of light ─────────────────────────
/** One path per car on the podium: the champion's light comes in through the ring. The other two sweep round it from both sides. */
const PATHS: V3[][] = [
  [[34, -12, -190], [10, -2, -90], [2, 3.0, -34], [0.3, 3.9, -14], [-0.4, 4.0, -8], [-1.7, 4.3, -4.6], [-4.4, 4.5, -2.6], [-7.2, 4.9, -4.0], [-8.2, 6.0, -8.4], [-4.8, 7.6, -11.6], [1.6, 8.3, -12.2], [8.6, 8.2, -13.5], [18, 9.5, -22], [40, 16, -60], [90, 34, -150]],
  [[-120, -20, -160], [-46, 0, -70], [-20, 5.5, -24], [-9.0, 8.8, -12.5], [0, 9.9, -11.2], [8.4, 8.2, -11.4], [11.6, 5.2, -13], [7.6, 2.8, -16.5], [0, 2.4, -19], [-14, 4.6, -30], [-50, 10, -90]],
  [[120, -14, -170], [44, 2, -70], [19, 6.4, -22], [9.0, 9.4, -13.2], [0, 10.6, -12.6], [-8.2, 8.9, -12.6], [-12.0, 5.4, -14], [-9.0, 3.4, -18], [2, 3.0, -23], [16, 5.0, -34], [60, 12, -100]],
];
/** Lines of one ribbon: distance from the middle, half width, strength. The two strong ones are the tail lamps. */
const LINES: V3[] = [[-0.42, 0.030, 1], [0.42, 0.030, 1], [-0.31, 0.008, 0.34], [-0.17, 0.006, 0.24], [0.02, 0.006, 0.20], [0.20, 0.006, 0.26], [0.33, 0.008, 0.30]];
export function ribbons(seg: number, u: { uTeam: THREE.IUniform; uHead: THREE.IUniform; uGain: THREE.IUniform }): THREE.Mesh {
  const P: number[] = [], T: number[] = [], S: number[] = [], A: number[] = [], B: number[] = [], I: number[] = [], p = new THREE.Vector3(), q = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), acc = new THREE.Vector3(), r = new THREE.Vector3();
  PATHS.forEach((pts, k) => {
    const c = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v)), false, 'centripetal'); c.arcLengthDivisions = 600; const fr: { p: THREE.Vector3; t: THREE.Vector3; s: THREE.Vector3; u: number }[] = [];
    // more points where it turns: the part near the stage gets most of them
    for (let i = 0; i <= seg; i++) { const x = i / seg, w = x, e = 0.004; c.getPoint(w, p); c.getPoint(Math.min(1, w + e), q); c.getPoint(Math.max(0, w - e), r); const t = q.clone().sub(r).normalize(); acc.copy(q).add(r).addScaledVector(p, -2); acc.addScaledVector(t, -acc.dot(t)); const bank = Math.min(0.9, (acc.length() / Math.max(0.01, q.distanceToSquared(r) / 4)) * 5); /* leans into the bend, level where it runs straight */ side.crossVectors(t, up.clone().addScaledVector(acc.normalize(), bank).normalize()).normalize(); fr.push({ p: p.clone(), t, s: side.clone(), u: w }); }
    for (let pass = 0; pass < 60; pass++) for (let i = 1; i < fr.length - 1; i++) fr[i].s.add(fr[i - 1].s).add(fr[i + 1].s).normalize();
    [...LINES.map((l) => [...l, 0]), [0, 0.42, 0.05, 1]].forEach(([off, w, s, veil]) => { const b = P.length / 3; fr.forEach((f, i) => { for (const v of [-1, 1]) { P.push(f.p.x, f.p.y, f.p.z); T.push(f.t.x, f.t.y, f.t.z); S.push(f.s.x, f.s.y, f.s.z); A.push(off, w, s, veil); B.push(f.u, v, k); } if (i) { const a = b + i * 2; I.push(a - 2, a - 1, a, a, a - 1, a + 1); } }); });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(S, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(I);
  return put(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-ribbons', uniforms: { ...u }, vertexShader: `#include <ag_common>
attribute vec3 aT; attribute vec3 aN; attribute vec4 aA; attribute vec3 aB; uniform vec3 uTeam[3]; varying vec3 vC; varying vec4 vK; varying vec2 vS;
void main() { float t = agTime.x; vec3 p = position; float br = sin(aB.x * 17.0 - t * 0.7 + aB.z * 2.0) * smoothstep(120.0, 30.0, distance(cameraPosition, p)); p += aN * 0.07 * br; vec3 V = normalize(cameraPosition - p); float z = distance(cameraPosition, p), w = aA.y, thin = 1.0; p += aN * aA.x;
  if (aA.w > 0.5) p += aN * aB.y * w; else { float m = max(w * 2.4, z * 0.0011); thin = min(1.0, w * 2.4 / m); vec3 s = cross(aT, V); p += s / max(length(s), 0.15) * aB.y * m; }
  vec3 c = uTeam[int(aB.z + 0.5)]; c = c / max(max(c.r, max(c.g, c.b)), 0.05) + 0.02; vC = c * thin; vK = vec4(aB.x, aB.y, aA.z, aA.w); vS = vec2(aB.z, abs(dot(aN, V))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `#include <ag_common>
varying vec3 vC; varying vec4 vK; varying vec2 vS; uniform vec3 uHead; uniform float uGain;
void main() { int i = int(vS.x + 0.5); float h = i == 0 ? uHead.x : i == 1 ? uHead.y : uHead.z, d = h - vK.x; if (d < 0.0) discard; float hot = exp(-d * 26.0), run = fract(vK.x * 2.2 - agTime.x * 0.16 + vS.x * 0.37), wave = 0.45 + 0.9 * exp(-(1.0 - run) * 5.0) * smoothstep(0.0, 0.04, run * (1.0 - run)), ends = smoothstep(0.02, 0.14, vK.x) * smoothstep(1.0, 0.80, vK.x);
  float k; if (vK.w > 0.5) { float s = agNoise(vec2(vK.y * 9.0, vK.x * 26.0 - agTime.x * 0.8)); k = vK.z * (0.35 + 1.3 * s) * (1.0 - vK.y * vK.y * 0.6) / max(vS.y, 0.35); } else { float y = vK.y * vK.y; k = vK.z * (exp(-y * 14.0) * 3.0 + exp(-y * 3.0) * 0.22 * (1.0 - y)); }
  vec3 c = mix(vC, vec3(1.0, 0.95, 0.9) * max(vC.r, max(vC.g, vC.b)), clamp(hot * 0.8 + (vK.w > 0.5 ? 0.0 : exp(-vK.y * vK.y * 40.0) * 0.35), 0.0, 1.0)); gl_FragColor = vec4(c * k * (wave + hot * 3.0) * ends * uGain, 0.0); }` })), 'ribbons', 6);
}

// ───────────────────────── floods ─────────────────────────
/** Beams from the lamp heads. `uAim`: the point they share; `uFan`: 1 = spread out over the stands, 0 = all on that point. */
export function floods(feet: V3[], shared: Record<string, THREE.IUniform>, u: { uAim: THREE.IUniform; uFan: THREE.IUniform; uK: THREE.IUniform }): THREE.Mesh {
  const n = feet.length, src = new THREE.CylinderGeometry(1, 1, 1, 24, 5, true).translate(0, 0.5, 0), g = new THREE.InstancedBufferGeometry(); g.index = src.index; g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); const a = new Float32Array(n * 4); feet.forEach((f, i) => a.set([...f, i], i * 4)); g.setAttribute('aF', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  return put(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-floods', side: THREE.BackSide, uniforms: { ...u, agSceneDepth: shared.agSceneDepth, agProjZ: shared.agProjZ }, vertexShader: `#include <ag_common>
attribute vec4 aF; uniform vec3 uAim; uniform float uFan; varying vec3 vN; varying vec3 vP; varying vec3 vD; varying float vY;
void main() { float t = agTime.x * 0.5 + aF.w * 2.1; vec3 e = vec3(aF.x * -0.35 + 5.0 * sin(t), 0.0, 3.0 + 4.0 * cos(t * 0.83)); vec3 to = mix(uAim, e, uFan), d = to - aF.xyz; float L = length(d) + 1.5; d = normalize(d); vec3 x = normalize(cross(d, vec3(0.0, 0.0, 1.0))), z = cross(x, d); float r = mix(0.16, 1.15, position.y); vY = position.y; vN = x * normal.x + z * normal.z; vD = d; vP = aF.xyz + d * position.y * L + (x * position.x + z * position.z) * r; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `#include <ag_common>
#include <ag_soft>
varying vec3 vN; varying vec3 vP; varying vec3 vD; varying float vY; uniform vec3 uK;
void main() { vec3 V = normalize(cameraPosition - vP), S = normalize(V - vD * dot(V, vD)); float f = pow(abs(dot(normalize(vN), S)), 3.0), n = 1.1 + 1.8 * agNoise(vP * 0.8 + vec3(agTime.x * 0.14, -agTime.x * 0.22, 0.0)); float k = f * n * (0.25 + exp(-vY * 3.0)) * smoothstep(1.0, 0.72, vY) * smoothstep(0.0, 0.03, vY) * agSoft(0.8); gl_FragColor = vec4(uK * k, 0.0); }` })), 'floods', 7);
}

// ───────────────────────── big screens ─────────────────────────
/** Two pages (upper and lower half of the picture) that change behind bars in the colours of the winner. Every dot is a lamp. */
export const SCREEN_FRAG = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tMap; uniform vec4 uK; uniform vec3 uBase; uniform vec3 uAcc; uniform vec3 uGlow; uniform float uT; // gain, dots across, dots down, seconds of delay
vec3 page(vec2 uv, float k, float lod) { float z = 1.0 - 0.035 * k; vec2 q = (uv - 0.5) * z + 0.5; return vec3(0.0) + textureLod(tMap, vec2(q.x, q.y * 0.5 + (mod(floor(uT / 5.0), 2.0) < 0.5 ? 0.5 : 0.0)), lod).rgb; }
vec3 picture(vec2 uv, float lod) {
  if (uT < 0.0) { float q = abs(uv.x - 0.5) * 2.0 + abs(uv.y - 0.5) * 0.45, b = fract(q * 2.5 + uT * 1.3); return vec3(1.0, 0.46, 0.18) * (0.05 + 0.75 * smoothstep(0.0, 0.08, b) * exp(-b * 4.0)) * (0.35 + 0.65 * q); } // arrows run to the ring until the winner is down
  float t = mod(uT, 5.0), sl = uv.x + (uv.y - 0.5) * 0.30; vec3 back = uGlow * (0.045 + 0.075 * smoothstep(0.42, 0.58, fract(sl * 3.0 - uT * 0.11)) * smoothstep(1.0, 0.0, uv.y)); vec4 c = vec4(page(uv, t / 5.0, lod), 1.0); vec3 o = back + c.rgb;
  // bars run across at the start and at the end of each page
  for (int i = 0; i < 4; i++) { float f = float(i), a = -0.35 + (t - 0.05 * f) * 3.0 - 0.13 * f, b = a - 0.20 + 0.03 * f, a2 = -0.35 + (t - 4.5 - 0.05 * f) * 3.4, m = step(b, sl) * step(sl, a) + (i == 0 ? step(sl, a2) : step(a2 - 0.17 * f, sl) * step(sl, a2 - 0.17 * f + 0.11)); vec3 k = i == 0 ? uBase : i == 1 ? uGlow : i == 2 ? uAcc : uGlow * 0.6; o = mix(o, k * 0.95 + 0.02, clamp(m, 0.0, 1.0)); if (i == 0 && t < 1.0) o = mix(o, uBase * 0.95 + 0.02, step(a, sl)); }
  return o;
}
void main() { vec2 g = vUv * uK.yz, f = fract(g) - 0.5; float fw = max(fwidth(g.x), fwidth(g.y)), far = smoothstep(0.25, 0.75, fw); vec2 q = (floor(g) + 0.5) / uK.yz; vec3 c = picture(mix(q, vUv, far), log2(max(fw * 1024.0 / uK.y, 1.0))); float d = mix(smoothstep(0.52, 0.28, length(f)) * 1.5, 1.0, far); gl_FragColor = vec4(c * d * uK.x + 0.002, 0.0); }`;
