/** Fragment shaders of the post pipeline. All run on `fsTri`; depth helpers work with reversed and standard depth. */

const DEPTH = /* glsl */`
#include <ag_common>
varying vec2 vUv;
uniform vec4 uP;      // projection [0][0], [1][1], [2][0], [2][1]
uniform vec2 uPZ;     // projection [2][2], [3][2]
uniform mat4 uCamW;   // camera world matrix
#define AG_FAR 60000.0
#ifdef USE_REVERSED_DEPTH_BUFFER
  #define NDCZ(d) (d)
  #define ISSKY(d) ((d) <= 0.0)
#else
  #define NDCZ(d) ((d) * 2.0 - 1.0)
  #define ISSKY(d) ((d) >= 1.0)
#endif
float linZ(float d) { return ISSKY(d) ? AG_FAR : min(uPZ.y / (NDCZ(d) + uPZ.x), AG_FAR); }
vec3 viewPos(vec2 uv, float z) { vec2 n = uv * 2.0 - 1.0; return vec3((n.x + uP.z) / uP.x * z, (n.y + uP.w) / uP.y * z, -z); }
vec2 viewToUv(vec3 p) { return (vec2(uP.x * p.x + uP.z * p.z, uP.y * p.y + uP.w * p.z) / -p.z) * 0.5 + 0.5; }
vec2 octEnc(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 e = n.xy; if (n.z < 0.0) e = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return e; }
vec3 octDec(vec2 e) { vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }
`;

/** Half-res: view distance, octahedral view normal, gloss. */
export const GBUF = DEPTH + /* glsl */`
uniform sampler2D tDepth; uniform sampler2D tColor;
void main() {
  ivec2 size = textureSize(tDepth, 0);
  ivec2 p = min(ivec2(gl_FragCoord.xy) * 2 + ivec2(1, 0), size - 1);
  vec2 inv = 1.0 / vec2(size);
  float d = texelFetch(tDepth, p, 0).r;
  if (ISSKY(d)) { gl_FragColor = vec4(AG_FAR, 0.0, 0.0, 0.0); return; }
  #define VP(o) viewPos((vec2(p + o) + 0.5) * inv, linZ(texelFetch(tDepth, clamp(p + o, ivec2(0), size - 1), 0).r))
  vec3 c = viewPos((vec2(p) + 0.5) * inv, linZ(d));
  vec3 l = VP(ivec2(-1, 0)), r = VP(ivec2(1, 0)), b = VP(ivec2(0, -1)), t = VP(ivec2(0, 1));
  vec3 dx = abs(l.z - c.z) < abs(r.z - c.z) ? c - l : r - c;
  vec3 dy = abs(b.z - c.z) < abs(t.z - c.z) ? c - b : t - c;
  vec3 n = normalize(cross(dx, dy));
  gl_FragColor = vec4(-c.z, octEnc(n), texelFetch(tColor, p, 0).a);
}
`;

/** Half-res ground-truth style AO (r) and light shafts through the shadow cascades (g). */
export const AO = DEPTH + /* glsl */`
#include <ag_shadow>
uniform sampler2D tG; uniform vec2 uAO; uniform float uShaft;
uniform highp sampler2DShadow agShadow1; uniform highp sampler2DShadow agShadow2;
vec2 gTexel;
float acosF(float x) { float a = -0.156583 * abs(x) + 1.5707963; a *= sqrt(1.0 - abs(x)); return x >= 0.0 ? a : AG_PI - a; }
void main() {
  vec4 g = texelFetch(tG, ivec2(gl_FragCoord.xy), 0);
  gTexel = 1.0 / vec2(textureSize(tG, 0));
  float noise = agDither(gl_FragCoord.xy), noise2 = fract(noise * 7.13 + 0.37);
  float ao = 1.0;
  #if AO_ON
  if (g.x < 400.0 && uAO.x > 0.0) {
    vec3 P = viewPos(vUv, g.x), N = octDec(g.yz), V = normalize(-P);
    P += N * g.x * 0.0012;
    float R = uAO.y, px = R * uP.y * 0.5 / (g.x * gTexel.y);
    px = min(px, 56.0);
    float vis = 0.0;
    if (px > 1.2) {
      float R2 = R * R;
      for (int s = 0; s < AO_SLICES; s++) {
        float phi = (float(s) + noise) * AG_PI / float(AO_SLICES);
        vec2 om = vec2(cos(phi), sin(phi));
        vec3 dirV = vec3(om, 0.0), orth = dirV - dot(dirV, V) * V, axis = normalize(cross(orth, V));
        vec3 pn = N - axis * dot(N, axis); float pl = max(length(pn), 1e-4);
        float cn = clamp(dot(pn, V) / pl, 0.0, 1.0), n = sign(dot(orth, pn)) * acosF(cn);
        float lo0 = cos(n + AG_PI * 0.5), lo1 = cos(n - AG_PI * 0.5), h0 = lo0, h1 = lo1;
        for (int k = 0; k < AO_STEPS; k++) {
          float t = (float(k) + noise2) / float(AO_STEPS); t = t * t * px + 1.0;
          vec2 o = om * t * gTexel;
          vec2 ua = vUv + o, ub = vUv - o;
          vec3 a = viewPos(ua, textureLod(tG, ua, 0.0).x) - P, b = viewPos(ub, textureLod(tG, ub, 0.0).x) - P;
          float la = dot(a, a), lb = dot(b, b);
          h0 = max(h0, mix(lo0, dot(a, V) * inversesqrt(la + 1e-6), clamp(1.0 - la / R2, 0.0, 1.0)));
          h1 = max(h1, mix(lo1, dot(b, V) * inversesqrt(lb + 1e-6), clamp(1.0 - lb / R2, 0.0, 1.0)));
        }
        float a0 = -acosF(clamp(h1, -1.0, 1.0)), a1 = acosF(clamp(h0, -1.0, 1.0));
        a0 = n + max(a0 - n, -AG_PI * 0.5); a1 = n + min(a1 - n, AG_PI * 0.5);
        float sn = sin(n);
        vis += pl * 0.25 * ((cn + 2.0 * a0 * sn - cos(2.0 * a0 - n)) + (cn + 2.0 * a1 * sn - cos(2.0 * a1 - n)));
      }
      ao = clamp(vis / float(AO_SLICES), 0.0, 1.0);
      ao = mix(1.0, ao, smoothstep(1.2, 4.0, px) * (1.0 - smoothstep(160.0, 400.0, g.x)));
    }
  }
  #endif
  float shaft = 0.0;
  #if SHAFTS_ON
  if (uShaft > 0.0) {
    vec3 rd = mat3(uCamW) * viewPos(vUv, 1.0); float rl = length(rd); rd /= rl;
    float L = min(g.x * rl, 420.0), acc = 0.0, wsum = 0.0;
    for (int i = 0; i < 12; i++) {
      float t = (float(i) + noise) / 12.0; t = t * t * L;
      vec3 p = cameraPosition + rd * t;
      vec3 c = (agShadowMat[1] * vec4(p, 1.0)).xyz; float v = 1.0;
      if (agInside(c) > 0.5) v = texture(agShadow1, c);
      else if (agMisc.z > 2.5) { c = (agShadowMat[2] * vec4(p, 1.0)).xyz; if (agInside(c) > 0.0) v = texture(agShadow2, c); }
      float w = (float(i) + 0.5) / 72.0;            // dt of the quadratic spacing
      acc += v * w; wsum += w;
    }
    float mu = dot(rd, agSunDir.xyz);
    float phase = 0.12 + 0.88 * pow(max(mu, 0.0), 6.0);
    shaft = (acc / wsum) * (1.0 - exp(-L * 0.0042)) * phase;
  }
  #endif
  gl_FragColor = vec4(ao, shaft, 0.0, 1.0);
}
`;

