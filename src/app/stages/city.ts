/** The night outside: an ember afterglow on the horizon, layers of cloud lit from below, a field of towers and slow air traffic. Shared by the garage and the podium. */
import * as THREE from 'three';
import { createRng } from '../../core/math';
import { PREMULT } from './common';

/** Sky dome for engine.setSky. `uGlow.xyz` points at the afterglow, w is its strength. */
export function nightSky(glow: THREE.Vector4, stars = 1): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, name: 'stage-sky', uniforms: { uGlow: { value: glow }, uStars: { value: stars } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
#include <ag_common>
varying vec3 v; uniform vec4 uGlow; uniform float uStars;
void main() {
  vec3 d = normalize(v); float h = d.y, up = max(h, 0.0), ug = up / (1.0 + uGlow.y); /* uGlow.y stretches the afterglow upwards */ float az = dot(normalize(d.xz + 1e-5), normalize(uGlow.xz)) * 0.5 + 0.5;
  vec3 c = mix(vec3(0.016, 0.060, 0.098), vec3(0.0035, 0.0055, 0.013), smoothstep(0.0, 0.55, up));
  float lobe = pow(az, 5.0) * uGlow.w;
  vec3 ember = vec3(1.0, 0.56, 0.22) * exp(-ug * 85.0) * 1.15 + vec3(0.95, 0.22, 0.06) * exp(-ug * 40.0) * 0.46 + vec3(0.30, 0.10, 0.16) * exp(-ug * 15.0) * 0.14;
  c += ember * lobe;
  vec2 q = d.xz / (up + 0.09); float n = agFbm(q * vec2(0.55, 0.55) + vec2(agTime.x * 0.004, 3.0)), n2 = agFbm(q * 1.9 + 11.0);
  float cl = smoothstep(0.46, 0.80, n * 0.72 + n2 * 0.28) * smoothstep(0.0, 0.05, up) * smoothstep(0.75, 0.15, up);
  vec3 lit = vec3(0.030, 0.040, 0.060) + vec3(0.95, 0.25, 0.09) * lobe * exp(-ug * 16.0) * 0.42 * (0.4 + 0.9 * n2);
  c = mix(c, lit, cl * 0.85);
  vec3 g = d * 210.0, id = floor(g); float s = agHash31(id); if (s > 0.9965) { float r = length(fract(g) - 0.5); c += vec3(0.8, 0.88, 1.0) * uStars * smoothstep(0.28, 0.0, r) * (0.25 + 0.75 * agHash31(id + 7.0)) * smoothstep(0.08, 0.35, h) * (1.0 - cl) * 0.9; }
  if (h < 0.0) c = mix(c, vec3(0.012, 0.016, 0.026) + ember * lobe * 0.12, smoothstep(0.0, -0.10, h));
  gl_FragColor = vec4(c, 0.0);
}` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), m); mesh.frustumCulled = false; return mesh;
}

export interface CityOptions { seed: number; /** Height of the eye above the streets. */ altitude: number; count: number; rMin: number; rMax: number; /** Half angle of the sector around -z that is built, radians. */ sector: number; /** Tallest tower relative to the eye, near and far. */ rise: [number, number]; cloud?: number }

/** Towers as one mesh: setbacks, tapered crowns, masts. */
export function cityMesh(o: CityOptions, glow: THREE.Vector4): THREE.Mesh {
  const rng = createRng(o.seed), P: number[] = [], N: number[] = [], A: number[] = [], B: number[] = [], I: number[] = [];
  const box = (x: number, z: number, w: number, d: number, y0: number, y1: number, tw: number, yaw: number, seed: number, kind: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), base = P.length / 3; const q = (lx: number, y: number, lz: number, nx: number, ny: number, nz: number, u: number) => { P.push(x + lx * c + lz * s, y, z - lx * s + lz * c); N.push(nx * c + nz * s, ny, -nx * s + nz * c); A.push(seed, kind, u, y1 - y); };
    const f = [[1, 0, 0, d], [-1, 0, 0, d], [0, 0, 1, w], [0, 0, -1, w]] as const;
    for (const [nx, , nz, len] of f) for (const y of [y0, y1]) for (const e of [-1, 1]) { const k = y === y1 ? tw : 1, lx = nx ? (nx * w) / 2 * k : (e * w) / 2 * k * (nz > 0 ? 1 : -1), lz = nz ? (nz * d) / 2 * k : (e * d) / 2 * k * (nx > 0 ? -1 : 1); q(lx, y, lz, nx, 0, nz, (e * len) / 2 * k); }
    for (let k = 0; k < 4; k++) { const b = base + k * 4; I.push(b, b + 1, b + 3, b, b + 3, b + 2); }
    const t = P.length / 3; for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q((ex * w) / 2 * tw, y1, (ez * d) / 2 * tw, 0, 1, 0, 0); I.push(t, t + 2, t + 1, t, t + 3, t + 2);
  };
  void B;
  for (let i = 0; i < o.count; i++) {
    const k = Math.pow((i + 0.5) / o.count, 0.72), r = o.rMin + (o.rMax - o.rMin) * k, a = (rng() * 2 - 1) * o.sector, x = Math.sin(a) * r, z = -Math.cos(a) * r;
    const hero = rng() < 0.16, top = -o.altitude + (o.altitude + o.rise[0] + (o.rise[1] - o.rise[0]) * k) * (hero ? 0.86 + 0.24 * rng() : 0.22 + 0.56 * Math.pow(rng(), 1.1)), w = (hero ? 26 : 22 + 26 * rng()) * (1 + k * 0.7), d = w * (0.7 + 0.6 * rng()), yaw = rng() * 1.57, seed = rng(), y0 = -o.altitude - 30, H = top - y0;
    const kind = hero ? 1 + Math.floor(rng() * 3) : 0;
    if (hero && rng() < 0.7) { let y = y0, ww = 1; const n = 3; for (let j = 0; j < n; j++) { const y1 = y0 + H * [0.62, 0.86, 1][j]; box(x, z, w * ww, d * ww, y, y1, 0.97, yaw, seed + j * 0.01, kind); y = y1; ww *= 0.74; } box(x, z, 1.6, 1.6, top, top + 14 + 40 * rng(), 0.3, yaw, seed, 5); }
    else if (hero) { box(x, z, w, d, y0, top, 0.42 + 0.3 * rng(), yaw, seed, kind); box(x, z, 1.4, 1.4, top, top + 10 + 24 * rng(), 0.3, yaw, seed, 5); }
    else { box(x, z, w, d, y0, top, 1, yaw, seed, 0); if (rng() < 0.6) box(x, z, w * 0.6, d * 0.5, top, top + 4 + 9 * rng(), 1, yaw, seed, 4); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.ShaderMaterial({
    name: 'stage-city', uniforms: { uGlow: { value: glow }, uFar: { value: o.rMax }, uCloud: { value: o.cloud ?? -1e4 } },
    vertexShader: 'attribute vec4 aT; varying vec4 vT; varying vec3 vP; varying vec3 vN; void main(){ vT = aT; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
#include <ag_common>
varying vec4 vT; varying vec3 vP; varying vec3 vN; uniform vec4 uGlow; uniform float uFar; uniform float uCloud;
void main() {
  vec3 N = normalize(vN), rd = vP - cameraPosition; float L = length(rd); rd /= L; float seed = vT.x; int kind = int(vT.y + 0.5);
  float side = 1.0 - step(0.5, N.y); vec3 toG = normalize(vec3(uGlow.x, 0.15, uGlow.z));
  vec3 c = vec3(0.0045, 0.0060, 0.0095) * (0.6 + 0.8 * agHash11(seed * 91.0)) + vec3(0.30, 0.085, 0.03) * uGlow.w * pow(max(dot(N, toG), 0.0), 1.5) * 0.16;
  // glancing facades catch the horizon
  float fr = pow(1.0 - abs(dot(N, rd)), 4.0); c += vec3(0.55, 0.17, 0.06) * uGlow.w * fr * 0.22 * side;
  if (side > 0.5 && kind != 5) {
    float fl = mix(3.4, 4.4, agHash11(seed * 17.0)), bay = mix(2.2, 5.2, agHash11(seed * 31.0)); vec2 q = vec2(vT.z / bay, vP.y / fl), id = floor(q), f = fract(q), w = fwidth(q);
    float face = floor(atan(N.x, N.z) * 2.0 + 5.0); float lit = mix(0.10, 0.46, agHash11(seed * 53.0)); float block = agNoise(id * vec2(0.13, 0.09) + seed * 40.0 + face);
    float h = agHash21(id + face * 57.0 + floor(seed * 999.0)); float on = step(1.0 - lit * smoothstep(0.25, 0.75, block) * 1.7, h);
    vec2 e = smoothstep(vec2(0.10, 0.22), vec2(0.10, 0.22) + w, f) * smoothstep(vec2(0.10, 0.16), vec2(0.10, 0.16) + w, 1.0 - f); float cell = e.x * e.y;
    float fade = smoothstep(0.35, 1.1, max(w.x, w.y)); float m = mix(on * cell, lit * smoothstep(0.25, 0.75, block) * 0.55, fade);
    vec3 warm = mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.80, 0.55), agHash21(id + 3.0)), cool = vec3(0.55, 0.80, 1.0); vec3 tint = mix(warm, cool, step(0.78, agHash11(seed * 71.0 + floor(id.y / 9.0))));
    c += tint * m * (0.20 + 0.95 * pow(agHash21(id * 1.7 + 9.0), 3.0));
    if (kind == 1) { float s = agLine(abs(vT.z) - 1.2, 0.35, fwidth(vT.z)); c += vec3(1.0, 0.50, 0.18) * s * 0.9; }
    if (kind == 2) { float y = vT.w; c += vec3(0.75, 0.90, 1.0) * agLine(mod(y, 26.0) - 2.0, 0.5, fwidth(y)) * smoothstep(110.0, 20.0, y) * 1.1; }
    if (kind == 3) c += vec3(1.0, 0.66, 0.36) * (agLine(vT.w - 2.0, 0.7, fwidth(vT.w)) * 1.2 + agLine(vT.w - 9.0, 0.35, fwidth(vT.w)) * 0.7);
    if (kind == 0) c += vec3(0.9, 0.85, 0.75) * agLine(vT.w - 1.0, 0.30, fwidth(vT.w)) * step(0.72, agHash11(seed * 7.0)) * 0.5;
  }
  if (kind == 5) c = vec3(0.01) + vec3(1.0, 0.06, 0.03) * smoothstep(3.0, 0.0, vT.w) * 5.0 * step(0.6, seed) * smoothstep(0.55, 1.0, sin(agTime.x * 1.9 + seed * 40.0) * 0.5 + 0.5);
  // city haze: glows towards the sunset, fills the streets
  float az = pow(dot(normalize(rd.xz), normalize(uGlow.xz)) * 0.5 + 0.5, 5.0) * uGlow.w; float haze = 1.0 - exp(-L / uFar * 1.35); haze = max(haze, smoothstep(40.0, -260.0, vP.y - cameraPosition.y) * 0.55 * smoothstep(0.0, uFar * 0.4, L));
  vec3 hc = vec3(0.012, 0.034, 0.055) + vec3(0.85, 0.27, 0.075) * az * (0.62 * exp(-max(rd.y, 0.0) * 46.0 / (1.0 + uGlow.y)));
  c = mix(c, hc, clamp(haze, 0.0, 0.94));
  c = mix(c, hc * 1.25, smoothstep(uCloud + 26.0, uCloud - 14.0, vP.y));
  gl_FragColor = vec4(c, 0.0);
}` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'stage-city'; return mesh;
}

