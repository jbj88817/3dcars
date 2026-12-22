/**
 * Shared GLSL. Registered as THREE.ShaderChunk entries so any ShaderMaterial can write `#include <ag_common>`.
 * All per-frame values live in one std140 uniform block bound to binding point 0 for the whole app: materials do not
 * have to wire any uniforms to get time, sun, fog, dynamic lights or car positions.
 */
export const AG_LIGHTS = 8;
export const AG_CARS = 8;
export const AG_CASCADES = 3;

export const FRAME_BLOCK = /* glsl */`
#define AG_LIGHTS ${AG_LIGHTS}
#define AG_CARS ${AG_CARS}
#define AG_CASCADES ${AG_CASCADES}
layout(std140) uniform AgFrame {
  vec4 agTime;                 // x seconds, y dt, z frame index (mod 1024), w speedFx 0..1
  vec4 agRes;                  // render width, height, 1/width, 1/height
  vec4 agCam;                  // xyz main camera position, w = 1 while rendering the reflection cubemap
  vec4 agSunDir;               // xyz towards the light (world), w = temporal noise phase
  vec4 agSunColor;             // rgb linear, already multiplied by intensity
  vec4 agSky;                  // hemisphere light from above, linear * intensity
  vec4 agGround;               // hemisphere light from below
  vec4 agFogA;                 // rgb colour, w density
  vec4 agFogB;                 // x height falloff, y base height, z max opacity, w sun scatter power
  vec4 agFogC;                 // rgb sun scatter colour * strength, w env intensity
  vec4 agWeather;              // x rain, y snow, z dust, w embers (0..1)
  vec4 agMisc;                 // x number of active fx lights, y ssr max roughness, z cascades in use, w exposure
  vec4 agLightPos[AG_LIGHTS];  // xyz world, w radius
  vec4 agLightCol[AG_LIGHTS];  // rgb linear
  vec4 agCarPos[AG_CARS];      // xyz contact centre on the road, w height above the road (>= 50: unused slot)
  vec4 agCarFwd[AG_CARS];      // xyz forward, w half length
  vec4 agCarUp[AG_CARS];       // xyz up, w half width
  vec4 agCarGlow[AG_CARS];     // rgb underglow / tail light colour * strength, w head light strength
  mat4 agShadowMat[AG_CASCADES];
  vec4 agShadowInfo[AG_CASCADES]; // x texel size in uv, y world size of a texel, z depth bias, w filter radius in texels
  vec4 agRigKey;               // car light rig (AG_CAR_RIG): rgb key light, already divided by the exposure, w strength for the other cars
  vec4 agRigRim;               // rgb rim light, w coat highlight
  vec4 agRigHero;              // xyz middle of the player's car, w = 1 / exposure
};
`;