/** Depth-aware 4x4 box, matches the 4x4 period of the noise. */
export const AO_BLUR = DEPTH + /* glsl */`
uniform sampler2D tG; uniform sampler2D tAO;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tG, 0) - 1;
  float z = texelFetch(tG, p, 0).x; vec2 s = vec2(0.0); float w = 0.0;
  for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) {
    ivec2 q = clamp(p + ivec2(x, y), ivec2(0), m);
    float k = exp(-abs(texelFetch(tG, q, 0).x - z) / (0.02 * z + 0.02)) + 1e-4;
    s += texelFetch(tAO, q, 0).rg * k; w += k;
  }
  gl_FragColor = vec4(s / w, 0.0, 1.0);
}
`;

/**
 * Screen-space reflections. Output rgb = (hit - cubemap) * confidence, a = blur footprint. The material has already
 * added the cubemap reflection, so adding this difference swaps one for the other and fades out without a seam.
 */
export const SSR = DEPTH + /* glsl */`
#include <ag_env>
uniform sampler2D tG; uniform sampler2D tColor; uniform float uClamp; uniform sampler2D tRipple;
float sceneZ(vec2 uv) { return textureLod(tG, uv, 0.0).x; }
void main() {
  gl_FragColor = vec4(0.0);
  vec4 g = texelFetch(tG, ivec2(gl_FragCoord.xy), 0);
  if (g.w < 0.02 || g.x > 1500.0) return;
  bool water = g.w > 1.0; float gloss = water ? g.w - 1.0 : g.w;
  float rough = agGlossToRough(gloss);
  vec3 P = viewPos(vUv, g.x), N = octDec(g.yz), V = normalize(-P);
  vec3 wP = (uCamW * vec4(P, 1.0)).xyz, wN = mat3(uCamW) * N;
  float noise = agDither(gl_FragCoord.xy), noise2 = fract(noise * 11.7 + 0.41);
  // slope noise: ripples on wet roads, waves on water, micro-roughness everywhere
  vec3 T = normalize(cross(abs(N.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), N)), B = cross(N, T);
  float ang = noise2 * 6.2831853, rad = rough * rough * sqrt(noise / (1.0001 - noise * 0.86)) * 0.75;
  vec3 H = normalize(N + (T * cos(ang) + B * sin(ang)) * rad);
  float near = 1.0 / (1.0 + g.x * 0.03);
  if (agWeather.x > 0.0 && wN.y > 0.35) {
    vec3 r = texture(tRipple, wP.xz * 0.42).xyz; H = normalize(H + mat3(viewMatrix) * vec3(r.x - 0.5, 0.0, r.y - 0.5) * 0.10 * agWeather.x * near);
  }
  if (water) {
    vec2 q = wP.xz; float t = agTime.x;
    vec2 w = vec2(agNoise(q * 0.7 + t * 0.9) - 0.5, agNoise(q * 0.7 + 40.0 - t * 0.8) - 0.5) + 0.6 * vec2(agNoise(q * 2.3 - t * 1.4) - 0.5, agNoise(q * 2.3 + 9.0 + t * 1.7) - 0.5);
    H = normalize(H + mat3(viewMatrix) * vec3(w.x, 0.0, w.y) * 0.16);
  }
  vec3 R = reflect(-V, H);
  if (dot(R, N) < 0.01) R = normalize(R + N * (0.02 - dot(R, N)));
  // ray in screen space with perspective-correct 1/z
  float maxLen = R.z > 0.0 ? min(400.0, (g.x - 0.15) / R.z * 0.98) : 400.0;
  vec3 P1 = P + N * (0.01 + 0.0015 * g.x), Q1 = P1 + R * maxLen;
  vec2 u0 = viewToUv(P1), u1 = viewToUv(Q1); float k0 = 1.0 / -P1.z, k1 = 1.0 / -Q1.z;
  vec2 du = u1 - u0;
  // clip the segment to the screen
  vec2 tb = vec2(du.x > 0.0 ? (1.0 - u0.x) / max(du.x, 1e-6) : -u0.x / min(du.x, -1e-6), du.y > 0.0 ? (1.0 - u0.y) / max(du.y, 1e-6) : -u0.y / min(du.y, -1e-6));
  float tmax = clamp(min(tb.x, tb.y), 0.0, 1.0);
  float hit = 0.0, tHit = 0.0, prevT = 0.0;
  for (int i = 1; i <= SSR_STEPS; i++) {
    float f = (float(i) - 1.0 + noise) / float(SSR_STEPS); f = f * f * 0.65 + f * 0.35;
    float t = f * tmax; if (t <= 0.0) continue;
    vec2 uv = u0 + du * t; float rz = 1.0 / mix(k0, k1, t), pz = 1.0 / mix(k0, k1, prevT);
    float sz = sceneZ(uv);
    float thick = max(0.35 + 0.012 * rz, abs(rz - pz) * 1.15);
    if (rz > sz + 0.004 * sz && rz - sz < thick) { hit = 1.0; tHit = t; break; }
    prevT = t;
  }
  vec2 huv = u0; float hz = 0.0;
  if (hit > 0.5) {
    float a = prevT, b = tHit;
    for (int i = 0; i < 5; i++) { float m = 0.5 * (a + b); vec2 uv = u0 + du * m; if (1.0 / mix(k0, k1, m) > sceneZ(uv)) b = m; else a = m; }
    tHit = b; huv = u0 + du * tHit; hz = 1.0 / mix(k0, k1, tHit);
    float err = abs(hz - sceneZ(huv)); hit *= 1.0 - smoothstep(0.3 + 0.01 * hz, 0.7 + 0.03 * hz, err);
  } else if (R.z < -0.02) {
    // nothing in the way: the sky (infinitely far) is correct if we can see it
    huv = (vec2(uP.x * R.x + uP.z * R.z, uP.y * R.y + uP.w * R.z) / -R.z) * 0.5 + 0.5; hz = AG_FAR;
    vec2 q = abs(huv - 0.5) * 2.0; if (max(q.x, q.y) < 1.0 && sceneZ(huv) > AG_FAR * 0.9) hit = 1.0;
  }
  if (hit <= 0.0) return;
  vec3 env = min(agEnvRadiance(mat3(uCamW) * reflect(-V, N), rough), vec3(uClamp)); // same clamp as the hit: only the difference counts
  vec2 e = abs(huv - 0.5) * 2.0;
  float conf = hit * (1.0 - smoothstep(0.82, 1.0, e.x)) * (1.0 - smoothstep(0.80, 1.0, e.y)) * smoothstep(0.35, 0.05, R.z);
  vec3 col = min(textureLod(tColor, huv, 0.0).rgb, vec3(uClamp));
  float len = hz >= AG_FAR ? 200.0 : length(viewPos(huv, hz) - P);
  if (hz < AG_FAR) { vec4 f = agFog(cameraPosition + mat3(uCamW) * viewPos(huv, hz)); col = mix(col, col * f.a + f.rgb, 0.6); }
  gl_FragColor = vec4((col - env) * conf, rough * len / (len + g.x));
}
`;

