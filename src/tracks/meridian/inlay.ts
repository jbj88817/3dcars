/**
 * Stone inlays of the circuit: warm outer courses with a wave edge, two ribbons that braid along the racing line, sector names,
 * coloured panels and expansion joints. One skin just above the road that MULTIPLIES what is there, so the engine's light,
 * shadows, rubber and reflections stay as they are. One draw call: the index buffer is ordered along the lap and only the part
 * around the camera is drawn.
 */
import * as THREE from 'three';
import type { TrackRuntime } from '../../core/types';
import { ROAD } from './look';
import type { Station } from './place';

const STEP = 3, COLS = 10;
const lin = (h: string) => new THREE.Color(h), base = lin(ROAD.base);
/** Colour of the finished stone, as a factor on the road's own colour. */
const stone = (h: string) => { const c = lin(h); return [c.r / base.r, c.g / base.g, c.b / base.b]; };
const v3 = (h: string) => `vec3(${stone(h).map((v) => v.toFixed(4)).join(', ')})`;

/** Look of a sector from its start on: colour of the outer course, waves / blades / ribbons / panels. */
interface Sector { at: number; course: string; wave: number; blade: number; ribbon: number; panel: number }

const VERT = /* glsl */`
attribute vec4 aW, aC, aM, aT; varying vec3 vP, vN; varying vec2 vS; varying vec4 vW, vC, vM, vT;
void main() {
  vS = uv; vW = aW; vC = aC; vM = aM; vT = aT; vN = normal;
  vec3 v = cameraPosition - position; vP = position + v * 0.0012; // towards the camera along the line of sight: never fights with the road's own mesh
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;

const FRAG = /* glsl */`
#include <ag_common>
varying vec3 vP, vN; varying vec2 vS; varying vec4 vW, vC, vM, vT; uniform sampler2D tRoad; uniform vec3 uPer; uniform vec2 uPearl;
#define box(d, w, f) clamp(((w) - abs(d)) / (f) + 0.5, 0.0, 1.0)
const vec3 CORAL = ${v3('#e4583a')}, TEAL = ${v3('#0d6f79')}, INK = ${v3('#16434c')}, SAND = ${v3('#cc9a72')}, PALE = ${v3('#e2d8c6')}, BRASS = ${v3('#e9b265')};
void main() {
  if (vM.w < 0.004) discard;
  float x = vS.x, s = vS.y, hw = vW.x, e = hw - abs(x), fx = max(fwidth(x), 1e-4), fs = max(fwidth(s), 1e-4), fe = fx + fs * 0.25; vec3 c = vec3(1.0);
  float inside = clamp((e - 2.46) / fx + 0.5, 0.0, 1.0); if (inside <= 0.0) discard;
  // the road's own panel grid: tone differs from panel to panel, a few are cast in coloured stone, some carry a rising sun
  float cols = max(2.0, floor(2.0 * hw / 5.2)), cw = 2.0 * hw / cols, cx = (x + hw) / cw, ci = floor(cx), ps = s / uPer.x + (mod(ci, 2.0) < 0.5 ? 0.0 : 0.5), pi = floor(ps);
  float id = agHash21(vec2(ci + 7.0, mod(pi, 977.0) + 3.0)), id2 = agHash11(id * 57.0 + 0.3); vec2 q = vec2(fract(cx) - 0.5, fract(ps)) * vec2(cw, uPer.x);
  c *= 1.0 + (id - 0.5) * 0.20; c = mix(c, c * mix(PALE, SAND, step(0.45, id2)), step(id, 0.20) * vM.z * 0.8);
  c *= mix(vec3(1.0), vec3(0.84, 0.92, 1.10), smoothstep(uPearl.x, uPearl.x + 60.0, s) * smoothstep(uPearl.y, uPearl.y - 60.0, s)); // the Shell takes the low sun squarely: cooler, paler stone
  // outer course
  float w1 = sin(s * uPer.y), eb = 5.05 + (0.62 * w1 + 0.20 * sin(s * uPer.y * 2.0 + 0.8)) * vM.x, d = e - eb, course = clamp(-d / fe + 0.5, 0.0, 1.0);
  vec3 cc = vC.rgb * 2.0 * (1.0 + (agHash21(vec2(floor(s / 1.6 + 0.5 * step(0.0, x)), sign(x) + 2.0)) - 0.5) * 0.10);
  cc = mix(cc, cc * vec3(0.52, 0.50, 0.50), box(d + 0.52, 0.07, fe) * 0.8 + box(d + 0.92, 0.05, fe) * 0.65 + box(d + 1.30, 0.035, fe) * 0.5);
  float bl = abs(fract((s + e * 1.5) / 4.6) - 0.5) * 4.6; cc = mix(cc, CORAL * 0.95, box(bl, 0.62, fs + fx * 1.5) * vM.y * step(e, eb - 1.0));
  c = mix(c, cc, course);
  c = mix(c, TEAL, box(d - 0.10, 0.085, fe)); c = mix(c, BRASS, box(d - 0.36, 0.03, fe) * 0.8);
  // ribbons: coral over teal, cut slantwise into long strides
  float rb = vC.a * (1.0 - course), t1 = x - vW.y, t2 = x - vW.z, fr = fx + fs * 0.12, cut = smoothstep(0.0, 1.0, (abs(fract((s - abs(t1) * 1.4) / 19.2) - 0.5) * 19.2 - 0.16) / fs + 0.5);
  float r2 = box(t2, 0.34, fr) + box(abs(t2) - 0.56, 0.05, fr); c = mix(c, TEAL, r2 * rb);
  float gap = box(t1, 0.86, fr); c = mix(c, vec3(1.0), gap * rb * step(0.01, r2)); c = mix(c, CORAL, (box(t1, 0.46, fr) * cut + box(abs(t1) - 0.68, 0.05, fr)) * rb);
  // rising sun set into some panels, facing the driver
  if (id > 0.952 && vM.z > 0.5) { float r = length(q - vec2(0.0, 0.10)), fq = fx + fs * 0.5, k = min(cw * 0.42, 2.3); float up = step(0.10, q.y) * (1.0 - course) * (1.0 - r2 * rb); c = mix(c, CORAL, clamp((k * 0.44 - r) / fq + 0.5, 0.0, 1.0) * up); c = mix(c, TEAL, (box(r - k * 0.62, 0.10, fq) + box(r - k * 0.80, 0.07, fq) + box(r - k * 0.96, 0.05, fq)) * up); }
  // expansion joints: a toothed gap between two brass lips
  float ds = (fract(s / uPer.z + 0.5) - 0.5) * uPer.z, th = (abs(fract(x / 0.64) - 0.5) - 0.25) * 0.75;
  c = mix(c, vec3(0.60, 0.56, 0.54), box(ds, 0.62, fs)); c = mix(c, vec3(0.10), box(ds - th * step(fs, 0.35), 0.075, fs)); c = mix(c, BRASS * 0.9, box(abs(ds) - 0.62, 0.045, fs));
  // name of the sector
  if (vT.w > 0.999) { float g = texture2D(tRoad, vec2(vT.x, 1.0 - (vT.z + 1.0 - vT.y) / 8.0)).r * step(abs(vT.x - 0.5), 0.5) * step(abs(vT.y - 0.5), 0.5); c = mix(c, INK, smoothstep(0.3, 0.7, g)); }
  float k = vM.w * inside * (1.0 - 0.45 * pow(1.0 - max(dot(normalize(vN), normalize(cameraPosition - vP)), 0.0), 5.0)) * agFog(vP).a;
  gl_FragColor = vec4(mix(vec3(1.0), c, k), 1.0);
}`;

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Inlay {
  readonly mesh: THREE.Mesh; private rows: number; private step: number; private perRow = COLS * 6;
  constructor(private T: TrackRuntime, S: Station, tex: THREE.Texture) {
    const L = T.length, n = Math.round(L / STEP), st = L / n, W = COLS + 1, N = (n + 1) * W, f = T.makeFrame(), p = new THREE.Vector3(), nn = new THREE.Vector3(); this.rows = n; this.step = st;
    const pos = new Float32Array(N * 3), nor = new Int8Array(N * 4), uv = new Float32Array(N * 2), aW = new Float32Array(N * 4), aT = new Float32Array(N * 4), aC = new Uint8Array(N * 4), aM = new Uint8Array(N * 4);
    const sec: Sector[] = [
      { at: S('shellOut', -20) - L, course: '#c07a52', wave: 0.9, blade: 0, ribbon: 1, panel: 1 },          // boulevard: terracotta
      { at: S('t1', -70), course: '#c07a52', wave: 0.2, blade: 1, ribbon: 1, panel: 1 },
      { at: S('t1x', 10), course: '#3f8f92', wave: 0.8, blade: 0, ribbon: 1, panel: 1 },                     // esses: lagoon
      { at: S('helixIn', 0), course: '#c98a5c', wave: 0.1, blade: 1, ribbon: 1, panel: 1 },                  // round the spire: amber blades
      { at: S('helixOut', 20), course: '#2f8288', wave: 1, blade: 0, ribbon: 1, panel: 1 },                  // downhill to the harbour
      { at: S('jump.land', 0), course: '#c07a52', wave: 0.5, blade: 0, ribbon: 1, panel: 1 },
      { at: S('deepX', 0), course: '#3f8f92', wave: 0.8, blade: 0, ribbon: 0.6, panel: 0.4 },
      { at: S('out', 0), course: '#d0744c', wave: 0.1, blade: 1, ribbon: 1, panel: 1 },                      // arena: coral blades
      { at: S('hairX', 0), course: '#7f9a63', wave: 0.9, blade: 0, ribbon: 1, panel: 1 },                    // gardens: moss
      { at: S('split', 0), course: '#c07a52', wave: 0.8, blade: 0, ribbon: 1, panel: 1 },
      { at: S('h1', -60), course: '#c98a5c', wave: 0.2, blade: 1, ribbon: 1, panel: 1 },
      { at: S('h2', 0), course: '#2f8288', wave: 1, blade: 0, ribbon: 1, panel: 1 },                         // causeway
      { at: S('shellIn', 0), course: '#3f8f92', wave: 1, blade: 0, ribbon: 1, panel: 0 },                    // mother of pearl
      { at: S('shellOut', -20), course: '#c07a52', wave: 0.9, blade: 0, ribbon: 1, panel: 1 },
    ];
    const words: [number, number, number, number][] = [[S('start', 190), 0, 15.5, 17], [S('t1x', 62), 1, 13, 16], [S('helixIn', -38), 2, 13, 16], [S('crest', 84), 3, 14, 17], [S('hairA', -50), 7, 15.5, 17], [S('hairX', 58), 4, 13, 16], [S('home', 30), 0, 14.5, 17], [S('h2', 60), 5, 14, 16], [S('causeX', 58), 6, 13, 16]];
    // racing line, evened out over 50 m; the ribbons cross it like a braid
    const line = new Float32Array(n), ev = new Float32Array(n), k = Math.round(24 / st); for (let i = 0; i < n; i++) line[i] = T.line(i * st, 100).x;
    let acc = 0; for (let j = -k; j <= k; j++) acc += line[(j + n) % n]; for (let i = 0; i < n; i++) { ev[i] = acc / (2 * k + 1); acc += line[(i + k + 1) % n] - line[(i - k + n) % n]; }
    const turns = Math.round(L / 210), cur = new Float32Array(6), i0 = S('split', 8), i1 = S('splitX', 2), gl0 = S('deep', -6), gl1 = S('deepX', -4), j0 = S('jump.lip', -26), j1 = S('jump.land', 1), st0 = S('start');
    for (let i = 0; i <= n; i++) {
      const s = i * st, q = i === n ? 0 : i; T.frameAt(q * st, f); const hw = f.width / 2; let a = 0; while (a + 1 < sec.length && s > sec[a + 1].at) a++;
      const A = sec[a], B = sec[Math.max(0, a - 1)], t = smooth(0, 36, s - A.at), ca = stone(A.course), cb = stone(B.course); for (let c = 0; c < 3; c++) cur[c] = cb[c] + (ca[c] - cb[c]) * t; const m = (x: number, y: number) => y + (x - y) * t;
      const ph = (i / n) * turns * Math.PI * 2, lim = hw - 6.4, isl = smooth(i0 - 40, i0, s) * smooth(i1 + 40, i1, s), lane = (hw + 2.25) / 2, clamp = (v: number) => Math.max(-lim, Math.min(lim, v));
      let c1 = clamp(ev[q] * 0.8 + 3.1 * Math.cos(ph)), c2 = clamp(ev[q] * 0.8 - 3.1 * Math.cos(ph) + 0.6 * Math.sin(ph)); c1 += (-lane - c1) * isl; c2 += (lane - c2) * isl;
      let word = -1, near = 1; for (let w = 0; w < words.length; w++) { const d = s - words[w][0]; near = Math.min(near, 1 - smooth(-12, -5, d) * smooth(words[w][3] + 12, words[w][3] + 5, d)); if (d > -2 * st && d < words[w][3] + 2 * st) word = w; }
      const grid = 1 - smooth(st0 - 96, st0 - 84, s) * smooth(st0 + 16, st0 + 5, s), show = (1 - smooth(gl0 - 5, gl0, s) * smooth(gl1 + 5, gl1, s)) * (s > j0 && s < j1 ? 0 : 1);
      for (let j = 0; j < W; j++) {
        const o = i * W + j, x = (j / COLS - 0.5) * 2 * (hw - 2.3); T.toWorld(q * st, x, 0.012, p, nn); p.toArray(pos, o * 3); nor[o * 4] = nn.x * 127; nor[o * 4 + 1] = nn.y * 127; nor[o * 4 + 2] = nn.z * 127; uv[o * 2] = x; uv[o * 2 + 1] = s;
        aW[o * 4] = hw; aW[o * 4 + 1] = c1; aW[o * 4 + 2] = c2; for (let c = 0; c < 3; c++) aC[o * 4 + c] = Math.min(255, cur[c] * 127.5); aC[o * 4 + 3] = 255 * m(A.ribbon, B.ribbon) * near * grid;
        aM[o * 4] = 255 * m(A.wave, B.wave); aM[o * 4 + 1] = 255 * m(A.blade, B.blade) * grid; aM[o * 4 + 2] = 255 * m(A.panel, B.panel) * grid * near; aM[o * 4 + 3] = 255 * show;
        if (word >= 0) { const [ws, row, ww, wl] = words[word]; aT[o * 4] = x / ww + 0.5; aT[o * 4 + 1] = (s - ws) / wl; aT[o * 4 + 2] = row; aT[o * 4 + 3] = 1; }
      }
    }
    // two laps of indices, so any stretch of the lap is one range
    const idx = new Uint32Array(n * this.perRow * 2); let w = 0; for (let lap = 0; lap < 2; lap++) for (let i = 0; i < n; i++) for (let j = 0; j < COLS; j++) { const a = i * W + j, b = a + W; idx[w++] = a; idx[w++] = a + 1; idx[w++] = b; idx[w++] = a + 1; idx[w++] = b + 1; idx[w++] = b; }
    const g = new THREE.BufferGeometry(), at = (k2: string, a: THREE.TypedArray, z: number, norm = false) => g.setAttribute(k2, new THREE.BufferAttribute(a, z, norm)); at('position', pos, 3); at('normal', nor, 4, true); at('uv', uv, 2); at('aW', aW, 4); at('aT', aT, 4); at('aC', aC, 4, true); at('aM', aM, 4, true); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const per = (m: number) => L / Math.max(1, Math.round(L / m)), m = new THREE.ShaderMaterial({ name: 'mbInlay', vertexShader: VERT, fragmentShader: FRAG, uniforms: { tRoad: { value: tex }, uPearl: { value: new THREE.Vector2(S('shellIn', 10), S('shellOut', 10)) }, uPer: { value: new THREE.Vector3(per(6.4), (Math.PI * 2) / per(26), per(57.6)) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'mb.inlay'; this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.renderOrder = -30; this.update(0);
  }
  /** Draws from 150 m behind the station to 850 m ahead. */
  update(s: number) { const r = Math.floor(this.T.wrap(s - 150) / this.step) % this.rows; this.mesh.geometry.setDrawRange(r * this.perRow, Math.round(1000 / this.step) * this.perRow); }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
