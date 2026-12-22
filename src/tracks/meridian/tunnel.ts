/** The glass tunnel under the bay: tube, ribs, coral gardens, fish, whale, light shafts. */
import * as THREE from 'three';
import type { EnvContext } from '../../core/types';
import { PREMULT } from '../../render';
import { Batch, IVORY, LAMP, Sweeper, geometry, type Kit } from './kit';
import { KIT_VERT } from './glsl';
import { swarm } from './life';
import { rng, type World } from './place';
import { TUBE_R, TUBE_Y, fbm2 } from './site';

const V = THREE.Vector3;
const CAUSTIC = /* glsl */`float caustic(vec2 p, float t) { float s = 0.0; for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 1.0 : 1.63) + vec2(t * 0.21, -t * 0.17) * (i == 0 ? 1.0 : -1.3); vec2 w = vec2(agNoise(q * 0.8 + 7.0), agNoise(q * 0.8 + 19.0)) * 1.7; float n = abs(agNoise(q + w + t * 0.15) - 0.5) * 2.0; s += pow(1.0 - n, 7.0); } return s; }`;

/** Corals, kelp, rock, whale, manta. Instance colour = tint, w = kind + warmth (light from the tunnel). */
const REEF_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
uniform sampler2D agNoiseTex;
varying vec3 vW; varying vec3 vN; varying vec2 vU; varying float vAo; varying vec3 vL; flat varying float vMat; flat varying float vTag; flat varying vec4 vI;
${CAUSTIC}
void main() {
  if (vMat == 20.0 && vTag > 0.98) { vec2 q = vec2(atan(vU.x, vU.y) * 9.0, length(vU) * 11.0) + 0.6 * vec2(agNoise(vU * 9.0), agNoise(vU * 9.0 + 5.0)); vec2 f = abs(fract(q) - 0.5); if (max(f.x, f.y) < 0.30 && length(vU) > 0.12) discard; }
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float warm = fract(vI.w), dep = max(-vW.y, 0.0); vec4 n = texture(agNoiseTex, vec2(vL.x + vL.z, vL.y) * 0.22);
  vec4 n2 = texture(agNoiseTex, vec2(vL.x - vL.z, vL.y) * 1.7 + vU * 0.05); float pol = smoothstep(0.35, 0.65, n2.r * 0.6 + n2.g * 0.4); vec3 a = vI.rgb * vI.rgb * (0.75 + 0.5 * n.r) * mix(0.55, 1.25, pol); if (vMat == 19.0) a = mix(mix(vec3(0.22, 0.18, 0.18), vec3(0.40, 0.33, 0.30), n2.g), vI.rgb * 0.6, smoothstep(0.48, 0.66, n.g + N.y * 0.2)); if (vMat == 5.0) a = mix(vec3(0.07, 0.085, 0.02), vec3(0.24, 0.20, 0.05), n.r + vL.y * 0.05);
  if (vMat == 20.0) a = mix(a, vec3(1.0, 0.85, 0.75), smoothstep(0.75, 1.0, vL.y * 0.35 + n.b * 0.3) * 0.35);
  if (vMat == 21.0) { float belly = smoothstep(0.25, -0.35, N.y); a = mix(vec3(0.045, 0.075, 0.095), vec3(0.58, 0.62, 0.60), belly * (0.75 + 0.25 * sin(vL.x * 14.0)) * step(vTag, 0.99)); a *= 0.8 + 0.5 * n.r; }
  float ca = caustic(vW.xz * 0.33 + vW.y * 0.1, agTime.x * 1.6) * smoothstep(-0.1, 0.7, N.y); vec3 down = vec3(0.12, 0.66, 0.70) * exp(-dep * 0.016);
  vec3 c = a * down * (0.42 + 0.35 * N.y + 1.1 * ca) * (0.4 + 0.6 * vAo) + a * vec3(1.0, 0.72, 0.48) * warm * 0.95 * (0.5 + 0.5 * vAo);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0); c += vec3(0.05, 0.32, 0.34) * rim * 0.35; gl_FragColor = vec4(c, 0.0);
}
`;
const TUBE_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
varying vec3 vW; varying vec3 vN; varying vec2 vU;
${CAUSTIC}
void main() {
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float nv = dot(N, V), F = 0.03 + 0.97 * pow(1.0 - nv, 5.0);
  vec2 fw = fwidth(vU); float pane = max(agLine((fract(vU.x / 4.0 + 0.5) - 0.5) * 4.0, 0.035, fw.x), agLine((fract(vU.y / 5.8 + 0.5) - 0.5) * 5.8, 0.03, fw.y));
  float ca = caustic(vec2(vU.x, vU.y) * 0.42, agTime.x * 1.7) * smoothstep(-0.2, 0.7, normalize(vN).y);
  vec3 c = agEnvRadiance(reflect(-V, N), 0.16) * F * 0.9 + vec3(0.10, 0.62, 0.60) * ca * 0.055 + vec3(0.55, 0.85, 0.80) * pane * 0.10; float a = clamp(F * 0.65 + pane * 0.30 + ca * 0.03, 0.0, 0.85); vec4 f = agFog(vW); gl_FragColor = vec4(c * f.a + f.rgb * a, a);
}
`;
const SHAFT = { v: /* glsl */`
#include <ag_common>
attribute vec4 iA; attribute vec4 iB; varying vec2 vU; varying vec3 vW; flat varying vec4 vB;
void main() { vec3 ax = normalize(vec3(0.62, 0.68, -0.39)), o = iA.xyz, s = normalize(cross(ax, cameraPosition - o)); vec3 w = o + ax * (uv.y * iA.w) + s * (uv.x - 0.5) * iB.x * (1.0 + 0.8 * (1.0 - uv.y)); vU = uv; vW = w; vB = iB; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`, f: /* glsl */`
#include <ag_common>
#include <ag_soft>
varying vec2 vU; varying vec3 vW; flat varying vec4 vB;
void main() { float e = 1.0 - abs(vU.x - 0.5) * 2.0, n = agNoise(vec2(vU.x * 5.0 + vB.y * 31.0, agTime.x * 0.35 + vB.y * 9.0)) * agNoise(vec2(vU.x * 13.0 - agTime.x * 0.2, vB.y * 17.0)); float a = e * e * (3.0 - 2.0 * e) * n * smoothstep(0.0, 0.35, vU.y) * smoothstep(1.0, 0.85, vU.y) * agSoft(4.0) * smoothstep(3.0, 14.0, length(cameraPosition - vW)); gl_FragColor = vec4(vec3(0.30, 0.95, 0.86) * a * 0.55 * agFog(vW).a, a * 0.05); }` };
const SNOW = { v: /* glsl */`
#include <ag_common>
attribute vec3 seed; varying float vA; void main() { vec3 B = vec3(46.0, 24.0, 46.0), p = mod(seed * B + vec3(agTime.x * 0.3, -agTime.x * 0.25, 0.1 * agTime.x) - cameraPosition, B) - B * 0.5 + cameraPosition; float d = length(p - cameraPosition); vA = smoothstep(23.0, 12.0, d) * smoothstep(4.0, 8.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_PointSize = clamp(agRes.y * 0.05 * (0.5 + seed.x) / d, 1.0, 5.0); }`, f: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.2, r) * vA * 0.35; gl_FragColor = vec4(vec3(0.35, 0.75, 0.70) * a, a * 0.5); }' };
const GLOW = { v: 'varying vec2 vU; varying vec3 vW; void main() { vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', f: 'uniform float uK; varying vec2 vU; void main() { float r = length(vU - 0.5) * 2.0, a = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * a * a * 1.6 * uK, a * 0.25 * uK); }' };