/**
 * Accumulates the noisy rays before they are blurred, otherwise wet roads boil. A reflection moves on screen like its mirror
 * image, not like the road under it, so smooth surfaces look up last frame at the virtual image behind the surface.
 */
export const SSR_TEMPORAL = DEPTH + /* glsl */`
#include <ag_common>
uniform sampler2D tG; uniform sampler2D tSSR; uniform sampler2D tHist; uniform mat4 uPrevVP; uniform vec4 uJit; uniform float uReset;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tG, 0) - 1; vec4 g = texelFetch(tG, p, 0);
  if (g.w < 0.02) { gl_FragColor = vec4(0.0); return; }
  vec4 c = texelFetch(tSSR, p, 0), m1 = vec4(0.0), m2 = vec4(0.0); float foot = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 s = texelFetch(tSSR, clamp(p + ivec2(x, 2 * y), ivec2(0), m), 0); m1 += s; m2 += s * s; foot = max(foot, s.a); }
  m1 /= 9.0; vec4 sg = sqrt(max(m2 / 9.0 - m1 * m1, vec4(0.0)));
  float rough = agGlossToRough(g.w > 1.0 ? g.w - 1.0 : g.w), q = clamp(foot / rough, 0.0, 0.97), len = g.x * q / (1.0 - q);
  vec3 vp = viewPos(vUv, g.x); float k = 1.0 + min(len, 400.0) / length(vp) * smoothstep(0.40, 0.15, rough);
  vec4 h4 = uPrevVP * vec4(cameraPosition + mat3(uCamW) * vp * k, 1.0); vec2 prev = h4.xy / max(h4.w, 1e-4) * 0.5 + 0.5 + uJit.xy;
  if (uReset > 0.5 || h4.w <= 0.0 || any(lessThan(prev, vec2(0.0))) || any(greaterThan(prev, vec2(1.0)))) { gl_FragColor = c; return; }
  float px = length((vUv - prev) * vec2(m + 1));
  vec4 h = clamp(textureLod(tHist, prev, 0.0), m1 - sg * 3.0 - 0.01, m1 + sg * 3.0 + 0.01);
  if (!(h.r > -1e4) || !(h.a >= 0.0)) h = c;
  gl_FragColor = mix(h, c, mix(0.08, 0.30, clamp(px * 0.02, 0.0, 1.0)));
}
`;

