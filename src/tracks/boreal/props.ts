/** The kit in the landscape: one material, one multi-draw batch per stretch of country, culled per piece. Pieces and places come from tools/blender/boreal/kit.py and place.py. */
import * as THREE from 'three';
import { assetUrl } from '../../app/loader';
import type { EnvContext } from '../../core/types';
import { wide, type Land } from './land';

export interface Sites { iceNames: string[]; ice: number[]; names: string[]; d: number[]; cable: number[][]; fires: number[][]; vents: number[][]; glow: number[][]; drift: number[][]; chimneys: number[][] }
const STRIDE = 14, CELL = 420, DRONE_S = [60, 760, 3300, 4300, 7480] as const;

const VERT = /* glsl */`
#include <common>
#include <batching_pars_vertex>
#include <ag_common>
attribute vec4 _c; attribute vec4 _a; attribute vec2 _u;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vA; varying vec2 vU; varying vec2 vS;
void main() {
  #include <batching_vertex>
  vec4 inst = vec4(0.0); mat4 M = mat4(1.0);
  #ifdef USE_BATCHING
    M = batchingMatrix; inst = getBatchingColor(getIndirectIndex(gl_DrawID));
  #endif
  vec3 p = position; float kd = _a.w * 255.0; vA = vec4(_a.xyz, mod(kd + 0.5, 128.0) - 0.5); float metal = step(127.0, kd); vA.z = _a.z; vC = _c; vU = _u * 16.0; vS = vec2(inst.x, inst.y + metal * 10.0);
  vec3 n = normal;
  if (vA.w > 9.5) { // cloth in the wind
    float t = agTime.x * 5.2 + inst.y * 37.0, x = vU.x, a = x * (0.35 + 0.65 * x); p.z += (sin(x * 7.5 - t) * 0.30 + sin(x * 13.0 - t * 1.7 + vU.y * 2.0) * 0.10) * a; p.y -= x * x * 0.22; n = normalize(vec3(-(cos(x * 7.5 - t) * 0.9 + cos(x * 13.0 - t * 1.7 + vU.y * 2.0) * 0.5) * a, 0.0, 1.0)) * sign(normal.z);
  } else if (vA.w > 6.5 && vA.w < 7.5) { float h = fract(_a.z * 7.13 + inst.y * 3.7), j = abs(sin(agTime.x * (3.4 + 2.2 * h) + h * 31.0)); p.y += j * j * 0.16 * step(0.45, h) * smoothstep(0.3, 1.0, position.y); p.x += sin(agTime.x * 1.3 + h * 40.0) * 0.03 * position.y; }
  vec4 w = modelMatrix * (M * vec4(p, 1.0)); vP = w.xyz; mat3 R = mat3(modelMatrix) * mat3(M); vec3 sc = vec3(dot(R[0], R[0]), dot(R[1], R[1]), dot(R[2], R[2])); vN = normalize(R * (n / sc));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
#include <ag_sun>
uniform sampler2D agNoiseTex; uniform sampler2D uSigns; uniform vec4 uCave;
varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec4 vA; varying vec2 vU; varying vec2 vS;
const vec3 TINTS[6] = vec3[6](vec3(0.66, 0.70, 0.74), vec3(0.62, 0.11, 0.10), vec3(0.80, 0.36, 0.08), vec3(0.10, 0.36, 0.52), vec3(0.70, 0.74, 0.78), vec3(0.75, 0.52, 0.10));
const vec3 JACKET[8] = vec3[8](vec3(0.72, 0.10, 0.09), vec3(0.85, 0.32, 0.05), vec3(0.82, 0.58, 0.08), vec3(0.05, 0.36, 0.50), vec3(0.70, 0.74, 0.78), vec3(0.05, 0.10, 0.26), vec3(0.62, 0.20, 0.34), vec3(0.12, 0.42, 0.34));
void main() {
  vec3 N = normalize(vN), V = cameraPosition - vP; float dist = length(V); V /= dist; int kind = int(vA.w + 0.5); float metal = step(5.0, vS.y), seed = fract(vS.y), ao = vA.x, rough = vA.y; vec3 alb = vC.rgb * vC.rgb;
  vec4 nz = texture(agNoiseTex, (abs(N.y) > 0.7 ? vP.xz : vec2(vP.x + vP.z, vP.y)) / 5.3 + seed), nb = texture(agNoiseTex, vP.xz / 27.0 + vP.y * 0.01); float inCave = 1.0 - smoothstep(uCave.w, uCave.w + 8.0, length((vP - uCave.xyz) * vec3(1.0, 1.1, 1.0)));
  vec3 em = vec3(0.0); float gloss = 0.0, snowy = 1.0, e = vC.a * vC.a * 24.0;
  if (kind == 1) alb = TINTS[int(vS.x + 0.5)];
  else if (kind == 3) { vec3 t = texture(uSigns, vU).rgb; alb = t * t; em = alb * 0.32; snowy = 0.0; }
  else if (kind == 4) { snowy = 0.0; em = alb * e; if (e < 0.01) gloss = 0.86; }
  else if (kind == 5) { snowy = 0.0; float b = fract(agTime.x * 0.55 + seed * 7.0); em = alb * e * (0.04 + smoothstep(0.0, 0.03, b) * smoothstep(0.22, 0.08, b)); }
  else if (kind == 2) { // a lit room behind the pane
    snowy = 0.0; gloss = 0.80; vec3 T = normalize(cross(vec3(0, 1, 0), N)), B = cross(N, T); vec3 r = vec3(dot(-V, T), dot(-V, B), max(0.12, dot(V, N))); float id = floor(vA.z * 97.0 + seed * 53.0);
    float D = 3.2, tb = D / r.z, ty = r.y > 0.0 ? (2.5 - vU.y) / max(r.y, 1e-3) : (vU.y + 0.35) / max(-r.y, 1e-3), t = min(tb, ty); vec3 q = vec3(vU + r.xy * t, r.z * t); vec3 warm = vec3(1.0, 0.50, 0.19);
    float lamp = r.y > 0.0 && ty < tb ? smoothstep(0.10, 0.06, abs(fract(q.z * 0.62 + 0.2) - 0.5)) * 3.6 + 0.8 : 0.0, fl = r.y <= 0.0 && ty < tb ? 0.30 : 0.0, wall = tb <= ty ? 0.55 + 0.5 * smoothstep(0.0, 2.5, q.y) : 0.0;
    float box = step(agHash21(vec2(floor(q.x * 1.6), id)) * 1.7, q.y); wall *= mix(0.32, 1.0, box); vec2 pp = vec2((fract(q.x * 0.33 + agHash11(id)) - 0.5) / 0.33, q.y); float man = step(0.62, agHash21(vec2(floor(q.x * 0.33 + agHash11(id)), id + 3.0))) * (1.0 - smoothstep(0.17, 0.21, length(vec2(pp.x, max(0.0, pp.y - 1.1) * 0.9 + max(0.0, 0.0 - pp.y))))); wall *= 1.0 - 0.75 * man;
    float on = 0.25 + 0.75 * step(0.16, agHash11(id + 1.7)); em = warm * (lamp + fl + wall) * on * 2.1; alb = vec3(0.02);
  }
  else if (kind == 6) { float g = 0.55 + 0.6 * vA.z, y = smoothstep(16.0, -1.0, vP.y - uCave.y) * 0.0 + 1.0; em = vec3(1.0, 0.47, 0.16) * e * g * (0.55 + 0.75 * pow(max(dot(N, V), 0.0), 1.5)) * y; alb = vec3(0.62, 0.52, 0.42); snowy = 0.8; }
  else if (kind == 7) { float z = floor(vU.x * 4.0), h = fract(vA.z * 13.7 + seed * 5.3); alb = z < 0.5 ? JACKET[int(h * 7.99)] : z < 1.5 ? mix(vec3(0.50, 0.30, 0.22), vec3(0.16, 0.08, 0.05), fract(h * 7.0)) : z < 2.5 ? vec3(0.045, 0.055, 0.08) : JACKET[int(fract(h * 3.7) * 7.99)]; snowy = 0.0; }
  else if (kind == 8) { alb *= 0.65 + 0.8 * nz.r; N = normalize(N + (nz.rgg - 0.5).xyz * 0.35); snowy = 1.35; }
  else if (kind == 10) { alb = TINTS[int(vS.x + 0.5)]; float b = vU.y - 0.5, dg = vU.x * 1.35 - b * 0.9; alb = mix(alb, vec3(0.72, 0.76, 0.80), step(0.62, dg) * step(dg, 0.78) + step(0.86, dg) * step(dg, 0.92)); alb = mix(alb, alb * 0.45, step(0.92, dg)); alb = mix(alb, vec3(0.72, 0.76, 0.80), step(length(vec2((vU.x - 0.26) * 1.6, b)), 0.17) * step(0.10, length(vec2((vU.x - 0.26) * 1.6, b)))); snowy = 0.0; }
  // weather: rime on the edges, snow on whatever faces up
  float sn = snowy * smoothstep(0.62, 0.84, N.y + (nz.r - 0.5) * 0.45 + (nb.r - 0.5) * 0.25) * smoothstep(0.30, 0.75, ao) * (1.0 - inCave); if (kind == 9) sn = 1.0 - inCave * 0.6; float rime = snowy * 0.16 * smoothstep(0.45, 0.75, nz.r) * (1.0 - metal * 0.5);
  alb = mix(alb, vec3(0.80, 0.845, 0.90), max(sn, rime)); rough = mix(rough, 0.9, sn); metal *= 1.0 - sn; em *= 1.0 - sn; gloss *= 1.0 - sn;
  float sh = dot(N, agSunDir.xyz) > -0.2 ? agSunShadow(vP, N) : 0.0, nl = max(dot(N, agSunDir.xyz), 0.0), wrap = kind == 7 || kind == 10 || kind == 9 ? 0.25 : 0.0; nl = max((dot(N, agSunDir.xyz) + wrap) / (1.0 + wrap), 0.0);
  vec3 F0 = mix(vec3(0.04), alb, metal), dif = alb * (1.0 - metal), sun = agSunColor.rgb * sh; vec3 amb = (agAmbient(N) + AG_PI * agEnvIrradiance(N) * 0.85) * ao; if (inCave > 0.0) amb = mix(amb, vec3(0.10, 0.26, 0.42) * (0.5 + 0.5 * N.y) * ao + vec3(0.9, 0.42, 0.14) * 0.16 * (1.0 - 0.5 * N.y) * ao, inCave * 0.85);
  vec3 c = dif / AG_PI * (sun * nl + amb + agFxDiffuse(vP, N, 0.3)) + em;
  vec3 H = normalize(V + agSunDir.xyz); float a2 = max(rough * rough, 0.02), nh = max(dot(N, H), 0.0), D = a2 * a2 / (AG_PI * agSq(nh * nh * (a2 * a2 - 1.0) + 1.0)), NoV = max(dot(N, V), 0.02), vh = max(dot(V, H), 0.0); vec3 Fh = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  c += sun * nl * Fh * min(D * 0.25 / mix(1.0, NoV + nl, 0.8), 12.0);
  if (gloss > 0.0) c += agEnvRadiance(reflect(-V, N), agGlossToRough(gloss)) * agMirror(gloss, NoV) * mix(1.0, 0.25, inCave);
  else { vec3 Fr = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NoV, 5.0); c += agEnvRadiance(reflect(-V, N), rough) * Fr * ao * (1.0 - sn) * mix(1.0, 0.3, inCave); }
  // sun through the thin things
  if (kind == 10) c += alb * agSunColor.rgb * sh * max(dot(-N, agSunDir.xyz), 0.0) * 0.16;
  gl_FragColor = vec4(c, gloss);
}`;

