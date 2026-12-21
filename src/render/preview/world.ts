/** Stand-in environments, sky and cars for the render preview. Not used by the game. */
import * as THREE from 'three';
import type { CarVisual, Livery, Look, RoadStyle, TrackRuntime, VehicleState } from '../../core/types';
import { DEFAULT_LOOK } from '../look';
import type { Engine } from '../engine';

export interface Preset { look: Look; road: RoadStyle; ground: string; groundRough: number; bldg: string; night: number; space: boolean }
const L = (o: Partial<Look>): Look => ({ ...structuredClone(DEFAULT_LOOK), ...o });

export const PRESETS: Record<string, Preset> = {
  day: {
    look: L({
      sunDir: [0.55, 0.62, 0.35], sunColor: '#fff1dc', sunIntensity: 4.2, hemiSky: '#8fb8f0', hemiGround: '#6b6256', hemiIntensity: 0.5, envIntensity: 0.55, exposure: 0.95,
      fog: { color: '#9cc0e4', density: 0.00035, heightFalloff: 0.006, baseY: 0, sunScatter: '#ffe6bf', sunScatterPower: 10, sunScatterStrength: 0.5, maxOpacity: 0.92 },
      bloom: { threshold: 1.1, knee: 0.5, strength: 0.14, radius: 0.7 }, flare: 0.35, godrays: 0.25,
      grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.08, contrast: 1.06, shadowTint: '#5a7fae', highlightTint: '#ffe9c8', tintStrength: 0.12 },
    }),
    road: { kind: 'ceramic', base: '#d9d2c4', line: '#ffffff', edge: '#ffb45e', edgeEmissive: 3.2, kerbA: '#e0482f', kerbB: '#f4efe4', roughness: 0.34, wetness: 0, rail: 'glass', railColor: '#e8e2d6' },
    ground: '#7d8f86', groundRough: 0.9, bldg: '#cfc8bb', night: 0, space: false,
  },
  sunset: {
    look: L({
      sunDir: [0.62, 0.16, -0.77], sunColor: '#ffb066', sunIntensity: 5.5, hemiSky: '#7f93d8', hemiGround: '#6a4a3a', hemiIntensity: 0.42, envIntensity: 0.6, exposure: 0.92,
      fog: { color: '#d9a48c', density: 0.0006, heightFalloff: 0.008, baseY: 0, sunScatter: '#ffb46a', sunScatterPower: 7, sunScatterStrength: 1.5, maxOpacity: 0.94 },
      bloom: { threshold: 1.1, knee: 0.5, strength: 0.17, radius: 0.8 }, flare: 0.8, godrays: 0.8,
      grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.1, contrast: 1.08, shadowTint: '#3c5a86', highlightTint: '#ffcf9a', tintStrength: 0.22 },
    }),
    road: { kind: 'ceramic', base: '#d9d2c4', line: '#ffffff', edge: '#ffb45e', edgeEmissive: 3.6, kerbA: '#d9553a', kerbB: '#f4efe4', roughness: 0.32, wetness: 0, rail: 'glass', railColor: '#e8e2d6' },
    ground: '#2f6a6a', groundRough: 0.25, bldg: '#d8c9b4', night: 0.12, space: false,
  },
  night: {
    look: L({
      sunDir: [-0.4, 0.75, 0.5], sunColor: '#8fb0ff', sunIntensity: 0.35, hemiSky: '#3b4f86', hemiGround: '#5a3a24', hemiIntensity: 0.30, envIntensity: 1.0, exposure: 1.1,
      fog: { color: '#16243f', density: 0.0022, heightFalloff: 0.012, baseY: 0, sunScatter: '#5a78c8', sunScatterPower: 4, sunScatterStrength: 0.05, maxOpacity: 0.9 },
      bloom: { threshold: 0.9, knee: 0.5, strength: 0.22, radius: 0.85 }, flare: 0.5, godrays: 0,
      grade: { lift: [0, 0, 0.004], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.08, contrast: 1.05, shadowTint: '#3a5a90', highlightTint: '#ffd9a8', tintStrength: 0.15 },
      ssr: { strength: 1, maxRoughness: 0.5 }, weather: { kind: 'rain', intensity: 0.8 },
    }),
    road: { kind: 'asphalt', base: '#26282c', line: '#d9dde2', edge: '#ff8a2a', edgeEmissive: 3.6, kerbA: '#c2272d', kerbB: '#c9ccd0', roughness: 0.75, wetness: 0.8, rail: 'barrier', railColor: '#3a4048' },
    ground: '#101318', groundRough: 0.35, bldg: '#1d222b', night: 1, space: false,
  },
  space: {
    look: L({
      sunDir: [0.5, 0.35, -0.8], sunColor: '#fff0d2', sunIntensity: 6, hemiSky: '#5a4a60', hemiGround: '#7a2f1c', hemiIntensity: 0.16, envIntensity: 0.7, exposure: 0.9,
      fog: { color: '#000000', density: 0, heightFalloff: 0, baseY: 0, sunScatter: '#000000', sunScatterPower: 4, sunScatterStrength: 0, maxOpacity: 0 },
      bloom: { threshold: 1.1, knee: 0.5, strength: 0.18, radius: 0.85 }, flare: 1, godrays: 0,
      grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.08, contrast: 1.1, shadowTint: '#5a6a9a', highlightTint: '#ffe0b0', tintStrength: 0.12 },
    }),
    road: { kind: 'hardlight', base: '#0a1420', line: '#fff3dc', edge: '#4fb4ff', edgeEmissive: 3.0, kerbA: '#ff5a2a', kerbB: '#1a1a1e', roughness: 0.3, wetness: 0, rail: 'light', railColor: '#ffd9a0' },
    ground: '#000000', groundRough: 1, bldg: '#8a8680', night: 0.6, space: true,
  },
};

