/** Small procedural textures generated on the GPU at start-up. All tile. */
import * as THREE from 'three';
import { fsMaterial, makeRT, type Passes } from './pass';

const TILE = /* glsl */`
#include <ag_common>
varying vec2 vUv;
// value / gradient noise with period p
vec2 g2(vec2 i, float p) { i = mod(i, p); float a = agHash21(i + 0.17) * 6.2831853; return vec2(cos(a), sin(a)); }
float pn(vec2 x, float p) { vec2 i = floor(x), f = fract(x), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(g2(i, p), f), dot(g2(i + vec2(1, 0), p), f - vec2(1, 0)), u.x), mix(dot(g2(i + vec2(0, 1), p), f - vec2(0, 1)), dot(g2(i + vec2(1, 1), p), f - vec2(1, 1)), u.x), u.y) * 1.5 * 0.5 + 0.5; }
float pf(vec2 x, float p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * pn(x * p, p); p *= 2.0; a *= 0.5; } return s / 0.96875; }
// Voronoi: x = distance to the nearest point, y = border distance, z = cell id
vec3 vor(vec2 uv, float p) { vec2 x = uv * p, n = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), c = mod(n + g, p), o = agHash22(c + 3.1), r = g + o - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = agHash21(c + 7.7); } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), id); }
`;
/** Asphalt: rg = normal slope, b = aggregate tone, a = height. One tile = 1.5 m. */
const ASPHALT = TILE + /* glsl */`
float H(vec2 uv) { vec3 a = vor(uv, 60.0), b = vor(uv + 0.37, 110.0); float st = smoothstep(0.02, 0.35, a.y) * (0.55 + 0.45 * a.z), st2 = smoothstep(0.02, 0.35, b.y) * (0.5 + 0.5 * b.z);
  return st * 0.62 + st2 * 0.28 + pf(uv, 24.0) * 0.18; }
void main() { float e = 1.0 / 1024.0; float h = H(vUv), hx = H(vUv + vec2(e, 0.0)), hy = H(vUv + vec2(0.0, e)); vec3 a = vor(vUv, 60.0);
  vec2 n = clamp(vec2(h - hx, h - hy) * 1.6, -1.0, 1.0); gl_FragColor = vec4(n * 0.5 + 0.5, mix(0.25, 1.0, a.z * a.z) * (0.6 + 0.4 * h), h); }
`;
/** Wide noise: r = fbm, g = fbm (other seed), b = ridged streaks along v, a = blotches. */
const NOISE = TILE + /* glsl */`
void main() { float r = pf(vUv, 6.0), g = pf(vUv + 0.31, 11.0); vec2 s = vUv * vec2(1.0, 1.0); float st = pn(s * vec2(64.0, 4.0), 64.0) * 0.6 + pn(s * vec2(128.0, 8.0), 128.0) * 0.4;
  gl_FragColor = vec4(r, g, st, smoothstep(0.35, 0.75, pf(vUv + 0.77, 4.0))); }
`;
/** Rain ripples, redrawn every frame while it rains: rg = slope, b = ring brightness. One tile = 2.4 m. */
const RIPPLE = TILE + /* glsl */`
void main() {
  vec2 slope = vec2(0.0); float ring = 0.0, t = agTime.x;
  for (int l = 0; l < 4; l++) {
    float fl = float(l), p = 5.0 + fl * 2.0; vec2 x = vUv * p + fl * 0.37, n = floor(x), f = fract(x);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(i, j), c = mod(n + g, p); vec3 h = vec3(agHash22(c + fl * 17.0), agHash21(c + 5.0 + fl * 31.0));
      float per = 0.55 + 0.5 * h.z, ph = t / per + h.x * 7.0, k = floor(ph), a = ph - k; vec2 o = agHash22(c + k * 1.618 + fl);
      if (agHash21(c + k * 2.7 + fl * 3.0) > agWeather.x * 0.9 + 0.05) continue;
      vec2 r = g + 0.15 + 0.7 * o - f; float d = length(r), R = a * 0.85, w = 0.10; float e = (d - R) / w;
      float amp = exp(-e * e) * (1.0 - a) * (1.0 - a); slope += (r / max(d, 1e-3)) * amp * cos(e * 2.4) ; ring += amp;
    }
  }
  gl_FragColor = vec4(clamp(slope * 0.5 + 0.5, 0.0, 1.0), clamp(ring, 0.0, 1.0), 1.0);
}
`;

const opt = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true } as const;

export interface DetailTextures { asphalt: THREE.Texture; noise: THREE.Texture; ripple: THREE.WebGLRenderTarget; rippleMat: THREE.ShaderMaterial }
/** `run` executes passes inside a render call; mipmaps are built when the call ends with the target still bound. */
export function createDetailTextures(passes: Passes, run: (fn: () => void) => void, aniso: number): DetailTextures {
  const make = (size: number, src: string, name: string) => {
    const rt = makeRT(size, size, opt); rt.texture.anisotropy = aniso; rt.texture.name = name;
    const m = fsMaterial(name, src, {}); run(() => passes.draw(m, rt)); m.dispose();
    return rt.texture;
  };
  const ripple = makeRT(256, 256, opt); ripple.texture.anisotropy = 4;
  return { asphalt: make(1024, ASPHALT, 'agAsphalt'), noise: make(512, NOISE, 'agNoise'), ripple, rippleMat: fsMaterial('agRippleGen', RIPPLE, {}) };
}