const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v4 = new THREE.Vector4();
interface Priv { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _indirectTexture: THREE.DataTexture }

const thin = new WeakMap<THREE.BufferGeometry, Uint32Array>(), CELLS = 15;
/**
 * A coarse index over the same vertices, for pieces that are a few pixels or shadow texels wide: vertices are gathered in a
 * grid, each cell keeps its outermost point (silhouettes stay), hard edges keep their own normals.
 */
function coarse(g: THREE.BufferGeometry): Uint32Array {
  let out = thin.get(g); if (out) return out;
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index!.array, V = p.count; if (ix.length < 1500) { out = new Uint32Array(0); thin.set(g, out); return out; }
  const s = g.boundingSphere!, k = CELLS / (2 * s.radius), cell = new Int32Array(V), rep = new Int32Array(V), top = new Map<number, number>(), best = new Map<number, number>(), far = (i: number) => (p.getX(i) - s.center.x) ** 2 + (p.getY(i) - s.center.y) ** 2 + (p.getZ(i) - s.center.z) ** 2, gap = (a: number, b: number) => (p.getX(a) - p.getX(b)) ** 2 + (p.getY(a) - p.getY(b)) ** 2 + (p.getZ(a) - p.getZ(b)) ** 2;
  const at = (v: number, c: number) => Math.min(CELLS, Math.max(0, Math.floor((v - c + s.radius) * k)));
  const side = (i: number) => { if (!n) return 0; const x = n.getX(i), y = n.getY(i), z = n.getZ(i), ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z); return ax > ay && ax > az ? (x > 0 ? 0 : 1) : ay > az ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5; };
  for (let i = 0; i < V; i++) { const c = cell[i] = at(p.getX(i), s.center.x) + 16 * (at(p.getY(i), s.center.y) + 16 * at(p.getZ(i), s.center.z)), t = top.get(c); if (t === undefined || far(i) > far(t)) top.set(c, i); }
  for (let i = 0; i < V; i++) { const c = cell[i], q = c * 6 + side(i), t = top.get(c)!, b = best.get(q); if (b === undefined || gap(i, t) < gap(b, t)) best.set(q, i); rep[i] = q; }
  const idx: number[] = []; for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2]; if (cell[a] === cell[b] || cell[b] === cell[c] || cell[a] === cell[c]) continue; idx.push(best.get(rep[a])!, best.get(rep[b])!, best.get(rep[c])!); }
  out = new Uint32Array(idx); thin.set(g, out); return out;
}