/** Aircars: strings of small lamps on a few lanes between the towers. */
export function traffic(count: number, lanes: { from: [number, number, number]; to: [number, number, number]; speed: number }[], seed = 5): THREE.Mesh {
  const rng = createRng(seed), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(count * 4), b = new Float32Array(count * 4), c = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { const l = lanes[i % lanes.length], j = () => (rng() - 0.5) * 7; a.set([l.from[0] + j(), l.from[1] + j() * 0.5, l.from[2] + j(), rng()], i * 4); b.set([l.to[0] + j(), l.to[1] + j() * 0.5, l.to[2] + j(), l.speed * (0.85 + 0.3 * rng())], i * 4); const red = i % lanes.length % 2; c.set(red ? [1, 0.12, 0.05, 0.8] : [1, 0.86, 0.66, 1], i * 4); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = count;
  const m = new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-traffic',
    vertexShader: /* glsl */`
#include <ag_common>
attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; varying vec2 vQ; varying vec4 vC;
void main() { vec3 d = aB.xyz - aA.xyz; float L = length(d), t = fract(aA.w + agTime.x * aB.w / L); vec3 p = aA.xyz + d * t; vec4 v = viewMatrix * vec4(p, 1.0); float px = -v.z * 0.0011; v.xy += position.xy * max(px * 2.2, 0.7); vQ = position.xy; vC = aC; vC.a *= smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.94, t); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying vec2 vQ; varying vec4 vC; void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; float k = (exp(-r * 14.0) + 0.10 * exp(-r * 3.5) * (1.0 - r)) * vC.a; gl_FragColor = vec4(vC.rgb * k * 2.6, k * 0.2); }' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'stage-traffic'; mesh.layers.set(1); return mesh;
}

/** Top of the cloud layer far below: billows lit by the horizon, patches glow where the city is bright underneath. */
export function cloudSea(glow: THREE.Vector4, y: number, far = 7000): THREE.Mesh {
  const g = new THREE.CircleGeometry(far, 96).rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'stage-clouds', uniforms: { uGlow: { value: glow }, uFar: { value: far } },
    vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
#include <ag_common>
varying vec3 vP; uniform vec4 uGlow; uniform float uFar;
float field(vec2 q) { float a = agFbm(q), b = agFbm(q * 3.1 + a * 1.4 + 5.0); return a * 0.68 + b * 0.32; }
void main() {
  vec3 rd = vP - cameraPosition; float L = length(rd); rd /= L; vec2 q = vP.xz * 0.0085 + vec2(agTime.x * 0.004, 0.0); vec2 toG = normalize(uGlow.xz);
  float h = field(q), e = 0.16 + L * 0.00012, h2 = field(q + toG * e); float slope = (h - h2) / e; float near = smoothstep(2600.0, 300.0, L);
  float az = pow(dot(normalize(rd.xz), toG) * 0.5 + 0.5, 5.0) * uGlow.w; vec3 c = mix(vec3(0.006, 0.013, 0.024), vec3(0.030, 0.052, 0.080), smoothstep(0.34, 0.72, h));
  c += vec3(0.95, 0.30, 0.10) * az * clamp(0.10 - slope * 0.55, 0.0, 0.6) * near * smoothstep(0.35, 0.6, h);
  float city = smoothstep(0.52, 0.80, agNoise(vP.xz * 0.0042 + 9.0)) * smoothstep(0.62, 0.36, h); c += vec3(1.0, 0.52, 0.22) * city * 0.16;
  vec3 hc = vec3(0.012, 0.034, 0.055) + vec3(0.85, 0.27, 0.075) * az * 0.55; c = mix(c, hc, 1.0 - exp(-L / uFar * 4.2)); gl_FragColor = vec4(c, 0.0);
}` })); m.position.y = y; m.name = 'stage-clouds'; m.renderOrder = 8; return m;
}