/** Roughness-aware blur, long along the surface normal's screen direction: the vertical streaks of a wet street. */
export const SSR_BLUR = DEPTH + /* glsl */`
uniform sampler2D tG; uniform sampler2D tSSR; uniform float uAxis;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 g = texelFetch(tG, p, 0);
  if (g.w < 0.02) { gl_FragColor = vec4(0.0); return; }
  vec2 tx = 1.0 / vec2(textureSize(tG, 0));
  vec4 c = texelFetch(tSSR, p, 0);
  vec3 N = octDec(g.yz); vec2 dir = length(N.xy) > 0.05 ? normalize(N.xy) : vec2(0.0, 1.0);
  float foot = max(c.a, max(textureLod(tSSR, vUv + dir * tx * 6.0, 0.0).a, textureLod(tSSR, vUv - dir * tx * 6.0, 0.0).a));
  float H = float(textureSize(tG, 0).y);
  float r = uAxis > 0.5 ? foot * H * 0.20 : foot * H * 0.016;
  r = clamp(r, 0.75, uAxis > 0.5 ? H * 0.075 : 5.0);
  if (uAxis < 0.5) dir = vec2(-dir.y, dir.x);
  vec4 s = c; float w = 1.0; float j = agDither(gl_FragCoord.xy) - 0.5;
  const int N_T = SSR_TAPS;
  for (int i = 1; i <= N_T; i++) for (int k = -1; k <= 1; k += 2) {
    float o = (float(i) + (uAxis > 0.5 ? j * 0.8 : 0.0)) / float(N_T); vec2 uv = vUv + dir * tx * (o * r * float(k));
    vec4 gs = textureLod(tG, uv, 0.0);
    float ww = exp(-o * o * 2.2) * step(0.02, gs.w) * exp(-abs(gs.x - g.x) / (0.12 * g.x + 0.2));
    s += textureLod(tSSR, uv, 0.0) * ww; w += ww;
  }
  gl_FragColor = s / w;
}
`;

/** Opaque + AO + SSR + fog + shafts. Copies depth so blended objects can be tested against it. */
export const COMPOSITE = DEPTH + /* glsl */`
uniform sampler2D tColor; uniform sampler2D tDepth; uniform sampler2D tG; uniform sampler2D tAO; uniform sampler2D tSSR;
uniform vec4 uK; // ao strength, ssr strength, shaft strength, sky fog
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float d = texelFetch(tDepth, p, 0).r;
  vec4 c = texelFetch(tColor, p, 0);
  float z = linZ(d); vec3 col = c.rgb;
  if (!(col.r >= 0.0) || !(col.g >= 0.0) || !(col.b >= 0.0)) col = vec3(0.0); // NaN guard
  vec2 hs = vec2(textureSize(tG, 0)), hp = vUv * hs - 0.5; ivec2 b = ivec2(floor(hp)); vec2 f = hp - vec2(b); ivec2 m = ivec2(hs) - 1;
  vec2 ao = vec2(0.0); vec4 ssr = vec4(0.0); vec3 nn = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), q = clamp(b + o, ivec2(0), m);
    vec4 g = texelFetch(tG, q, 0);
    float k = mix(1.0 - f.x, f.x, float(o.x)) * mix(1.0 - f.y, f.y, float(o.y));
    k = (k + 0.004) * (1.0 / (1e-3 + abs(g.x - z) / (z * 0.02 + 0.02)));
    ao += texelFetch(tAO, q, 0).rg * k; 
    #if SSR_ON
      ssr += texelFetch(tSSR, q, 0) * k; nn += octDec(g.yz) * k;
    #endif
    w += k;
  }
  ao /= w;
  vec3 vp = viewPos(vUv, z), rd = mat3(uCamW) * vp;
  if (!ISSKY(d)) {
    #if SSR_ON
    if (c.a > 0.02) {
      float gloss = c.a > 1.0 ? c.a - 1.0 : c.a;
      float NoV = abs(dot(normalize(nn), normalize(-vp)));
      col = max(vec3(0.0), col + ssr.rgb / w * agMirror(gloss, NoV) * uK.y);
    }
    #endif
    // occlusion belongs to ambient light: spare bright (directly lit, emissive) pixels
    if (uK.x > 0.0) { // pow(0, 0) is NaN on some drivers: no occlusion pass must mean no occlusion, not a black frame
    float l = agLuma(col) * agMisc.w; float a = mix(ao.x, 1.0, smoothstep(0.35, 2.2, l) * 0.85);
    a = pow(max(a, 1e-3), uK.x);
    col *= mix(vec3(a), vec3(1.0), 0.25 * col / (agLuma(col) + 1e-3) * (1.0 - a) * step(0.001, agLuma(col)));
    }
    vec4 fg = agFog(cameraPosition + rd); col = col * fg.a + fg.rgb;
  } else {
    vec4 fg = agFog(cameraPosition + rd); col = mix(col, col * fg.a + fg.rgb, uK.w);
  }
  col += agSunColor.rgb * ao.y * uK.z;
  gl_FragColor = vec4(col, 0.0);
  gl_FragDepth = d;
}
`;