export const AG_COMMON = /* glsl */`
#ifndef AG_COMMON
#define AG_COMMON
${FRAME_BLOCK}
#define AG_PI 3.14159265359
float agSat(float x) { return clamp(x, 0.0, 1.0); }
vec3 agSat(vec3 x) { return clamp(x, 0.0, 1.0); }
float agLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float agSq(float x) { return x * x; }

// ── hashes and noise ──
float agHash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float agHash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 agHash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 agHash31(float p) { vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float agHash31(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float agNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(agHash21(i), agHash21(i + vec2(1, 0)), f.x), mix(agHash21(i + vec2(0, 1)), agHash21(i + vec2(1, 1)), f.x), f.y);
}
float agNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(agHash31(i), agHash31(i + vec3(1, 0, 0)), f.x), mix(agHash31(i + vec3(0, 1, 0)), agHash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(agHash31(i + vec3(0, 0, 1)), agHash31(i + vec3(1, 0, 1)), f.x), mix(agHash31(i + vec3(0, 1, 1)), agHash31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float agFbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * agNoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }
float agFbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * agNoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }
// Interleaved gradient noise, animated so the temporal filter can average it out.
float agDither(vec2 px) { return fract(52.9829189 * fract(dot(px + 5.588238 * agSunDir.w, vec2(0.06711056, 0.00583715)))); }

// Anti-aliased line of half width w centred on d = 0. fw = fwidth of the coordinate. Keeps energy when thinner than a pixel.
float agLine(float d, float w, float fw) { float e = max(fw, 1e-5); return clamp((w - abs(d)) / e + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / e); }

// ── height fog with sun in-scatter ── returns rgb = light added, a = transmittance of the surface colour
vec4 agFog(vec3 worldPos) {
  vec3 v = worldPos - cameraPosition;
  float L = length(v);
  if (agFogA.w <= 0.0 || L < 1e-3) return vec4(0.0, 0.0, 0.0, 1.0);
  vec3 rd = v / L; L = min(L, 40000.0);
  float k = agFogB.x;
  float base = agFogA.w * exp(-clamp((cameraPosition.y - agFogB.y) * k, -4.0, 60.0));
  float a = clamp(k * rd.y * L, -16.0, 80.0);
  float tau = base * L * (abs(a) < 1e-3 ? 1.0 - 0.5 * a : (1.0 - exp(-a)) / a);
  float f = min(1.0 - exp(-tau), 1.0) * agFogB.z;
  float sun = pow(max(dot(rd, agSunDir.xyz), 0.0), max(agFogB.w, 1.0));
  return vec4((agFogA.rgb + agFogC.rgb * sun) * f, 1.0 - f);
}
// For blended surfaces: fades to the fog colour.
vec3 agApplyFog(vec3 color, vec3 worldPos) { vec4 f = agFog(worldPos); return color * f.a + f.rgb; }
// For additive surfaces: only fades out.
vec3 agApplyFogAdd(vec3 color, vec3 worldPos) { return color * agFog(worldPos).a; }

// ── dynamic light pool (boosts, explosions, missiles) ──
vec3 agFxLightAt(int i, vec3 p, out vec3 dir) {
  vec3 d = agLightPos[i].xyz - p; float r = agLightPos[i].w, d2 = dot(d, d);
  float w = max(0.0, 1.0 - d2 / max(r * r, 1e-3));
  dir = d * inversesqrt(max(d2, 1e-4));
  return agLightCol[i].rgb * (w * w / (1.0 + d2 * 0.25));
}
// Lambert irradiance of the pool, wrap 0..1 softens the terminator (use 0.5+ for smoke and foliage).
vec3 agFxDiffuse(vec3 p, vec3 n, float wrap) {
  vec3 s = vec3(0.0), dir;
  int c = int(agMisc.x);
  for (int i = 0; i < AG_LIGHTS; i++) { if (i >= c) break; vec3 l = agFxLightAt(i, p, dir); s += l * max(0.0, (dot(n, dir) + wrap) / (1.0 + wrap)); }
  return s;
}
// Hemisphere ambient for a world normal, matches the scene's hemisphere light.
vec3 agAmbient(vec3 n) { return mix(agGround.rgb, agSky.rgb, 0.5 + 0.5 * n.y); }

// ── mirror convention ── the alpha channel of opaque materials is "gloss" 0..1. Both the material's own cubemap
// reflection and the screen-space reflection pass use this weight, so one can replace the other without a seam.
// Alpha and roughness must be exact inverses: SSR takes the cubemap reflection back out at the decoded roughness.
float agRoughToGloss(float rough) { float k = clamp((0.5 - rough) / 0.47, 0.0, 1.0); return k * k; }
float agGlossToRough(float gloss) { return mix(0.5, 0.03, sqrt(clamp(gloss, 0.0, 1.0))); }
float agMirror(float gloss, float NoV) {
  float g = clamp(gloss, 0.0, 1.0), f = pow(1.0 - clamp(NoV, 0.0, 1.0), 5.0);
  return smoothstep(0.0, 0.12, g) * mix(0.035 + 0.45 * f * (0.3 + 0.7 * g), 0.06 + 0.94 * f, g * g);
}

// ── car light rig ── a photographer's light on a boom next to the camera plus a rim light from behind the car, worked out
// in view space from the finished surface: no light objects, no extra programs. The key only fills up what the place
// leaves dark (have = light already on the surface), so it does nothing in the sun and carries the paint at night.
vec3 agCarRig(vec3 body, float coat, float metal, vec3 n, vec3 cn, vec3 v, vec3 worldPos, float have, float ao) {
  vec3 q = worldPos - agRigHero.xyz;
  float who = mix(1.0, agRigKey.w, smoothstep(6.0, 16.0, dot(q, q)));
  float e = agRigHero.w, room = e / (e + have * 1.6);
  vec3 l = normalize(v * 0.8 + vec3(-0.62, 0.74, 0.0));
  float lam = agSat((dot(n, l) + 0.22) / 1.22); lam *= mix(lam, 1.0, 0.25);
  vec3 o = body * agRigKey.rgb * (lam * room * (0.3 + 0.7 * ao));
  // softbox: a broad highlight with a defined edge that slides over decks and shoulders
  vec3 r = reflect(-v, cn);
  float f = 0.05 + 0.95 * pow(1.0 - agSat(dot(cn, v)), 5.0), box = smoothstep(0.62, 0.80, dot(r, normalize(vec3(-0.45, 0.85, 0.35))));
  o += agRigKey.rgb * (box * agRigRim.w * (coat * min(f, 0.16) + 0.16 * metal * body) * room * ao);
  // rim: an outline against a dark road on everything that turns away sideways; flat decks at a grazing angle stay out of it
  float g = pow(1.0 - agSat(dot(n, v)), 4.0) * smoothstep(0.25, 0.85, abs(n.x) + 0.35 * agSat(n.y)) * smoothstep(-0.5, 0.3, n.y);
  o += agRigRim.rgb * (0.45 + 1.4 * body) * (g * ao * (0.3 + 0.7 * room));
  return o * who;
}
#endif
`;

