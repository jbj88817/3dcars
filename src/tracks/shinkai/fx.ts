/** Soft layers: steam, light shafts, lamp flares and the lights of the flying traffic. All instanced, all animated in the vertex shader. */
import * as THREE from 'three';
import { PREMULT } from '../../render';
import { VOLUME_GLSL } from './light';

const Q = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };
const done = (g: THREE.InstancedBufferGeometry, m: THREE.Material, n: number, order: number, name: string) => { g.instanceCount = n; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.layers.set(1); o.renderOrder = order; o.name = name; return o; };
const attr = (g: THREE.InstancedBufferGeometry, name: string, a: number[], n: number) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(a), n));

/** x y z size rise r g b per source */
export function steam(src: number[], per: number, u: Record<string, THREE.IUniform>): THREE.Mesh {
  const a: number[] = [], b: number[] = []; for (let i = 0; i < src.length; i += 8) for (let k = 0; k < per; k++) { a.push(src[i], src[i + 1], src[i + 2], src[i + 3]); b.push(k / per + ((i * 0.137) % 1), src[i + 4], (i * 7.3 + k * 3.1) % 97, 0); }
  const g = Q(); attr(g, 'aA', a, 4); attr(g, 'aB', b, 4);
  const m = new THREE.ShaderMaterial({ name: 'shinkaiSteam', ...PREMULT, uniforms: u,
    vertexShader: /* glsl */`
#include <ag_common>
${VOLUME_GLSL}
attribute vec4 aA, aB; varying vec2 vUv; varying vec4 vS; varying vec3 vP, vL;
void main() {
  float t = fract(aB.x + agTime.x * 0.11 * (0.8 + 0.4 * fract(aB.z * 0.37))), sz = aA.w * (0.35 + 0.95 * t); vec3 c = aA.xyz + vec3(sin(aB.z) * aA.w * 0.25 + t * t * 2.2, t * aA.w * 1.15 * aB.y, cos(aB.z * 1.7) * aA.w * 0.25 + t * 1.1);
  float d = distance(c, cameraPosition); vS = vec4(t, aB.z, sin(3.1416 * t) * smoothstep(3.0, 11.0, d) * smoothstep(210.0, 120.0, d), sz); float a = aB.z + t * 1.2, cs = cos(a), sn = sin(a);
  vL = cityLight(c + vec3(0.0, 1.0, 0.0)) * 0.30 + agAmbient(vec3(0.0, 1.0, 0.0)) * 0.5; vUv = position.xy; vec2 p = mat2(cs, sn, -sn, cs) * position.xy * sz; vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vP = c + X * p.x + Y * p.y; gl_Position = vS.z < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`,
    fragmentShader: /* glsl */`
#include <ag_common>
#include <ag_soft>
uniform sampler2D agNoiseTex; varying vec2 vUv; varying vec4 vS; varying vec3 vP, vL;
void main() {
  float r = length(vUv); if (r > 1.0) discard; vec4 n = texture2D(agNoiseTex, vUv * 0.16 + vec2(vS.y * 0.173, -vS.x * 0.25)); float a = smoothstep(1.0, 0.15, r) * smoothstep(0.30, 0.72, n.g * 0.7 + n.r * 0.3 + (1.0 - r) * 0.12);
  a *= vS.z * 0.42 * agSoft(1.6 + vS.w * 0.4); vec4 f = agFog(vP); vec3 c = vL * (0.7 + 0.6 * n.r) + agFxDiffuse(vP, vec3(0.0, 1.0, 0.0), 1.0) * 0.2; gl_FragColor = vec4((c * f.a + f.rgb) * a, a * 0.85);
}` });
  return done(g, m, a.length / 4, 6, 'steam');
}

/** Cones of lit rain below lamps: x y z length radius r g b */
export function shafts(src: number[], u: Record<string, THREE.IUniform>): THREE.Mesh {
  const a: number[] = [], b: number[] = []; for (let i = 0; i < src.length; i += 8) { a.push(src[i], src[i + 1], src[i + 2], src[i + 3]); b.push(src[i + 5], src[i + 6], src[i + 7], src[i + 4]); }
  const g = Q(); attr(g, 'aA', a, 4); attr(g, 'aB', b, 4);
  const m = new THREE.ShaderMaterial({ name: 'shinkaiShafts', ...PREMULT, uniforms: u,
    vertexShader: /* glsl */`
#include <ag_common>
attribute vec4 aA, aB; varying vec2 vUv; varying vec4 vC; varying vec3 vP;
void main() {
  float v = position.y * 0.5 + 0.5; vec3 c = aA.xyz, to = cameraPosition - c; to.y = 0.0; float d = length(to); vec3 X = normalize(vec3(to.z, 0.0, -to.x) + 1e-4); vUv = vec2(position.x, v);
  vP = c - vec3(0.0, aA.w * v, 0.0) + X * position.x * mix(0.22, aB.w, v); vC = vec4(aB.rgb, smoothstep(5.0, 16.0, d) * smoothstep(230.0, 120.0, d)); gl_Position = vC.a <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`,
    fragmentShader: /* glsl */`
#include <ag_common>
#include <ag_soft>
uniform sampler2D agNoiseTex; varying vec2 vUv; varying vec4 vC; varying vec3 vP;
void main() {
  float x = 1.0 - vUv.x * vUv.x, e = x * x * (1.0 - vUv.y) * (1.0 - 0.5 * vUv.y); vec4 n = texture2D(agNoiseTex, vec2(vP.x + vP.z, vP.y * 0.12 + agTime.x * 1.9) * vec2(0.8, 0.3)); float a = e * vC.a * (0.55 + 0.75 * smoothstep(0.45, 0.75, n.b)) * agSoft(2.5) * agFog(vP).a;
  gl_FragColor = vec4(vC.rgb * a * 0.34, a * 0.03);
}` });
  return done(g, m, a.length / 4, 7, 'shafts');
}

