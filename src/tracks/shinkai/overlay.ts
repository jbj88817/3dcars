/** Light of the city on the road: a thin additive skin that samples the baked light volume, straight up for pools and along the mirror direction for the long wet smears. */
import * as THREE from 'three';
import { PREMULT } from '../../render';
import type { TrackRuntime } from '../../core/types';
import { VOLUME_GLSL } from './light';
import { DISC_GLSL, MIRROR_GLSL } from './mirror';
import { hex, PAL } from './city';

const AM = hex(PAL.amber), JD = hex(PAL.jade);

export function roadLight(track: TrackRuntime, uniforms: Record<string, THREE.IUniform>, flood: [number, number], rail: [number, number]): THREE.Mesh {
  const n = Math.ceil(track.length / 4), M = 8, pos = new Float32Array((n + 1) * (M + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array((n + 1) * (M + 1) * 2), tan = new Float32Array(pos.length), aux = new Float32Array((n + 1) * (M + 1) * 3), idx: number[] = [], v = new THREE.Vector3(), nn = new THREE.Vector3(), f = track.makeFrame(), g0 = track.makeFrame(), smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i <= n; i++) { const s = (i % n) * (track.length / n); track.frameAt(s, f); track.frameAt(track.wrap(s + 4), g0); const bend = ((g0.t.x - f.t.x) * f.r.x + (g0.t.y - f.t.y) * f.r.y + (g0.t.z - f.t.z) * f.r.z) / 4, wet = smooth(flood[0], flood[0] + 26, s) * smooth(flood[1], flood[1] - 30, s), train = smooth(rail[0], rail[0] + 20, s) * smooth(rail[1], rail[1] - 60, s); for (let k = 0; k <= M; k++) { const x = (k / M - 0.5) * f.width, o = i * (M + 1) + k; track.toWorld(s, x, 0.018, v, nn); v.toArray(pos, o * 3); nn.toArray(nor, o * 3); f.t.toArray(tan, o * 3); aux[o * 3] = bend; aux[o * 3 + 1] = wet; aux[o * 3 + 2] = train; uv[o * 2] = x; uv[o * 2 + 1] = (i * track.length) / n; if (i < n && k < M) idx.push(o, o + 1, o + M + 1, o + 1, o + M + 2, o + M + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aT', new THREE.BufferAttribute(tan, 3)); g.setAttribute('aX', new THREE.BufferAttribute(aux, 3)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ name: 'shinkaiRoadLight', ...PREMULT, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms,
    vertexShader: 'attribute vec3 aT; attribute vec3 aX; varying vec3 vP, vN, vT, vX; varying vec2 vUv; void main() { vP = position; vN = normal; vT = aT; vX = aX; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
#include <ag_common>
${VOLUME_GLSL}
${MIRROR_GLSL}
${DISC_GLSL}
const vec3 AMBER = vec3(${AM.r.toFixed(4)}, ${AM.g.toFixed(4)}, ${AM.b.toFixed(4)}), JADE = vec3(${JD.r.toFixed(4)}, ${JD.g.toFixed(4)}, ${JD.b.toFixed(4)});
uniform sampler2D agNoiseTex, agRipple; uniform float uTun; uniform vec4 uRail, uRailV; varying vec3 vP, vN, vT, vX; varying vec2 vUv;
// lit windows of the near track: x along the line, y over the rails. uRail = start xyz + spacing, uRailV = direction, speed, train length
float railWin(float x, float y, float b) { float u = mod(x - agTime.x * uRailV.z + 9.95, uRail.w), c = abs(fract(u / 4.975) - 0.5) * 4.975; return smoothstep(-b, b, u) * smoothstep(uRailV.w + b, uRailV.w - b, u) * smoothstep(1.72 - b, 1.76 + b, y) * smoothstep(2.98 + b, 2.94 - b, y) * mix(1.0 - smoothstep(0.10 + b, 0.02, abs(c - 0.8)), 0.86, clamp(b * 1.5, 0.0, 1.0)); }
void main() {
  vec3 N = normalize(vN), V = cameraPosition - vP; float d = length(V); V /= d; float NoV = max(dot(N, V), 0.02);
  vec4 n = texture2D(agNoiseTex, vUv * vec2(0.09, 0.045)), n2 = texture2D(agNoiseTex, vUv * vec2(0.5, 0.11) + 0.4);
  vec3 L = cityLight(vP + N * 2.4) + 0.5 * cityLight(vP + N * 6.0); float wet = 0.55 + 0.45 * smoothstep(0.35, 0.62, n.g);
  vec3 c = L * (0.006 + 0.006 * n2.r) * (1.25 - 0.55 * wet);
  vec3 R = reflect(-V, N), Rl = normalize(R + N * 0.18); float F = 0.05 + 0.95 * pow(1.0 - NoV, 5.0);
  vec3 r = cityLight(vP + Rl * 6.0) * 0.5 + cityLight(vP + Rl * 13.0) * 0.55 + cityLight(vP + Rl * 26.0) * 0.45; float streak = 0.25 + 1.3 * smoothstep(0.38, 0.72, n2.g);
  vec3 Rw = normalize(R + (n2.rgb - 0.5) * 0.10); c += r * F * wet * streak * 0.13 + holoMirror(vP, Rw) * F * wet * 0.62 + discMirror(vP, Rw) * F * wet * 0.5;
  if (vX.z > 0.001) {                                       // the train beside the expressway: a sliding pool of window light, and its mirror image
    vec2 q = vP.xz - uRail.xz; float x = dot(q, uRailV.xy), side = q.x * -uRailV.y + q.y * uRailV.x, u = mod(x - agTime.x * uRailV.z + 9.95, uRail.w), on = smoothstep(-6.0, 6.0, u) * smoothstep(uRailV.w + 6.0, uRailV.w - 6.0, u), bay = 0.72 + 0.28 * cos((u - 2.49) * 1.263);
    vec3 warm = vec3(1.0, 0.80, 0.56), t = warm * on * bay * 0.16 * exp(-max(side - 4.0, 0.0) * 0.105) * (0.45 + 0.9 * n2.r);
    vec3 Q = normalize(R + (n2.rgb - 0.5) * vec3(0.05, 0.16, 0.05)); float sq = Q.x * -uRailV.y + Q.z * uRailV.x; if (sq < -0.004) { float k = (side - 1.6) / -sq; if (k < 260.0) t += warm * 0.95 * railWin(x + dot(Q.xz, uRailV.xy) * k, vP.y + Q.y * k - uRail.y, 0.05 + k * 0.006) * F * wet * (0.35 + 0.8 * streak) * smoothstep(260.0, 120.0, k); }
    c += t * vX.z;
  }
  float cover = 0.0;
  if (vX.y > 0.001) {                                       // standing water in the underpass: a black mirror with the lamps of the vault in it
    float t0 = agTime.x, lod = clamp(d / 40.0, 0.0, 1.0); vec2 w = (texture2D(agNoiseTex, vUv * 0.11 + vec2(0.0, t0 * 0.05)).rg + texture2D(agNoiseTex, vUv * vec2(0.23, 0.19) - vec2(t0 * 0.04, 0.02)).gr - 1.0) * 0.050 * (1.0 - 0.5 * lod) + (texture2D(agNoiseTex, vUv * 0.7 + t0 * 0.09).rg - 0.5) * 0.045 * (1.0 - lod);
    vec3 T = normalize(vT - N * dot(N, vT)), Rt = normalize(cross(T, N)), Nw = normalize(N + Rt * w.x + T * w.y * 1.6), Q = reflect(-V, Nw); vec3 q = vec3(dot(Q, Rt), max(dot(Q, N), 0.004), dot(Q, T)); float Fw = 0.03 + 0.97 * pow(1.0 - max(dot(Nw, V), 0.0), 4.0);
    float a = 8.86 / q.y, z = q.z * a, xh = vUv.x + q.x * a - vX.x * z * z * 0.5, sh = vUv.y + z - uTun, k = abs(fract(sh / 6.0 + 0.5) - 0.5) * 6.0, bl = 0.05 + d * 0.004 + a * 0.012;
    vec3 m = AMBER * 5.5 * smoothstep(0.34 + bl, 0.34 - bl, abs(xh)) * smoothstep(2.2 + bl, 2.2 - bl, k) * exp(-abs(z) * 0.006);
    float sd = sign(q.x), W = 12.76 - sd * vUv.x, iq = 1.0 / max(abs(q.x), 1e-3), b = W * iq; z = q.z * b; b = clamp((W + sd * vX.x * z * z * 0.5) * iq, 0.0, 2.0 * b); z = q.z * b; float hh = q.y * b; k = abs(fract((vUv.y + z - uTun) / 6.0 + 0.5) - 0.5) * 6.0; bl = 0.04 + b * 0.012;
    m += JADE * 4.2 * smoothstep(0.11 + bl, 0.11 - bl, abs(hh - 3.16)) * smoothstep(1.8 + bl, 1.8 - bl, k) * smoothstep(75.0, 35.0, b); m += cityLight(vP + Q * min(min(a, b) * 0.8, 9.0)) * 0.06;
    float shore = smoothstep(0.25, 0.42, vX.y * 1.25 - 0.5 * texture2D(agNoiseTex, vUv * vec2(0.05, 0.03)).g); cover = shore * (0.72 + 0.2 * Fw); c = mix(c, m * Fw + vec3(0.0015, 0.003, 0.0035), shore);
  }
  vec4 fg = agFog(vP); c = c * fg.a + fg.rgb * cover; gl_FragColor = vec4(c, cover);
}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.layers.set(1); o.renderOrder = -20; o.name = 'roadLight'; return o;
}
