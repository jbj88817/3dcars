/**
 * Shading for the baked sets (public/assets/stages/*.glb, built by tools/blender/stages).
 * Each vertex carries the light it gets from four lamp groups, so lamps dim, sweep and change colour live while the bounce light stays right.
 * Glossy parts look into the live cubemap, re-projected onto the walls of the room so highlights sit where the lamps are.
 */
import * as THREE from 'three';
import type { RenderEngine } from '../../core/types';

export const EMI = 12;
export interface SetUniforms {
  [k: string]: THREE.IUniform;
  /** Colour times intensity of the four baked light groups. */
  uLight: { value: THREE.Vector3[] };
  /** Emission per channel, linear colour times intensity. */
  uEmi: { value: THREE.Vector3[] };
  /** Travelling light on the long blades: x position 0..1, y width, z base level, w extra level at the crest. */
  uSweep: { value: THREE.Vector4 };
  uBoxMin: { value: THREE.Vector3 }; uBoxMax: { value: THREE.Vector3 }; uProbe: { value: THREE.Vector3 };
  /** Emission multiplier while the reflection cubemap renders: lamps are far brighter than a display can show. */
  uCube: { value: number };
}
export function setUniforms(engine: RenderEngine, box: [THREE.Vector3, THREE.Vector3]): SetUniforms {
  const v = (n: number) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) });
  return { uLight: v(4), uEmi: v(EMI), uSweep: { value: new THREE.Vector4(0, 0.1, 1, 0) }, uBoxMin: { value: box[0] }, uBoxMax: { value: box[1] }, uProbe: { value: new THREE.Vector3(0, 0.7, 0) }, uCube: { value: 1 }, agEnv: engine.shared.agEnv, agEnvLod: engine.shared.agEnvLod };
}