export function buildTunnel(ctx: EnvContext, w: World, kit: Kit, group: THREE.Group, ribs: THREE.Group) {
  const { T, S, site } = w, [, t1, t2] = site.tun, R = rng(31), fr = T.makeFrame(), U = { agEnv: ctx.shared.agEnv, agEnvLod: ctx.shared.agEnvLod, agNoiseTex: ctx.shared.agNoiseTex, agSceneDepth: ctx.shared.agSceneDepth, agProjZ: ctx.shared.agProjZ }, own: (THREE.Material | THREE.BufferGeometry)[] = [], hi = w.density;
  // ───── ribs and stringers (visible from outside too) ─────
  const rings = new Batch('rings', kit, { layer: 0, shadow: true }); w.each(t1 + 8, t2 - 6, 8.6, (s) => rings.put('ring', w.at(s, 0, 0, { lean: true }), new THREE.Vector4(1, 1, 1, 0.5), 44)); rings.build(ribs);
  const sw = new Sweeper(T), arc = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return [Math.cos(a) * r, TUBE_Y + Math.sin(a) * r] as const; };
  for (const d of [-14, 30, 60, 90, 120, 150, 194]) sw.run(t1 + 2, t2 - 2, 4, () => [0, 1, 2, 3].map((k) => { const [x, h] = arc(d + [-0.7, 0.7, 0.7, -0.7][k], TUBE_R - [0.02, 0.02, 0.32, 0.32][k]); return { x, h, m: IVORY }; }).concat([{ x: arc(d - 0.7, TUBE_R - 0.02)[0], h: arc(d - 0.7, TUBE_R - 0.02)[1], m: IVORY }]), 150);
  for (const sd of [-1, 1]) { sw.run(t1 + 2, t2 - 2, 4, (_s, hw) => [{ x: sd * (hw + 0.7), h: -0.5, m: IVORY }, { x: sd * (hw + 0.7), h: 0.12, m: IVORY }, { x: sd * (TUBE_R - 0.55), h: 0.12, m: IVORY }], 150, sd < 0); sw.run(t1 + 2, t2 - 2, 4, (_s, hw) => [{ x: sd * (hw + 0.72), h: 0.16, m: LAMP }, { x: sd * (hw + 0.98), h: 0.17, m: LAMP }], 150, sd < 0); }
  const stringers = sw.batch(kit, 'stringers', ribs, { layer: 0, shadow: false });
  // ───── glass ─────
  { const n = Math.ceil((t2 - t1 - 4) / 4), k = 40, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], p = new V(), c = new V();
    for (let i = 0; i <= n; i++) { const s = t1 + 2 + ((t2 - t1 - 4) * i) / n; T.frameAt(s, fr); c.copy(fr.pos).addScaledVector(fr.u, TUBE_Y); for (let j = 0; j <= k; j++) { const a = ((-40 + (260 * j) / k) * Math.PI) / 180; p.copy(c).addScaledVector(fr.r, Math.cos(a) * TUBE_R).addScaledVector(fr.u, Math.sin(a) * TUBE_R); pos.push(p.x, p.y, p.z); p.sub(c).normalize(); nor.push(p.x, p.y, p.z); uv.push(s, (a * TUBE_R)); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j, b = a + k + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ name: 'mbTube', ...PREMULT, uniforms: U, vertexShader: 'varying vec3 vW; varying vec3 vN; varying vec2 vU; void main() { vW = position; vN = normal; vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: TUBE_FRAG }), q = new THREE.Mesh(g, m); q.name = 'mb.tube'; q.renderOrder = 10; q.layers.set(1); q.frustumCulled = false; ribs.add(q); own.push(g, m); }
  // ───── reef ─────
  const mat = new THREE.ShaderMaterial({ name: 'mbReef', vertexShader: KIT_VERT, fragmentShader: REEF_FRAG, uniforms: U, side: THREE.DoubleSide }); own.push(mat);
  const reef = new Batch('reef', kit, { layer: 1, shadow: false, mat }), tints = ['#ff6a4a', '#ff9a3c', '#ff4f7a', '#ffd257', '#d06ab8', '#ff8f9a', '#ffb488', '#fff0d0', '#ff5a2e'].map((h) => new THREE.Color(h)), n = Math.round(1900 * hi); let made = 0;
  const p0 = S('mouth', 20), p1 = S('out', -90);
  for (let i = 0; i < n * 5 && made < n; i++) {
    const s = p0 + (p1 - p0) * R(), sd = R() < 0.5 ? -1 : 1, near = R(); T.frameAt(s, fr); const off = TUBE_R + 1.5 + 46 * near * near, x = fr.pos.x + fr.r.x * sd * off, z = fr.pos.z + fr.r.z * sd * off, y = w.ground(x, z); if (y > -6 || site.at(site.dRoad, x, z) < 4.2) continue; const patch = fbm2(x * 0.045, z * 0.045); if (patch < 0.40) continue; made++;
    const q = R(), c = tints[Math.floor((patch * 23 + R() * 2.4) % tints.length)], warm = 0.95 * Math.exp(-Math.max(0, off - TUBE_R) / 13), col = new THREE.Vector4(c.r, c.g, c.b, warm); const k = 0.55 + 0.7 * R() * R() + near * 0.9;
    const kind = q < 0.26 ? 'coral_branch' : q < 0.50 ? 'coral_plate' : q < 0.68 ? 'coral_brain' : q < 0.84 ? 'coral_fan' : q < 0.94 ? 'rock' : 'kelp';
    if (kind === 'kelp') for (let e = 0; e < 3; e++) reef.put('kelp', w.w(x + (R() - 0.5) * 7, y - 0.2, z + (R() - 0.5) * 7, R() * 360, 0.55 + R() * 0.75), new THREE.Vector4(1, 1, 1, 1 + warm * 0.8), 18, 100); else reef.put(kind, w.w(x, y - 0.15, z, R() * 360, kind === 'rock' ? k * 1.2 : k), col, 17, 112);
  }
  reef.build(group);
  // ───── fish ─────
  const shoals: { m: THREE.Mesh; c: THREE.Vector3 }[] = [];
  for (let part = 0; part < 4; part++) { const a: number[] = [], b: number[] = [], c: number[] = [], schools = 17, mid = new V(); let cn = 0;
    for (let i = Math.round((part * schools) / 4); i < Math.round(((part + 1) * schools) / 4); i++) { const s = p0 + 30 + ((p1 - p0 - 60) * (i + R() * 0.6)) / schools, sd = i % 2 ? 1 : -1; T.frameAt(s, fr); const rad = 6 + 7 * R(), off = TUBE_R + rad + 3 + 5 * R(), y = fr.pos.y + (i % 3 === 0 ? 11 + 4 * R() : 1 + 7 * R()), cx = fr.pos.x + fr.r.x * sd * off, cz = fr.pos.z + fr.r.z * sd * off, col = tints[[0, 3, 7, 1, 6, 4][i % 6]], cnt = Math.round((i % 4 === 0 ? 92 : 46) * hi), big = i % 4 === 0 ? 0.55 : 0.9 + 0.7 * R(), sp = (2.2 + 1.8 * R()) * (R() < 0.5 ? -1 : 1); mid.add(new V(cx, y, cz)); cn++;
      for (let k = 0; k < cnt; k++) { const u = R() * 6.28, r = Math.cbrt(R()) * 3.0; a.push(cx, Math.min(-4, y), cz, rad); b.push(Math.cos(u) * r, (R() - 0.5) * 3.4, Math.sin(u) * r, i + (R() - 0.5) * 0.9); c.push(sp, big * (0.8 + 0.4 * R()), col.b * 0 + col.r, col.g); } }
    const m = swarm(ctx, 2, kit.get('fish')[1].solid!, a, b, c, mid.divideScalar(cn), 105); shoals.push({ m, c: mid }); (m.material as THREE.ShaderMaterial).fragmentShader = (m.material as THREE.ShaderMaterial).fragmentShader.replace('vec3 a = vC;', 'vec3 a = vec3(vC.b, 0.55, 0.40) * 1.6;'); group.add(m); own.push(m.geometry, m.material as THREE.Material); }
  // ───── whale and mantas ─────
  const big = new Batch('whale', kit, { layer: 1, shadow: false, mat }), I = new THREE.Matrix4(), skin = new THREE.Vector4(1, 1, 1, 5.1), whale = big.put('whale', I, skin, 1e9, 400), mantas = [0, 1, 2].map(() => big.put('manta', I, new THREE.Vector4(1, 1, 1, 6.15), 40, 200)); big.build(group);
  // ───── shafts, floating specks, light at the end ─────
  { const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); const a: number[] = [], b: number[] = []; for (let i = 0; i < 64; i++) { const s = p0 + (p1 - p0) * ((i + R()) / 64), sd = R() < 0.5 ? -1 : 1, off = TUBE_R + 2 + 26 * R(); T.frameAt(s, fr); const x = fr.pos.x + fr.r.x * sd * off, z = fr.pos.z + fr.r.z * sd * off, y = Math.max(w.ground(x, z), -34); if (y > -9) continue; a.push(x, y, z, Math.min(44, -y / 0.68)); b.push(5 + 7 * R(), R(), 0, 0); }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = a.length / 4; const m = new THREE.ShaderMaterial({ name: 'mbShaft', ...PREMULT, uniforms: U, vertexShader: SHAFT.v, fragmentShader: SHAFT.f }), q = new THREE.Mesh(g, m); q.frustumCulled = false; q.layers.set(1); q.renderOrder = 8; q.name = 'mb.shafts'; group.add(q); own.push(g, m, base); }
  { const g = new THREE.BufferGeometry(), a = new Float32Array(1500).map(() => R()); g.setAttribute('seed', new THREE.BufferAttribute(a, 3)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1500), 3)); const m = new THREE.ShaderMaterial({ name: 'mbSnow', ...PREMULT, vertexShader: SNOW.v, fragmentShader: SNOW.f }), q = new THREE.Points(g, m); q.frustumCulled = false; q.layers.set(1); q.renderOrder = 9; q.name = 'mb.snow'; group.add(q); own.push(g, m); }
  const glowK = { value: 0 }; { const g = new THREE.PlaneGeometry(46, 40), m = new THREE.ShaderMaterial({ name: 'mbExit', ...PREMULT, uniforms: { uK: glowK }, vertexShader: GLOW.v, fragmentShader: GLOW.f }), q = new THREE.Mesh(g, m); q.applyMatrix4(w.at(t2 - 4, 0, 5)); q.layers.set(1); q.renderOrder = 14; q.name = 'mb.exit'; group.add(q); own.push(g, m); }
  void geometry;
  const at = new V(), f = T.makeFrame(), qn = new THREE.Quaternion(), M = new THREE.Matrix4(), one = new V(1.15, 1.15, 1.15), Y = new V(0, 1, 0), sW = S('deep', 128); let ps = 0;
  return {
    /** s = where the camera is on the track. */
    update(time: number, s: number, cam: THREE.Vector3, first: boolean) {
      ps = s; const u = Math.min(1.15, Math.max(-0.25, (ps - (sW - 190)) / 230)); // the whale crosses over the tube just ahead of the player
      T.frameAt(sW + 10 - u * 20, f); at.copy(f.pos).addScaledVector(f.r, -40 + 66 * u); at.y += 24 - 4 * Math.sin(u * 3) + Math.sin(time * 0.4) * 0.6; const h = Math.atan2(-(f.r.x * 0.92 - f.t.x * 0.4), -(f.r.z * 0.92 - f.t.z * 0.4)); qn.setFromAxisAngle(Y, h); big.move(whale, M.compose(at, qn, one));
      mantas.forEach((id, i) => { const a = time * 0.16 + i * 2.1; T.frameAt(S('mid', -70 + i * 95), f); at.copy(f.pos).addScaledVector(f.r, (i % 2 ? 1 : -1) * 24); at.x += Math.cos(a) * 9; at.z += Math.sin(a) * 9; at.y += 7 + Math.sin(time * 0.5 + i) * 1.5; qn.setFromAxisAngle(Y, -a + Math.PI); big.move(id, M.compose(at, qn, one)); });
      glowK.value = Math.min(1, Math.max(0, (s - (t2 - 260)) / 90)) * Math.min(1, Math.max(0, (t2 - 4 - s) / 40)); big.update(cam, 1, true); reef.update(cam, 0.6 + 0.4 * hi, first); rings.update(cam, 1, first); for (const q of shoals) q.m.visible = cam.distanceTo(q.c) < 230;
    },
    dispose() { own.forEach((o) => o.dispose()); reef.dispose(); big.dispose(); rings.dispose(); stringers.dispose(); },
  };
}
