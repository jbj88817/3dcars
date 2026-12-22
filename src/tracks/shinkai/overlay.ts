/** Light of the city on the road: a thin additive skin that samples the baked light volume, straight up for pools and along the mirror direction for the long wet smears. */
import * as THREE from 'three';
import { PREMULT } from '../../render';
import type { TrackRuntime } from '../../core/types';
import { VOLUME_GLSL } from './light';
import { MIRROR_GLSL } from './mirror';

export function roadLight(track: TrackRuntime, uniforms: Record<string, THREE.IUniform>): THREE.Mesh {
  const n = Math.ceil(track.length / 4), M = 8, pos = new Float32Array((n + 1) * (M + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array((n + 1) * (M + 1) * 2), idx: number[] = [], v = new THREE.Vector3(), nn = new THREE.Vector3(), f = track.makeFrame();
  for (let i = 0; i <= n; i++) { const s = (i % n) * (track.length / n); track.frameAt(s, f); for (let k = 0; k <= M; k++) { const x = (k / M - 0.5) * f.width, o = i * (M + 1) + k; track.toWorld(s, x, 0.018, v, nn); v.toArray(pos, o * 3); nn.toArray(nor, o * 3); uv[o * 2] = x; uv[o * 2 + 1] = (i * track.length) / n; if (i < n && k < M) idx.push(o, o + 1, o + M + 1, o + 1, o + M + 2, o + M + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ name: 'shinkaiRoadLight', ...PREMULT, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms,
    vertexShader: 'varying vec3 vP, vN; varying vec2 vUv; void main() { vP = position; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
#include <ag_common>
${VOLUME_GLSL}
${MIRROR_GLSL}
uniform sampler2D agNoiseTex; varying vec3 vP, vN; varying vec2 vUv;
void main() {
  vec3 N = normalize(vN), V = cameraPosition - vP; float d = length(V); V /= d; float NoV = max(dot(N, V), 0.02);
  vec4 n = texture2D(agNoiseTex, vUv * vec2(0.09, 0.045)), n2 = texture2D(agNoiseTex, vUv * vec2(0.5, 0.11) + 0.4);
  vec3 L = cityLight(vP + N * 2.4) + 0.5 * cityLight(vP + N * 6.0); float wet = 0.55 + 0.45 * smoothstep(0.35, 0.62, n.g);
  vec3 c = L * (0.006 + 0.006 * n2.r) * (1.25 - 0.55 * wet);
  vec3 R = reflect(-V, N), Rl = normalize(R + N * 0.18); float F = 0.05 + 0.95 * pow(1.0 - NoV, 5.0);
  vec3 r = cityLight(vP + Rl * 6.0) * 0.5 + cityLight(vP + Rl * 13.0) * 0.55 + cityLight(vP + Rl * 26.0) * 0.45; float streak = 0.25 + 1.3 * smoothstep(0.38, 0.72, n2.g);
  c += r * F * wet * streak * 0.13 + holoMirror(vP, normalize(R + (n2.rgb - 0.5) * 0.10)) * F * wet * 0.55;
  c *= agFog(vP).a; gl_FragColor = vec4(c, 0.0);
}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.layers.set(1); o.renderOrder = -20; o.name = 'roadLight'; return o;
}