/** BatchedMesh with a lean culling loop: frustum and size on screen, no sorting, nothing allocated. */
export class Batch extends THREE.BatchedMesh {
  private n = 0; private sph: Float32Array; private gid: Uint16Array; private st: number[] = []; private ct: number[] = []; private lt: number[] = []; private gs: THREE.Sphere[] = []; private noShadow: Uint8Array; private ids = new Map<THREE.BufferGeometry, number>(); tiny = 0.0032; tinyShadow = 0.4;
  /** Coarse index below this radius over distance (about 13 px at 1080p), and below this share of the half width of a wide cascade. */
  rough = 0.017; roughShadow = 0.026;
  constructor(max: number, geos: THREE.BufferGeometry[], mat: THREE.Material) {
    let v = 0, i = 0; for (const g of geos) { if (!g.boundingSphere) g.computeBoundingSphere(); v += g.attributes.position.count; i += g.index!.count + coarse(g).length; } super(max, v, i, mat); this.sph = new Float32Array(max * 4); this.gid = new Uint16Array(max); this.noShadow = new Uint8Array(max); this.sortObjects = false; this.perObjectFrustumCulled = false;
    for (const g of geos) { // the coarse index sits right behind the full one
      const lod = coarse(g), id = this.addGeometry(g, -1, g.index!.count + lod.length), r = this.getGeometryRangeAt(id)! as { start: number; count: number; vertexStart: number }, a = this.geometry.index!.array; this.ids.set(g, id); this.st[id] = r.start; this.ct[id] = r.count; this.lt[id] = lod.length; for (let q = 0; q < lod.length; q++) a[r.start + r.count + q] = lod[q] + r.vertexStart; this.gs[id] = g.boundingSphere!;
    }
  }
  put(g: THREE.BufferGeometry, m: THREE.Matrix4, tint: number, seed: number, shadow = true) { const id = this.ids.get(g)!, i = this.addInstance(id); this.gid[i] = id; this.n = i + 1; this.noShadow[i] = shadow ? 0 : 1; this.setColorAt(i, _v4.set(tint, seed, 0, 1) as unknown as THREE.Color); this.move(i, m); return i; }
  move(i: number, m: THREE.Matrix4) { this.setMatrixAt(i, m); const e = m.elements, s = this.gs[this.gid[i]], c = s.center, o = i * 4; this.sph[o] = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12]; this.sph[o + 1] = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13]; this.sph[o + 2] = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]; this.sph[o + 3] = s.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])); }
  /** Bounds of the whole batch, so that it is skipped as one when out of view. */
  seal() { const b = new THREE.Box3(), s = this.sph; for (let i = 0; i < this.n; i++) { const r = s[i * 4 + 3]; b.expandByPoint(_p.set(s[i * 4] - r, s[i * 4 + 1] - r, s[i * 4 + 2] - r)); b.expandByPoint(_p.set(s[i * 4] + r, s[i * 4 + 1] + r, s[i * 4 + 2] + r)); } this.boundingBox = b; this.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return this; }
  private cull(cam: THREE.Camera, shadow: boolean) {
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _f.setFromProjectionMatrix(_m, cam.coordinateSystem, (cam as THREE.PerspectiveCamera).reversedDepth); _p.setFromMatrixPosition(cam.matrixWorld);
    const t = this as unknown as Priv, out = t._indirectTexture.image.data as Uint32Array, st = t._multiDrawStarts, ct = t._multiDrawCounts, { sph, gid } = this, P = _f.planes, bytes = this.geometry.index!.array.BYTES_PER_ELEMENT, cube = (cam as THREE.PerspectiveCamera).fov === 90 && (cam as THREE.PerspectiveCamera).aspect === 1;
    // shadows: nothing under a few texels, coarse pieces in the wide cascade; views: by size on screen
    const half = 1 / cam.projectionMatrix.elements[0], small = shadow ? Math.max(this.tinyShadow, half * 0.0045) : 0, rough = shadow ? (wide(cam) ? half * this.roughShadow : 0) : 0, k2 = cube ? 0.0049 : this.tiny * this.tiny, l2 = cube ? 1e9 : this.rough * this.rough; let k = 0;
    next: for (let i = 0; i < this.n; i++) {
      const o = i * 4, x = sph[o], y = sph[o + 1], z = sph[o + 2], r = sph[o + 3]; let lod: boolean;
      if (shadow) { if (r < small || this.noShadow[i]) continue; lod = r < rough; } else { const dx = x - _p.x, dy = y - _p.y, dz = z - _p.z, d2 = dx * dx + dy * dy + dz * dz; if (r * r < k2 * (this.noShadow[i] ? 6 : 1) * d2) continue; lod = r * r < l2 * d2; }
      for (let q = 0; q < 6; q++) { const pl = P[q], N = pl.normal; if (N.x * x + N.y * y + N.z * z + pl.constant < -r) continue next; }
      const g = gid[i], l = lod ? this.lt[g] : 0; st[k] = (l ? this.st[g] + this.ct[g] : this.st[g]) * bytes; ct[k] = l || this.ct[g]; out[k++] = i;
    }
    t._multiDrawCount = k; t._indirectTexture.needsUpdate = true;
  }
  onBeforeRender = (_r: unknown, _s2: unknown, cam: THREE.Camera) => { this.cull(cam, false); };
  onBeforeShadow = (_r: unknown, _o: unknown, _c: unknown, cam: THREE.Camera) => { this.cull(cam, true); };
}