const VERT = /* glsl */`
attribute vec4 _col; attribute vec4 _mat; attribute vec4 _lit;
varying vec3 vP; varying vec3 vN; varying vec4 vCol; varying vec4 vMat; varying vec4 vLit; varying vec2 vUv;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; vCol = _col; vMat = _mat; vLit = _lit; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const SET_PARS = /* glsl */`
#include <ag_common>
#include <ag_env>
varying vec3 vP; varying vec3 vN; varying vec4 vCol; varying vec4 vMat; varying vec4 vLit; varying vec2 vUv;
uniform vec3 uLight[4]; uniform vec3 uEmi[${EMI}]; uniform vec4 uSweep; uniform vec3 uBoxMin; uniform vec3 uBoxMax; uniform vec3 uProbe; uniform float uCube;
#ifdef SET_SUN
#include <ag_sun>
// what moves on the set (cars, people) takes the sun's share of the key light away
vec3 setLight() { vec4 l = vLit * vLit; if (agCam.w < 0.5) l.x *= mix(1.0, agSunShadow(vP, normalize(vN)), 0.62); return uLight[0] * l.x + uLight[1] * l.y + uLight[2] * l.z + uLight[3] * l.w; }
#else
vec3 setLight() { vec4 l = vLit * vLit; return uLight[0] * l.x + uLight[1] * l.y + uLight[2] * l.z + uLight[3] * l.w; }
#endif
// reflection direction corrected for the size of the room
vec3 boxDir(vec3 p, vec3 r) { vec3 k = (mix(uBoxMin, uBoxMax, step(0.0, r)) - p) / (abs(r) + 1e-5) * sign(r + 1e-9); k = abs(k); float t = min(k.x, min(k.y, k.z)); return p + r * t - uProbe; }
`;
const FRAG = SET_PARS + /* glsl */`
float gridFade(vec2 q) { return 1.0 - smoothstep(0.25, 0.9, max(fwidth(q.x), fwidth(q.y))); }
vec3 screen(vec2 uv, float k, vec3 tint) {
  vec3 c = tint * 0.025; vec2 g = uv * vec2(16.0, 9.0); vec2 f = fwidth(g);
  float frame = step(0.03, uv.x) * step(uv.x, 0.97) * step(0.05, uv.y) * step(uv.y, 0.95);
  if (k < 0.5) { // four traces that crawl
    float row = floor(uv.y * 4.0), y = fract(uv.y * 4.0), t = uv.x * 3.0 - agTime.x * (0.05 + 0.02 * row);
    float h = 0.2 + 0.6 * agFbm(vec2(t * 2.0 + row * 9.0, row)); float w = fwidth(y);
    c += tint * (1.0 - smoothstep(0.012, 0.012 + w * 1.5, abs(y - h))) * 1.0 + tint * 0.10 * step(y, h) * (1.0 - y);
    c += tint * 0.06 * (1.0 - smoothstep(0.0, f.x * 1.5, abs(fract(g.x) - 0.5) - 0.0));
  } else { // sector bars and a dial
    float col = floor(uv.x * 14.0), fx = fract(uv.x * 14.0); float h = 0.12 + 0.7 * agHash11(col + floor(agTime.x * 0.4) * 3.0) * smoothstep(0.0, 0.25, fract(agTime.x * 0.4));
    if (uv.x > 0.42) c += mix(tint, vec3(1.0, 0.42, 0.12), step(11.0, col)) * step(0.22, fx) * step(uv.y, h) * 0.55;
    vec2 d = (uv - vec2(0.21, 0.52)) * vec2(1.7, 1.0); float r = length(d), a = atan(d.x, d.y) / 6.2832 + 0.5;
    c += tint * (1.0 - smoothstep(0.035, 0.045, abs(r - 0.26))) * mix(0.15, 1.0, step(a, 0.35 + 0.3 * agNoise(vec2(agTime.x * 0.5, 1.0))));
  }
  return c * frame;
}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); vec3 alb = vCol.rgb * vCol.rgb; float rough = vMat.x, metal = vMat.y; int em = int(vMat.z * 255.0 + 0.5), pat = int(vMat.w * 255.0 + 0.5);
  if (pat == 1) { float q = vP.x * 26.0; float k = 1.0 - smoothstep(0.25, 0.8, fwidth(q)); alb *= 1.0 - 0.45 * k * smoothstep(0.30, 0.42, abs(fract(q) - 0.5)); }
  else if (pat == 2) { float id = floor(vP.x / 0.115 + 200.0); float g = agNoise(vec2(vP.x * 160.0 + id * 7.0, vP.y * 3.2 + id * 13.0)) * 0.55 + agNoise(vec2(vP.x * 420.0, vP.y * 11.0 + id)) * 0.45; alb *= (0.62 + 0.62 * g) * (0.80 + 0.45 * agHash11(id)); rough += 0.12 * g; }
  else if (pat == 3) { float q = vP.y / 1.07, w = fwidth(q); alb *= 1.0 - 0.7 * agLine(fract(q + 0.5) - 0.5, 0.004, w); rough += 0.10 * (agNoise(vec2((vP.x + vP.z) * 220.0, vP.y * 2.0)) - 0.5); }
  else if (pat == 4) { vec2 q = vP.xy * 22.0; q.x += 0.5 * mod(floor(q.y), 2.0); float f = gridFade(q); float d = length(fract(q) - 0.5); alb *= mix(0.72, smoothstep(0.24, 0.34, d), f); }
  float NoV = clamp(dot(N, V), 0.0, 1.0); vec3 irr = setLight(); vec3 dir; int nl = int(agMisc.x);
  for (int i = 0; i < AG_LIGHTS; i++) { if (i >= nl) break; vec3 l = agFxLightAt(i, vP, dir); irr += l * max(0.0, dot(N, dir)) * 0.32; }
  vec3 c = alb * (1.0 - 0.72 * metal) * irr;
  vec3 F0 = mix(vec3(0.04), alb, metal), F = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NoV, 5.0);
  float open = agLuma(irr); open = open / (open + 0.10);
  c += agEnvRadiance(boxDir(vP, reflect(-V, N)), rough) * F * open * (1.0 - 0.85 * smoothstep(0.52, 0.68, rough));
  if (pat == 8) { // the cup is a small thing in a large dark room: give it its own soft boxes
    vec3 R = reflect(-V, N); float az = atan(R.x, R.z), w = 0.10 + rough * 0.6; float top = smoothstep(0.55 - w, 0.80, R.y), side = exp(-agSq((az - 1.05) / (0.20 + w))) + 0.7 * exp(-agSq((az + 1.25) / (0.16 + w))), back = exp(-agSq((abs(az) - 2.6) / 0.35)); side *= smoothstep(-0.55, -0.1, R.y) * smoothstep(0.95, 0.5, R.y);
    c += F0 * (vec3(1.0, 0.92, 0.82) * (top * 0.7 + side * 1.15) + uEmi[1] * back * 0.4 + 0.035);
  }
  if (em > 0) {
    vec3 e = uEmi[min(em, ${EMI - 1})];
    if (pat == 6) { float k = fract(vUv.x + agTime.x * 0.085); e *= 0.42 + 1.5 * exp(-k * 5.5) + 0.35 * exp(-(1.0 - k) * 60.0); } // light runs round the ring and fades behind itself
    else if (pat == 7) { float x = vUv.x, k = 0.5 + 0.5 * sin(x * 9.0 - agTime.x * 1.7 + vUv.y * 11.0); e = mix(e, e * vec3(1.0, 0.36, 0.16), smoothstep(0.0, 0.7, x)) * pow(1.0 - x, 1.5) * (0.55 + 0.6 * k); }
    else if (em <= 3) { float s = (vUv.y - uSweep.x) / uSweep.y; e *= (uSweep.z + uSweep.w * exp(-s * s)) * mix(0.62, 1.0, smoothstep(0.0, 0.32, 0.5 - abs(vUv.x - 0.5))); }
    else if (em == 5 || em == 6) e = screen(vUv, em == 5 ? 0.0 : 1.0, e);
    else if (em == 7) e *= 0.75 + 0.25 * sin(agTime.x * 1.6 + vP.x * 2.0);
    c = c * 0.2 + e * (agCam.w > 0.5 ? uCube : 1.0);
  }
  gl_FragColor = vec4(c, 0.0);
}
`;
/** Live shadows of the sun on a baked set: pass as `extra`, and add `sunUniforms(engine)` to the uniforms. */
export const SUN_ON = { defines: { SET_SUN: '1' } };
export const sunUniforms = (e: RenderEngine): Record<string, THREE.IUniform> => ({ agShadow0: e.shared.agShadow0, agShadow1: e.shared.agShadow1, agShadow2: e.shared.agShadow2 });
export function setMaterial(u: SetUniforms, name = 'stage-set', extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial { return new THREE.ShaderMaterial({ name, uniforms: u, vertexShader: VERT, fragmentShader: FRAG, ...extra }); }

/** Polished floor. Reflections come from a mirrored render (mirror.ts): sharp where things touch the floor, softer the further away they are. */
export function floorMaterial(u: SetUniforms, m: { tMirror: THREE.IUniform; tMirrorZ: THREE.IUniform; uMirrorVP: THREE.IUniform; uMirrorPZ: THREE.IUniform; uMirrorCam: THREE.IUniform }, /** GLSL: void floorDetail(...) and float farFade(vec3 p, float metres) */ detail: string, own: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'stage-floor', ...extra, uniforms: { ...u, ...m, ...own }, vertexShader: VERT,
    fragmentShader: SET_PARS + /* glsl */`
