/** Photo-mode filters, in menu order. Index + 1 is the shader id. */
export const FILTERS = ['noir', 'silver', 'golden', 'arctic', 'bleach', 'velvet', 'infrared', 'cyanotype', 'sepia', 'crossed', 'neon', 'dusk'] as const;
export type FilterName = (typeof FILTERS)[number];

/** HDR → display: bloom, flares, lens, exposure, grade, tone curve, filters. Output is sRGB encoded. */
export const GRADE = /* glsl */`
#include <ag_common>
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tBloom; uniform sampler2D tStreak; uniform sampler2D tSunVis; uniform sampler2D tLens; uniform sampler2D tDistort;
uniform vec4 uBloom;    // strength, streak strength, lens amount, distort on
uniform vec4 uSun;      // uv xy, visible 0/1, flare strength
uniform vec3 uSunTint;
uniform vec4 uOptics;   // chromatic aberration, vignette, aspect, glitch
uniform vec3 uLift; uniform vec3 uGamma; uniform vec3 uGain; uniform vec3 uShadowTint; uniform vec3 uHighTint; uniform vec4 uTone; // saturation, contrast, tint strength, exposure
uniform vec4 uFlash; uniform float uFade; uniform int uFilter;

// Uchimura's Gran Turismo curve
float curve(float x) {
  const float P = 1.0, a = 1.06, m = 0.20, l = 0.42, c = 1.30, b = 0.0;
  const float l0 = ((P - m) * l) / a, S0 = m + l0, S1 = m + a * l0, C2 = (a * P) / (P - S1), CP = -C2 / P;
  float w0 = 1.0 - smoothstep(0.0, m, x), w2 = step(m + l0, x), w1 = 1.0 - w0 - w2;
  return (m * pow(max(x, 0.0) / m, c) + b) * w0 + (m + a * (x - m)) * w1 + (P - (P - S1) * exp(CP * (x - S0))) * w2;
}
vec3 tonemap(vec3 x) {
  x = max(x, vec3(0.0));
  float n = max(x.r, max(x.g, x.b)); if (n < 1e-5) return vec3(0.0);
  float peak = curve(n);
  vec3 hue = x / n * peak;                              // keeps hue and saturation at any brightness
  vec3 chan = vec3(curve(x.r), curve(x.g), curve(x.b)); // film-like, drifts to white
  vec3 c = mix(hue, chan, 0.20);
  float white = 1.0 - 1.0 / (1.0 + 0.055 * max(n - 2.0, 0.0));
  return mix(c, vec3(peak), white * 0.92);
}
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }

float disc(vec2 p, float r, float soft) { return smoothstep(r, r * (1.0 - soft), length(p)); }
vec3 flare(vec2 uv) {
  float vis = texelFetch(tSunVis, ivec2(0), 0).r * uSun.z * uSun.w;
  if (vis <= 0.003) return vec3(0.0);
  vec2 A = vec2(uOptics.z, 1.0), s = (uSun.xy - 0.5) * A, p = (uv - 0.5) * A, d = p - s; float r = length(d), an = atan(d.y, d.x);
  vec3 c = vec3(0.0);
  float rays = pow(0.5 + 0.5 * sin(an * 7.0 + 1.3), 12.0) * 0.6 + pow(0.5 + 0.5 * sin(an * 12.0 + 4.1), 24.0) * 0.4;
  c += uSunTint * (0.020 / (r * r * 18.0 + 0.05) + rays * 0.05 * exp(-r * 5.0));
  float halo = smoothstep(0.035, 0.0, abs(r - 0.42)); c += halo * 0.018 * mix(vec3(1.0, 0.45, 0.2), vec3(0.3, 0.6, 1.0), smoothstep(0.40, 0.44, r));
  // ghosts travel through the image centre
  vec2 g = -s;
  c += vec3(1.0, 0.55, 0.25) * disc(p - g * 0.35, 0.045, 0.35) * 0.030;
  c += vec3(0.3, 0.85, 0.75) * disc(p - g * 0.62, 0.022, 0.5) * 0.050;
  c += vec3(0.95, 0.35, 0.30) * (disc(p - g * 1.05, 0.10, 0.12) - disc(p - g * 1.04, 0.088, 0.35) * 0.8) * 0.022;
  c += vec3(0.35, 0.5, 1.0) * disc(p - g * 1.45, 0.06, 0.6) * 0.028;
  c += vec3(1.0, 0.8, 0.45) * disc(p + g * 0.25, 0.013, 0.6) * 0.06;
  return c * vis;
}
vec3 lift3(vec3 c) { c = c * uGain; c = c + uLift * (1.0 - c); return pow(max(c, vec3(0.0)), 1.0 / uGamma); }

vec3 applyFilter(vec3 c, int f, vec2 uv) {
  float l = agLuma(c); vec3 g = vec3(l);
  if (f == 1) { float k = smoothstep(0.02, 0.92, dot(c, vec3(0.45, 0.45, 0.10))); return vec3(pow(k, 1.15)); }                                  // noir
  if (f == 2) { float k = dot(c, vec3(0.30, 0.55, 0.15)); return mix(vec3(0.045, 0.05, 0.06), vec3(0.97, 0.965, 0.95), smoothstep(-0.05, 1.0, k)); } // silver
  if (f == 3) { c = mix(g, c, 1.1) * vec3(1.13, 1.0, 0.80); return mix(c, vec3(1.0, 0.72, 0.42) * l * 1.35, 0.22); }                            // golden
  if (f == 4) { c = mix(g, c, 0.72) * vec3(0.90, 1.0, 1.13); return mix(c, vec3(0.82, 0.93, 1.0), 0.10 * l) + vec3(0.0, 0.008, 0.02); }         // arctic
  if (f == 5) { vec3 o = mix(2.0 * c * g, 1.0 - 2.0 * (1.0 - c) * (1.0 - g), step(0.5, l)); return mix(mix(g, c, 0.45), o, 0.55); }              // bleach
  if (f == 6) { c = pow(c, vec3(1.12)); c = mix(vec3(0.055, 0.030, 0.060), vec3(1.0, 0.955, 0.90), c); return mix(vec3(agLuma(c)), c, 0.92); }    // velvet
  if (f == 7) { float k = clamp(c.g * 1.5 - c.b * 0.45 + c.r * 0.15, 0.0, 1.0); return mix(vec3(0.10, 0.02, 0.06), vec3(1.0, 0.62, 0.70), smoothstep(0.0, 0.9, k)) + c.b * vec3(0.0, 0.10, 0.18); } // infrared
  if (f == 8) return mix(vec3(0.015, 0.075, 0.19), vec3(0.93, 0.965, 0.95), smoothstep(0.0, 0.95, pow(l, 0.9)));                                 // cyanotype
  if (f == 9) return mix(vec3(0.10, 0.055, 0.03), vec3(1.0, 0.92, 0.76), smoothstep(-0.03, 0.95, l));                                           // sepia
  if (f == 10) return vec3(smoothstep(0.0, 1.0, c.r * 1.02), mix(c.g, smoothstep(0.0, 1.0, c.g), 0.7), c.b * 0.78 + 0.10);                      // crossed
  if (f == 11) { vec3 v = mix(g, c, 1.65); return clamp(mix(v, v * v * (3.0 - 2.0 * v), 0.5), 0.0, 1.0); }                                        // neon
  if (f == 12) return mix(c, mix(vec3(0.16, 0.07, 0.30), vec3(1.0, 0.56, 0.40), smoothstep(0.0, 0.85, l)), 0.42);                                // dusk
  return c;
}

void main() {
  vec2 uv = vUv, ctr = vUv - 0.5;
  float gl = uOptics.w; vec2 split = vec2(0.0);
  if (gl > 0.002) {
    float t = floor(agTime.x * 24.0), row = floor(uv.y * mix(10.0, 34.0, agHash11(t))), h = agHash21(vec2(row, t));
    float on = step(1.0 - 0.45 * gl, h); uv.x += on * (agHash21(vec2(row, t + 3.0)) - 0.5) * 0.10 * gl;
    vec2 blk = floor(uv * vec2(16.0, 9.0)); float bo = step(1.0 - 0.10 * gl, agHash21(blk + t)); uv += bo * (agHash22(blk + t * 1.3) - 0.5) * 0.06 * gl;
    split = vec2(0.012 * gl * (on + bo * 1.5 + 0.35), 0.0);
  }
  float film = 0.0;
  if (uBloom.w > 0.5) uv += textureLod(tDistort, vUv, 0.0).rg;
  vec4 lens = vec4(0.0);
  if (uBloom.z > 0.0) { lens = textureLod(tLens, vUv, 0.0); uv += lens.xy * uBloom.z; film = lens.z * uBloom.z; }
  uv = clamp(uv, vec2(0.001), vec2(0.999));
  vec2 ca = ctr * dot(ctr, ctr) * uOptics.x + split;
  vec3 c;
  if (dot(ca, ca) > 1e-8) {
    c.r = textureLod(tColor, uv + ca, 0.0).r; c.g = textureLod(tColor, uv, 0.0).g; c.b = textureLod(tColor, uv - ca, 0.0).b;
    vec2 h = ca * 0.5; c.r = 0.5 * (c.r + textureLod(tColor, uv + h, 0.0).r); c.b = 0.5 * (c.b + textureLod(tColor, uv - h, 0.0).b);
  } else c = textureLod(tColor, uv, 0.0).rgb;
  c *= agMisc.w;                                    // exposure
  vec3 bl = textureLod(tBloom, uv, 0.0).rgb;
  c = mix(c, c * (1.0 - 0.2 * film) + bl * 0.7 * film, film);
  c += bl * uBloom.x;
  c += textureLod(tStreak, vUv, 0.0).rgb * uBloom.y;
  c += bl * lens.w * uBloom.x * 0.9 * uBloom.z;     // dirt catches the glow
  c += flare(vUv) * (1.0 + 1.5 * lens.w);
  float vg = 1.0 - uOptics.y * smoothstep(0.12, 0.95, dot(ctr * vec2(1.05, 1.15), ctr * vec2(1.05, 1.15)) * 2.0); c *= vg;
  // scene-referred grade: contrast around middle grey in log space, then saturation
  float l = agLuma(c); c = max(vec3(0.0), mix(vec3(l), c, uTone.x));
  c = 0.18 * pow(max(c, vec3(1e-6)) / 0.18, vec3(uTone.y));
  c = tonemap(c);
  l = agLuma(c);
  vec3 tint = mix(uShadowTint, uHighTint, smoothstep(0.05, 0.75, l)); tint /= max(agLuma(tint), 0.05);
  c = mix(c, c * tint, uTone.z * (1.0 - smoothstep(0.85, 1.0, l)));
  c = lift3(c);
  if (uFilter > 0) c = applyFilter(clamp(c, 0.0, 1.0), uFilter, vUv);
  // a weak flash lights up what is bright already, only a full one covers the picture: blacks never turn into fog
  c = mix(c, uFlash.rgb, uFlash.a * mix(0.15 + 1.2 * agLuma(c), 1.0, uFlash.a)) * uFade;
  // the target is 8 bit: half a step of noise here, or slow gradients in dark skies keep their steps under the grain
  gl_FragColor = vec4(toSrgb(clamp(c, 0.0, 1.0)) + (agHash21(gl_FragCoord.xy + fract(agTime.z * 0.5698403) * 751.0) - 0.5) / 255.0, 1.0);
}
`;