/** Needs `#include <ag_common>` first and the shared `agShadow0..2` samplers (engine.shared). */
export const AG_SHADOW = /* glsl */`
#ifndef AG_SHADOW
#define AG_SHADOW
// Tent-filtered comparison lookup, 5x5 texel footprint in 9 taps (Castaño).
float agTent(highp sampler2DShadow map, vec2 uv, float z, float texel) {
  float size = 1.0 / texel;
  vec2 p = uv * size + 0.5, st = p - floor(p), b = (floor(p) - 0.5) * texel;
  float s = st.x, t = st.y;
  float uw0 = 4.0 - 3.0 * s, uw1 = 7.0, uw2 = 1.0 + 3.0 * s;
  float u0 = (3.0 - 2.0 * s) / uw0 - 2.0, u1 = (3.0 + s) / uw1, u2 = s / uw2 + 2.0;
  float vw0 = 4.0 - 3.0 * t, vw1 = 7.0, vw2 = 1.0 + 3.0 * t;
  float v0 = (3.0 - 2.0 * t) / vw0 - 2.0, v1 = (3.0 + t) / vw1, v2 = t / vw2 + 2.0;
  float r = 0.0;
  r += uw0 * vw0 * texture(map, vec3(b + vec2(u0, v0) * texel, z));
  r += uw1 * vw0 * texture(map, vec3(b + vec2(u1, v0) * texel, z));
  r += uw2 * vw0 * texture(map, vec3(b + vec2(u2, v0) * texel, z));
  r += uw0 * vw1 * texture(map, vec3(b + vec2(u0, v1) * texel, z));
  r += uw1 * vw1 * texture(map, vec3(b + vec2(u1, v1) * texel, z));
  r += uw2 * vw1 * texture(map, vec3(b + vec2(u2, v1) * texel, z));
  r += uw0 * vw2 * texture(map, vec3(b + vec2(u0, v2) * texel, z));
  r += uw1 * vw2 * texture(map, vec3(b + vec2(u1, v2) * texel, z));
  r += uw2 * vw2 * texture(map, vec3(b + vec2(u2, v2) * texel, z));
  return r / 144.0;
}
// Rotated 5-tap disk, for the wide far cascades (noise is averaged by the temporal filter).
float agDisk(highp sampler2DShadow map, vec2 uv, float z, float r, float phi) {
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    float a = float(i) * 2.399963 + phi, q = sqrt((float(i) + 0.5) / 5.0) * r;
    s += texture(map, vec3(uv + vec2(cos(a), sin(a)) * q, z));
  }
  return s * 0.2;
}
vec3 agShadowCoord(int c, vec3 p, vec3 n) {
  float slope = 1.0 - abs(dot(n, agSunDir.xyz));
  vec3 q = p + n * agShadowInfo[c].y * (0.9 + 2.2 * slope);
  vec4 h = agShadowMat[c] * vec4(q, 1.0);
  #ifdef USE_REVERSED_DEPTH_BUFFER
    h.z += agShadowInfo[c].z;
  #else
    h.z -= agShadowInfo[c].z;
  #endif
  return h.xyz;
}
float agInside(vec3 c) { vec2 d = abs(c.xy - 0.5) * 2.0; return (c.z < 0.0 || c.z > 1.0) ? 0.0 : clamp((0.97 - max(d.x, d.y)) * 14.0, 0.0, 1.0); }
#define AG_SUN_SHADOW(M0, M1, M2, P, N, PX, OUT) { \\
  float agPhi = agDither(PX) * 6.2831853; float agS = 1.0, agT; vec3 agC; \\
  if (dot(N, agSunDir.xyz) > -0.15 && dot(agSunColor.rgb, vec3(1.0)) > 0.0) { \\
    float agRest = 1.0; float agAcc = 0.0; \\
    agC = agShadowCoord(0, P, N); agT = agInside(agC); \\
    if (agT > 0.0) { agAcc += agT * agTent(M0, agC.xy, agC.z, agShadowInfo[0].x); agRest -= agT; } \\
    if (agRest > 0.0 && agMisc.z > 1.5) { agC = agShadowCoord(1, P, N); agT = agInside(agC) * agRest; \\
      if (agT > 0.0) { agAcc += agT * agTent(M1, agC.xy, agC.z, agShadowInfo[1].x); agRest -= agT; } \\
      if (agRest > 0.0 && agMisc.z > 2.5) { agC = agShadowCoord(2, P, N); agT = agInside(agC) * agRest; \\
        if (agT > 0.0) { agAcc += agT * agDisk(M2, agC.xy, agC.z, agShadowInfo[2].x * agShadowInfo[2].w, agPhi); agRest -= agT; } } } \\
    agS = agAcc + agRest; } \\
  OUT = agS; }
#endif
`;