uniform sampler2D tMirror; uniform highp sampler2D tMirrorZ; uniform mat4 uMirrorVP; uniform vec2 uMirrorPZ; uniform vec3 uMirrorCam;
float mirrorDist(vec2 uv) {
  float d = textureLod(tMirrorZ, uv, 0.0).r;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return d <= 0.0 ? 900.0 : uMirrorPZ.y / (d + uMirrorPZ.x);
  #else
    return d >= 1.0 ? 900.0 : uMirrorPZ.y / (d * 2.0 - 1.0 + uMirrorPZ.x);
  #endif
}
float gFar = 0.0; // how far behind the floor the reflected thing is, metres
vec3 mirror(vec3 p, vec2 bend, float spread) {
  vec4 h = uMirrorVP * vec4(p, 1.0); vec2 uv = h.xy / h.w * 0.5 + 0.5 + bend; float z0 = h.w, size = float(textureSize(tMirror, 0).y), asp = size / float(textureSize(tMirror, 0).x);
  float n = agDither(gl_FragCoord.xy) * 6.2832; vec3 s = vec3(0.0); float w = 0.0;
  // how far behind the floor the reflected thing is: a few probes, nearest wins softly
  float q0 = 0.0; for (int i = 0; i < 7; i++) { float a = n * 0.5 + float(i) * 2.399963, e = i == 0 ? 0.0 : 0.004 + 0.0035 * float(i); q0 += 1.0 / (clamp(mirrorDist(uv + vec2(cos(a) * asp, sin(a)) * e) - z0, 0.0, 40.0) + 0.35); }
  float dz = 7.0 / q0 - 0.35; gFar = dz;
  float r = spread * dz / (dz + z0); r = max(r, 0.7 / size); float lod = clamp(log2(r * size * 0.55), 0.0, 5.0);
  for (int i = 0; i < 10; i++) {
    float a = n + float(i) * 2.399963, q = sqrt((float(i) + 0.5) / 10.0) * r; vec2 t = uv + vec2(cos(a) * asp * 0.6, sin(a) * 1.7) * q;
    float k = 1.0 - 0.5 * float(i) / 10.0; vec3 c = textureLod(tMirror, clamp(t, vec2(0.002), vec2(0.998)), lod).rgb; c = min(c, vec3(24.0)); k /= 1.0 + 0.10 * max(c.r, max(c.g, c.b)); s += c * k; w += k;
  }
  return s / w;
}
${detail}
void main() {
  vec3 V = normalize(cameraPosition - vP), N = vec3(0.0, 1.0, 0.0); vec3 irr = setLight(), alb = vCol.rgb * vCol.rgb, emi = vec3(0.0); float spread = 0.10, shine = 1.0; vec2 bend = vec2(0.0);
  vec3 dir; int nl = int(agMisc.x); for (int i = 0; i < AG_LIGHTS; i++) { if (i >= nl) break; vec3 l = agFxLightAt(i, vP, dir); irr += l * max(0.0, dir.y) * 0.32; }
  floorDetail(vP, alb, emi, spread, shine, bend);
  float f = pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0), k = (0.05 + 0.85 * f) * shine;
  vec3 c = alb * irr + emi;
  if (agCam.w > 0.5) c += agEnvRadiance(reflect(-V, N), 0.4) * k * 0.6;
  else { vec3 m = mirror(vP, bend, spread); c += m * k * farFade(vP, gFar); }
  gl_FragColor = vec4(c, 0.0);
}
`,
  });
}

/** Light cards that only the reflection cubemap sees: the photographer's lamps behind the camera. uv.y = 1 is the bright edge. */
export function lightCard(w: number, h: number, color: THREE.ColorRepresentation, k: number, fall = 1): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const m = new THREE.ShaderMaterial({ name: 'stage-card', side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: new THREE.Vector4(k, fall, 1, 0) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform vec3 uC; uniform vec4 uK; void main() { vec2 e = smoothstep(vec2(0.0), vec2(0.10, 0.06), 0.5 - abs(vUv - 0.5)); gl_FragColor = vec4(uC * uK.x * uK.z * e.x * e.y * pow(vUv.y, uK.y), 0.0); }' });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.layers.set(2); q.name = 'light-card'; return q;
}