const SKY = /* glsl */`
#include <ag_common>
varying vec3 vD; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunC; uniform float uNight; uniform float uSpace;
void main() {
  vec3 d = normalize(vD); float y = d.y; vec3 c = mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.45)); if (y < 0.0) c = uHor * mix(1.0, 0.45, clamp(-y * 3.0, 0.0, 1.0));
  float mu = dot(d, agSunDir.xyz);
  if (uSpace > 0.5) {
    c = vec3(0.0015, 0.0018, 0.003); vec3 g = d * 220.0; vec3 id = floor(g); float h = agHash31(id); vec3 f = fract(g) - 0.5; c += step(0.985, h) * smoothstep(0.42, 0.0, length(f)) * vec3(0.8, 0.85, 1.0) * (h - 0.985) * 60.0;
    vec3 pd = normalize(vec3(-0.6, 0.12, -0.75)); float pc = dot(d, pd), pr = cos(0.62);
    if (pc > pr) { vec3 rel = d - pd * pc; float r = length(rel) / sin(0.62); vec3 n = normalize(rel / sin(0.62) - pd * sqrt(max(0.0, 1.0 - r * r))); float lat = n.y + 0.25 * n.x; float b = agFbm(vec2(lat * 9.0, agFbm(n.xz * 2.0) * 1.2)); vec3 pcx = mix(vec3(0.42, 0.08, 0.04), vec3(0.95, 0.55, 0.32), b); c = pcx * max(dot(n, agSunDir.xyz), 0.0) * 1.6 + vec3(0.5, 0.15, 0.08) * pow(1.0 - max(0.0, dot(n, -pd)), 4.0) * 0.4; }
    c += uSunC * (smoothstep(0.9990, 0.9994, mu) * 90.0 + pow(max(mu, 0.0), 600.0) * 3.0 + pow(max(mu, 0.0), 30.0) * 0.08);
  } else {
    float cl = agFbm(d.xz / (abs(y) + 0.12) * 1.3 + vec2(3.0, 1.0)); float cov = smoothstep(0.50, 0.78, cl) * smoothstep(0.02, 0.18, y);
    vec3 lit = mix(uHor * 1.1, uSunC * 0.55 + uTop * 0.4, 0.6) + uSunC * pow(max(mu, 0.0), 8.0) * 0.6; c = mix(c, lit * (1.15 - 0.6 * smoothstep(0.6, 0.95, cl)), cov * (1.0 - uNight * 0.75));
    c += uSunC * (pow(max(mu, 0.0), 24.0) * 0.12 + pow(max(mu, 0.0), 400.0) * 1.2 + smoothstep(0.99960, 0.99975, mu) * 60.0) * (1.0 - uNight) * (1.0 - cov * 0.8);
  }
  gl_FragColor = vec4(c, 0.0);
}
`;

export function makeSky(p: Preset): THREE.Object3D {
  const n = p.night > 0.5, sun = new THREE.Color(p.look.sunColor);
  const top = p.space ? '#000000' : n ? '#04070f' : p.look.sunDir[1] < 0.3 ? '#3f62a8' : '#2c6fc2', hor = n ? '#1a2745' : p.look.sunDir[1] < 0.3 ? '#f0a878' : '#a9cdec';
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(900, 4), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY,
    uniforms: { uTop: { value: new THREE.Color(top) }, uHor: { value: new THREE.Color(hor) }, uSunC: { value: sun }, uNight: { value: p.night }, uSpace: { value: p.space ? 1 : 0 } },
  }));
  const g = new THREE.Group(); g.add(m); return g;
}

