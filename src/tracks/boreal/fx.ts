/** Air and light of the circuit: lamp light on whatever is near, steam, fire, spindrift, snow over the road, falling snow and diamond dust, shafts in the cathedral. */
import * as THREE from 'three';
import type { EnvContext, RaceState } from '../../core/types';
import { PREMULT } from '../../render/vfx/pools';
import type { Sites } from './props';

const WIND = new THREE.Vector2(0.55, 0.83).normalize();
const VH = /* glsl */`
#include <ag_common>
uniform sampler2D agNoiseTex; const vec2 WIND = vec2(${WIND.x.toFixed(4)}, ${WIND.y.toFixed(4)}); const vec3 AMBER = vec3(1.0, 0.47, 0.15);
vec3 forward() { return -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); }
`, HEAD = VH + '#include <ag_soft>\n';
const quad = (y0 = -1) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, y0, 0, 1, y0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };
const inst = (g: THREE.InstancedBufferGeometry, name: string, d: number[], n: number) => { g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(d), n)); g.instanceCount = d.length / n; };

export interface Fx { group: THREE.Group; update(dt: number, t: number, cam: THREE.Camera, race: RaceState | null): void; dispose(): void }

export function buildFx(ctx: EnvContext, sites: Sites, ice: Record<string, THREE.IUniform>): Fx {
  const S = ctx.shared, group = new THREE.Group(), mats: THREE.ShaderMaterial[] = [], low = ctx.quality === 'low', T = ctx.track; group.name = 'borealFx';
  const U = { agSceneDepth: S.agSceneDepth, agProjZ: S.agProjZ, agNoiseTex: S.agNoiseTex };
  const add = (name: string, g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, order: number, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}) => {
    const m = new THREE.ShaderMaterial({ ...PREMULT, name, vertexShader, fragmentShader, uniforms: { ...U, ...uniforms }, ...extra }), o = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; o.renderOrder = order; o.layers.set(1); mats.push(m); group.add(o); return o;
  };

  // ── light volumes: the depth buffer tells what is near a lamp ──
  { const g = quad(); inst(g, 'aP', sites.glow.flatMap((v) => v.slice(0, 4)), 4); inst(g, 'aK', sites.glow.flatMap((v) => [v[4], v[5]]), 2);
    add('borealGlow', g, VH + /* glsl */`
      attribute vec4 aP; attribute vec2 aK; varying vec4 vL; varying vec3 vR; varying vec3 vI;
      void main() {
        vec3 d = aP.xyz - cameraPosition; float D = length(d), r = aP.w, k = aK.x; float fade = smoothstep(420.0, 260.0, D); if (fade <= 0.0 || dot(d, forward()) < -r) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        if (aK.y > 0.5 && aK.y < 1.5) { float t = agTime.x * 9.0 + aP.x; k *= 0.80 + 0.12 * sin(t) + 0.10 * sin(t * 2.3 + 1.0) + 0.06 * sin(t * 5.1); }
        vec3 X = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), Y = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])); float grow = D > r * 1.2 ? D / sqrt(max(D * D - r * r, 1.0)) : 2.2;
        vec3 w = aP.xyz + (X * position.x + Y * position.y) * r * grow; vec4 c = projectionMatrix * viewMatrix * vec4(w, 1.0); vL = aP; vR = w - cameraPosition; vI = vec3(k * fade, aK.y, D); c.z = c.w * 0.0; gl_Position = c;
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z = gl_Position.w * 0.9999;
        #else
          gl_Position.z = -gl_Position.w * 0.9999;
        #endif
      }`, HEAD + /* glsl */`
      varying vec4 vL; varying vec3 vR; varying vec3 vI;
      void main() {
        vec3 rd = normalize(vR), F = forward(); float cz = dot(rd, F), z = agSceneZ(), t = z / max(cz, 0.05); vec3 P = cameraPosition + rd * t, q = vL.xyz - P; float d2 = dot(q, q), r2 = vL.w * vL.w; vec3 c = vec3(0.0); vec3 col = vI.y > 1.5 ? vec3(1.0, 0.80, 0.62) : AMBER;
        if (d2 < r2 && z < 2000.0) { vec3 dx = dFdx(P), dy = dFdy(P), n = normalize(cross(dx, dy)); if (dot(n, rd) > 0.0) n = -n; float w = 1.0 - d2 / r2, nl = max(0.0, dot(n, q) / sqrt(d2 + 1e-3) * 0.75 + 0.25); c += col * w * w * nl / (1.0 + d2 * 0.35) * 2.6; }
        // the lamp itself: a small halo in cold air
        float tl = dot(vL.xyz - cameraPosition, rd), m = length(cameraPosition + rd * tl - vL.xyz), px = vI.z * 2.0 / agRes.y, vis = smoothstep(-0.8, 0.4, t - tl + 0.4), h = exp(-m * 1.9) * 0.30 + 0.9 * exp(-m * m / (0.05 + px * px * 5.0)) * 0.6 + exp(-m * 0.75) * 0.05;
        c += col * h * vis * smoothstep(1.0, 0.7, m / vL.w) * 1.5; c *= vI.x * agFog(vL.xyz).a * smoothstep(0.6, 3.0, vI.z); gl_FragColor = vec4(c, clamp(agLuma(c) * 0.25, 0.0, 0.5));
      }`, 6, {}, { depthTest: false }); }

  // ── steam: tall cards with a lit and a shaded side ──
  { const g = quad(0), d: number[] = [], e: number[] = []; for (const [x, y, z, r] of sites.vents) { d.push(x, y, z, r); e.push(130, 34, Math.abs(x * 7.3 + z) % 10, 1); } for (const [x, y, z] of sites.chimneys) { d.push(x, y, z, 0.35); e.push(15, 3.2, Math.abs(x + z * 3.1) % 10, 0.7); }
    if (!low) for (let i = 0; i < 7; i++) { d.push(150, sites.vents[0][1] - 15.5, 52 - i * 17, 0.5); e.push(12, 3.6, i * 1.7, 0.6); }
    inst(g, 'aP', d, 4); inst(g, 'aQ', e, 4);
    add('borealSteam', g, VH + /* glsl */`
      attribute vec4 aP; attribute vec4 aQ; varying vec2 vU; varying vec3 vW; varying vec4 vQ; varying vec2 vS;
      void main() {
        float y = position.y; vec3 base = aP.xyz + vec3(WIND.x, 0.0, WIND.y) * aQ.x * (0.10 * y + 0.62 * y * y) + vec3(0.0, aQ.x * (y - 0.28 * y * y), 0.0); vec3 V = normalize(cameraPosition - aP.xyz), ax = normalize(vec3(WIND.x * (0.10 + 1.24 * y), 1.0 - 0.56 * y, WIND.y * (0.10 + 1.24 * y))), X = normalize(cross(ax, V));
        float w = aP.w * 1.25 + aQ.y * pow(y, 0.75); vW = base + X * position.x * w; vU = vec2(position.x, y); vQ = aQ; vS = vec2(dot(agSunDir.xyz, X), dot(agSunDir.xyz, ax)); vQ.w = aP.w / w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`, HEAD + /* glsl */`
      varying vec2 vU; varying vec3 vW; varying vec4 vQ; varying vec2 vS;
      float dens(vec2 u) {
        float y = u.y, t = agTime.x * 0.055 * 60.0 / (vQ.x + 30.0), s = vQ.y * 2.0 / vQ.x; vec2 q = vec2(u.x * s * 0.55 * (0.35 + y), pow(y, 0.8)) * 1.35 + vec2(vQ.z, -t * 1.6); vec4 a = texture(agNoiseTex, q * 0.55), b = texture(agNoiseTex, q * 1.7 + vec2(0.3, -t * 0.9)), c = texture(agNoiseTex, q * 4.3 + vec2(0.7, -t * 1.7));
        float n = a.r * 0.55 + b.r * 0.32 + c.g * 0.18, x = u.x + (a.g - 0.5) * 0.9 * smoothstep(0.0, 0.3, y); float body = 1.0 - x * x * 1.25; return clamp((body * 0.75 + n - 0.62 - y * 0.42) * 2.6, 0.0, 1.0);
      }
      void main() {
        float y = vU.y, d = dens(vU); if (d < 0.004) discard; vec2 st = vS * vec2(0.42, 0.075); float o = dens(vU + st) * 0.9 + dens(vU + st * 2.2) * 0.7, li = exp(-o * 1.5);
        float a = (1.0 - exp(-d * mix(3.4, 1.1, y))) * smoothstep(1.0, 0.55, y) * smoothstep(0.0, 0.012, y) * agSoft(vQ.y * 0.12 + 0.4); vec3 V = normalize(cameraPosition - vW); float fw = pow(max(dot(-V, agSunDir.xyz), 0.0), 6.0);
        vec3 c = agSunColor.rgb * (0.05 + 0.30 * li + 0.75 * fw * (1.0 - d * 0.6)) + agSky.rgb * 0.42 + agGround.rgb * 0.10; c = agApplyFog(c, vW); gl_FragColor = vec4(c * a, a);
      }`, 2); }

  // ── fire ──
  { const g = quad(0); inst(g, 'aP', sites.fires.flatMap((v) => [v[0], v[1] + 0.55, v[2], (v[0] * 3.7) % 9]), 4);
    add('borealFire', g, VH + 'attribute vec4 aP; varying vec3 vU; varying vec3 vW; void main() { vec3 V = cameraPosition - aP.xyz; vec3 X = normalize(vec3(V.z, 0.0, -V.x)); vW = aP.xyz + X * position.x * 0.62 + vec3(0.0, position.y * 1.75, 0.0); vU = vec3(position.xy, aP.w); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); if (dot(V, V) > 90000.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', HEAD + /* glsl */`
      varying vec3 vU; varying vec3 vW;
      void main() {
        float y = vU.y, t = agTime.x; vec2 q = vec2(vU.x * 0.42 + vU.z, y * 0.46 - t * 0.95); float n = texture(agNoiseTex, q * 0.75).r * 0.6 + texture(agNoiseTex, q * 1.9 + 0.3).g * 0.4; float x = vU.x + (n - 0.5) * 1.3 * y; float b = (1.0 - x * x * (1.0 + 5.0 * y * y)) * (1.25 - y) - 0.10 + (n - 0.55) * 1.5 * (0.3 + y);
        float a = smoothstep(0.10, 0.62, b) * smoothstep(0.0, 0.06, y) * smoothstep(1.0, 0.8, y); vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.62, 0.18), smoothstep(0.25, 1.0, b)) * (1.6 + 8.0 * smoothstep(0.3, 1.1, b)); c *= agFog(vW).a; gl_FragColor = vec4(c * a, a * 0.35);
      }`, 3); }

  // ── spindrift torn off the edges, streaming down wind ──
  if (sites.drift.length) { const g = quad(0), src = low ? sites.drift.filter((_, i) => i % 2 === 0) : sites.drift; inst(g, 'aP', src.flatMap((v) => v.slice(0, 3)), 3); inst(g, 'aQ', src.flatMap((v, i) => [v[3], v[4], (i * 0.618) % 1]), 3);
    add('borealDrift', g, VH + /* glsl */`
      attribute vec3 aP; attribute vec3 aQ; varying vec3 vU; varying vec3 vW; varying float vF;
      void main() {
        vec3 W = vec3(WIND.x, 0.0, WIND.y), V = cameraPosition - aP; float D = length(V); vF = smoothstep(900.0, 500.0, D) * smoothstep(6.0, 22.0, D) * (aQ.y < 3.2 ? 0.75 : 1.0); V /= D; vec3 Y = cross(V, W); Y = normalize(mix(vec3(0.0, 1.0, 0.0), Y * sign(Y.y + 1e-4), 0.35)); float x = position.x * 0.5 + 0.5;
        vW = aP + W * (x * aQ.x - 4.0) + Y * ((position.y - 0.28) * aQ.y * (0.35 + 1.1 * x)) + vec3(0.0, sin(agTime.x * 0.5 + aQ.z * 20.0) * 0.5 + x * aQ.y * 0.20, 0.0); vU = vec3(x, position.y, aQ.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); if (vF <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`, HEAD + /* glsl */`
      varying vec3 vU; varying vec3 vW; varying float vF;
      void main() {
        float t = agTime.x; vec2 q = vec2(vU.x * 1.1 - t * 0.42, vU.y * 0.9 + vU.x * 0.16) + vU.z * 7.0; vec4 a = texture(agNoiseTex, q * vec2(0.32, 0.42)), b = texture(agNoiseTex, q * vec2(0.8, 1.7) + vec2(-t * 0.13, 0.4)), c = texture(agNoiseTex, q * vec2(2.2, 5.0) + vec2(-t * 0.35, 0.1));
        float n = a.r * 0.5 + b.r * 0.35 + c.g * 0.25, gust = 0.55 + 0.45 * sin(t * 0.37 + vU.z * 31.0), y = vU.y - 0.30; float env = smoothstep(0.0, 0.05, vU.x) * smoothstep(1.0, 0.25, vU.x) * smoothstep(-0.30, 0.0, y) * smoothstep(0.70, 0.05, y + (a.g - 0.5) * 0.5);
        float d = clamp((n - 0.42) * 2.6, 0.0, 1.0) * env * gust; float al = d * 0.62 * vF * agSoft(3.5); vec3 V = normalize(cameraPosition - vW); float fw = pow(max(dot(-V, agSunDir.xyz), 0.0), 4.0); vec3 col = agSunColor.rgb * (0.14 + 0.8 * fw) + agSky.rgb * 0.45; col = agApplyFog(col, vW); gl_FragColor = vec4(col * al, al);
      }`, 4); }

  // ── the road surface: heated lanes with copper filaments, frost ribs between them that carry the marker lights, packed snow at the kerb, loose snow snaking across ──
  { const pos: number[] = [], uv: number[] = [], nor: number[] = [], gr: number[] = [], idx: number[] = [], z = T.features.zones, tag = (n: string) => z.find((q) => q.tag === n)!, cave = tag('cave'), pipe = tag('pipe'), gap = z.find((q) => q.kind === 'gap')!, grav = z.find((q) => q.kind === 'grav')!, f = T.makeFrame(), P = new THREE.Vector3(), Q = new THREE.Vector3(), COL = [-1, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 1], n = Math.floor(T.length / 4), at: number[] = [], up = new THREE.Vector3(), ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; let prev = -1;
    // short strips where the banking turns, long ones elsewhere
    for (let i = 0; i < n; i++) { const u = i * T.length / n; T.frameAt(T.wrap(u), f); up.copy(f.u); T.frameAt(T.wrap(u + 4), f); const k = Math.min(8, Math.max(1, Math.ceil(up.angleTo(f.u) / 0.012))); for (let j = 0; j < k; j++) at.push((i + j / k) * T.length / n); } at.push(T.length);
    for (const u of at) {
      const s = T.wrap(u); if ((s > gap.s0 - 26 && s < gap.s1 + 4) || (s > pipe.s0 - 10 && s < pipe.s1 + 10)) { prev = -1; continue; }
      T.frameAt(s, f); const base = pos.length / 3, inCave = ss(cave.s0 - 10, cave.s0 + 25, s) * (1 - ss(cave.s1 - 25, cave.s1 + 10, s)), g = ss(grav.s0 - 5, grav.s0 + 30, s) * (1 - ss(grav.s1 - 30, grav.s1 + 5, s)); for (const c of COL) { T.toWorld(s, c * (f.width / 2 - 0.02), 0.035, P, Q); pos.push(P.x, P.y, P.z); nor.push(Q.x, Q.y, Q.z); uv.push(c * f.width / 2, u, f.width / 2, inCave); gr.push(g); }
      if (prev >= 0) for (let k = 0; k < COL.length - 1; k++) idx.push(prev + k, prev + k + 1, base + k, base + k, prev + k + 1, base + k + 1); prev = base;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(uv, 4)); g.setAttribute('aG', new THREE.Float32BufferAttribute(gr, 1)); g.setIndex(idx);
    add('borealFrost', g, 'attribute vec4 aU; attribute float aG; varying vec4 vU; varying vec3 vW; varying vec3 vN; varying float vG; void main() { vU = aU; vG = aG; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', '#include <ag_sun>\n#include <ag_env>\nuniform sampler2D agNoiseTex; uniform sampler2D uIceN; const vec2 WIND = vec2(' + WIND.x.toFixed(4) + ', ' + WIND.y.toFixed(4) + '); const vec3 AMBER = vec3(1.0, 0.47, 0.15);' + /* glsl */`
      varying vec4 vU; varying vec3 vW; varying vec3 vN; varying float vG;
      void main() {
        vec3 N = normalize(vN), V = cameraPosition - vW; float D = length(V); V /= D; float x = vU.x, s = vU.y, hw = vU.z, cave = vU.w, a = abs(x), e = hw - a, t = agTime.x, fine = 1.0 / (1.0 + D * 0.06); vec2 fw = vec2(fwidth(x), fwidth(s)) + 1e-4;
        vec4 n = texture(agNoiseTex, vec2(x * 0.11, s / 61.0)), m = texture(agNoiseTex, vec2(x * 0.62, s / 27.0)), k = texture(agNoiseTex, vU.xy * vec2(1.7, 0.36)), kk = texture(agNoiseTex, vU.xy * vec2(3.1, 1.9)), ic = texture(uIceN, vU.xy / vec2(5.0, 8.0));
        // packed snow along the kerb, dragged out into streaks by the cars, grain down to centimetres
        float reach = 0.35 + 2.1 * smoothstep(0.40, 0.72, n.r), fl = 1.0 - e / reach + (m.r - 0.5) * 1.5 + (k.g - 0.5) * 0.9 * fine + (kk.r - 0.5) * 0.7 * fine, fr = smoothstep(0.30, 0.55 + 0.35 * (1.0 - fine), fl) * (0.62 + 0.38 * smoothstep(0.5, 1.4, fl)) * smoothstep(reach * 1.6, reach * 0.7, e);
        // ribs that are not heated: feathered frost, crystals growing out into the lanes
        float ln = hw * 0.36, ds = a - ln, rag = (m.g - 0.5) * 1.3 + (k.r - 0.5) * 1.7 * fine + (kk.g - 0.5) * 1.3 * fine - ic.b * 0.9 * fine, rib = 1.0 - smoothstep(0.62, 0.92 + 0.8 * (1.0 - fine), abs(ds) * (0.85 - 0.15 * cave) + rag), bloom = smoothstep(0.50, 0.78, n.b * 0.55 + m.b * 0.30 + k.b * 0.15 + 0.07 * cave) * mix(0.40, 0.62, cave);
        float seam = smoothstep(0.05 + fw.y, 0.02, abs(fract(s / 18.0) - 0.5) * 18.0) * min(1.0, 0.10 / fw.y), slab = agHash21(vec2(floor(s / 18.0 + 0.5), a < ln ? 0.0 : sign(x))), veil = max(max(rib, bloom), seam * 0.7) * (0.52 + 0.30 * k.b + 0.55 * ic.b * fine + 0.16 * kk.b);
        // loose snow on the wind
        vec2 w = vec2(dot(vW.xz, WIND), dot(vW.xz, vec2(-WIND.y, WIND.x))); w.y += (texture(agNoiseTex, w * vec2(0.006, 0.010) - vec2(t * 0.03, 0.0)).g - 0.5) * 1.6; float q1 = texture(agNoiseTex, w * vec2(0.0065, 0.060) - vec2(t * 0.11, 0.0)).r, q2 = texture(agNoiseTex, w * vec2(0.012, 0.21) - vec2(t * 0.24, 0.0)).g, q3 = texture(agNoiseTex, w * vec2(0.10, 0.95) - vec2(t * 0.62, 0.3)).r, q4 = texture(agNoiseTex, w * 0.0045 - vec2(t * 0.02, 0.0)).r;
        float sn = smoothstep(0.10, 0.62, q1 * 0.42 + q2 * 0.26 + q3 * 0.34 + (q4 - 0.5) * 1.5 - 0.40) * (1.0 - cave) * 0.30 * smoothstep(260.0, 60.0, D);
        float sh = D < 260.0 ? agSunShadow(vW, N) : 1.0; vec3 lit = (agSunColor.rgb * sh * 0.50 * (1.0 - cave) + agAmbient(N) * 1.7 + agFxDiffuse(vW, N, 0.3)) / AG_PI;
        float al = clamp(fr * smoothstep(300.0, 120.0, D) + sn, 0.0, 0.8), av = clamp(veil, 0.0, 1.0) * mix(0.38, 0.50, cave) * (1.0 - al) + 0.10 * slab * (1.0 - veil);
        vec3 c = vec3(0.80, 0.85, 0.91) * lit * al + (vec3(0.62, 0.78, 0.88) * lit + vec3(0.050, 0.170, 0.215) * cave) * av;
        // copper filaments under the glaze of the lanes
        float lc = a < ln ? x : a - (ln + hw) * 0.5, gx = abs(fract(lc / 0.92 + 0.5) - 0.5) * 0.92, pz = abs(fract(s / 18.0) - 0.5) * 18.0, fil = smoothstep(0.014 + fw.x * 0.6, 0.0, gx) * min(1.0, 0.036 / fw.x) * smoothstep(1.32, 1.28, abs(lc)) * smoothstep(0.35, 0.5, pz); vec3 em = AMBER * fil * (0.22 + 0.55 * slab) * (1.0 - veil * 0.7);
        // marker lights set into the ribs; along the wall-ride a pulse runs ahead of the cars
        float per = 8.0, id = floor(s / per), odd = step(0.5, fract(id * 0.5)), pulse = vG * pow(fract(s / 128.0 - t * 1.25), 7.0); vec2 q = vec2(ds, (fract(s / per) - 0.5) * per), r = max(vec2(0.12, 0.20), fw * 0.85), p = q / r; vec3 lc3 = mix(AMBER, vec3(0.50, 0.90, 1.0), cave * odd);
        em += lc3 * (exp(-dot(p, p)) * min(1.0, 0.024 / (r.x * r.y)) * 7.0 + exp(-dot(q, q) * 1.1) * 0.24 + exp(-dot(q, q) * 0.16) * 0.045) * (0.65 + 2.6 * pulse) * (1.0 - odd * (1.0 - cave));
        // the way ahead on the wall: slim arrows of light under the ice
        float sl = (fract(s / 32.0) - 0.5) * 32.0 + a * 0.80, d1 = min(abs(sl), min(abs(sl + 1.5), abs(sl + 3.0) + 0.05)); em += vec3(0.42, 0.86, 1.0) * vG * smoothstep(0.17 + fw.y * 0.8, 0.10, d1) * min(1.0, 0.34 / fw.y) * smoothstep(3.5, 3.35, a) * (0.16 + 1.7 * pulse) * (0.75 + 0.5 * k.r);
        // the glaze mirrors the ice
        float NoV = max(dot(N, V), 0.0); em += agEnvRadiance(reflect(-V, N), 0.12) * (0.03 + 0.97 * pow(1.0 - NoV, 5.0)) * (1.0 - clamp(av * 1.6 + al, 0.0, 1.0)) * mix(0.10, 0.75, cave);
        al = al + av; if (al + agLuma(em) < 0.003) discard; vec4 fg = agFog(vW); gl_FragColor = vec4((c + em) * fg.a + fg.rgb * al, al);
      }`, 1, { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod, uIceN: ice.uIceN }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }); }

  // ── the half-pipe is lined with ice ──
  { const pipe = T.features.zones.find((q) => q.tag === 'pipe')!, pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], f = T.makeFrame(), P = new THREE.Vector3(), N = new THREE.Vector3(), C = 28, step = 3, n = Math.floor((pipe.s1 - pipe.s0 + 60) / step);
    for (let i = 0; i <= n; i++) { const s = pipe.s0 - 30 + i * step; T.frameAt(s, f); const e = Math.min(1, Math.min(i, n - i) / 14); for (let k = 0; k <= C; k++) { const x = (k / C * 2 - 1) * (f.width / 2 - 0.02); T.toWorld(s, x, 0.03, P, N); pos.push(P.x, P.y, P.z); nor.push(N.x, N.y, N.z); uv.push(x, s, f.width / 2, e); } if (i) for (let k = 0; k < C; k++) { const b = i * (C + 1) + k, a = b - C - 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(uv, 4)); g.setIndex(idx); g.computeBoundingSphere();
    add('borealPipe', g, 'attribute vec4 aU; varying vec4 vU; varying vec3 vW; varying vec3 vN; void main() { vU = aU; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', '#include <ag_sun>\nuniform sampler2D agNoiseTex; uniform sampler2D uIceN; uniform sampler2D uIceB;' + /* glsl */`
      varying vec4 vU; varying vec3 vW; varying vec3 vN;
      void main() {
        vec3 V = cameraPosition - vW; float D = length(V); V /= D; vec3 N = normalize(vN); vec2 u = vU.xy / 12.0; vec4 n = texture(agNoiseTex, vU.xy / vec2(11.0, 48.0)), k = texture(agNoiseTex, vU.xy / 3.1);
        // clear blue ice, groomed: fine straight cuts, a few deep skate marks, rime towards the lip, lamps frozen in under the surface
        float side = smoothstep(0.20, 0.95, abs(vU.x) / vU.z), frost = smoothstep(0.58, 0.86, n.r * 0.50 + k.g * 0.24 + side * 0.36), wob = (n.g - 0.5) * 0.10, ga = vU.x * 2.6 + wob, gb = vU.x * 0.37 + wob * 2.0, fa = fwidth(ga), fb = fwidth(gb), ha = agHash11(floor(ga) + 31.0), hb = agHash11(floor(gb) + 7.0);
        float cut = smoothstep(0.30, 0.5, abs(fract(ga) - 0.5)) * (0.2 + 0.8 * ha) * smoothstep(0.55, 0.12, fa), deepc = smoothstep(0.5 - 0.045 - fb, 0.5, abs(fract(gb) - 0.5)) * step(0.45, hb) * smoothstep(0.30, 0.62, texture(agNoiseTex, vec2(hb * 9.0, vU.y / 90.0)).r);
        vec3 R = refract(-V, N, 1.0 / 1.31); vec4 p1 = texture(uIceN, u * 1.3 + R.xz * 0.05), p2 = texture(uIceB, u * vec2(0.7, 0.5) + R.xz * 0.11 + 0.4);
        vec3 deep = mix(vec3(0.020, 0.135, 0.245), vec3(0.075, 0.36, 0.49), side * 0.65 + p2.r * 0.45); deep *= 0.92 + 0.22 * cut; deep += p1.b * vec3(0.16, 0.30, 0.34) + p2.b * vec3(0.10, 0.22, 0.26); deep = mix(deep, vec3(0.56, 0.68, 0.76), max(frost * 0.62, deepc * 0.55));
        float sh = agSunShadow(vW, N), nl = max(dot(N, agSunDir.xyz), 0.0); vec3 c = deep / AG_PI * (agSunColor.rgb * sh * (nl * 0.42 + 0.06) + agAmbient(N) * 2.1 + agFxDiffuse(vW, N, 0.3)) + vec3(0.04, 0.24, 0.32) * agLuma(agSunColor.rgb) * sh * nl * 0.10;
        float ly = vU.y / 15.0, lx = abs(vU.x) - vU.z * 0.66; vec2 lq = vec2(lx, (fract(ly) - 0.5) * 15.0); float ld = dot(lq * vec2(1.0, 0.8), lq * vec2(1.0, 0.8)); c += vec3(1.0, 0.50, 0.17) * (exp(-ld * 0.55) * 0.55 + exp(-ld * 9.0) * 2.2 + 0.10 / (1.0 + ld * 0.35)) * (0.5 + 0.7 * p2.r + p1.b);
        float fr = pow(1.0 - max(dot(N, V), 0.0), 5.0); c += agSky.rgb * fr * 0.35; vec3 H = normalize(V + agSunDir.xyz); c += agSunColor.rgb * sh * pow(max(dot(N, H), 0.0), 180.0) * 1.2;
        float al = (0.62 + 0.20 * frost + 0.18 * side) * smoothstep(0.0, 1.0, vU.w) * smoothstep(0.25, 0.6, vU.w + (n.g - 0.5) * 0.8); c = agApplyFog(c, vW); gl_FragColor = vec4(c * al, al * 0.9);
      }`, 1, { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, uIceN: ice.uIceN, uIceB: ice.uIceB }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }).frustumCulled = true; }

  // ── fine snow and diamond dust in a box that travels with the camera ──
  const vel = { value: new THREE.Vector3() }, amount = { value: 1 }, last = new THREE.Vector3(1e9, 0, 0);
  { const g = quad(), n = low ? 500 : 1700, d = new Array<number>(n * 4); let q = 1234567; const rnd = () => { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; }; for (let i = 0; i < n * 4; i++) d[i] = rnd(); inst(g, 'aR', d, 4);
    add('borealSnow', g, VH + /* glsl */`
      attribute vec4 aR; uniform vec3 uVel; uniform float uAmount; varying vec2 vU; varying vec4 vC;
      void main() {
        bool dust = aR.w > 0.55; float box = dust ? 26.0 : mix(14.0, 46.0, fract(aR.w * 17.0)), t = agTime.x; vec3 cam = cameraPosition + forward() * box * 0.30; vec3 drift = dust ? vec3(WIND.x * 0.9, -0.12, WIND.y * 0.9) : vec3(WIND.x * 2.3, -0.75, WIND.y * 2.3); vec3 sway = vec3(sin(t * (0.6 + aR.x) + aR.y * 40.0), sin(t * 0.8 + aR.z * 30.0) * 0.4, cos(t * (0.5 + aR.z) + aR.x * 40.0)) * 0.4;
        vec3 p = cam + (fract((aR.xyz * box + drift * t * (0.8 + 0.4 * aR.y) + sway - cam) / box) - 0.5) * box, V = cameraPosition - p; float D = length(V); V /= D; float edge = smoothstep(0.5, 0.36, max(abs(p.x - cam.x), max(abs(p.y - cam.y), abs(p.z - cam.z))) / box) * smoothstep(0.7, 3.0, D);
        vec3 rel = (drift - uVel) * 0.0055; float L = length(rel), px = D * 2.0 / (projectionMatrix[1][1] * agRes.y), r = dust ? 0.0045 : 0.007 + 0.008 * aR.y, w = max(r, px * 0.62); vec3 dir = L > 1e-4 ? rel / L : vec3(0.0, 1.0, 0.0), X = normalize(cross(dir, V) + 1e-6); float fw = pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0);
        float tw = pow(abs(sin(t * (1.6 + 2.2 * aR.x) + aR.y * 60.0)), 24.0), a = edge * uAmount * min(1.0, r / w * 1.4) / (1.0 + L * 0.5 / w * 0.12); vec3 c = dust ? agSunColor.rgb * (0.25 + 1.6 * fw) * (0.10 + 2.2 * tw) : agSunColor.rgb * (0.10 + 0.42 * fw) + agSky.rgb * 0.85 + vec3(0.02);
        vC = vec4(c, a * (dust ? 0.9 : 0.75)); vU = position.xy; if (a < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } gl_Position = projectionMatrix * viewMatrix * vec4(p + X * position.x * w - dir * position.y * (L * 0.5 + w), 1.0);
      }`, 'varying vec2 vU; varying vec4 vC; void main() { float a = smoothstep(1.0, 0.15, length(vU)) * vC.a; gl_FragColor = vec4(vC.rgb * a, a * 0.5); }', 8, { uVel: vel, uAmount: amount }); }

  // ── light shafts through the two holes in the roof of the cathedral ──
  { const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; ig.setAttribute('position', g.attributes.position); 
    const beams = [-216.3, 152, -1933.7, 13, -246, 64, -1938, 24, -296.3, 148, -1981.7, 8.5, -284, 64, -1962, 16], can = T.features.zones.find((q) => q.tag === 'canyon')!, bf = T.makeFrame();
    for (const [ds, h, r] of [[95, 58, 6], [215, 66, 8], [330, 60, 5], [455, 70, 9], [560, 62, 6], [690, 66, 7]]) { T.frameAt(can.s0 + ds, bf); const q = bf.pos; beams.push(q.x + 0.43 * 46, q.y + h, q.z - 0.90 * 46, r, q.x - 0.43 * 9, q.y - 1, q.z + 0.90 * 9, r * 1.9); }
    const raw = new THREE.InstancedInterleavedBuffer(new Float32Array(beams), 8); ig.setAttribute('aA', new THREE.InterleavedBufferAttribute(raw, 4, 0)); ig.setAttribute('aB', new THREE.InterleavedBufferAttribute(raw, 4, 4)); ig.instanceCount = beams.length / 8;
    const o = add('borealShafts', ig, VH + 'attribute vec4 aA; attribute vec4 aB; varying vec3 vW; varying vec4 vA; varying vec4 vB; void main() { float y = position.y; vec3 c = mix(aB.xyz, aA.xyz, y); if (distance((aA.xyz + aB.xyz) * 0.5, cameraPosition) > 260.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vW = c + vec3(position.x, 0.0, position.z) * mix(aB.w, aA.w, y) * 1.25; vA = aA; vB = aB; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }', HEAD + /* glsl */`
      varying vec3 vW; varying vec4 vA; varying vec4 vB;
      void main() { // from the far wall of the beam towards the eye, stopped by the scene
        vec3 rd = normalize(vW - cameraPosition), ax = vA.xyz - vB.xyz; float far = min(length(vW - cameraPosition), agSceneZ() / max(dot(rd, forward()), 0.05)), H = ax.y; float s = 0.0, j = agDither(gl_FragCoord.xy); const int N = 8; float len = min(far, 90.0), t0 = far - len;
        for (int i = 0; i < N; i++) { vec3 p = cameraPosition + rd * (t0 + len * (float(i) + j) / float(N)); float y = (p.y - vB.y) / H; if (y < 0.0 || y > 1.0) continue; vec2 c = vB.xz + ax.xz * y; float r = mix(vB.w, vA.w, y), q = length(p.xz - c) / r; float n = texture(agNoiseTex, vec2(atan(p.z - c.y, p.x - c.x) * 0.45, y * 0.05 + agTime.x * 0.002)).b * 0.9 + texture(agNoiseTex, p.xz * 0.02 + vec2(agTime.x * 0.004, p.y * 0.012)).r * 0.5; s += smoothstep(1.0, 0.45, q) * (0.35 + 0.65 * y) * (0.25 + n); }
        s *= len / float(N); bool cat = vA.y > 140.0 && vA.w > 8.0 && vB.y < 64.5; float a = 1.0 - exp(-s * (cat ? 0.024 : 0.012)); vec3 c = cat ? vec3(0.62, 0.90, 1.02) * 1.65 + vec3(0.70, 0.38, 0.26) * smoothstep(0.2, 1.0, (vW.y - vB.y) / H) : mix(vec3(0.42, 0.72, 0.95), vec3(1.30, 0.66, 0.46), smoothstep(0.05, 0.75, (vW.y - vB.y) / H)) * 0.95; gl_FragColor = vec4(c * a, a * 0.35);
      }`, 5, {}, { side: THREE.BackSide, depthTest: false }); o.name = 'shafts'; }

  const cave = T.features.zones.find((q) => q.tag === 'cave')!, can = T.features.zones.find((q) => q.tag === 'canyon')!; const p = new THREE.Vector3(), shafts = group.getObjectByName('shafts')!;
  return {
    group,
    update(dt, _t, cam, race) {
      p.setFromMatrixPosition(cam.matrixWorld); if (last.x < 1e8 && dt > 1e-4) { vel.value.subVectors(p, last).divideScalar(dt); if (vel.value.lengthSq() > 40000) vel.value.set(0, 0, 0); } last.copy(p);
      const s = race ? race.cars[race.playerIndex].s : 0, inside = s > cave.s0 + 15 && s < cave.s1 - 5; amount.value += ((inside ? 0.12 : 1) - amount.value) * Math.min(1, dt * 3); shafts.visible = p.distanceToSquared(_c) < 160 * 160 || (s > can.s0 - 260 && s < can.s1);
    },
    dispose() { mats.forEach((m) => m.dispose()); group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); },
  };
}
const _c = new THREE.Vector3(-250.3, 88, -1941.7);