/** Screen velocity (uv per frame), view distance and mover mask. Cars are rigid boxes, so no geometry pass is needed. */
export const VELOCITY = DEPTH + /* glsl */`
uniform sampler2D tDepth; uniform mat4 uPrevVP; uniform vec4 uJit; uniform int uMovN;
uniform mat4 uMovInv[8]; uniform mat4 uMovPrev[8]; uniform vec4 uMovExt[8]; uniform vec4 uMovC[8];
void main() {
  float z = linZ(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r);
  vec3 rel = mat3(uCamW) * viewPos(vUv, z);
  vec3 w = cameraPosition + rel, pw = w; float mask = 0.0;
  if (z < 300.0) for (int i = 0; i < 8; i++) {
    if (i >= uMovN) break;
    vec3 dc = w - uMovC[i].xyz; if (dot(dc, dc) > uMovC[i].w) continue;
    vec3 l = (uMovInv[i] * vec4(w, 1.0)).xyz;
    if (all(lessThan(abs(l - vec3(0.0, uMovExt[i].w, 0.0)), uMovExt[i].xyz))) { pw = (uMovPrev[i] * vec4(l, 1.0)).xyz; mask = i == 0 ? 1.0 : 0.5; break; }
  }
  vec4 c = uPrevVP * vec4(pw, 1.0);
  vec2 prev = c.xy / max(c.w, 1e-4) * 0.5 + 0.5;
  vec2 v = c.w <= 0.0 ? vec2(0.0) : (vUv - uJit.xy) - prev;
  gl_FragColor = vec4(clamp(v, -0.5, 0.5), z, mask);
}
`;

/** Temporal anti-aliasing: variance clipping in YCoCg on range-compressed colour, reactive mask from blended coverage. */
export const TAA = /* glsl */`
#include <ag_common>
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tHist; uniform sampler2D tVel; uniform vec4 uJit; uniform float uReset;
vec3 enc(vec3 c) { c = max(c, vec3(0.0)) * agMisc.w; return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 dec(vec3 c) { return c / max(1e-3, 1.0 - max(c.r, max(c.g, c.b))) / agMisc.w; }
vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 toC(vec3 c) { float t = c.x - c.z; return vec3(t + c.y, c.x + c.z, t - c.y); }
vec3 hist(vec2 uv, vec2 res) { // sharp (Catmull-Rom) in the compressed range: in linear light its negative lobes cut teeth into bright edges
  vec2 p = uv * res, c = floor(p - 0.5) + 0.5, f = p - c, f2 = f * f, f3 = f2 * f;
  vec2 w0 = -0.5 * f3 + f2 - 0.5 * f, w1 = 1.5 * f3 - 2.5 * f2 + 1.0, w3 = 0.5 * f3 - 0.5 * f2, w2 = 1.0 - w0 - w1 - w3, w12 = w1 + w2;
  vec2 a = (c - 1.0) / res, b = (c + w2 / w12) / res, d = (c + 2.0) / res;
  vec3 s = enc(texture(tHist, vec2(b.x, b.y)).rgb) * w12.x * w12.y + enc(texture(tHist, vec2(b.x, a.y)).rgb) * w12.x * w0.y + enc(texture(tHist, vec2(b.x, d.y)).rgb) * w12.x * w3.y
         + enc(texture(tHist, vec2(a.x, b.y)).rgb) * w0.x * w12.y + enc(texture(tHist, vec2(d.x, b.y)).rgb) * w3.x * w12.y;
  return s / (w12.x * w12.y + w12.x * w0.y + w12.x * w3.y + w0.x * w12.y + w3.x * w12.y);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tColor, 0) - 1; vec2 res = vec2(m + 1);
  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0); float wsum = 0.0, react = 0.0, zc = 1e9; ivec2 best = p;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = clamp(p + ivec2(x, y), ivec2(0), m);
    vec4 s = texelFetch(tColor, q, 0); vec3 c = toY(enc(s.rgb));
    vec2 o = vec2(x, y) - uJit.zw; float w = exp(-2.0 * dot(o, o));
    sum += c * w; wsum += w; m1 += c; m2 += c * c; react = max(react, s.a);
    float z = texelFetch(tVel, q, 0).z; if (z < zc) { zc = z; best = q; }
  }
  vec3 cur = sum / wsum;
  vec4 v = texelFetch(tVel, best, 0);
  vec2 prev = vUv - v.xy;
  if (uReset > 0.5 || any(lessThan(prev, vec2(0.0))) || any(greaterThan(prev, vec2(1.0)))) { gl_FragColor = vec4(dec(max(toC(cur), vec3(0.0))), 1.0); return; }
  vec3 mu = m1 / 9.0, sg = sqrt(max(m2 / 9.0 - mu * mu, vec3(0.0)));
  float px = length(v.xy * res);
  vec3 h = toY(max(hist(prev, res), vec3(0.0)));
  float gam = mix(1.35, 0.95, clamp(px * 0.12, 0.0, 1.0));
  vec3 e = sg * gam + 0.0015, dH = h - mu, r = abs(dH / e); float k = max(r.x, max(r.y, r.z));
  if (k > 1.0) h = mu + dH / k;
  float a = mix(0.07, 0.16, clamp(px * 0.05, 0.0, 1.0));
  a = mix(a, 0.55, clamp(react, 0.0, 1.0) * 0.8);
  vec3 o = max(toC(mix(h, cur, a)), vec3(0.0));
  gl_FragColor = vec4(dec(min(o, vec3(0.995))), 1.0);
}
`;