/** Convenience for ShaderMaterials: samplers + a plain function. */
export const AG_SUN = /* glsl */`
#include <ag_common>
#include <ag_shadow>
uniform highp sampler2DShadow agShadow0;
uniform highp sampler2DShadow agShadow1;
uniform highp sampler2DShadow agShadow2;
float agSunShadow(vec3 worldPos, vec3 worldNormal) {
  float o; AG_SUN_SHADOW(agShadow0, agShadow1, agShadow2, worldPos, worldNormal, gl_FragCoord.xy, o) return o;
}
`;

/** Cubemap helpers, needs the shared `agEnv` sampler. */
export const AG_ENV = /* glsl */`
#ifndef AG_ENV_FN
#define AG_ENV_FN
uniform samplerCube agEnv;
uniform float agEnvLod;
vec3 agEnvRadiance(vec3 dir, float roughness) {
  float r = clamp(roughness, 0.0, 1.0);
  return textureLod(agEnv, dir, agEnvLod * r * (2.0 - r)).rgb * agFogC.w;
}
vec3 agEnvIrradiance(vec3 n) { return textureLod(agEnv, n, agEnvLod).rgb * agFogC.w; }
#endif
`;

/** Soft intersections and depth-aware effects for blended materials: needs shared `agSceneDepth` and `agProjZ`. */
export const AG_SOFT = /* glsl */`
#ifndef AG_SOFT_FN
#define AG_SOFT_FN
uniform highp sampler2D agSceneDepth; uniform vec2 agProjZ;
// View distance (along the camera axis) of the opaque scene at a screen uv; 1e5 in the reflection cubemap.
float agSceneZAt(vec2 uv) {
  if (agCam.w > 0.5) return 1e5;
  float d = textureLod(agSceneDepth, uv, 0.0).r;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    return d <= 0.0 ? 1e5 : agProjZ.y / (d + agProjZ.x);
  #else
    return d >= 1.0 ? 1e5 : agProjZ.y / (d * 2.0 - 1.0 + agProjZ.x);
  #endif
}
float agSceneZ() { return agSceneZAt(gl_FragCoord.xy * agRes.zw); }
// 0 at the intersection with opaque geometry, 1 when it is \`range\` metres behind this fragment.
float agSoft(float range) {
  if (agCam.w > 0.5) return 1.0;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    float z = agProjZ.y / (gl_FragCoord.z + agProjZ.x);
  #else
    float z = agProjZ.y / (gl_FragCoord.z * 2.0 - 1.0 + agProjZ.x);
  #endif
  return clamp((agSceneZ() - z) / range, 0.0, 1.0);
}
#endif
`;