/** Final blit to the canvas: contrast-adaptive sharpening (with TAA) or FXAA (without), upscale, grain, dither. */
export const PRESENT = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tSrc; uniform vec4 uG; // grain, sharpen
vec3 T(vec2 uv) { return textureLod(tSrc, uv, 0.0).rgb; }
void main() {
  vec2 t = 1.0 / vec2(textureSize(tSrc, 0));
  vec3 c = T(vUv), n = T(vUv + vec2(0, t.y)), s = T(vUv - vec2(0, t.y)), e = T(vUv + vec2(t.x, 0)), w = T(vUv - vec2(t.x, 0));
  #if USE_FXAA
    float lc = agLuma(c), ln = agLuma(n), ls = agLuma(s), le = agLuma(e), lw = agLuma(w);
    float mn = min(lc, min(min(ln, ls), min(le, lw))), mx = max(lc, max(max(ln, ls), max(le, lw)));
    if (mx - mn > max(0.04, mx * 0.12)) {
      vec2 d = vec2(-((ln + lw) - (ls + le)) + (lw - le), ((ln + lw) - (ls + le))); d = vec2(ls - ln, le - lw);
      float r = 1.0 / (min(abs(d.x), abs(d.y)) + max((ln + ls + le + lw) * 0.03125, 0.0078)); d = clamp(d * r, -6.0, 6.0) * t;
      vec3 a = 0.5 * (T(vUv - d * 0.1667) + T(vUv + d * 0.1667)), b = a * 0.5 + 0.25 * (T(vUv - d * 0.5) + T(vUv + d * 0.5));
      float lb = agLuma(b); c = (lb < mn || lb > mx) ? a : b;
    }
  #endif
  vec3 mn3 = min(c, min(min(n, s), min(e, w))), mx3 = max(c, max(max(n, s), max(e, w)));
  vec3 amp = sqrt(clamp(min(mn3, 1.0 - mx3) / max(mx3, vec3(1e-3)), 0.0, 1.0)); vec3 k = -amp * uG.y;
  c = clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 1.0);
  float l = agLuma(c), g = agHash21(gl_FragCoord.xy + fract(agTime.z * 0.6180339) * 917.0) - 0.5, g2 = agHash21(gl_FragCoord.yx + fract(agTime.z * 0.7548776) * 613.0) - 0.5;
  c += (g + g2) * uG.x * (0.35 + 0.65 * smoothstep(0.0, 0.25, l)) * (1.0 - 0.75 * l);
  c += (g + g2) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}
`;