export const TILE_MAX = /* glsl */`
#include <ag_common>
uniform sampler2D tVel; uniform vec3 uRad; varying vec2 vUv;
vec2 radial(vec2 uv, vec4 v) { return v.w > 0.9 ? vec2(0.0) : (uv - vec2(0.5, 0.56)) * uRad.x * smoothstep(0.08, 0.6, length(uv - vec2(0.5, 0.56))) * (1.0 / (1.0 + v.z * 0.02)); }
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy) * 16, s = textureSize(tVel, 0) - 1; vec2 mx = vec2(0.0); float l = 0.0;
  for (int y = 1; y < 16; y += 3) for (int x = 1; x < 16; x += 3) {
    ivec2 q = min(b + ivec2(x, y), s); vec4 v = texelFetch(tVel, q, 0); vec2 u = v.xy * uRad.y + radial((vec2(q) + 0.5) / vec2(s + 1), v);
    float d = dot(u, u); if (d > l) { l = d; mx = u; }
  }
  gl_FragColor = vec4(mx, 0.0, 1.0);
}
`;
export const TILE_NB = /* glsl */`
uniform sampler2D tVel;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(tVel, 0) - 1; vec2 mx = vec2(0.0); float l = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = texelFetch(tVel, clamp(p + ivec2(x, y), ivec2(0), s), 0).xy; float d = dot(u, u); if (d > l) { l = d; mx = u; } }
  gl_FragColor = vec4(mx, 0.0, 1.0);
}
`;
/** McGuire-style reconstruction: fast things smear over slow ones, sharp things (the player's car) stay sharp. */
export const MOTION = /* glsl */`
#include <ag_common>
varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tVel; uniform sampler2D tTile; uniform vec3 uRad; // radial strength, shutter scale, max length (uv)
uniform float uSpan; // 1 = whole shutter, then 1/taps to fill the gaps between the first pass's samples
vec2 radial(vec2 uv, vec4 v) { return v.w > 0.9 ? vec2(0.0) : (uv - vec2(0.5, 0.56)) * uRad.x * smoothstep(0.08, 0.6, length(uv - vec2(0.5, 0.56))) * (1.0 / (1.0 + v.z * 0.02)); }
void main() {
  vec2 res = vec2(textureSize(tColor, 0));
  vec4 c = texelFetch(tColor, ivec2(gl_FragCoord.xy), 0);
  vec2 vm = textureLod(tTile, vUv, 0.0).xy; 
  float lm = length(vm); if (lm > uRad.z) { vm *= uRad.z / lm; }
  float lpx = length(vm * res);
  if (lpx < 1.0) { gl_FragColor = c; return; }
  vec4 vc = texelFetch(tVel, ivec2(gl_FragCoord.xy), 0);
  vec2 uc = vc.xy * uRad.y + radial(vUv, vc); float lc = min(length(uc * res), lpx);
  float w = 1.0 / max(1.0, lc * 0.6); vec3 s = c.rgb * w;
  for (int i = 0; i < MB_TAPS; i++) {
    float t = ((float(i) + 0.5) / float(MB_TAPS) - 0.5) * uSpan; // shutter centred on the frame
    vec2 uv = vUv + vm * t; vec4 vs = textureLod(tVel, uv, 0.0);
    vec2 us = vs.xy * uRad.y + radial(uv, vs); float ls = min(length(us * res), lpx), d = abs(t) * lpx * 2.0;
    float zf = clamp(1.0 + (vc.z - vs.z) / (0.02 * min(vc.z, vs.z) + 0.05), 0.0, 1.0);  // sample in front
    float zb = clamp(1.0 - (vc.z - vs.z) / (0.02 * min(vc.z, vs.z) + 0.05), 0.0, 1.0);  // sample behind
    if (vs.w > 0.4 && vc.w < 0.4 && vs.z < vc.z + 1.5) { zf = 1.0; zb = 0.0; } // a car next to road at the same distance is in front of it: no smear of its lights into the blur beside it
    float ww = zf * clamp(1.0 - d / max(ls, 1e-3), 0.0, 1.0) + zb * clamp(1.0 - d / max(lc, 1e-3), 0.0, 1.0)
             + (1.0 - smoothstep(0.95 * ls, 1.05 * ls + 0.01, d)) * (1.0 - smoothstep(0.95 * lc, 1.05 * lc + 0.01, d)) * 2.0;
    s += textureLod(tColor, uv, 0.0).rgb * ww; w += ww;
  }
  gl_FragColor = vec4(s / w, 1.0);
}
`;