/** Halos of lamps in the rain: x y z size r g b */
export function glows(src: number[], u: Record<string, THREE.IUniform>): THREE.Mesh {
  const a: number[] = [], b: number[] = []; for (let i = 0; i < src.length; i += 7) { a.push(src[i], src[i + 1], src[i + 2], src[i + 3]); b.push(src[i + 4], src[i + 5], src[i + 6]); }
  const g = Q(); attr(g, 'aA', a, 4); attr(g, 'aB', b, 3);
  const m = new THREE.ShaderMaterial({ name: 'shinkaiGlows', ...PREMULT, uniforms: u,
    vertexShader: /* glsl */`
#include <ag_common>
attribute vec4 aA; attribute vec3 aB; varying vec2 vUv; varying vec4 vC;
void main() { vec3 c = aA.xyz; float d = distance(c, cameraPosition), s = aA.w * (1.0 + d * 0.012); vUv = position.xy; vC = vec4(aB, smoothstep(3.0, 14.0, d) * agFog(c).a * smoothstep(420.0, 260.0, d)); vec4 q = viewMatrix * vec4(c, 1.0); q.xy += position.xy * s; q.z += 0.6; gl_Position = vC.a <= 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * q; }`,
    fragmentShader: /* glsl */`
#include <ag_common>
#include <ag_soft>
varying vec2 vUv; varying vec4 vC;
void main() { float r = length(vUv); if (r > 1.0) discard; float a = (exp(-r * 5.0) - 0.0067) * 0.85 + 0.5 * exp(-r * 22.0); a *= vC.a * agSoft(1.2); gl_FragColor = vec4(vC.rgb * a, 0.0); }` });
  return done(g, m, a.length / 4, 8, 'glows');
}

/** Far traffic as points of light. Lanes: start xyz, dir xyz, length, speed, count, spread */
export function trafficLights(lanes: { x: number; y: number; z: number; dx: number; dy: number; dz: number; len: number; speed: number; n: number; spread: number }[]): THREE.Mesh {
  const a: number[] = [], b: number[] = [], c: number[] = []; let k = 1; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  for (const l of lanes) for (let i = 0; i < l.n; i++) { a.push(l.x + (r() - 0.5) * l.spread, l.y + (r() - 0.5) * l.spread * 0.35, l.z + (r() - 0.5) * l.spread, l.len); b.push(l.dx, l.dy, l.dz, l.speed * (0.8 + 0.4 * r())); c.push(r(), r()); }
  const g = Q(); attr(g, 'aA', a, 4); attr(g, 'aB', b, 4); attr(g, 'aC', c, 2);
  const m = new THREE.ShaderMaterial({ name: 'shinkaiTraffic', ...PREMULT, uniforms: {},
    vertexShader: /* glsl */`
#include <ag_common>
attribute vec4 aA, aB; attribute vec2 aC; varying vec2 vUv; varying vec4 vC;
void main() {
  float t = fract(aC.x + agTime.x * aB.w / aA.w); vec3 c = aA.xyz + aB.xyz * t * aA.w; vec3 to = cameraPosition - c; float d = length(to), face = dot(to / d, aB.xyz); vec4 q = viewMatrix * vec4(c, 1.0); vec3 vd = mat3(viewMatrix) * aB.xyz;
  float s = max(0.55, d * 0.0014); q.xyz += vd * position.x * (s + 1.6) * (1.0 - abs(face)) ; q.xy += position.xy * s; vUv = position.xy; vec3 col = face > 0.0 ? mix(vec3(1.0, 0.86, 0.62), vec3(0.7, 0.85, 1.0), step(0.6, aC.y)) * 2.6 : vec3(1.0, 0.12, 0.05) * 1.7;
  vC = vec4(col * (0.35 + 0.65 * abs(face)), agFog(c).a * smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.97, t) * smoothstep(20.0, 60.0, d)); gl_Position = projectionMatrix * q;
}`,
    fragmentShader: 'varying vec2 vUv; varying vec4 vC; void main() { float r = length(vUv); float a = smoothstep(1.0, 0.0, r); a *= a; gl_FragColor = vec4(vC.rgb * a * vC.a, a * vC.a * 0.4); }' });
  return done(g, m, a.length / 4, 4, 'traffic');
}
