/** Item prisms and photons: three instanced draws for the whole circuit. */
import * as THREE from 'three';
import type { RaceState, RoadStyle, TrackRuntime } from '../core/types';
import type { Engine } from './engine';

const BASIS = /* glsl */`
void agBasis(vec3 up, out vec3 a, out vec3 b) { a = normalize(cross(abs(up.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), up)); b = cross(up, a); }
`;

const PRISM_VERT = /* glsl */`
#include <ag_common>
${BASIS}
attribute vec3 iPos; attribute vec3 iUp; attribute vec2 iState; attribute vec3 aEdge;
varying vec3 vW; varying vec3 vN; varying vec3 vE; varying float vId; varying vec3 vC; varying float vK;
void main() {
  vec3 a, b; agBasis(iUp, a, b); float t = agTime.x * 1.35 + iState.y * 6.283, tilt = 0.32;
  vec3 p = position * iState.x, n = normal; float c = cos(t), s = sin(t);
  p = vec3(p.x, p.y * cos(tilt) - p.z * sin(tilt), p.y * sin(tilt) + p.z * cos(tilt)); n = vec3(n.x, n.y * cos(tilt) - n.z * sin(tilt), n.y * sin(tilt) + n.z * cos(tilt));
  p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
  float bob = 0.10 * sin(agTime.x * 2.1 + iState.y * 17.0);
  vC = iPos + iUp * bob; vW = vC + a * p.x + iUp * p.y + b * p.z; vN = a * n.x + iUp * n.y + b * n.z; vE = aEdge; vId = iState.y; vK = iState.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`;