export const BLOOM_DOWN = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tSrc; uniform vec4 uT; // threshold, knee, clamp, first?
vec3 S(vec2 o, vec2 t) { return textureLod(tSrc, vUv + o * t, 0.0).rgb; }
#if FIRST
vec3 pre(vec3 c) {
  c = min(max(c, vec3(0.0)) * agMisc.w, vec3(uT.z)); float b = max(c.r, max(c.g, c.b));
  float s = clamp(b - uT.x + uT.y, 0.0, 2.0 * uT.y); s = s * s / (4.0 * uT.y + 1e-4);
  return c * max(s, b - uT.x) / max(b, 1e-4);
}
#endif
void main() {
  vec2 t = 1.0 / vec2(textureSize(tSrc, 0));
  vec3 a = S(vec2(-2, 2), t), b = S(vec2(0, 2), t), c = S(vec2(2, 2), t), d = S(vec2(-2, 0), t), e = S(vec2(0), t), f = S(vec2(2, 0), t), g = S(vec2(-2, -2), t), h = S(vec2(0, -2), t), i = S(vec2(2, -2), t);
  vec3 j = S(vec2(-1, 1), t), k = S(vec2(1, 1), t), l = S(vec2(-1, -1), t), m = S(vec2(1, -1), t);
  #if FIRST
    // Karis average per 2x2 group keeps single hot pixels from flickering
    vec3 g0 = pre((j + k + l + m) * 0.25), g1 = pre((a + b + d + e) * 0.25), g2 = pre((b + c + e + f) * 0.25), g3 = pre((d + e + g + h) * 0.25), g4 = pre((e + f + h + i) * 0.25);
    float w0 = 0.5 / (1.0 + agLuma(g0)), w1 = 0.125 / (1.0 + agLuma(g1)), w2 = 0.125 / (1.0 + agLuma(g2)), w3 = 0.125 / (1.0 + agLuma(g3)), w4 = 0.125 / (1.0 + agLuma(g4));
    vec3 o = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
  #else
    vec3 o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  #endif
  gl_FragColor = vec4(max(o, vec3(0.0)), 1.0);
}
`;
/**
 * The wide part of the glow follows with a delay: a lamp post in front of the sun hides it for a single frame, and without this the
 * whole picture blinks with it. Looked up where the same direction was last frame, so the glow does not trail when the car turns.
 */
export const BLOOM_KEEP = DEPTH + /* glsl */`
uniform sampler2D tSrc; uniform sampler2D tPrev; uniform mat4 uPrevVP; uniform float uK;
void main() {
  vec3 c = textureLod(tSrc, vUv, 0.0).rgb; vec4 q = uPrevVP * vec4(mat3(uCamW) * viewPos(vUv, 1.0), 0.0); vec2 p = q.xy / max(q.w, 1e-4) * 0.5 + 0.5;
  vec3 h = textureLod(tPrev, clamp(p, 0.0, 1.0), 0.0).rgb; if (q.w <= 0.0 || !(h.r + h.g + h.b < 1e5)) h = c;
  gl_FragColor = vec4(mix(h, c, uK), 1.0);
}
`;
export const BLOOM_UP = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform sampler2D tBase; uniform float uW;
void main() {
  vec2 t = 1.0 / vec2(textureSize(tSrc, 0));
  vec3 s = textureLod(tSrc, vUv, 0.0).rgb * 4.0;
  s += (textureLod(tSrc, vUv + vec2(t.x, 0), 0.0).rgb + textureLod(tSrc, vUv - vec2(t.x, 0), 0.0).rgb + textureLod(tSrc, vUv + vec2(0, t.y), 0.0).rgb + textureLod(tSrc, vUv - vec2(0, t.y), 0.0).rgb) * 2.0;
  s += textureLod(tSrc, vUv + t, 0.0).rgb + textureLod(tSrc, vUv - t, 0.0).rgb + textureLod(tSrc, vUv + vec2(t.x, -t.y), 0.0).rgb + textureLod(tSrc, vUv + vec2(-t.x, t.y), 0.0).rgb;
  gl_FragColor = vec4(textureLod(tBase, vUv, 0.0).rgb + s / 16.0 * uW, 1.0);
}
`;
/** Horizontal anamorphic streak, three widening passes. */
export const STREAK = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uS; // stride px, first?
void main() {
  float t = uS.x / float(textureSize(tSrc, 0).x); vec3 s = vec3(0.0); float w = 0.0;
  for (int i = -4; i <= 4; i++) { float k = exp(-float(i * i) * 0.12); vec3 c = textureLod(tSrc, vUv + vec2(float(i) * t, 0.0), 0.0).rgb;
    if (uS.y > 0.5) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(2.0, 9.0, b) * min(1.0, 14.0 / max(b, 1e-3)); } s += c * k; w += k; }
  gl_FragColor = vec4(s / w, 1.0);
}
`;
/** 1x1: how much of the sun disc is visible, smoothed over time. */
export const SUN_VIS = /* glsl */`
#include <ag_common>
uniform sampler2D tDepth; uniform sampler2D tPrev; uniform vec4 uSun; uniform float uK;
void main() {
  float v = 0.0;
  if (uSun.z > 0.0) for (int i = 0; i < 24; i++) {
    float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 24.0) * 0.014; vec2 uv = uSun.xy + vec2(cos(a) * r * uSun.w, sin(a) * r);
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      float d = textureLod(tDepth, uv, 0.0).r;
      #ifdef USE_REVERSED_DEPTH_BUFFER
        v += d <= 0.0 ? 1.0 : 0.0;
      #else
        v += d >= 1.0 ? 1.0 : 0.0;
      #endif
    }
  }
  gl_FragColor = vec4(mix(texelFetch(tPrev, ivec2(0), 0).r, v / 24.0, uK), 0.0, 0.0, 1.0);
}
`;

/** Quarter-res lens layer: refracting rain drops (static beads + runners) and dirt. xy = uv offset, z = film, w = dirt. */
export const LENS = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform vec3 uRain; // amount, aspect, speed
vec3 drops(vec2 uv, float t, float n, float seed) {
  vec2 g = uv * vec2(n, n * 0.55); float col = floor(g.x); g.y += t * (0.35 + 0.5 * agHash11(col + seed)) + agHash11(col * 3.1 + seed);
  vec2 id = floor(g), f = fract(g) - 0.5; vec3 h = vec3(agHash22(id + seed), agHash21(id * 1.7 + seed));
  float life = fract(t * 0.25 + h.z), wob = sin(uv.y * 30.0 + h.x * 6.28) * 0.12;
  vec2 c = vec2((h.x - 0.5) * 0.6 + wob, -0.45 + 0.9 * smoothstep(0.0, 1.0, life));
  vec2 d = (f - c) * vec2(1.0, 1.5); float r = 0.09 + 0.09 * h.y, m = smoothstep(r, r * 0.55, length(d)) * step(0.35, h.z);
  float trail = smoothstep(0.05, 0.0, abs(f.x - c.x)) * smoothstep(c.y, c.y + 0.5, f.y) * smoothstep(0.5, 0.2, f.y) * step(0.35, h.z);
  return vec3(-d / r * m, m + trail * 0.25);
}
vec3 beads(vec2 uv, float t, float n) {
  vec2 g = uv * n, id = floor(g), f = fract(g) - 0.5; vec3 h = vec3(agHash22(id), agHash21(id + 9.7));
  float life = fract(t * 0.18 * (0.6 + h.z) + h.x); vec2 d = f - (h.xy - 0.5) * 0.6; float r = 0.10 + 0.14 * h.z; r *= smoothstep(1.0, 0.7, life);
  float m = smoothstep(r, r * 0.6, length(d)) * step(0.62, h.y); return vec3(-d / max(r, 0.01) * m, m);
}
void main() {
  vec2 uv = vUv * vec2(uRain.y, 1.0); vec3 s = vec3(0.0);
  if (uRain.x > 0.0) { float t = agTime.x * uRain.z; s = beads(uv, agTime.x, 13.0) + beads(uv + 3.7, agTime.x, 22.0) * 0.7 + drops(uv, t, 9.0, 1.0) + drops(uv + 0.31, t * 1.2, 14.0, 7.0) * 0.8; s *= uRain.x; }
  s *= mix(0.05, 1.0, smoothstep(0.24, 0.52, length((vUv - vec2(0.5, 0.45)) * vec2(1.0, 0.85)))); // the air stream keeps the middle clear: the player's car and the road ahead are not refracted
  float dirt = pow(agFbm(uv * 6.0), 3.0) * 1.2 + smoothstep(0.62, 0.9, agNoise(uv * 23.0)) * 0.4;
  gl_FragColor = vec4(s.xy * 0.02, clamp(s.z, 0.0, 1.0), dirt);
}
`;