/** Boxes with lit windows, signs, gantries, ground. */
export function makeEnvironment(p: Preset, track: TrackRuntime, engine: Engine): THREE.Group {
  const g = new THREE.Group(); let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pts: THREE.Vector3[] = []; let minY = 1e9; for (let s = 0; s < track.length; s += 8) { const v = track.toWorld(s, 0, 0, new THREE.Vector3()); pts.push(v); minY = Math.min(minY, v.y); }
  const clear = (x: number, z: number, r: number, top: number) => pts.every((q) => Math.hypot(q.x - x, q.z - z) > r || q.y > top + 10);
  const gy = Math.min(minY - 6, -4);
  if (!p.space) {
    const gm = new THREE.MeshStandardMaterial({ color: p.ground, roughness: p.groundRough, metalness: 0 }); (gm as THREE.Material & { defines: Record<string, string> }).defines = { STANDARD: '', AG_SSR: '' };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), gm); ground.position.y = gy; ground.receiveShadow = true; g.add(ground);
  }
  const bm = new THREE.MeshStandardMaterial({ color: p.bldg, roughness: 0.55, metalness: 0.05 });
  bm.onBeforeCompile = (sh) => {
    sh.uniforms.uNightK = { value: p.night };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; varying float vSeed;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpx = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vWp = wpx.xyz; vWn = normalize(mat3(instanceMatrix) * normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))); vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; varying float vSeed; uniform float uNightK;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec3 an = abs(vWn); vec2 wuv = an.y > 0.5 ? vec2(0.0) : vec2(an.x > an.z ? vWp.z : vWp.x, vWp.y); vec2 cell = wuv / vec2(3.2, 3.6), ci = floor(cell), cf = fract(cell); vec2 fw = fwidth(cell);
      float win = an.y > 0.5 ? 0.0 : smoothstep(0.10 - fw.x, 0.10 + fw.x, cf.x) * smoothstep(0.90 + fw.x, 0.90 - fw.x, cf.x) * smoothstep(0.18 - fw.y, 0.18 + fw.y, cf.y) * smoothstep(0.86 + fw.y, 0.86 - fw.y, cf.y); win = mix(win, 0.55, smoothstep(0.4, 1.2, max(fw.x, fw.y))) * step(an.y, 0.5);
      float lit = step(0.62, fract(sin(dot(ci + vSeed * 91.0, vec2(12.9898, 78.233))) * 43758.5)); lit = mix(lit, 0.38, smoothstep(0.4, 1.2, max(fw.x, fw.y)));
      vec3 wc = mix(vec3(1.0, 0.62, 0.28), vec3(0.55, 0.8, 1.0), step(0.6, vSeed)); totalEmissiveRadiance += wc * win * lit * uNightK * 1.1; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.09), win); roughnessFactor = mix(roughnessFactor, 0.12, win);`);
  };
  const N = 420, im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bm, N), M = new THREE.Matrix4(); let n = 0;
  const neon: { p: THREE.Vector3; n: THREE.Vector3; w: number; h: number; c: string }[] = [];
  for (let tries = 0; tries < 9000 && n < N; tries++) {
    const q = pts[Math.floor(rnd() * pts.length)], a = rnd() * 6.283, d = 26 + rnd() * rnd() * 420, w = 14 + rnd() * 22, dp = 14 + rnd() * 22, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d, h = (p.night > 0.5 ? 40 : 18) + rnd() * rnd() * 130;
    if (!clear(x, z, Math.hypot(w, dp) * 0.5 + 15, p.space ? -999 : gy + h)) continue;
    M.makeScale(w, h, dp).setPosition(x, p.space ? q.y - h * 0.7 : gy, z); im.setMatrixAt(n++, M);
    if (p.night > 0.5 && rnd() < 0.55) { const along = rnd() < 0.5, sx = Math.sign(q.x - x) || 1, sz = Math.sign(q.z - z) || 1; neon.push({ p: new THREE.Vector3(along ? x + sx * (w / 2 + 0.3) : x + (rnd() - 0.5) * w * 0.5, gy + 12 + rnd() * Math.min(60, h - 20), along ? z + (rnd() - 0.5) * dp * 0.5 : z + sz * (dp / 2 + 0.3)), n: along ? new THREE.Vector3(sx, 0, 0) : new THREE.Vector3(0, 0, sz), w: 2 + rnd() * 3, h: 7 + rnd() * 16, c: ['#ff5a1f', '#18c79a', '#ff2a3c', '#ffb04a', '#2f7dff'][Math.floor(rnd() * 5)] }); }
  }
  im.count = n; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g.add(im);
  if (neon.length) {
    const nm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), neon.length), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), c = new THREE.Color();
    neon.forEach((e, i) => { q.setFromUnitVectors(z, e.n); M.compose(e.p, q, new THREE.Vector3(e.w, e.h, 1)); nm.setMatrixAt(i, M); c.set(e.c).multiplyScalar(4.5); nm.setColorAt(i, c); }); nm.frustumCulled = false; g.add(nm);
  }
  // light gantries over the road every 90 m: near-field speed cues and a shimmer test (thin rails, small lamps)
  const posts: THREE.Matrix4[] = [], bars: THREE.Matrix4[] = [], f = track.makeFrame();
  for (let s = 45; s < track.length; s += 90) { track.frameAt(s, f); if (f.curl * f.width > 1 || (f.flags & 3) || f.u.y < 0.8) continue; const w = f.width / 2 + 1.4, R = new THREE.Matrix4().makeBasis(f.r, f.u, f.t.clone().negate()); for (const sd of [-1, 1]) posts.push(R.clone().scale(new THREE.Vector3(0.28, 9, 0.28)).setPosition(f.pos.clone().addScaledVector(f.r, sd * w).addScaledVector(f.u, 3.6))); posts.push(R.clone().scale(new THREE.Vector3(w * 2 + 0.28, 0.28, 0.5)).setPosition(f.pos.clone().addScaledVector(f.u, 8.1))); bars.push(R.clone().scale(new THREE.Vector3(w * 1.6, 0.08, 0.22)).setPosition(f.pos.clone().addScaledVector(f.u, 7.93))); }
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#30343a', roughness: 0.4, metalness: 0.7 }), posts.length); posts.forEach((m, i) => pm.setMatrixAt(i, m)); pm.castShadow = true; pm.receiveShadow = true; pm.frustumCulled = false; g.add(pm);
  const lm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.55).multiplyScalar(p.night > 0.1 ? 14 : 2) }), bars.length); bars.forEach((m, i) => lm.setMatrixAt(i, m)); lm.frustumCulled = false; g.add(lm);
  void engine; return g;
}

/** A clean low-poly wedge with clear coat, glass canopy, light signature and wheels: good enough to judge light and reflections. */
export class StandInCar implements CarVisual {
  group = new THREE.Group();
  anchors = { wheels: [0, 1, 2, 3].map(() => new THREE.Vector3()) as CarVisual['anchors']['wheels'], exhausts: [new THREE.Vector3(), new THREE.Vector3()], tail: [new THREE.Vector3(), new THREE.Vector3()] as CarVisual['anchors']['tail'] };
  private paint: THREE.MeshPhysicalMaterial; private tail: THREE.MeshBasicMaterial; private wheels: THREE.Object3D[] = []; private body = new THREE.Group(); private glow: THREE.Color;
  constructor(livery: Livery) {
    this.paint = new THREE.MeshPhysicalMaterial({ color: livery.base, roughness: 0.38, metalness: livery.finish === 'metallic' || livery.finish === 'pearl' ? 0.55 : 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
    const dark = new THREE.MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.35, metalness: 0.4 }), glass = new THREE.MeshPhysicalMaterial({ color: '#05070a', roughness: 0.06, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 });
    this.glow = new THREE.Color(livery.glow); this.tail = new THREE.MeshBasicMaterial({ color: this.glow.clone().multiplyScalar(5) });
    const loft = (rows: [z: number, halfW: number, y0: number, y1: number, topK: number][], mat: THREE.Material) => {
      const pos: number[] = [], idx: number[] = [], K = 14;
      rows.forEach(([z, w, y0, y1, k]) => { for (let i = 0; i <= K; i++) { const a = (i / K) * Math.PI, c = Math.cos(a), s = Math.sin(a), e = 0.55; const x = Math.sign(c) * Math.pow(Math.abs(c), e) * w * (1 - (1 - k) * Math.pow(s, 2)), y = y0 + (y1 - y0) * Math.pow(s, 0.62); pos.push(x, y, z); } });
      const W = K + 1; for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < K; i++) { const a = r * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
      for (const [r, f] of [[0, 1], [rows.length - 1, 0]] as const) { const o = r * W, c = pos.length / 3; let cy = 0; for (let i = 0; i <= K; i++) cy += pos[(o + i) * 3 + 1]; pos.push(0, cy / W, pos[o * 3 + 2]); for (let i = 0; i < K; i++) f ? idx.push(c, o + i + 1, o + i) : idx.push(c, o + i, o + i + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
    };
    const B = this.body;
    B.add(loft([[-2.15, 0.62, 0.20, 0.34, 0.9], [-1.95, 0.86, 0.16, 0.44, 0.9], [-1.3, 0.96, 0.15, 0.60, 0.88], [-0.5, 0.93, 0.15, 0.68, 0.86], [0.6, 0.95, 0.15, 0.76, 0.84], [1.4, 1.0, 0.17, 0.82, 0.86], [1.95, 0.97, 0.24, 0.80, 0.86], [2.12, 0.90, 0.34, 0.74, 0.9]], this.paint));
    B.add(loft([[-0.95, 0.42, 0.55, 0.64, 0.8], [-0.35, 0.60, 0.6, 0.98, 0.72], [0.25, 0.62, 0.6, 1.10, 0.70], [0.9, 0.56, 0.62, 1.0, 0.7], [1.55, 0.40, 0.66, 0.84, 0.7]], glass));
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sh = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; B.add(o); return o; };
    add(new THREE.BoxGeometry(1.9, 0.05, 3.6), dark, 0, 0.13, 0); add(new THREE.BoxGeometry(1.76, 0.04, 0.36), dark, 0, 1.0, 1.92); for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.04, 0.2, 0.3), dark, s * 0.62, 0.9, 1.88); add(new THREE.BoxGeometry(0.28, 0.035, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 8.5, 9) }), s * 0.62, 0.40, -2.02, false); }
    add(new THREE.BoxGeometry(1.62, 0.045, 0.03), this.tail, 0, 0.62, 2.12, false);
    const tire = new THREE.CylinderGeometry(0.36, 0.36, 0.30, 28).rotateZ(Math.PI / 2), rim = new THREE.TorusGeometry(0.235, 0.022, 6, 28).rotateY(Math.PI / 2), hub = new THREE.CylinderGeometry(0.22, 0.24, 0.31, 7).rotateZ(Math.PI / 2);
    const rubber = new THREE.MeshStandardMaterial({ color: '#0a0a0b', roughness: 0.85 }), metal = new THREE.MeshStandardMaterial({ color: '#8d9096', roughness: 0.3, metalness: 1 });
    [[-0.84, -1.32], [0.84, -1.32], [-0.86, 1.32], [0.86, 1.32]].forEach(([x, z]) => { const w = new THREE.Group(); const t = new THREE.Mesh(tire, rubber); t.castShadow = true; w.add(t, new THREE.Mesh(hub, metal)); const r = new THREE.Mesh(rim, this.tail); r.position.x = Math.sign(x) * 0.155; w.add(r); w.position.set(x, 0.36, z); this.group.add(w); this.wheels.push(w); });
    this.group.add(B);
  }
  update(c: VehicleState) {
    this.group.position.copy(c.pos); this.group.quaternion.copy(c.quat); this.body.rotation.set(c.pitch, 0, c.roll); this.body.position.y = c.heave; this.group.visible = true;
    this.wheels.forEach((w, i) => { w.rotation.set(-c.wheelSpin, 0, 0); if (i < 2) { w.rotation.order = 'YXZ'; w.rotation.y = -c.steerVis * 0.4; } });
    this.group.updateMatrixWorld(true); const m = this.group.matrixWorld;
    [[-0.84, -1.32], [0.84, -1.32], [-0.86, 1.32], [0.86, 1.32]].forEach(([x, z], i) => this.anchors.wheels[i].set(x, 0.0, z).applyMatrix4(m));
    this.anchors.exhausts[0].set(-0.35, 0.42, 2.16).applyMatrix4(m); this.anchors.exhausts[1].set(0.35, 0.42, 2.16).applyMatrix4(m); this.anchors.tail[0].set(-0.78, 0.62, 2.13).applyMatrix4(m); this.anchors.tail[1].set(0.78, 0.62, 2.13).applyMatrix4(m);
    this.tail.color.copy(this.glow).multiplyScalar(5 + 8 * c.boostVis + (c.input.brake > 0.1 ? 6 : 0));
  }
  setLivery() {} setEnvMap() {} setLod() {} dispose() {}
}