const PRISM_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
uniform sampler2D agSceneColor; uniform vec3 uCol; uniform vec2 uResolution;
varying vec3 vW; varying vec3 vN; varying vec3 vE; varying float vId; varying vec3 vC; varying float vK;
vec3 spec(float t) { return clamp(vec3(abs(fract(t) * 6.0 - 3.0) - 1.0, 2.0 - abs(fract(t) * 6.0 - 2.0), 2.0 - abs(fract(t) * 6.0 - 4.0)), 0.0, 1.0); }
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float NoV = clamp(dot(N, V), 0.0, 1.0), F = 0.06 + 0.94 * pow(1.0 - NoV, 5.0);
  vec2 uv = gl_FragCoord.xy / uResolution; vec3 vn = mat3(viewMatrix) * N; float d = length(cameraPosition - vC); vec2 off = -vn.xy * (0.16 / (1.0 + d * 0.10));
  // bent, dispersed view of what is behind
  vec3 bg = vec3(textureLod(agSceneColor, uv + off * 0.82, 0.0).r, textureLod(agSceneColor, uv + off, 0.0).g, textureLod(agSceneColor, uv + off * 1.22, 0.0).b); bg = min(bg, vec3(12.0));
  vec3 refl = agEnvRadiance(reflect(-V, N), 0.04) * F;
  // internal facets: a second refraction towards the core picks up spectral bands
  vec3 rd = refract(-V, N, 0.66); vec3 q = vW - vC; float tc = -dot(q, rd), md = length(q + rd * tc); 
  float core = exp(-md * md * 26.0), halo = exp(-md * 3.2);
  vec3 band = spec(dot(rd, vec3(0.7, 0.3, 0.5)) * 2.1 + vId + agTime.x * 0.12);
  float e = vE.z > 50.0 ? min(HALF_W - abs(vE.x), HALF_H - abs(vE.y)) : min(vE.x, min(vE.y, vE.z)), fe = fwidth(e), edge = 1.0 - smoothstep(0.02, 0.02 + fe * 1.5 + 0.012, e);
  vec3 col = bg * vec3(0.72, 0.80, 0.86) * 0.75 + refl * 1.2 + band * (0.10 + 0.55 * pow(1.0 - NoV, 2.0)) * 0.9;
  col += uCol * (core * 5.0 + halo * 0.35) + mix(uCol, vec3(1.0), 0.5) * edge * 2.4;
  gl_FragColor = vec4(agApplyFog(col, vW), 0.96);
}
`;

const GLOW_VERT = /* glsl */`
#include <ag_common>
${BASIS}
attribute vec3 iPos; attribute vec3 iUp; attribute vec4 iState; // scale, seed, type (0 photon, 1 photon pool, 2 prism pool), hover height
varying vec2 vP; varying vec3 vW; varying float vType; varying float vK; varying float vSeed;
void main() {
  vP = position.xy * 2.0; vType = iState.z; vK = iState.x; vSeed = iState.y; vec3 a, b; agBasis(iUp, a, b);
  if (iState.z < 0.5) {
    vec3 c = iPos + iUp * 0.07 * sin(agTime.x * 2.6 + iState.y * 20.0); float s = 0.62 * iState.x;
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vW = c + (r * position.x + u * position.y) * 2.0 * s;
  } else { float s = (iState.z < 1.5 ? 0.95 : 1.7) * iState.x; vW = iPos - iUp * (iState.w - 0.03) + (a * position.x + b * position.y) * 2.0 * s; }
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`;
const GLOW_FRAG = /* glsl */`
#include <ag_common>
uniform vec3 uCol; uniform vec3 uPhoton; varying vec2 vP; varying vec3 vW; varying float vType; varying float vK; varying float vSeed;
void main() {
  float r = length(vP); if (r > 1.0) discard; vec3 c;
  if (vType < 0.5) {
    // a bead of trapped light: hot core, thin shell, slowly turning four-point glint
    float fw = fwidth(r), t = agTime.x * 0.8 + vSeed * 6.283; vec2 q = mat2(cos(t), -sin(t), sin(t), cos(t)) * vP;
    float core = smoothstep(0.17 + fw, 0.17 - fw, r), shell = exp(-agSq((r - 0.36) / (0.035 + fw))), body = smoothstep(0.38 + fw, 0.38 - fw, r);
    float glint = exp(-abs(q.x) * 26.0) * exp(-abs(q.y) * 3.6) + exp(-abs(q.y) * 26.0) * exp(-abs(q.x) * 3.6);
    float fade = 1.0 - r; fade *= fade;
    c = mix(uPhoton, vec3(1.0), 0.55) * core * 7.0 + uPhoton * (shell * 2.4 + body * 0.35 + glint * 1.6 * fade + 0.55 * fade * fade);
    gl_FragColor = vec4(agApplyFogAdd(c, vW), clamp(core + shell, 0.0, 1.0) * 0.6);
  } else {
    float f = 1.0 - r; f *= f; vec3 k = vType < 1.5 ? uPhoton * 0.16 : uCol * (0.30 + 0.35 * exp(-agSq((r - 0.62 - 0.05 * sin(agTime.x * 3.0)) / 0.03)));
    gl_FragColor = vec4(agApplyFogAdd(k * f, vW), 0.0);
  }
}
`;

const PR = 0.72, PH = 0.62, HALF_W = (PR * Math.sqrt(3)) / 2;
function prismGeometry(): THREE.InstancedBufferGeometry {
  // triangular prism with a chamfered body: two caps + three sides, each face its own quad/tri with edge distances
  const R = PR, H = PH, g = new THREE.InstancedBufferGeometry(), pos: number[] = [], nor: number[] = [], edge: number[] = [];
  const P = (i: number, y: number) => { const a = (i / 3) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R); };
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, e: number[][]) => { const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize(); [a, b, c].forEach((p, i) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); edge.push(...e[i]); }); };
  const top = [0, 1, 2].map((i) => P(i, H)), bot = [0, 1, 2].map((i) => P(i, -H)), h3 = R * 1.5;
  tri(top[0], top[2], top[1], [[h3, 0, 0], [0, h3, 0], [0, 0, h3]]); tri(bot[0], bot[1], bot[2], [[h3, 0, 0], [0, h3, 0], [0, 0, h3]]);
  const w = HALF_W;
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; tri(bot[i], top[i], top[j], [[-w, -H, 99], [-w, H, 99], [w, H, 99]]); tri(bot[i], top[j], bot[j], [[-w, -H, 99], [w, H, 99], [w, -H, 99]]); }
  const f = (a: number[]) => new THREE.BufferAttribute(new Float32Array(a), 3);
  g.setAttribute('position', f(pos)); g.setAttribute('normal', f(nor)); g.setAttribute('aEdge', f(edge));
  return g;
}

const pop = (c: number) => (c <= 0 ? 1 : c < 0.4 ? 1 - (c / 0.4) * (c / 0.4) : 0);

export class Pickups {
  readonly group = new THREE.Group();
  private prism: THREE.InstancedBufferGeometry; private pState: THREE.InstancedBufferAttribute;
  private glow: THREE.InstancedBufferGeometry; private gState: THREE.InstancedBufferAttribute;
  private mats: THREE.Material[] = [];
  private nb = 0; private np = 0;
  constructor(track: TrackRuntime, style: RoadStyle, engine: Engine) {
    const S = engine.shared, boxes: { p: THREE.Vector3; u: THREE.Vector3 }[] = [], ph: typeof boxes = [];
    const at = (s: number, x: number, h: number) => { const p = new THREE.Vector3(), u = new THREE.Vector3(); track.toWorld(s, x, h, p, u); return { p, u }; };
    for (const r of track.features.items) for (const x of r.xs) boxes.push(at(r.s, x, 1.15));
    for (const f of track.features.photons) ph.push(at(f.s, f.x, 0.85 + track.rampHeight(f.s, f.x)));
    const nb = this.nb = boxes.length, np = this.np = ph.length;
    this.prism = prismGeometry(); this.prism.instanceCount = nb;
    const ip = new Float32Array(Math.max(1, nb) * 3), iu = ip.slice(), is = new Float32Array(Math.max(1, nb) * 2);
    boxes.forEach((b, i) => { b.p.toArray(ip, i * 3); b.u.toArray(iu, i * 3); is[i * 2] = 1; is[i * 2 + 1] = (i * 0.381966) % 1; });
    this.prism.setAttribute('iPos', new THREE.InstancedBufferAttribute(ip, 3)); this.prism.setAttribute('iUp', new THREE.InstancedBufferAttribute(iu, 3));
    this.pState = new THREE.InstancedBufferAttribute(is, 2).setUsage(THREE.DynamicDrawUsage); this.prism.setAttribute('iState', this.pState);
    const uCol = { value: new THREE.Color('#7fe9ff') };
    const pm = new THREE.ShaderMaterial({ name: 'agPrism', vertexShader: PRISM_VERT, fragmentShader: PRISM_FRAG, defines: { HALF_W: HALF_W.toFixed(4), HALF_H: PH.toFixed(4) }, uniforms: { agEnv: S.agEnv, agEnvLod: S.agEnvLod, agSceneColor: S.agSceneColor, uResolution: S.uResolution, uCol }, transparent: true, depthWrite: true });
    const prisms = new THREE.Mesh(this.prism, pm); prisms.name = 'prisms'; prisms.frustumCulled = false; prisms.renderOrder = -20; prisms.visible = nb > 0;

    const total = np * 2 + nb; this.glow = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); this.glow.index = q.index; this.glow.setAttribute('position', q.attributes.position); this.glow.instanceCount = total;
    const gp = new Float32Array(Math.max(1, total) * 3), gu = gp.slice(), gs = new Float32Array(Math.max(1, total) * 4);
    const put = (i: number, b: { p: THREE.Vector3; u: THREE.Vector3 }, type: number, hov: number) => { b.p.toArray(gp, i * 3); b.u.toArray(gu, i * 3); gs[i * 4] = 1; gs[i * 4 + 1] = (i * 0.381966) % 1; gs[i * 4 + 2] = type; gs[i * 4 + 3] = hov; };
    ph.forEach((b, i) => { put(i, b, 0, 0.85); put(np + i, b, 1, 0.85); }); boxes.forEach((b, i) => put(np * 2 + i, b, 2, 1.15));
    this.glow.setAttribute('iPos', new THREE.InstancedBufferAttribute(gp, 3)); this.glow.setAttribute('iUp', new THREE.InstancedBufferAttribute(gu, 3));
    this.gState = new THREE.InstancedBufferAttribute(gs, 4).setUsage(THREE.DynamicDrawUsage); this.glow.setAttribute('iState', this.gState);
    const gm = new THREE.ShaderMaterial({ name: 'agPickupGlow', vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: { uCol, uPhoton: { value: new THREE.Color('#ffc566') } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, forceSinglePass: true });
    const glows = new THREE.Mesh(this.glow, gm); glows.name = 'photons'; glows.frustumCulled = false; glows.renderOrder = -10; glows.visible = total > 0;
    this.mats.push(pm, gm); this.group.add(prisms, glows); void style;
  }
  update(_dt: number, _time: number, race: RaceState | null) {
    const a = this.pState.array as Float32Array, g = this.gState.array as Float32Array; let dirtyP = false, dirtyG = false;
    for (let i = 0; i < this.nb; i++) { const k = race && race.boxes[i] ? pop(race.boxes[i].cooldown) : 1; if (a[i * 2] !== k) { a[i * 2] = k; g[(this.np * 2 + i) * 4] = k; dirtyP = dirtyG = true; } }
    for (let i = 0; i < this.np; i++) { const k = race && race.photons[i] ? pop(race.photons[i].cooldown) : 1; if (g[i * 4] !== k) { g[i * 4] = k; g[(this.np + i) * 4] = k; dirtyG = true; } }
    if (dirtyP) this.pState.needsUpdate = true; if (dirtyG) this.gState.needsUpdate = true;
  }
  dispose() { this.prism.dispose(); this.glow.dispose(); this.mats.forEach((m) => m.dispose()); }
}