/** Bokeh gather at half-res with a hexagonal-ish disc; near field spreads over the focus plane. */
/** Half size colour (rgb) and signed blur radius (a: < 0 in front of the focus). Texels at another blur than the chosen one stay out, so sharp cars do not smear into the background. */
export const DOF_PRE = /* glsl */`
varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tVel; uniform vec4 uDof;
float coc(float z) { return clamp((z - uDof.x) / max(z, 0.1) * uDof.y, -1.0, 1.0); }
void main() {
  float cc = coc(textureLod(tVel, vUv, 0.0).z); vec2 t = 0.5 / vec2(textureSize(tColor, 0)); vec4 s = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 uv = vUv + t * vec2(i & 1, i >> 1) * 2.0 - t; float k = max(1e-3, 1.0 - 8.0 * abs(coc(textureLod(tVel, uv, 0.0).z) - cc));
    s += vec4(min(textureLod(tColor, uv, 0.0).rgb, vec3(60.0)), 1.0) * k;
  }
  gl_FragColor = vec4(s.rgb / s.a, cc);
}
`;
export const DOF = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tPre; uniform vec4 uDof; // focus, aperture, max radius (uv.y), aspect
void main() {
  vec4 o = textureLod(tPre, vUv, 0.0); float cc = o.a;
  vec3 s = o.rgb; float w = 1.0, near = 0.0;
  float rot = agDither(gl_FragCoord.xy) * 0.5;
  for (int i = 1; i <= DOF_TAPS; i++) {
    float a = float(i) * 2.399963 + rot, r = sqrt(float(i) / float(DOF_TAPS));
    float seg = AG_PI / 3.0, ph = mod(a, seg) - seg * 0.5; r *= mix(1.0, cos(seg * 0.5) / cos(ph), 0.45);
    vec4 c = textureLod(tPre, vUv + vec2(cos(a) / uDof.w, sin(a)) * r * uDof.z, 0.0); float cs = c.a;
    float reach = cs > cc ? min(abs(cs), abs(cc) * 2.0) : abs(cs); // the blur grows with the distance: comparing it compares depths
    float k = smoothstep(r - 0.12, r + 0.02, reach); if (k <= 0.0) continue;
    k *= 1.0 + 0.25 * smoothstep(0.75, 1.0, r);
    s += c.rgb * k; w += k; if (cs < 0.0) near += k;
  }
  gl_FragColor = vec4(s / w, max(smoothstep(0.02, 0.12, abs(cc)), clamp(near / float(DOF_TAPS) * 3.0, 0.0, 1.0)));
}
`;
export const DOF_MIX = /* glsl */`
varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tDof; uniform vec2 uFill; // half the distance between bokeh samples, uv
void main() {
  vec2 t = 0.75 / vec2(textureSize(tDof, 0)); vec4 d = 0.25 * (textureLod(tDof, vUv + t, 0.0) + textureLod(tDof, vUv - t, 0.0) + textureLod(tDof, vUv + vec2(t.x, -t.y), 0.0) + textureLod(tDof, vUv + vec2(-t.x, t.y), 0.0));
  // small lights would show the sample pattern as dots: close the gaps where the blur is wide
  vec4 g = d * 2.0; float w = 2.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982 + 0.39; vec4 q = textureLod(tDof, vUv + vec2(cos(a), sin(a)) * uFill * d.a, 0.0); float k = q.a; g += vec4(q.rgb, d.a) * k; w += k; }
  d.rgb = g.rgb / w;
  gl_FragColor = vec4(mix(textureLod(tColor, vUv, 0.0).rgb, d.rgb, d.a), 1.0);
}
`;