export interface Props { group: THREE.Group; sites: Sites; geo: Map<string, THREE.BufferGeometry>; mat: THREE.ShaderMaterial; update(dt: number, t: number): void; dispose(): void }

export async function buildProps(ctx: EnvContext, land: Land, signs: THREE.Texture): Promise<Props> {
  const [glb, sites, serac] = await Promise.all([ctx.loadModel('boreal/kit.glb'), fetch(assetUrl('boreal/sites.json')).then((r) => r.json() as Promise<Sites>), ctx.loadModel('boreal/serac.glb')]), S = ctx.shared, group = new THREE.Group(); group.name = 'borealProps';
  const geo = new Map<string, THREE.BufferGeometry>(); glb.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry; if (!(g.index!.array instanceof Uint32Array)) g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index!.array), 1)); g.computeBoundingSphere(); geo.set(m.name, g); });
  const mat = new THREE.ShaderMaterial({ name: 'borealKit', vertexShader: VERT, fragmentShader: FRAG, uniforms: { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod, agNoiseTex: S.agNoiseTex, uSigns: { value: signs }, uCave: { value: new THREE.Vector4(-250.3, 88, -1941.7, 118) } } });
  const low = ctx.quality === 'low', d = sites.d, n = d.length / STRIDE, cells = new Map<string, number[]>(), rotors: number[] = [], batches: Batch[] = [];
  for (let i = 0; i < n; i++) { const o = i * STRIDE; if (low && d[o + 13] === 0) continue; if (sites.names[d[o]] === 'rotor') { rotors.push(i); continue; } const k = `${Math.floor(d[o + 1] / CELL)},${Math.floor(d[o + 3] / CELL)}`, c = cells.get(k); if (c) c.push(i); else cells.set(k, [i]); }
  const matrix = (i: number, out: THREE.Matrix4) => { const o = i * STRIDE; return out.compose(_p.set(d[o + 1], d[o + 2], d[o + 3]), _q.set(d[o + 4], d[o + 5], d[o + 6], d[o + 7]), _s.set(d[o + 8], d[o + 9], d[o + 10])); }, M = new THREE.Matrix4();
  for (const list of cells.values()) {
    const used = [...new Set(list.map((i) => geo.get(sites.names[d[i * STRIDE]])!))], b = new Batch(list.length, used, mat); b.name = 'kit'; for (const i of list) { const o = i * STRIDE; b.put(geo.get(sites.names[d[o]])!, matrix(i, M), d[o + 11], d[o + 12], !/^(crowd|lamp|pole|sledcamp|flood|crates|fence|sensor|fire|flag)/.test(sites.names[d[o]])); }
    b.seal(); b.castShadow = true; if (low) b.tiny = 0.005; group.add(b); batches.push(b);
  }
  // ── free-standing ice: same material as the glacier ──
  { const ig = new Map<string, THREE.BufferGeometry>(); serac.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry; if (!(g.index!.array instanceof Uint32Array)) g.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index!.array), 1)); g.computeBoundingSphere(); ig.set(m.name, g); });
    const e = sites.ice, k = e.length / 9, b = new Batch(k, [...ig.values()], land.looseMat); b.name = 'seracs'; b.tiny = low ? 0.018 : 0.012; b.rough = 0.026; b.roughShadow = 0.045;
    for (let i = 0; i < k; i++) { const o = i * 9; b.put(ig.get(sites.iceNames[e[o]])!, M.compose(_p.set(e[o + 1], e[o + 2], e[o + 3]), _q.set(e[o + 4], e[o + 5], e[o + 6], e[o + 7]), _s.setScalar(e[o + 8])), 0, 0); }
    b.seal(); b.castShadow = true; group.add(b); batches.push(b); }
  // ── things that move: rotors, cable cars, drones, the airship ──
  const cab = low ? 5 : 9, drones = low ? 2 : 5, mv = new Batch(rotors.length + cab + drones + 1, ['rotor', 'cabin', 'drone', 'airship'].map((k) => geo.get(k)!), mat), base = rotors.map((i) => matrix(i, new THREE.Matrix4())); mv.name = 'kitMovers';
  const ri = base.map((m, i) => mv.put(geo.get('rotor')!, m, 0, i * 0.13)), ci = Array.from({ length: cab }, (_, i) => mv.put(geo.get('cabin')!, M.identity(), 0, i * 0.17)), di = Array.from({ length: drones }, (_, i) => mv.put(geo.get('drone')!, M.identity(), 0, i * 0.23)), ship = mv.put(geo.get('airship')!, M.identity(), 0, 0.5);
  mv.frustumCulled = false; mv.castShadow = true; group.add(mv); batches.push(mv);
  // cables: two sagging lines over the pylons
  const C = sites.cable, SAG = 0.055, line = (k: number, u: number, out: THREE.Vector3) => { const a = C[k], b = C[k + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return out.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * u * (1 - u) * l * SAG, a[2] + (b[2] - a[2]) * u); };
  const run = C.map(() => 0); for (let k = 1; k < C.length; k++) run[k] = run[k - 1] + Math.hypot(C[k][0] - C[k - 1][0], C[k][2] - C[k - 1][2]); const dx = C[C.length - 1][0] - C[0][0], dz = C[C.length - 1][2] - C[0][2], dl = Math.hypot(dx, dz), nx = -dz / dl, nz = dx / dl, rope = geo.get('rodunit')!, SEG = 10, cb = new Batch((C.length - 1) * SEG * 2, [rope], mat), up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), z = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3();
  for (let k = 0; k < C.length - 1; k++) for (let j = 0; j < SEG; j++) for (const sd of [-1, 1]) { line(k, j / SEG, a); line(k, (j + 1) / SEG, b); a.x += nx * 3.2 * sd; a.z += nz * 3.2 * sd; b.x += nx * 3.2 * sd; b.z += nz * 3.2 * sd; z.subVectors(b, a); const l = z.length(); z.divideScalar(l); x.crossVectors(up, z).normalize(); y.crossVectors(z, x); M.makeBasis(x.multiplyScalar(0.09), y.multiplyScalar(0.09), z.multiplyScalar(l)); M.setPosition(a); cb.put(rope, M, 0, 0); }
  cb.name = 'cables'; cb.tiny = 0; cb.seal(); group.add(cb); batches.push(cb);
  const T = ctx.track, spin = new THREE.Matrix4();
  const update = (_dt: number, t: number) => {
    for (let i = 0; i < ri.length; i++) mv.move(ri[i], M.multiplyMatrices(base[i], spin.makeRotationZ(-t * (0.85 + (i % 5) * 0.07) - i)));
    const K = C.length - 1;
    for (let i = 0; i < cab; i++) { let u = (i / cab + t * 0.0052) % 1; const back = u >= 0.5; u = back ? (1 - u) * 2 : u * 2; const q = u * run[K] * 0.9999, sd = back ? 1 : -1; let k = 0; while (k < K - 1 && run[k + 1] < q) k++; line(k, (q - run[k]) / (run[k + 1] - run[k]), a); _q.setFromAxisAngle(up, Math.atan2(dx, dz) + (back ? Math.PI : 0)); M.compose(_p.set(a.x + nx * 3.2 * sd, a.y - 0.1, a.z + nz * 3.2 * sd), _q, _s.setScalar(1.25)); mv.move(ci[i], M); }
    for (let i = 0; i < drones; i++) { const s = T.wrap(T.startS + DRONE_S[i] + Math.sin(t * 0.21 + i * 2) * 55), h = 15 + 3 * Math.sin(t * 0.7 + i), xx = Math.sin(t * 0.33 + i * 1.7) * 13; T.toWorld(s, xx, 0, a); T.toWorld(s + 4, xx, 0, b); M.lookAt(b, a, up); M.setPosition(a.x, a.y + h, a.z); mv.move(di[i], M); }
    { const w = t * 0.012 + 0.6; a.set(590 + Math.cos(w) * 330, 236 + Math.sin(t * 0.16) * 4, -1080 + Math.sin(w) * 380); _q.setFromAxisAngle(up, Math.atan2(-Math.sin(w) * 330, Math.cos(w) * 380)); M.compose(a, _q, _s.set(1.15, 1.15, 1.15)); mv.move(ship, M); }
  };
  update(0, 0);
  return { group, sites, geo, mat, update, dispose() { batches.forEach((q) => q.dispose()); mat.dispose(); } };
}
