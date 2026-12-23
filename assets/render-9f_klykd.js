import{A as e,Ct as t,D as n,E as r,Et as i,F as a,G as o,H as s,I as c,J as l,K as u,L as d,N as f,O as p,P as m,R as h,S as g,Tt as _,U as v,W as y,Y as b,Z as x,_ as S,a as C,b as w,bt as ee,c as T,ct as te,d as ne,dt as re,et as ie,f as E,ft as D,gt as ae,it as oe,k as se,lt as ce,m as le,o as ue,ot as de,p as et,rt as tt,s as nt,st as rt,v as it,w as at,wt as O,xt as ot,y as k,yt as st}from"./three-CRiUyv6k.js";import{n as ct,r as lt,t as ut}from"./grade-B0WzsVb8.js";import{p as A,t as dt}from"./index-Mh_PGEW6.js";import{a as en,i as tn,n as nn,o as rn,r as an,s as on,t as sn}from"./pools-D-l1wZvG.js";var cn=Object.defineProperty,ln=(e,t)=>{let n=Object.setPrototypeOf({},null);for(var r in e)cn(n,r,{get:e[r],enumerable:!0});return t&1||cn(n,Symbol.toStringTag,{value:`Module`}),t&2?n:Object.preventExtensions(n)},un=`
#ifndef AG_COMMON
#define AG_COMMON

#define AG_LIGHTS 8
#define AG_CARS 8
#define AG_CASCADES 3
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
`,dn=`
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
`,er=`
#include <ag_common>
#include <ag_shadow>
uniform highp sampler2DShadow agShadow0;
uniform highp sampler2DShadow agShadow1;
uniform highp sampler2DShadow agShadow2;
float agSunShadow(vec3 worldPos, vec3 worldNormal) {
  float o; AG_SUN_SHADOW(agShadow0, agShadow1, agShadow2, worldPos, worldNormal, gl_FragCoord.xy, o) return o;
}
`,tr=`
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
`,nr=`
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
`,j=C;function rr(e,t,n,r){let i=e.replace(t,()=>n);if(i===e)throw Error(`render: could not patch shader chunk (${r})`);return i}var ir=!1,ar=4,or=0,M=(e=1)=>{let t=or;return or+=ar*e,t},N={time:M(),res:M(),cam:M(),sunDir:M(),sunColor:M(),sky:M(),ground:M(),fogA:M(),fogB:M(),fogC:M(),weather:M(),misc:M(),lightPos:M(8),lightCol:M(8),carPos:M(8),carFwd:M(8),carUp:M(8),carGlow:M(8),shadowMat:M(12),shadowInfo:M(3),rigKey:M(),rigRim:M(),rigHero:M()},sr=or,cr=class{gl;data=new Float32Array(sr);buf=null;constructor(e){this.gl=e;for(let e=0;e<8;e++)this.data[N.carPos+e*4+3]=100;this.create()}create(){let e=this.gl;this.buf=e.createBuffer(),e.bindBuffer(e.UNIFORM_BUFFER,this.buf),e.bufferData(e.UNIFORM_BUFFER,this.data.byteLength,e.DYNAMIC_DRAW),e.bindBufferBase(e.UNIFORM_BUFFER,0,this.buf)}set(e,t,n,r,i){let a=this.data;a[e]=t,a[e+1]=n,a[e+2]=r,a[e+3]=i}upload(){let e=this.gl;e.bindBufferBase(e.UNIFORM_BUFFER,0,this.buf),e.bufferSubData(e.UNIFORM_BUFFER,0,this.data)}dispose(){this.gl.deleteBuffer(this.buf)}},P=`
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
`,lr=P+`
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
`,ur=P+`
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
`,dr=P+`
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
`,ei=P+`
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
`,ti=P+`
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
`,ni=P+`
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
`,ri=P+`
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
`,ii=P+`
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
`,ai=`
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
`,oi=`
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
`,si=`
uniform sampler2D tVel;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(tVel, 0) - 1; vec2 mx = vec2(0.0); float l = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = texelFetch(tVel, clamp(p + ivec2(x, y), ivec2(0), s), 0).xy; float d = dot(u, u); if (d > l) { l = d; mx = u; } }
  gl_FragColor = vec4(mx, 0.0, 1.0);
}
`,ci=`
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
`,li=`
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
`,ui=P+`
uniform sampler2D tSrc; uniform sampler2D tPrev; uniform mat4 uPrevVP; uniform float uK;
void main() {
  vec3 c = textureLod(tSrc, vUv, 0.0).rgb; vec4 q = uPrevVP * vec4(mat3(uCamW) * viewPos(vUv, 1.0), 0.0); vec2 p = q.xy / max(q.w, 1e-4) * 0.5 + 0.5;
  vec3 h = textureLod(tPrev, clamp(p, 0.0, 1.0), 0.0).rgb; if (q.w <= 0.0 || !(h.r + h.g + h.b < 1e5)) h = c;
  gl_FragColor = vec4(mix(h, c, uK), 1.0);
}
`,di=`
varying vec2 vUv; uniform sampler2D tSrc; uniform sampler2D tBase; uniform float uW;
void main() {
  vec2 t = 1.0 / vec2(textureSize(tSrc, 0));
  vec3 s = textureLod(tSrc, vUv, 0.0).rgb * 4.0;
  s += (textureLod(tSrc, vUv + vec2(t.x, 0), 0.0).rgb + textureLod(tSrc, vUv - vec2(t.x, 0), 0.0).rgb + textureLod(tSrc, vUv + vec2(0, t.y), 0.0).rgb + textureLod(tSrc, vUv - vec2(0, t.y), 0.0).rgb) * 2.0;
  s += textureLod(tSrc, vUv + t, 0.0).rgb + textureLod(tSrc, vUv - t, 0.0).rgb + textureLod(tSrc, vUv + vec2(t.x, -t.y), 0.0).rgb + textureLod(tSrc, vUv + vec2(-t.x, t.y), 0.0).rgb;
  gl_FragColor = vec4(textureLod(tBase, vUv, 0.0).rgb + s / 16.0 * uW, 1.0);
}
`,ea=`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uS; // stride px, first?
void main() {
  float t = uS.x / float(textureSize(tSrc, 0).x); vec3 s = vec3(0.0); float w = 0.0;
  for (int i = -4; i <= 4; i++) { float k = exp(-float(i * i) * 0.12); vec3 c = textureLod(tSrc, vUv + vec2(float(i) * t, 0.0), 0.0).rgb;
    if (uS.y > 0.5) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(2.0, 9.0, b) * min(1.0, 14.0 / max(b, 1e-3)); } s += c * k; w += k; }
  gl_FragColor = vec4(s / w, 1.0);
}
`,ta=`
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
`,na=`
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
`,ra=`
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
`,ia=`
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
`,aa=`
varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tDof; uniform vec2 uFill; // half the distance between bokeh samples, uv
void main() {
  vec2 t = 0.75 / vec2(textureSize(tDof, 0)); vec4 d = 0.25 * (textureLod(tDof, vUv + t, 0.0) + textureLod(tDof, vUv - t, 0.0) + textureLod(tDof, vUv + vec2(t.x, -t.y), 0.0) + textureLod(tDof, vUv + vec2(-t.x, t.y), 0.0));
  // small lights would show the sample pattern as dots: close the gaps where the blur is wide
  vec4 g = d * 2.0; float w = 2.0;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982 + 0.39; vec4 q = textureLod(tDof, vUv + vec2(cos(a), sin(a)) * uFill * d.a, 0.0); float k = q.a; g += vec4(q.rgb, d.a) * k; w += k; }
  d.rgb = g.rgb / w;
  gl_FragColor = vec4(mix(textureLod(tColor, vUv, 0.0).rgb, d.rgb, d.a), 1.0);
}
`,oa=new Map;function sa(e){let t=oa.get(e);return t||(t=new k(e),oa.set(e,t),oa.size>4e3&&oa.clear()),t}var ca={sunDir:[.4,.7,.3],sunColor:`#fff2dd`,sunIntensity:3,hemiSky:`#9fc4ff`,hemiGround:`#4a4038`,hemiIntensity:.6,envIntensity:1,exposure:1,fog:{color:`#a9bfd6`,density:4e-4,heightFalloff:.01,baseY:0,sunScatter:`#ffd9a0`,sunScatterPower:8,sunScatterStrength:.6,maxOpacity:.95},bloom:{threshold:1,knee:.5,strength:.18,radius:.75},grade:{lift:[0,0,0],gamma:[1,1,1],gain:[1,1,1],saturation:1,contrast:1,shadowTint:`#808080`,highlightTint:`#808080`,tintStrength:0},ssr:{strength:1,maxRoughness:.5},ao:{strength:1,radius:1.6},godrays:0,flare:0,vignette:.25,grain:.02,weather:{kind:`none`,intensity:0}},la=80,F={sunDir:0,sun:3,hemiS:6,hemiG:9,env:12,exposure:13,fogC:14,fogD:17,fogF:18,fogB:19,scatC:20,scatP:23,fogM:24,blT:25,blK:26,blS:27,blR:28,lift:29,gamma:32,gain:35,sat:38,con:39,shT:40,hiT:43,tS:46,ssrS:47,ssrR:48,aoS:49,aoR:50,god:51,flare:52,vig:53,grain:54,rain:55,snow:56,dust:57,embers:58,sunTint:59,rig:62},ua=class{v=new Float64Array(la);t=new Float64Array(la);fresh=!0;set(e){let t=this.t,n=(e,n,r=1)=>{let i=sa(n);t[e]=i.r*r,t[e+1]=i.g*r,t[e+2]=i.b*r},r=(e,n)=>{t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2]},i=Math.hypot(e.sunDir[0],e.sunDir[1],e.sunDir[2])||1;t[0]=e.sunDir[0]/i,t[1]=e.sunDir[1]/i,t[2]=e.sunDir[2]/i,n(F.sun,e.sunColor,e.sunIntensity),n(F.sunTint,e.sunColor),n(F.hemiS,e.hemiSky,e.hemiIntensity),n(F.hemiG,e.hemiGround,e.hemiIntensity),t[F.env]=e.envIntensity,t[F.exposure]=e.exposure,n(F.fogC,e.fog.color),t[F.fogD]=e.fog.density,t[F.fogF]=e.fog.heightFalloff,t[F.fogB]=e.fog.baseY,n(F.scatC,e.fog.sunScatter,e.fog.sunScatterStrength),t[F.scatP]=e.fog.sunScatterPower,t[F.fogM]=e.fog.maxOpacity,t[F.blT]=e.bloom.threshold,t[F.blK]=e.bloom.knee,t[F.blS]=e.bloom.strength,t[F.blR]=e.bloom.radius,r(F.lift,e.grade.lift),r(F.gamma,e.grade.gamma),r(F.gain,e.grade.gain),t[F.sat]=e.grade.saturation,t[F.con]=e.grade.contrast,n(F.shT,e.grade.shadowTint),n(F.hiT,e.grade.highlightTint),t[F.tS]=e.grade.tintStrength,t[F.ssrS]=e.ssr.strength,t[F.ssrR]=e.ssr.maxRoughness,t[F.aoS]=e.ao.strength,t[F.aoR]=e.ao.radius,t[F.god]=e.godrays,t[F.flare]=e.flare,t[F.vig]=e.vignette,t[F.grain]=e.grain,t[F.rig]=e.carLight??1;let a=e.weather,o=a.intensity;t[F.rain]=a.kind===`rain`?o:0,t[F.snow]=a.kind===`snow`?o:0,t[F.dust]=a.kind===`dust`?o:0,t[F.embers]=a.kind===`embers`?o:0}snap(){this.fresh=!0}update(e){let t=this.fresh?1:1-Math.exp(-e/.28);this.fresh=!1;let n=this.v,r=this.t;for(let e=0;e<la;e++){let i=r[e]-n[e];n[e]=Math.abs(i)<1e-7?r[e]:n[e]+i*t}let i=Math.hypot(n[0],n[1],n[2])||1;n[0]/=i,n[1]/=i,n[2]/=i}},da=new et;da.setAttribute(`position`,new E(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3)),da.setAttribute(`uv`,new E(new Float32Array([0,0,2,0,0,2]),2));var eo=`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;function to(e,t,n,r={}){return new D({name:e,vertexShader:eo,fragmentShader:t,uniforms:n,depthTest:!1,depthWrite:!1,toneMapped:!1,blending:0,...r})}function I(e,t,n={}){return new i(Math.max(1,Math.round(e)),Math.max(1,Math.round(t)),{type:m,format:rt,minFilter:v,magFilter:v,wrapS:it,wrapT:it,depthBuffer:!1,stencilBuffer:!1,generateMipmaps:!1,...n})}var no=class{r;cam=new le;mesh=new b(da);gl;inv;constructor(e){this.r=e,this.gl=e.getContext(),this.inv=[this.gl.COLOR_ATTACHMENT0],this.mesh.frustumCulled=!1,this.cam._reversedDepth=e.capabilities.reversedDepthBuffer,this.cam.matrixWorldAutoUpdate=!1}draw(e,t,n=!1,r=0,i=0){this.r.setRenderTarget(t,r,i),!n&&t&&this.gl.invalidateFramebuffer(this.gl.FRAMEBUFFER,this.inv),e.uniformsNeedUpdate=!0,this.r.renderBufferDirect(this.cam,null,da,e,this.mesh,null)}},ro=class{ext;gl;pending=[];pool=[];active=null;names=[`frame`];pick=0;want=`frame`;ms={frame:0};profile=!1;constructor(e){this.gl=e,this.ext=e.getExtension(`EXT_disjoint_timer_query_webgl2`)}get available(){return!!this.ext}frameStart(){if(!this.ext)return;let e=this.gl;for(let t=this.pending.length-1;t>=0;t--){let n=this.pending[t];if(n.name!==this.active&&e.getQueryParameter(n.q,e.QUERY_RESULT_AVAILABLE)){if(!e.getParameter(this.ext.GPU_DISJOINT_EXT)){let t=e.getQueryParameter(n.q,e.QUERY_RESULT)/1e6,r=this.ms[n.name];this.ms[n.name]=r?r+(t-r)*.12:t}this.pool.push(n.q),this.pending.splice(t,1)}}this.profile?(this.pick=(this.pick+1)%(this.names.length*2),this.want=this.pick%2?this.names[this.pick>>1]:`frame`):this.want=`frame`,this.want===`frame`&&this.start(`frame`)}start(e){if(!this.ext||this.active||this.pending.length>6)return;let t=this.pool.pop()??this.gl.createQuery();this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT,t),this.active=e,this.pending.push({q:t,name:e})}stop(){this.active&&this.ext&&(this.gl.endQuery(this.ext.TIME_ELAPSED_EXT),this.active=null)}section(e){this.ext&&(this.profile&&!this.names.includes(e)&&this.names.push(e),this.want!==`frame`&&(this.active&&this.active!==e&&this.stop(),this.want===e&&!this.active&&this.start(e)))}frameEnd(){this.stop()}},io=[{f:new O(1,0,0),r:new O(0,0,-1),u:new O(0,-1,0)},{f:new O(-1,0,0),r:new O(0,0,1),u:new O(0,-1,0)},{f:new O(0,1,0),r:new O(1,0,0),u:new O(0,0,1)},{f:new O(0,-1,0),r:new O(1,0,0),u:new O(0,0,-1)},{f:new O(0,0,1),r:new O(1,0,0),u:new O(0,-1,0)},{f:new O(0,0,-1),r:new O(-1,0,0),u:new O(0,-1,0)}],ao=`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec3 uF; uniform vec3 uR; uniform vec3 uU; uniform vec3 uCR; uniform vec3 uCU; uniform vec2 uPZ;
void main() {
  vec2 n = vUv * 2.0 - 1.0; vec3 d = uF + n.x * uR + n.y * uU;
  vec2 uv = vec2(dot(d, uCR), dot(d, uCU)) * 0.5 + 0.5;
  float z = textureLod(tDepth, uv, 0.0).r;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    float dist = z <= 0.0 ? 40000.0 : uPZ.y / (z + uPZ.x);
  #else
    float dist = z >= 1.0 ? 40000.0 : uPZ.y / (z * 2.0 - 1.0 + uPZ.x);
  #endif
  vec3 c = textureLod(tColor, uv, 0.0).rgb; if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0);
  vec4 f = agFog(cameraPosition + d * dist); c = c * f.a + f.rgb;
  float m = max(c.r, max(c.g, c.b)); c *= min(1.0, 48.0 / max(m, 1e-4));
  gl_FragColor = vec4(c, 1.0);
}
`,oo=`
#include <ag_common>
varying vec2 vUv; uniform samplerCube tSrc; uniform vec3 uF; uniform vec3 uR; uniform vec3 uU; uniform float uRough; uniform float uSize;
float vdc(uint b) { b = (b << 16u) | (b >> 16u); b = ((b & 0x55555555u) << 1u) | ((b & 0xAAAAAAAAu) >> 1u); b = ((b & 0x33333333u) << 2u) | ((b & 0xCCCCCCCCu) >> 2u); b = ((b & 0x0F0F0F0Fu) << 4u) | ((b & 0xF0F0F0F0u) >> 4u); b = ((b & 0x00FF00FFu) << 8u) | ((b & 0xFF00FF00u) >> 8u); return float(b) * 2.3283064365386963e-10; }
void main() {
  vec2 n = vUv * 2.0 - 1.0; vec3 N = normalize(uF + n.x * uR + n.y * uU);
  if (uRough < 0.01) { gl_FragColor = vec4(textureLod(tSrc, N, 0.0).rgb, 1.0); return; }
  float a = uRough * uRough, a2 = a * a;
  vec3 T = normalize(cross(abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), N)), B = cross(N, T);
  vec3 s = vec3(0.0); float w = 0.0;
  for (uint i = 0u; i < NS; i++) {
    vec2 x = vec2((float(i) + 0.5) / float(NS), vdc(i));
    float ct = sqrt((1.0 - x.x) / (1.0 + (a2 - 1.0) * x.x)), st = sqrt(1.0 - ct * ct), ph = 6.2831853 * x.y;
    vec3 H = T * (cos(ph) * st) + B * (sin(ph) * st) + N * ct, L = 2.0 * dot(N, H) * H - N; float nl = dot(N, L);
    if (nl <= 0.0) continue;
    float D = a2 / (AG_PI * agSq(ct * ct * (a2 - 1.0) + 1.0)), pdf = D * 0.25 + 1e-4;
    float lod = max(0.0, 0.5 * log2(6.0 * uSize * uSize / (4.0 * AG_PI * float(NS) * pdf)) + 0.75);
    s += textureLod(tSrc, L, lod).rgb * nl; w += nl;
  }
  gl_FragColor = vec4(s / max(w, 1e-4), 1.0);
}
`,so=class{r;size;texture;maxLod;rt;src;out;cams=[];copy;filt;next=0;filled=0;constructor(n,r,i,a){this.r=n,this.size=r,this.rt=I(r,r,{depthBuffer:!0,samples:r>=256?4:0}),this.rt.depthTexture=new at(r,r,e),this.src=new ue(r,{type:m,generateMipmaps:!0,minFilter:y,depthBuffer:!1}),this.out=new ue(r,{type:m,generateMipmaps:!1,minFilter:y,depthBuffer:!1}),this.maxLod=Math.log2(r)-3;for(let e=0;e<=this.maxLod;e++)this.out.texture.mipmaps.push({width:r>>e,height:r>>e});this.out.texture.mapping=301,this.out.texture.isPMREMTexture=!0,this.out.texture.name=`agReflections`,this.texture=this.out.texture;for(let e=0;e<6;e++){let t=new tt(90,1,.3,6e4);t._reversedDepth=a,t.updateProjectionMatrix(),t.up.set(0,1,0),e===2&&t.up.set(0,0,1),e===3&&t.up.set(0,0,-1),t.lookAt(io[e].f),t.updateMatrixWorld(),t.layers.set(0),t.layers.enable(2),this.cams.push(t)}this.copy=to(`agCubeCopy`,ao,{tColor:{value:this.rt.texture},tDepth:{value:this.rt.depthTexture},uF:{value:null},uR:{value:null},uU:{value:null},uCR:{value:new O},uCU:{value:new O},uPZ:{value:new t(this.cams[0].projectionMatrix.elements[10],this.cams[0].projectionMatrix.elements[14])}}),this.filt=to(`agCubeFilter`,oo,{tSrc:{value:this.src.texture},uF:{value:null},uR:{value:null},uU:{value:null},uRough:{value:0},uSize:{value:r}},{defines:{NS:`${i}u`}})}update(e,t,n,r,i){this.filled<6&&(n=6);let a=this.r,o=a.getContext();for(let s=0;s<n;s++){let c=this.next;this.next=(this.next+1)%6,this.filled=Math.min(6,this.filled+1);let l=this.cams[c],u=io[c];l.position.copy(t),l.updateMatrixWorld(),a.setRenderTarget(this.rt),a.clear(!0,!0,!1),a.render(e,l),i(()=>{let e=this.copy.uniforms,t=l.matrixWorld.elements;e.uF.value=u.f,e.uR.value=u.r,e.uU.value=u.u,e.uCR.value.set(t[0],t[1],t[2]),e.uCU.value.set(t[4],t[5],t[6]),r.cam.matrixWorld.copy(l.matrixWorld),r.cam.matrixWorldInverse.copy(l.matrixWorldInverse),r.draw(this.copy,this.src,!1,c);let i=s===n-1;if(n<6||i){a.setRenderTarget(null);let e=a.properties.get(this.src.texture).__webglTexture;a.state.bindTexture(o.TEXTURE_CUBE_MAP,e,void 0),o.generateMipmap(o.TEXTURE_CUBE_MAP);for(let e=n<6?c:0;e<(n<6?c+1:6);e++){let t=io[e],n=this.filt.uniforms;n.uF.value=t.f,n.uR.value=t.r,n.uU.value=t.u;for(let t=0;t<=this.maxLod;t++){n.uRough.value=1-Math.sqrt(1-t/this.maxLod);let i=this.size>>t;this.out.viewport.set(0,0,i,i),this.out.scissor.set(0,0,i,i),r.draw(this.filt,this.out,!1,e,t)}}this.out.viewport.set(0,0,this.size,this.size),this.out.scissor.set(0,0,this.size,this.size),a.setRenderTarget(null)}})}}invalidate(){this.filled=0}dispose(){this.rt.dispose(),this.rt.depthTexture?.dispose(),this.src.dispose(),this.out.dispose(),this.copy.dispose(),this.filt.dispose()}},co={low:[{radius:48,size:1024,every:1,ahead:.62,blur:1},{radius:260,size:1024,every:3,ahead:.75,blur:1.6}],medium:[{radius:34,size:1536,every:1,ahead:.6,blur:1},{radius:150,size:1536,every:2,ahead:.75,blur:1.4},{radius:620,size:1024,every:6,ahead:.7,blur:1.5}],high:[{radius:30,size:2048,every:1,ahead:.6,blur:1},{radius:130,size:2048,every:2,ahead:.75,blur:1.4},{radius:700,size:2048,every:6,ahead:.7,blur:1.6}],ultra:[{radius:28,size:3072,every:1,ahead:.6,blur:1},{radius:130,size:3072,every:1,ahead:.75,blur:1.4},{radius:800,size:3072,every:4,ahead:.7,blur:1.8}]},lo=new O,uo=new O,L=new O,R=new O,es=new O,ts=900,ns=class{scene;shared;block;reversed;lights=[];cfg=[];frame=0;dirty=!0;lastDir=new O;at=[0,1,2].map(()=>new O(1e9,0,0));constructor(e,t,n,r){this.scene=e,this.shared=t,this.block=n,this.reversed=r}configure(e){for(let e of this.lights)this.scene.remove(e,e.target),e.shadow.dispose(),e.dispose();this.lights.length=0,this.cfg=co[e],this.cfg.forEach((e,t)=>{let n=new r(0xffffff,0);n.name=`agSun${t}`,n.castShadow=!0,n.shadow.mapSize.set(e.size,e.size),n.shadow.autoUpdate=!1,n.shadow.needsUpdate=!0;let i=n.shadow.camera;i.left=-e.radius,i.right=e.radius,i.top=e.radius,i.bottom=-e.radius,i.near=0,i.far=ts*2,i._reversedDepth=this.reversed,i.layers.mask=11,i.updateProjectionMatrix(),this.lights.push(n),this.scene.add(n,n.target)}),this.dirty=!0}get count(){return this.lights.length}invalidate(){this.dirty=!0}update(e,t,n,r){this.frame++;let i=this.lights[0];i.color.copy(n),i.intensity=r,t.dot(this.lastDir)<.99999&&(this.dirty=!0,this.lastDir.copy(t)),L.copy(t).normalize(),uo.set(0,1,0),Math.abs(L.y)>.999&&uo.set(0,0,1),lo.crossVectors(uo,L).normalize(),uo.crossVectors(L,lo),es.set(0,0,-1).transformDirection(e.matrixWorld);let a=this.block.data;for(let t=0;t<this.lights.length;t++){let n=this.cfg[t],i=this.lights[t];R.setFromMatrixPosition(e.matrixWorld).addScaledVector(es,n.radius*n.ahead);let o=this.dirty||(this.frame+t)%n.every===0||this.at[t].distanceToSquared(R)>n.radius*n.radius*.09,s=r>0;if(i.shadow.needsUpdate=o&&s,!o||!s)continue;this.at[t].copy(R);let c=2*n.radius/n.size,l=Math.round(R.dot(lo)/c)*c,u=Math.round(R.dot(uo)/c)*c,d=Math.round(R.dot(L)/8)*8;R.set(0,0,0).addScaledVector(lo,l).addScaledVector(uo,u).addScaledVector(L,d),i.target.position.copy(R),i.position.copy(R).addScaledVector(L,ts),i.shadow.camera.up.set(0,1,0),Math.abs(L.y)>.999&&i.shadow.camera.up.set(0,0,1),i.updateMatrixWorld(),i.target.updateMatrixWorld();let f=i.shadow;f.updateMatrices(i);let p=N.shadowMat+t*16;for(let e=0;e<16;e++)a[p+e]=f.matrix.elements[e];let m=N.shadowInfo+t*4;a[m]=1/n.size,a[m+1]=c,a[m+2]=(c*.6+.004)/(ts*2),a[m+3]=n.blur}this.dirty=!1}idle(){for(let e of this.lights)e.shadow.needsUpdate=!1}bindSamplers(){for(let e=0;e<3;e++){let t=this.lights[Math.min(e,this.lights.length-1)];this.shared[`agShadow${e}`].value=t?.shadow.map?.depthTexture??null}}},rs=35665,is=35666;function as(e,t){let n=this.cache,r=0,i=0,a=0;if(t.isVector3===!0){let e=t;r=e.x,i=e.y,a=e.z}else if(t.isColor===!0){let e=t;r=e.r,i=e.g,a=e.b}else{let e=t;r=e[0],i=e[1],a=e[2]}r=Math.fround(r),i=Math.fround(i),a=Math.fround(a),(n[0]!==r||n[1]!==i||n[2]!==a)&&(n[0]=r,n[1]=i,n[2]=a,e.uniform3fv(this.addr,n))}function os(e,t){let n=this.cache,r=0,i=0,a=0,o=0;if(t.isVector4===!0){let e=t;r=e.x,i=e.y,a=e.z,o=e.w}else if(t.isQuaternion===!0){let e=t;r=e.x,i=e.y,a=e.z,o=e.w}else{let e=t;r=e[0],i=e[1],a=e[2],o=e[3]}r=Math.fround(r),i=Math.fround(i),a=Math.fround(a),o=Math.fround(o),(n[0]!==r||n[1]!==i||n[2]!==a||n[3]!==o)&&(n[0]=r,n[1]=i,n[2]=a,n[3]=o,e.uniform4fv(this.addr,n))}function ss(e){let t=e=>{for(let n of e)if(n.seq)t(n.seq);else if(n.size===void 0&&n.addr&&Array.isArray(n.cache)&&(n.type===rs||n.type===is)){let e=n.type===rs;n.cache=new Float32Array(e?3:4).fill(NaN),n.setValue=e?as:os}};for(let n of e.info.programs??[])t(n.getUniforms().seq)}var cs=`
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
`,ls=cs+`
float H(vec2 uv) { vec3 a = vor(uv, 60.0), b = vor(uv + 0.37, 110.0); float st = smoothstep(0.02, 0.35, a.y) * (0.55 + 0.45 * a.z), st2 = smoothstep(0.02, 0.35, b.y) * (0.5 + 0.5 * b.z);
  return st * 0.62 + st2 * 0.28 + pf(uv, 24.0) * 0.18; }
void main() { float e = 1.0 / 1024.0; float h = H(vUv), hx = H(vUv + vec2(e, 0.0)), hy = H(vUv + vec2(0.0, e)); vec3 a = vor(vUv, 60.0);
  vec2 n = clamp(vec2(h - hx, h - hy) * 1.6, -1.0, 1.0); gl_FragColor = vec4(n * 0.5 + 0.5, mix(0.25, 1.0, a.z * a.z) * (0.6 + 0.4 * h), h); }
`,us=cs+`
void main() { float r = pf(vUv, 6.0), g = pf(vUv + 0.31, 11.0); vec2 s = vUv * vec2(1.0, 1.0); float st = pn(s * vec2(64.0, 4.0), 64.0) * 0.6 + pn(s * vec2(128.0, 8.0), 128.0) * 0.4;
  gl_FragColor = vec4(r, g, st, smoothstep(0.35, 0.75, pf(vUv + 0.77, 4.0))); }
`,ds=cs+`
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
`,ec={type:ee,format:rt,wrapS:ce,wrapT:ce,minFilter:y,magFilter:v,generateMipmaps:!0};function tc(e,t,n){let r=(r,i,a)=>{let o=I(r,r,ec);o.texture.anisotropy=n,o.texture.name=a;let s=to(a,i,{});return t(()=>e.draw(s,o)),s.dispose(),o.texture},i=I(256,256,ec);return i.texture.anisotropy=4,{asphalt:r(1024,ls,`agAsphalt`),noise:r(512,us,`agNoise`),ripple:i,rippleMat:to(`agRippleGen`,ds,{})}}(function(){if(ir)return;ir=!0,j.ag_common=un,j.ag_shadow=dn,j.ag_env=tr,j.ag_soft=nr,j.ag_sun=er.replace(`#include <ag_common>`,un).replace(`#include <ag_shadow>`,dn),j.opaque_fragment=`
#if defined( AG_CAR_RIG ) && defined( STANDARD )
  if ( agRigHero.w > 0.0 ) {
    float agHave = agLuma( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / max( agLuma( material.diffuseColor ), 0.004 );
    outgoingLight += agCarRig( diffuseColor.rgb, material.clearcoat, metalnessFactor, geometryNormal, geometryClearcoatNormal, geometryViewDir, agWorldPos, agHave, AG_CAR_RIG );
  }
#endif
#ifdef OPAQUE
  #if defined( AG_GLOSS )
    diffuseColor.a = AG_GLOSS;
  #elif defined( AG_SSR ) && defined( STANDARD )
    diffuseColor.a = agRoughToGloss( material.roughness ) * step( material.roughness, max( agMisc.y, 0.05 ) );
  #else
    diffuseColor.a = 0.0;
  #endif
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( min( outgoingLight, vec3( 400.0 ) ), diffuseColor.a );
`,j.fog_pars_vertex=`#ifndef AG_NO_FOG
varying vec3 vAgFogPos;
#endif
`,j.fog_vertex=`#ifndef AG_NO_FOG
vAgFogPos = ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix );
#endif
`,j.fog_pars_fragment=`#ifndef AG_NO_FOG
varying vec3 vAgFogPos;
#endif
`+un,j.fog_fragment=`
#if ! defined( OPAQUE ) && ! defined( AG_NO_FOG )
  #ifdef AG_ADDITIVE
    gl_FragColor.rgb = agApplyFogAdd( gl_FragColor.rgb, vAgFogPos );
  #else
    gl_FragColor.rgb = agApplyFog( gl_FragColor.rgb, vAgFogPos );
  #endif
#endif
`,j.shadowmap_pars_vertex=``,j.shadowmap_vertex=``,j.shadowmap_pars_fragment=un+dn+`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform highp sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
  float agBuiltinShadow( vec3 p, vec3 n ) {
    float o;
    #if NUM_DIR_LIGHT_SHADOWS > 2
      AG_SUN_SHADOW( directionalShadowMap[ 0 ], directionalShadowMap[ 1 ], directionalShadowMap[ 2 ], p, n, gl_FragCoord.xy, o )
    #elif NUM_DIR_LIGHT_SHADOWS > 1
      AG_SUN_SHADOW( directionalShadowMap[ 0 ], directionalShadowMap[ 1 ], directionalShadowMap[ 1 ], p, n, gl_FragCoord.xy, o )
    #else
      AG_SUN_SHADOW( directionalShadowMap[ 0 ], directionalShadowMap[ 0 ], directionalShadowMap[ 0 ], p, n, gl_FragCoord.xy, o )
    #endif
    return o;
  }
#endif
`,j.shadowmask_pars_fragment=`
float getShadowMask() { return 1.0; }
`;let e=j.lights_fragment_begin,t=e.indexOf(`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`),n=e.indexOf(`#if ( NUM_RECT_AREA_LIGHTS > 0 )`);if(t<0||n<0)throw Error(`render: could not patch lights_fragment_begin`);e=e.slice(0,t)+`
#if defined( RE_Direct )
  vec3 agWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  vec3 agWorldN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
  #if NUM_DIR_LIGHTS > 0
    DirectionalLight directionalLight;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      #if UNROLLED_LOOP_INDEX == 0 || UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS
        #if UNROLLED_LOOP_INDEX == 0
          directionalLight = DirectionalLight( ( viewMatrix * vec4( agSunDir.xyz, 0.0 ) ).xyz, agSunColor.rgb );
        #else
          directionalLight = directionalLights[ i ];
        #endif
        getDirectionalLightInfo( directionalLight, directLight );
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && UNROLLED_LOOP_INDEX == 0
          if ( receiveShadow ) directLight.color *= agBuiltinShadow( agWorldPos, agWorldN );
        #endif
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      #endif
    }
    #pragma unroll_loop_end
  #endif
  {
    int agN = int( agMisc.x );
    for ( int k = 0; k < AG_LIGHTS; k ++ ) {
      if ( k >= agN ) break;
      vec3 agD;
      vec3 agL = agFxLightAt( k, agWorldPos, agD );
      if ( dot( agL, vec3( 1.0 ) ) > 0.0005 ) {
        directLight.color = agL;
        directLight.direction = normalize( ( viewMatrix * vec4( agD, 0.0 ) ).xyz );
        directLight.visible = true;
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
  }
#endif

`+e.slice(n),e=e.replace(/&& defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS \)/,``);let r=e=>rr(e,`hemisphereLights[ i ]`,`agHemi( UNROLLED_LOOP_INDEX )`,`hemisphere light`);j.lights_fragment_begin=r(e),j.lights_pars_begin=un+rr(r(j.lights_pars_begin),`uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];`,`uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	HemisphereLight agHemi( int i ) {
	#if NUM_HEMI_LIGHTS > 1
		if ( i > 0 ) return hemisphereLights[ i ];
	#endif
		return HemisphereLight( viewMatrix[ 1 ].xyz, agSky.rgb, agGround.rgb );
	}`,`hemisphere uniforms`);let i=u.prototype,a=function(e){this.blending===2&&(e.fragmentShader=`#define AG_ADDITIVE
`+e.fragmentShader)};i.onBeforeCompile=a,i.customProgramCacheKey=function(){return this.onBeforeCompile===a?this.blending===2?`ag+`:`ag`:this.onBeforeCompile.toString()}})();var nc={low:{scale:.75,minScale:.55,maxPixels:13e5,msaa:0,taa:!0,ao:null,ssr:null,shafts:!1,mb:0,bloomMips:5,probe:[128,24,.5],lens:!1,dofTaps:24},medium:{scale:1,minScale:.6,maxPixels:21e5,msaa:0,taa:!0,ao:[1,3],ssr:[20,5],shafts:!0,mb:5,bloomMips:6,probe:[128,32,1],lens:!0,dofTaps:36},high:{scale:1,minScale:.66,maxPixels:38e5,msaa:4,taa:!0,ao:[2,3],ssr:[28,7],shafts:!0,mb:7,bloomMips:7,probe:[256,40,2],lens:!0,dofTaps:48},ultra:{scale:1,minScale:.75,maxPixels:84e5,msaa:4,taa:!0,ao:[3,4],ssr:[44,9],shafts:!0,mb:9,bloomMips:7,probe:[256,64,3],lens:!0,dofTaps:72}},rc=class{rect=null;look=new ua;valid=!1;frame=0;prevVP=new l;prevCam=new O(1e9,0,0);prevFwd=new O;was=Array.from({length:8},()=>new l);wasOk=new Uint8Array(8);hist=[];ssr=[];sun=[];glow=[];histI=0;ssrI=0;sunI=0;glowI=0;probe=null;probeAcc=0;cut(){this.valid=!1,this.wasOk.fill(0)}},ic=(e,t)=>e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.material.id===t.material.id?e.materialVariant===t.materialVariant?e.z===t.z?e.id-t.id:e.z<t.z?-1:1:e.materialVariant-t.materialVariant:e.material.id-t.material.id:e.renderOrder<t.renderOrder?-1:1:e.groupOrder<t.groupOrder?-1:1,ac=(e,t)=>e.groupOrder===t.groupOrder?e.renderOrder===t.renderOrder?e.z===t.z?e.id-t.id:e.z>t.z?-1:1:e.renderOrder<t.renderOrder?-1:1:e.groupOrder<t.groupOrder?-1:1,oc=[];for(let e=1;e<=8;e++){let t=t=>{let n=1,r=0,i=e;for(;i>0;)n/=t,r+=i%t*n,i=Math.floor(i/t);return r};oc.push([t(2)-.5,t(3)-.5])}var sc=3,cc=new D({name:`agHook`,vertexShader:`void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,fragmentShader:`void main() { discard; }`,depthTest:!1,depthWrite:!1,colorWrite:!1}),lc=cc.clone();lc.transparent=!0;var uc=class{canvas;renderer;scene=new re;shared={uTime:{value:0},uDt:{value:0},uResolution:{value:new t(1,1)},uSunDir:{value:new O(0,1,0)},uSunColor:{value:new k(1,1,1)},uSpeedFx:{value:0},agShadow0:{value:null},agShadow1:{value:null},agShadow2:{value:null},agEnv:{value:null},agEnvLod:{value:5},agSceneColor:{value:null},agSceneDepth:{value:null},agProjZ:{value:new t},agAsphalt:{value:null},agNoiseTex:{value:null},agRipple:{value:null}};quality=`high`;noReflect=new Set;distort=new re;distortActive=!1;movers=[];fxLights=[];block;timer;cameraPos=new O;warmers=[];debug=``;dynamicScale=!0;rig={night:.5,day:1.1,rim:.9,box:4.5,rival:1.2,tint:.18};roadWet=0;railAt=.12;get darkness(){let e=this.view.look.v,t=Math.max(e[F.sun],e[F.sun+1],e[F.sun+2])*Math.max(0,Math.min(1,e[1]*4+.6));return Math.min(1,Math.max(0,(1.7-t)/1.2))}weather={rain:0,snow:0,dust:0,embers:0};skip=new Set;frameIndex=0;gl;reversed;tier=nc.high;passes;shadows;views=[new rc];view=this.views[0];hemi=new a(0xffffff,0xffffff,1);sky=null;empty=new re;runner=new re;runMesh;hookStart;hookMid;hookEnd;inFrame=!1;w=1;h=1;dpr=1;scale=1;rw=0;rh=0;rtMain;rtHdr;rtG;rtAO=[];rtSSR=[];rtVel;rtTile=[];rtMB=[];rtDown=[];rtUp=[];rtStreak=[];rtLens;rtDistort;rtDof=[];rtLdr;m={};depthU;camera;fx;dt=1/60;baseProj=new l;vp=new l;jx=0;jy=0;gpuAvg=0;dtAvg=16.6;lastCalls=0;lastTris=0;skyRestore=[];black;detail;constructor(e,t){this.canvas=e;let n=this.renderer=new nt({canvas:e,antialias:!1,alpha:!1,depth:!1,stencil:!1,powerPreference:`high-performance`,reversedDepthBuffer:!0});n.debug.checkShaderErrors=!1,n.toneMapping=0,n.outputColorSpace=o,n.autoClear=!1,n.info.autoReset=!1,n.setClearColor(0,0),n.shadowMap.enabled=!0,n.shadowMap.type=1,n.sortObjects=!0,n.setOpaqueSort(ic),n.setTransparentSort(ac),this.gl=n.getContext(),this.reversed=n.capabilities.reversedDepthBuffer,this.block=new cr(this.gl),this.timer=new ro(this.gl),this.passes=new no(n),this.shadows=new ns(this.scene,this.shared,this.block,this.reversed),this.black=new g(new Uint8Array([0,0,0,255]),1,1),this.black.needsUpdate=!0,e.addEventListener(`webglcontextrestored`,()=>{this.block.create();for(let e of this.views)e.cut(),e.probe?.invalidate()}),this.hemi.position.set(0,1,0),this.scene.add(this.hemi),this.distort.matrixWorldAutoUpdate=!0,this.runMesh=this.hook(cc,()=>{}),this.runner.add(this.runMesh),this.block.upload(),this.detail=tc(this.passes,e=>this.run(e),Math.min(16,n.capabilities.getMaxAnisotropy())),this.shared.agAsphalt.value=this.detail.asphalt,this.shared.agNoiseTex.value=this.detail.noise,this.shared.agRipple.value=this.detail.ripple.texture;let r=(e,t,n)=>{let r=new f;r.renderOrder=e,r.name=`agHook`;let i=this.hook(t,n);return i.renderOrder=e,r.add(i),this.scene.add(r),r};this.hookStart=r(-1e9,cc,()=>this.onOpaqueStart()),this.hookMid=r(-1e9,lc,()=>this.onOpaqueDone()),this.hookEnd=r(1e9,lc,()=>this.onSceneDone()),this.setHooks(!1);for(let e=0;e<8;e++)this.fxLights.push({pos:new O,color:new k,radius:1,intensity:0});this.depthU={uP:{value:new _},uPZ:this.shared.agProjZ,uCamW:{value:new l}},this.view.look.set(ca),this.setQuality(t)}hook(e,t){let n=new b(da,e);return n.frustumCulled=!1,n.onBeforeRender=t,n}setHooks(e){this.hookStart.visible=this.hookMid.visible=this.hookEnd.visible=e}run(e){this.runMesh.onBeforeRender=e,this.renderer.setRenderTarget(null),this.renderer.render(this.runner,this.passes.cam),this.renderer.setRenderTarget(null)}setQuality(e){this.quality=e,this.tier=nc[e],this.shadows.configure(e),this.makeProbes(),this.buildMaterials(),this.scale=this.tier.scale,this.allocate(!0)}makeProbes(){let[e,t]=this.tier.probe;for(let n of this.views)n.probe&&n.probe.size===e||(n.probe?.dispose(),n.probe=new so(this.renderer,e,t,this.reversed));let n=this.views[0].probe;this.shared.agEnv.value=n.texture,this.shared.agEnvLod.value=n.maxLod,this.scene.environment=n.texture}bindProbe(e){if(this.views.length<2)return;let t=this.renderer.properties,n=t.get(this.views[0].probe.texture),r=t.get(e.probe.texture);this.probeTex??=n.__webglTexture??null,e===this.views[0]?(this.probeTex&&(n.__webglTexture=this.probeTex),this.probeTex=null):r.__webglTexture?n.__webglTexture=r.__webglTexture:this.probeTex=null}probeTex=null;setViews(e){let t=Math.max(1,e?.length??1),n=t!==this.views.length;for(this.useView(0);this.views.length>t;){let e=this.views.pop();this.killView(e),e.probe?.dispose()}for(;this.views.length<t;){let e=new rc;e.look.v.set(this.views[0].look.v),this.views.push(e)}this.views.forEach((t,n)=>{t.rect=e?.[n]??null}),n&&(this.makeProbes(),this.shadows.invalidate()),this.allocate(n)}useView(e){this.view=this.views[Math.min(e,this.views.length-1)]}resetView(){this.view.cut(),this.view.probe?.invalidate()}resize(e,t,n){this.w=Math.max(1,e),this.h=Math.max(1,t),this.dpr=n,this.renderer.setPixelRatio(1),this.renderer.setSize(Math.round(this.w*n),Math.round(this.h*n),!1),this.allocate()}renderScale=1;allocate(t=!1){let n=this.views[0].rect,r=n?.w??Math.round(this.w*this.dpr),i=n?.h??Math.round(this.h*this.dpr),a=this.tier,o=this.views.length,s=Math.min(1,Math.sqrt(a.maxPixels*(o>1&&a.scale===1?1.5:1)/(r*i*o))),c=this.scale*s*this.renderScale,l=Math.max(16,Math.round(r*c/2)*2),u=Math.max(16,Math.round(i*c/2)*2);if(!t&&l===this.rw&&u===this.rh)return;this.rw=l,this.rh=u,this.disposeTargets();let d=l/2,f=u/2,p=ie,m={type:ot,format:te},h=()=>{let t=new at(l,u,e);return t.minFilter=t.magFilter=p,t};this.rtMain=I(l,u,{depthBuffer:!0,samples:a.msaa}),this.rtMain.depthTexture=h(),this.rtHdr=I(l,u,{depthBuffer:!0}),this.rtHdr.depthTexture=h(),this.rtG=I(d,f,{type:e,minFilter:p,magFilter:p}),(a.ao||a.shafts)&&(this.rtAO=[0,1].map(()=>I(d,f,{type:ee,format:rt}))),a.ssr&&(this.rtSSR=[0,1,2].map(()=>I(d,f))),this.rtVel=I(l,u,{minFilter:p,magFilter:p});for(let e of this.views)e.cut(),a.taa&&(e.hist=[0,1].map(()=>I(l,u))),a.taa&&a.ssr&&(e.ssr=[0,1].map(()=>I(d,f))),e.sun=[0,1].map(()=>I(1,1,{minFilter:p,magFilter:p})),e.glow=[0,1].map(()=>I(d>>sc,f>>sc,m));this.rtTile=[0,1].map(()=>I(Math.ceil(l/16),Math.ceil(u/16))),this.rtMB=[0,1].map(()=>I(l,u)),this.rtDown=[],this.rtUp=[];for(let e=0,t=d,n=f;e<a.bloomMips;e++,t=Math.max(1,t>>1),n=Math.max(1,n>>1))this.rtDown.push(I(t,n,m)),this.rtUp.push(I(t,n,m));this.rtStreak=[0,1].map(()=>I(l/8,u/3,m)),this.rtLens=I(l/4,u/4),this.rtDistort=I(l/4,u/4),this.rtDof=[I(d,f),I(l,u),I(d,f,{minFilter:p,magFilter:p})],this.rtLdr=I(l,u,{type:ee}),this.shared.agSceneColor.value=this.rtMain.texture,this.shared.agSceneDepth.value=this.rtMain.depthTexture,this.shared.uResolution.value.set(l,u)}killView(e){for(let t of[e.hist,e.ssr,e.sun,e.glow])t.forEach(el),t.length=0}disposeTargets(){[this.rtMain,this.rtHdr,this.rtG,this.rtVel,this.rtLens,this.rtDistort,this.rtLdr].forEach(el),[this.rtAO,this.rtSSR,this.rtMB,this.rtTile,this.rtDown,this.rtUp,this.rtStreak,this.rtDof].forEach(e=>e.forEach(el)),this.views.forEach(e=>this.killView(e)),this.rtAO=[],this.rtSSR=[]}buildMaterials(){for(let e in this.m)this.m[e].dispose();let e=this.tier,n=this.depthU,r=this.shared,i=()=>({value:null}),a=()=>({value:new _}),o=()=>({value:Array.from({length:8},()=>new l)}),s=()=>({value:Array.from({length:8},()=>new _)}),c=(e,t,n,r={},i={})=>{this.m[e]=to(`ag_${e}`,t,n,{defines:r,...i})};c(`gbuf`,lr,{...n,tDepth:i(),tColor:i()}),c(`ao`,ur,{...n,tG:i(),uAO:{value:new t},uShaft:{value:0},agShadow1:r.agShadow1,agShadow2:r.agShadow2},{AO_ON:+!!e.ao,AO_SLICES:e.ao?.[0]??1,AO_STEPS:e.ao?.[1]??1,SHAFTS_ON:+!!e.shafts}),c(`aoBlur`,dr,{...n,tG:i(),tAO:i()}),c(`ssr`,ei,{...n,tG:i(),tColor:i(),uClamp:{value:10},agEnv:r.agEnv,agEnvLod:r.agEnvLod,tRipple:r.agRipple},{SSR_STEPS:e.ssr?.[0]??1}),c(`ssrTemporal`,ti,{...n,tG:i(),tSSR:i(),tHist:i(),uPrevVP:{value:this.view.prevVP},uJit:a(),uReset:{value:1}}),c(`ssrBlur`,ni,{...n,tG:i(),tSSR:i(),uAxis:{value:0}},{SSR_TAPS:e.ssr?.[1]??1}),c(`composite`,ri,{...n,tColor:i(),tDepth:i(),tG:i(),tAO:i(),tSSR:i(),uK:a()},{SSR_ON:+!!e.ssr},{depthTest:!0,depthWrite:!0,depthFunc:1}),c(`velocity`,ii,{...n,tDepth:i(),uPrevVP:{value:this.view.prevVP},uJit:a(),uMovN:{value:0},uMovInv:o(),uMovPrev:o(),uMovExt:s(),uMovC:s()}),c(`taa`,ai,{tColor:i(),tHist:i(),tVel:i(),uJit:a(),uReset:{value:1}}),c(`tileMax`,oi,{tVel:i(),uRad:{value:new O}}),c(`tileNb`,si,{tVel:i()}),c(`motion`,ci,{tColor:i(),tVel:i(),tTile:i(),uRad:{value:new O},uSpan:{value:1}},{MB_TAPS:Math.max(1,e.mb)}),c(`bloomFirst`,li,{tSrc:i(),uT:a()},{FIRST:1}),c(`bloomDown`,li,{tSrc:i(),uT:a()},{FIRST:0}),c(`bloomKeep`,ui,{...n,tSrc:i(),tPrev:i(),uPrevVP:{value:this.view.prevVP},uK:{value:1}}),c(`bloomUp`,di,{tSrc:i(),tBase:i(),uW:{value:1}}),c(`streak`,ea,{tSrc:i(),uS:{value:new t}}),c(`sunVis`,ta,{tDepth:i(),tPrev:i(),uSun:a(),uK:{value:1}}),c(`lens`,na,{uRain:{value:new O}});let u=a();c(`dofPre`,ra,{tColor:i(),tVel:i(),uDof:u}),c(`dof`,ia,{tPre:i(),uDof:u},{DOF_TAPS:e.dofTaps}),c(`dofMix`,aa,{tColor:i(),tDof:i(),uFill:{value:new t}}),c(`grade`,ct,{tColor:i(),tBloom:i(),tStreak:i(),tSunVis:i(),tLens:i(),tDistort:i(),uBloom:a(),uSun:a(),uSunTint:{value:new O},uOptics:a(),uLift:{value:new O},uGamma:{value:new O(1,1,1)},uGain:{value:new O(1,1,1)},uShadowTint:{value:new O},uHighTint:{value:new O},uTone:a(),uFlash:a(),uFade:{value:1},uFilter:{value:0}}),c(`present`,lt,{tSrc:i(),uG:a()},{USE_FXAA:+!e.msaa}),c(`blit`,`varying vec2 vUv; uniform sampler2D tSrc; uniform vec4 uK; void main() { gl_FragColor = vec4(abs(textureLod(tSrc, vUv, 0.0).rgb) * uK.rgb + (uK.a > 0.0 ? textureLod(tSrc, vUv, 0.0).aaa * uK.a : vec3(0.0)), 1.0); }`,{tSrc:i(),uK:{value:new _(1,1,1,0)}})}setLook(e){this.view.look.set(e)}snapLook(){this.view.look.snap(),this.shadows.invalidate(),this.view.cut()}setSky(e){this.skyRestore.forEach(e=>e()),this.skyRestore.length=0,this.sky&&this.sky.parent===this.scene&&this.scene.remove(this.sky),this.sky=e;for(let e of this.views)e.probe?.invalidate();if(!e)return;e.parent||this.scene.add(e);let t=this.gl,n=+!this.reversed,r=0;e.traverse(e=>{let i=e;if(!i.isMesh&&!e.isPoints)return;i.frustumCulled=!1,i.castShadow=!1,i.receiveShadow=!1,i.renderOrder=1e6+i.renderOrder*100+r++;for(let e of Array.isArray(i.material)?i.material:[i.material])e.depthWrite=!1,e.depthTest=!0,e.transparent&&(e.blending===1&&(e.blending=5,e.blendSrc=e.premultipliedAlpha?201:204,e.blendDst=205,e.blendSrcAlpha=200,e.blendDstAlpha=200),e.transparent=!1,e.needsUpdate=!0);let a=i.onBeforeRender,o=i.onAfterRender;i.onBeforeRender=function(...e){a.apply(this,e),t.depthRange(n,n)},i.onAfterRender=function(...e){t.depthRange(0,1),o.apply(this,e)},this.skyRestore.push(()=>{i.onBeforeRender=a,i.onAfterRender=o})})}splitDepth(e){e.traverse(e=>{let t=e;if(!t.isMesh||!t.castShadow||t.customDepthMaterial||Array.isArray(t.material))return;let n=t.material;if(n.alphaTest>0||n.alphaToCoverage||n.displacementMap||n.clippingPlanes)return;let r=`${t.isSkinnedMesh?`skinned`:t.isBatchedMesh?`batched`:t.isInstancedMesh?`instanced`:`plain`}|${n.shadowSide??n.side}|${t.instanceColor||t._colorsTexture?`c`:``}|${n.map?`m`:``}|${t.geometry.morphAttributes.position?`p`:``}|${t.geometry.attributes.normal?`n`:``}`;t.customDepthMaterial=this.depthMats[r]??=new x({name:`depth ${r}`})})}depthMats={};setMovers(e){for(let e of this.movers)this.noReflect.delete(e.object);this.movers.length=0;for(let e of this.views)e.wasOk.fill(0);for(let{object:t,size:n}of e.slice(0,8))this.movers.push({object:t,half:new O(n[0]*.5+.12,n[1]*.5+.27,n[2]*.5+.2),centerY:n[1]*.5+.31,inv:new l}),this.noReflect.add(t),this.splitDepth(t)}updateReflections(e){let t=this.view,n=t.probe,r=this.tier.probe[2]/this.views.length,i=this.hero();return i&&z.setFromMatrixPosition(i.object.matrixWorld).distanceToSquared(e)<1&&(e=tl.copy(e).addScaledVector(z.set(0,1,0).transformDirection(i.object.matrixWorld),.85)),t.probeAcc+=r,r=Math.floor(t.probeAcc),t.probeAcc-=r,r>0&&!this.skip.has(`cube`)&&this.renderProbe(n,e,r),this.views[0].probe.texture}hero(){let e=this.view.rect?.focus;if(e){for(let t of this.movers)if(t.object===e)return t}return this.movers[0]}renderProbe(e,t,n){let r=this._hidden;r.length=0;for(let e of this.noReflect)e.visible&&(e.visible=!1,r.push(e));this.setHooks(!1),this.sky&&(this.sky.position.copy(t),this.sky.updateMatrixWorld(!0));let i=this.block.data;i[N.cam+3]=1,this.block.upload(),this.timer.profile&&this.timer.section(`cube`),e.update(this.scene,t,n,this.passes,e=>this.run(e)),i[N.cam+3]=0;for(let e of r)e.visible=!0}_hidden=[];async warmup(e){let t=this.renderer,n=e,r=[],i=[],a=e=>{if(e)for(let e of[this.scene,this.distort])e.traverse(e=>{!e.visible&&!e.userData.agKeepHidden&&(r.push(e),e.visible=!0),e.frustumCulled&&(e.frustumCulled=!1,i.push(e))});else{for(let e of r)e.visible=!1;for(let e of i)e.frustumCulled=!0;r.length=i.length=0}this.warmers.forEach(t=>t(e)),this.setHooks(e)};this.splitDepth(this.scene),this.snapLook(),a(!0),t.setRenderTarget(this.rtMain);let o=[t.compileAsync(this.scene,n)];t.setRenderTarget(this.rtDistort),o.push(t.compileAsync(this.distort,n)),t.setRenderTarget(null),a(!1);try{await Promise.all(o)}catch(e){console.warn(`render: warmup compile`,e)}let s={speedFx:1,boost:1,flash:0,flashColor:`#ffffff`,fade:0,glitch:.5,focus:null,dof:{enabled:!0,focusDistance:8,aperture:.5},motionBlur:1,exposureBias:0,filter:null},c=this.dynamicScale;this.dynamicScale=!1,this.splitDepth(this.scene),a(!0),this.distortActive=!0;for(let e=0;e<2;e++)this.snapLook(),this.updateReflections(n.position),this.render(n,s,1/60,.1*e);ss(t),this.gl.finish(),a(!1),this.distortActive=!1,this.dynamicScale=c,this.gpuAvg=0;for(let e of this.views)e.cut(),e.probe?.invalidate()}render(e,t,n,r){let i=this.renderer,a=this.gl,o=this.view;if(a.isContextLost())return;o===this.views[0]&&(this.timer.frameStart(),this.adapt(),i.info.reset()),this.camera=e,this.fx=t,this.dt=Math.max(n,1e-4),this.frameIndex++,o.frame++,o.look.update(n),this.bindProbe(o);let s=this.weather,c=o.look.v;s.rain=c[F.rain],s.snow=c[F.snow],s.dust=c[F.dust],s.embers=c[F.embers];let l=e;e.layers.enable(1),e.far<4e4&&(e.far=4e4),l._reversedDepth=this.reversed,e.updateProjectionMatrix(),e.parent||e.updateMatrixWorld(),this.baseProj.copy(e.projectionMatrix),this.vp.multiplyMatrices(this.baseProj,e.matrixWorldInverse),this.cameraPos.setFromMatrixPosition(e.matrixWorld);let u=e.projectionMatrix.elements;if(this.tier.taa){let e=oc[o.frame&7];this.jx=e[0],this.jy=e[1]}else this.jx=this.jy=0;u[8]-=2*this.jx/this.rw,u[9]-=2*this.jy/this.rh,e.projectionMatrixInverse.copy(e.projectionMatrix).invert(),this.depthU.uP.value.set(u[0],u[5],u[8],u[9]),this.depthU.uPZ.value.set(u[10],u[14]),this.depthU.uCamW.value.copy(e.matrixWorld),z.set(0,0,-1).transformDirection(e.matrixWorld),(o.prevCam.distanceTo(this.cameraPos)>40||z.dot(o.prevFwd)<.5)&&o.cut(),o.valid||o.prevVP.copy(this.vp),o.prevCam.copy(this.cameraPos),o.prevFwd.copy(z),this.fillBlock(e,t,n,r),this.updateMovers(),this.sky&&(this.sky.position.copy(this.cameraPos),this.sky.updateMatrixWorld(!0)),this.passes.cam.matrixWorld.copy(e.matrixWorld),this.passes.cam.matrixWorldInverse.copy(e.matrixWorldInverse),(c[F.rain]>.01&&o===this.views[0]||this.frameIndex<3)&&this.run(()=>this.passes.draw(this.detail.rippleMat,this.detail.ripple));let d=o.rect;d&&i.setViewport(d.x,d.y,d.w,d.h),this.setHooks(!0),this.inFrame=!0,this.timer.section(`shadow`),i.setRenderTarget(this.rtMain),i.render(this.scene,e),i.setRenderTarget(null),this.setHooks(!1),this.inFrame=!1,d&&i.setViewport(0,0,this.canvas.width,this.canvas.height),o===this.views[this.views.length-1]&&(this.timer.frameEnd(),this.bindProbe(this.views[0])),e.projectionMatrix.copy(this.baseProj),e.projectionMatrixInverse.copy(this.baseProj).invert(),o.prevVP.copy(this.vp),o.valid=!0,this.lastCalls=i.info.render.calls,this.lastTris=i.info.render.triangles}fillBlock(e,t,n,r){let i=this.block,a=this.view.look.v,o=this.shared,s=a[F.exposure]*2**t.exposureBias;i.set(N.time,r,n,this.view.frame&1023,t.speedFx),i.set(N.res,this.rw,this.rh,1/this.rw,1/this.rh),i.set(N.cam,this.cameraPos.x,this.cameraPos.y,this.cameraPos.z,0),i.set(N.sunDir,a[0],a[1],a[2],this.tier.taa?this.view.frame&7:0),i.set(N.sunColor,a[F.sun],a[F.sun+1],a[F.sun+2],0),i.set(N.sky,a[F.hemiS],a[F.hemiS+1],a[F.hemiS+2],0),i.set(N.ground,a[F.hemiG],a[F.hemiG+1],a[F.hemiG+2],0),i.set(N.fogA,a[F.fogC],a[F.fogC+1],a[F.fogC+2],a[F.fogD]),i.set(N.fogB,a[F.fogF],a[F.fogB],a[F.fogM],a[F.scatP]),i.set(N.fogC,a[F.scatC],a[F.scatC+1],a[F.scatC+2],a[F.env]),i.set(N.weather,a[F.rain],a[F.snow],a[F.dust],a[F.embers]),this.fillRig(s);let c=0;for(let e of this.fxLights)e.intensity>.001&&c<8&&(i.set(N.lightPos+c*4,e.pos.x,e.pos.y,e.pos.z,e.radius),i.set(N.lightCol+c*4,e.color.r*e.intensity,e.color.g*e.intensity,e.color.b*e.intensity,0),c++);i.set(N.misc,c,a[F.ssrR],this.shadows.count,s),nl.set(a[0],a[1],a[2]);let l=Math.max(a[F.sun],a[F.sun+1],a[F.sun+2]);B.setRGB(a[F.sun],a[F.sun+1],a[F.sun+2]),l>0&&B.multiplyScalar(1/l),this.skip.has(`shadow`)?this.shadows.idle():this.shadows.update(e,nl,B,l),this.hemi.color.setRGB(a[F.hemiS],a[F.hemiS+1],a[F.hemiS+2]),this.hemi.groundColor.setRGB(a[F.hemiG],a[F.hemiG+1],a[F.hemiG+2]),this.scene.environmentIntensity=a[F.env],o.uTime.value=r,o.uDt.value=n,o.uSpeedFx.value=t.speedFx,o.uSunDir.value.copy(nl),o.uSunColor.value.setRGB(a[F.sun],a[F.sun+1],a[F.sun+2]),i.upload()}fillRig(e){let t=this.block,n=this.view.look.v,r=this.rig,i=n[F.rig],a=e>0&&i>.001?1/e:0,o=this.hero();o?z.setFromMatrixPosition(o.object.matrixWorld).addScaledVector(tl.set(0,1,0).transformDirection(o.object.matrixWorld),.5):z.set(0,-1e5,0),t.set(N.rigHero,z.x,z.y,z.z,a);let s=Math.max(0,z.set(0,0,-1).applyQuaternion(this.camera.quaternion).dot(nl.set(n[0],n[1],n[2])))*(1-this.darkness),c=Math.max(1e-4,dc(n,F.hemiS)),l=Math.max(1e-4,dc(n,F.sunTint)),u=(.6*dc(n,F.fogC)+.4*c)*e,d=Math.min(1,Math.max(0,(Math.log2(u+1e-5)+6)/5)),f=(r.night+(r.day-r.night)*d)*i*a,p=r.rim*f,m=(1-s)/c,h=s/l,g=r.tint,_=.8,v=Math.min(2.5,n[F.hemiS]*m+n[F.sunTint]*h),y=Math.min(2.5,n[F.hemiS+1]*m+n[F.sunTint+1]*h),b=Math.min(2.5,n[F.hemiS+2]*m+n[F.sunTint+2]*h);t.set(N.rigKey,f*(1-g+g*v),f*(1-g+g*y),f*(1-g+g*b),r.rival),t.set(N.rigRim,p*(.19999999999999996+_*v),p*(.19999999999999996+_*y),p*(.19999999999999996+_*b),r.box)}updateMovers(){let e=this.m.velocity.uniforms,t=this.view,n=this.hero(),r=n?this.movers.indexOf(n):0,i=0;for(let n=0;n<this.movers.length;n++){let a=n===0?r:n<=r?n-1:n,o=this.movers[a],s=t.was[a];o.object.updateWorldMatrix(!0,!1);let c=o.object.matrixWorld,l=t.wasOk[a]&&t.valid;z.setFromMatrixPosition(c),(n===0||o.object.visible&&z.distanceToSquared(this.cameraPos)<48400)&&(e.uMovInv.value[i].copy(o.inv.copy(c).invert()),e.uMovPrev.value[i].copy(l?s:c),e.uMovExt.value[i].set(o.half.x,o.half.y,o.half.z,o.centerY),e.uMovC.value[i].set(z.x,z.y,z.z,o.half.lengthSq()*1.7),i++),s.copy(c),t.wasOk[a]=1}e.uMovN.value=i}onOpaqueStart(){this.inFrame&&(this.shadows.bindSamplers(),this.renderer.clear(!0,!0,!1),this.timer.section(`opaque`))}onOpaqueDone(){if(!this.inFrame)return;let e=this.renderer,t=this.passes,n=this.m,r=this.tier,i=this.view.look.v;r.msaa&&e.render(this.empty,t.cam);let a=this.rtMain.texture,o=this.rtMain.depthTexture,s=!!(r.ao||r.ssr||r.shafts)&&!this.skip.has(`ao`);if(s&&(this.timer.section(`ao`),n.gbuf.uniforms.tDepth.value=o,n.gbuf.uniforms.tColor.value=a,t.draw(n.gbuf,this.rtG),n.ao.uniforms.tG.value=this.rtG.texture,n.ao.uniforms.uAO.value.set(i[F.aoS],i[F.aoR]),n.ao.uniforms.uShaft.value=i[F.god],t.draw(n.ao,this.rtAO[0]),n.aoBlur.uniforms.tG.value=this.rtG.texture,n.aoBlur.uniforms.tAO.value=this.rtAO[0].texture,t.draw(n.aoBlur,this.rtAO[1])),r.ssr&&i[F.ssrS]>.001&&!this.skip.has(`ssr`)){this.timer.section(`ssr`);let e=n.ssr.uniforms;e.tG.value=this.rtG.texture,e.tColor.value=a,e.uClamp.value=14/Math.max(.05,i[F.exposure]),t.draw(n.ssr,this.rtSSR[0]);let o=n.ssrBlur.uniforms;o.tG.value=this.rtG.texture;let s=this.rtSSR[0];if(r.taa&&!this.skip.has(`ssrT`)){let e=n.ssrTemporal.uniforms,r=this.view,i=r.ssr[r.ssrI];r.ssrI^=1,e.tG.value=this.rtG.texture,e.tSSR.value=s.texture,e.tHist.value=r.ssr[r.ssrI].texture,e.uPrevVP.value=r.prevVP,e.uJit.value.set(this.jx/this.rw,this.jy/this.rh,0,0),e.uReset.value=+!r.valid,t.draw(n.ssrTemporal,i),s=i}o.tSSR.value=s.texture,o.uAxis.value=1,t.draw(n.ssrBlur,this.rtSSR[1]),o.tSSR.value=this.rtSSR[1].texture,o.uAxis.value=0,t.draw(n.ssrBlur,this.rtSSR[2])}this.timer.section(`composite`);let c=n.composite.uniforms;c.tColor.value=a,c.tDepth.value=o,c.tG.value=s?this.rtG.texture:this.black,c.tAO.value=s?this.rtAO[1].texture:this.black,c.tSSR.value=r.ssr?this.rtSSR[2].texture:this.black,c.uK.value.set(r.ao?i[F.aoS]:0,i[F.ssrS],r.shafts?i[F.god]*.35:0,1),t.draw(n.composite,this.rtHdr),this.timer.section(`blended`)}onSceneDone(){if(!this.inFrame)return;let e=this.passes,t=this.m,n=this.tier,r=this.view.look.v,i=this.fx,a=this.renderer,o=this.view;this.timer.section(`taa`);let s=t.velocity.uniforms;s.tDepth.value=this.rtHdr.depthTexture,s.uJit.value.set(this.jx/this.rw,this.jy/this.rh,this.jx,this.jy),s.uPrevVP.value=o.prevVP,e.draw(t.velocity,this.rtVel);let c=this.rtHdr.texture;if(n.taa&&!this.skip.has(`taa`)){let n=t.taa.uniforms,r=o.hist[o.histI],i=o.hist[o.histI^1];o.histI^=1,n.tColor.value=c,n.tHist.value=i.texture,n.tVel.value=this.rtVel.texture,n.uJit.value.copy(s.uJit.value),n.uReset.value=+!o.valid,e.draw(t.taa,r),c=r.texture}if(i.dof.enabled&&!this.skip.has(`dof`)){this.timer.section(`dof`);let r=t.dofPre.uniforms;r.tColor.value=c,r.tVel.value=this.rtVel.texture,t.dof.uniforms.tPre.value=this.rtDof[2].texture;let a=i.focus&&i.dof.focusDistance<=0?i.focus.distanceTo(this.cameraPos):Math.max(.2,i.dof.focusDistance);r.uDof.value.set(a,.5+i.dof.aperture*2.4,.004+.034*Math.min(1,i.dof.aperture),this.rw/this.rh),e.draw(t.dofPre,this.rtDof[2]),e.draw(t.dof,this.rtDof[0]),t.dofMix.uniforms.tColor.value=c,t.dofMix.uniforms.tDof.value=this.rtDof[0].texture;let o=r.uDof.value.z*.95*Math.sqrt(Math.PI/n.dofTaps)*.68;t.dofMix.uniforms.uFill.value.set(o*this.rh/this.rw,o),e.draw(t.dofMix,this.rtDof[1]),c=this.rtDof[1].texture}if(n.mb>0&&i.motionBlur>.01&&!this.skip.has(`motion`)){this.timer.section(`motion`);let r=.55*i.motionBlur*Math.min(1.5,1/60/this.dt),a=.05*i.speedFx*i.motionBlur*(1+.6*i.boost);t.tileMax.uniforms.uRad.value.set(a,r,.045),t.motion.uniforms.uRad.value.set(a,r,.045),t.tileMax.uniforms.tVel.value=this.rtVel.texture,e.draw(t.tileMax,this.rtTile[0]),t.tileNb.uniforms.tVel.value=this.rtTile[0].texture,e.draw(t.tileNb,this.rtTile[1]);let o=t.motion.uniforms;o.tVel.value=this.rtVel.texture,o.tTile.value=this.rtTile[1].texture,o.tColor.value=c,o.uSpan.value=1,e.draw(t.motion,this.rtMB[0]),o.tColor.value=this.rtMB[0].texture,o.uSpan.value=1/n.mb,e.draw(t.motion,this.rtMB[1]),c=this.rtMB[1].texture}this.timer.section(`bloom`);let l=this.rtDown.length;t.bloomFirst.uniforms.tSrc.value=c,t.bloomFirst.uniforms.uT.value.set(r[F.blT],Math.max(.001,r[F.blK]),90,0),e.draw(t.bloomFirst,this.rtDown[0]);let u=o.glow[o.glowI^=1],d=t.bloomKeep.uniforms;for(let n=1;n<l;n++)t.bloomDown.uniforms.tSrc.value=n===4?u.texture:this.rtDown[n-1].texture,e.draw(t.bloomDown,this.rtDown[n]),n===sc&&(d.tSrc.value=this.rtDown[n].texture,d.tPrev.value=o.glow[o.glowI^1].texture,d.uPrevVP.value=o.prevVP,d.uK.value=o.valid?1-Math.exp(-this.dt/.09):1,e.draw(t.bloomKeep,u));let f=.55+.6*r[F.blR],p=this.rtDown[l-1].texture,m=1;for(let n=l-2;n>=0;n--){let r=t.bloomUp.uniforms;r.tSrc.value=p,r.tBase.value=n===sc?u.texture:this.rtDown[n].texture,r.uW.value=f,e.draw(t.bloomUp,this.rtUp[n]),p=this.rtUp[n].texture,m=m*f+1}let h=r[F.flare],g=(h>.01||i.boost>.01)&&!this.skip.has(`streak`);if(g){let n=this.rtDown[0].texture;for(let r=0;r<3;r++)t.streak.uniforms.tSrc.value=n,t.streak.uniforms.uS.value.set(r===0?1.6:r===1?3:10,+(r===0)),e.draw(t.streak,this.rtStreak[r&1]),n=this.rtStreak[r&1].texture}this.timer.section(`final`),rl.set(this.cameraPos.x+r[0]*1e4,this.cameraPos.y+r[1]*1e4,this.cameraPos.z+r[2]*1e4,1).applyMatrix4(this.vp);let _=rl.x/rl.w*.5+.5,v=rl.y/rl.w*.5+.5,y=+(rl.w>0&&Math.abs(_-.5)<.62&&Math.abs(v-.5)<.62&&r[F.sun]>.01),b=o.sun[o.sunI],x=o.sun[o.sunI^1];o.sunI^=1,t.sunVis.uniforms.tDepth.value=this.rtHdr.depthTexture,t.sunVis.uniforms.tPrev.value=x.texture,t.sunVis.uniforms.uK.value=o.valid?1-Math.exp(-this.dt/.09):1,t.sunVis.uniforms.uSun.value.set(_,v,y,this.rh/this.rw),e.draw(t.sunVis,b);let S=n.lens?r[F.rain]:0,C=n.lens&&(S>.01||h>.01);C&&(t.lens.uniforms.uRain.value.set(S,this.rw/this.rh,1+2.5*i.speedFx),e.draw(t.lens,this.rtLens)),this.distortActive&&(a.setRenderTarget(this.rtDistort),a.clear(!0,!1,!1),a.render(this.distort,this.camera));let w=t.grade.uniforms;if(w.tColor.value=c,w.tBloom.value=p,w.tStreak.value=g?this.rtStreak[0].texture:this.black,w.tSunVis.value=b.texture,w.tLens.value=this.rtLens.texture,w.tDistort.value=this.rtDistort.texture,w.uBloom.value.set(r[F.blS]*2.2/m*2,h*.22+i.boost*.03,C?Math.min(1,.35+S):0,+!!this.distortActive),w.uSun.value.set(_,v,y,h),w.uSunTint.value.set(r[F.sunTint],r[F.sunTint+1],r[F.sunTint+2]),w.uOptics.value.set(.002+.0035*i.speedFx+.0045*i.boost,r[F.vig],this.rw/this.rh,i.glitch),w.uLift.value.fromArray(r,F.lift),w.uGamma.value.fromArray(r,F.gamma),w.uGain.value.fromArray(r,F.gain),w.uShadowTint.value.fromArray(r,F.shT),w.uHighTint.value.fromArray(r,F.hiT),w.uTone.value.set(r[F.sat],r[F.con],r[F.tS],0),i.flash>0?(B.set(i.flashColor),w.uFlash.value.set(B.r,B.g,B.b,Math.min(1,i.flash))):w.uFlash.value.set(0,0,0,0),w.uFade.value=1-Math.min(1,Math.max(0,i.fade)),w.uFilter.value=i.filter?ut.indexOf(i.filter)+1:0,e.draw(t.grade,this.rtLdr),this.debug)return this.drawDebug();t.present.uniforms.tSrc.value=this.rtLdr.texture,t.present.uniforms.uG.value.set(r[F.grain],n.taa?this.rw<this.canvas.width*.9?.16:.115:.05,0,0),e.draw(t.present,null)}drawDebug(){let e=this.m.blit.uniforms,t=e.uK.value,n={ao:[this.rtAO[1]?.texture,1,0,0,0],shaft:[this.rtAO[1]?.texture,0,1,0,0],ssr:[this.rtSSR[2]?.texture,1,1,1,0],ssr0:[this.rtSSR[0]?.texture,1,1,1,0],vel:[this.rtVel.texture,20,20,0,.5],gloss:[this.rtMain.texture,0,0,0,1],normal:[this.rtG.texture,0,1,1,0],bloom:[this.rtUp[0].texture,.2,.2,.2,0],hdr:[this.rtHdr.texture,.5,.5,.5,0],reactive:[this.rtHdr.texture,0,0,0,1],lens:[this.rtLens.texture,20,20,1,0],opaque:[this.rtMain.texture,.5,.5,.5,0],distort:[this.rtDistort.texture,20,20,0,0]}[this.debug];n?.[0]&&(e.tSrc.value=n[0],t.set(n[1],n[2],n[3],n[4]),this.passes.draw(this.m.blit,null))}adapt(){let e=performance.now(),t=e-this.last;if(this.last=e,this.gpuAvg=this.timer.ms.frame,!this.dynamicScale||this.timer.profile||t>100){this.calm=this.late=0;return}if(this.dtAvg+=(t-this.dtAvg)*.05,this.since++,this.since<45)return;let n=this.tier,r=this.dtAvg>18.4;if(this.before&&this.since>120){if(this.dtAvg>this.before*.95){this.hold=3600,this.before=0,this.step(this.scale/.86);return}this.before=0}this.hold>0?this.hold--:(r?(this.late++,this.calm=0):(this.calm++,this.late=Math.max(0,this.late-1)),this.late>60&&this.scale>n.minScale?(this.since<400&&this.tried&&(this.patience=Math.min(36e3,this.patience*2)),this.tried=!1,this.before=this.dtAvg,this.step(this.scale*.86)):this.calm>this.patience&&this.scale<n.scale&&(this.tried=!0,this.step(this.scale/.86)))}step(e){this.scale=Math.min(this.tier.scale,Math.max(this.tier.minScale,e)),this.since=this.late=this.calm=0,this.allocate()}last=0;late=0;calm=0;since=0;before=0;hold=0;tried=!1;patience=900;async capture(){return this.run(()=>{if(this.debug)return this.drawDebug();this.m.present.uniforms.tSrc.value=this.rtLdr.texture,this.passes.draw(this.m.present,null)}),new Promise((e,t)=>this.canvas.toBlob(n=>n?e(n):t(Error(`capture failed`)),`image/png`))}stats(){return{gpuMs:this.gpuAvg,calls:this.lastCalls,tris:this.lastTris,scale:this.rw/Math.max(1,this.views[0].rect?.w??Math.round(this.w*this.dpr))}}dispose(){this.disposeTargets();for(let e of this.views)e.probe?.dispose();for(let e in this.m)this.m[e].dispose();for(let e in this.depthMats)this.depthMats[e].dispose();this.block.dispose(),this.renderer.dispose()}},dc=(e,t)=>.25*e[t]+.6*e[t+1]+.15*e[t+2],el=e=>{e&&(e.depthTexture?.dispose(),e.dispose())},z=new O,tl=new O,nl=new O,B=new k,rl=new _,il=`
#include <ag_common>
attribute vec3 tangent3;   // forward direction
attribute vec4 aRoad;      // s inside the chunk, x, half width, part id
attribute vec4 aAux;       // chunk start s, height above road, wet 0..1, tunnel 0..1
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vRoad; varying vec4 vAux;
void main() {
  vW = position; vN = normal; vT = tangent3; vRoad = aRoad; vAux = aAux;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`,al=`
#include <ag_sun>
#include <ag_env>
struct Surf { vec3 albedo; float rough; float metal; vec3 N; vec3 emissive; float gloss; float ao; };

// Soft contact shadow, underglow and head lights of the cars, analytic: works on any surface, never flickers.
void agCars(vec3 P, vec3 N, inout float occ, inout vec3 light) {
  for (int i = 0; i < AG_CARS; i++) {
    float hgt = agCarPos[i].w; if (hgt > 40.0) continue;
    vec3 d = P - agCarPos[i].xyz; float dd = dot(d, d); if (dd > 3600.0) continue;
    vec3 F = agCarFwd[i].xyz, U = agCarUp[i].xyz, R = cross(F, U);
    vec3 q = vec3(dot(d, R), dot(d, U), dot(d, F)); vec2 b = vec2(agCarUp[i].w, agCarFwd[i].w);
    if (abs(q.y) > 3.0) continue;
    vec2 e = abs(q.xz) - b * vec2(0.86, 0.90); float k = 0.16 + hgt * 0.55;
    // product of two soft edges = blurred box
    float sx = 1.0 - smoothstep(-k * 1.6, k * 2.2 + 0.12, e.x), sz = 1.0 - smoothstep(-k * 1.6, k * 2.2 + 0.16, e.y);
    float box = sx * sz / (1.0 + hgt * hgt * 0.6 + hgt * 0.8);
    float wide = exp(-dot(max(e, 0.0), max(e, 0.0)) * 1.1) / (1.0 + hgt * 1.5);
    occ *= (1.0 - 0.93 * box) * (1.0 - 0.32 * wide);
    float outside = length(max(e + 0.1, 0.0));
    light += agCarGlow[i].rgb * exp(-outside * outside * 1.6 - outside * 1.1) * (0.25 + 0.75 * (1.0 - box)) / (1.0 + hgt * hgt);
    float z = q.z - b.y; // head lights
    if (agCarGlow[i].w > 0.0 && z > 0.0) {
      float lat = q.x / (0.9 + z * 0.24), beam = exp(-lat * lat * 1.4) * smoothstep(0.3, 5.0, z) * exp(-z * 0.055) * (0.75 + 0.25 * exp(-agSq((abs(q.x) - 0.65) / (0.4 + z * 0.10))));
      light += vec3(0.92, 0.96, 1.0) * beam * agCarGlow[i].w;
    }
  }
}

float agGGX(float NoH, float a) { float a2 = a * a, d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (AG_PI * d * d); }
float agVis(float NoV, float NoL, float a) { float k = a * 0.5; return 0.25 / ((NoV * (1.0 - k) + k) * (NoL * (1.0 - k) + k)); }

vec4 agShade(Surf s, vec3 P, vec3 Ng, bool cars) {
  vec3 V = normalize(cameraPosition - P); float NoV = max(dot(s.N, V), 1e-3);
  float occ = 1.0; vec3 carLight = vec3(0.0); if (cars) agCars(P, Ng, occ, carLight);
  float NoL = dot(s.N, agSunDir.xyz), sh = 0.0;
  if (NoL > 0.0) sh = agSunShadow(P, Ng) * mix(1.0, occ, 0.65);
  vec3 sun = agSunColor.rgb * max(NoL, 0.0) * sh;
  vec3 amb = (agAmbient(s.N) + AG_PI * agEnvIrradiance(s.N)) * occ * s.ao;
  vec3 dyn = carLight + agFxDiffuse(P, s.N, 0.15) * mix(1.0, occ, 0.7);
  vec3 dif = s.albedo * (1.0 - s.metal) / AG_PI * (sun + amb + dyn);
  vec3 F0 = mix(vec3(0.04), s.albedo, s.metal);
  // sun highlight, roughness widened by the pixel footprint
  vec3 dn = fwidth(s.N); float a = s.rough * s.rough; a = sqrt(min(1.0, a * a + min(dot(dn, dn) * 0.5, 0.18)));
  vec3 H = normalize(V + agSunDir.xyz); float NoH = max(dot(s.N, H), 0.0);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  vec3 spec = min(agGGX(NoH, a) * agVis(NoV, max(NoL, 1e-3), a), 40.0) * F * sun;
  // pool lights get a highlight too: this is what sells wet asphalt at night
  int nl = int(agMisc.x);
  for (int i = 0; i < AG_LIGHTS; i++) { if (i >= nl) break; vec3 ld; vec3 lc = agFxLightAt(i, P, ld); float ln = dot(s.N, ld); if (ln > 0.0 && lc.r + lc.g + lc.b > 0.001) { vec3 h = normalize(V + ld); spec += lc * ln * min(agGGX(max(dot(s.N, h), 0.0), max(a, 0.02)) * agVis(NoV, ln, a), 20.0) * F0; } }
  vec3 R = reflect(-V, s.N); R = normalize(mix(R, s.N, a * a)); R -= Ng * min(dot(R, Ng) - 0.02, 0.0);
  vec3 env = s.metal > 0.5 ? agEnvRadiance(R, s.rough) * (F0 + (1.0 - F0) * pow(1.0 - NoV, 5.0) * (1.0 - s.rough))
                           : agEnvRadiance(R, agGlossToRough(s.gloss)) * agMirror(s.gloss, max(dot(Ng, V), 0.0));
  env *= mix(1.0, occ, 0.8) * mix(1.0, s.ao, 0.6);
  return vec4(dif + spec + env + s.emissive, s.metal > 0.5 ? 0.0 : s.gloss);
}
`,ol=`
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vRoad; varying vec4 vAux;
uniform sampler2D agAsphalt; uniform sampler2D agNoiseTex; uniform sampler2D agRipple; uniform sampler2D tLine;
uniform vec3 uBase; uniform vec3 uLine; uniform vec3 uEdge; uniform vec3 uKerbA; uniform vec3 uKerbB; uniform vec3 uRailCol;
uniform vec4 uStyle;   // edge emissive, roughness, wetness, length
uniform vec4 uPer;     // adjusted periods: detail, noise, panel, dash
uniform float uStart; uniform vec4 uCarS[8]; uniform vec4 uEmp[4];
float S0, SL;
float per(float p) { return (mod(S0, p) + SL) / p; }                 // phase of s in periods of p, precise anywhere on the lap
float wrapD(float s) { float d = mod(S0 - s, uStyle.w) + SL; return d > uStyle.w * 0.5 ? d - uStyle.w : d; } // signed distance past s
vec3 bump(vec3 N, vec3 T, vec2 slope) { vec3 B = normalize(cross(T, N)); return normalize(N + B * slope.x + T * slope.y); } // slope: right, forward
// travelling light pulses for edge strips: long comet tails running with the race
float pulse(float s, float speed, float gap) { float f = fract(s / gap - agTime.x * speed / gap); return pow(f, 5.0); }
float chevron(vec2 p, float w, float k) { return p.y + abs(p.x) * k; }
`,sl=al+ol+`
Surf surface(vec3 N, vec3 T, float x, float hw, float dist) {
  Surf s; s.metal = 0.0; s.emissive = vec3(0.0); s.ao = 1.0; s.N = N;
  vec4 ln = texture(tLine, vec2((S0 + SL) / uStyle.w, 0.5)); // racing line x, cornering, kerb left, kerb right
  float fx = fwidth(x), fs = fwidth(SL);
  vec4 nz = texture(agNoiseTex, vec2(x / 48.0, per(uPer.y))), nf = texture(agNoiseTex, vec2(x / 7.0, per(uPer.y / 7.0)));
  float edge = hw - abs(x);
  float wet = clamp(max(uStyle.z, vAux.z * 0.85) * (1.0 - vAux.w * 0.85), 0.0, 1.0), rainHere = agWeather.x * (1.0 - vAux.w);
  // rubber laid down along the racing line, heavier where cars load the tyres
  float ld = x - ln.x, tr = exp(-agSq((abs(ld) - 0.82) / 0.24)) * (0.35 + 0.65 * smoothstep(0.35, 0.75, nf.b)), wide = exp(-agSq(ld / 2.3));
  float rubber = clamp((tr * 0.75 + wide * 0.35) * (0.30 + 0.9 * ln.y) * (0.5 + 0.8 * nz.g), 0.0, 1.0);
  #if ROAD_KIND == 1
    vec2 duv = vec2(x / 1.5, per(uPer.x)); vec4 a = texture(agAsphalt, duv), a2 = texture(agAsphalt, vec2(x / 4.1, per(uPer.x * 3.0)) + 0.21);
    float tone = a.b * 0.65 + a2.b * 0.35;
    vec3 col = uBase * (0.62 + 0.75 * tone) * (0.80 + 0.45 * nz.r);
    // paving lanes and old repairs
    float seam = min(abs(x), min(abs(x - hw * 0.5), abs(x + hw * 0.5))); col *= 1.0 - 0.35 * agLine(seam, 0.018, fx) ;
    col = mix(col, uBase * 0.32, rubber * 0.75);
    vec2 slope = (a.rg - 0.5) * 1.5 + (a2.rg - 0.5) * 0.7; float detail = 1.0 / (1.0 + dist * 0.05); slope *= detail;
    // paint
    float worn = smoothstep(0.30, 0.62, nf.r + a.a * 0.35 - rubber * 0.25);
    float lineE = agLine(edge - 1.62, 0.09, fx);
    float dash = clamp((0.5 - abs(fract(per(uPer.w)) - 0.5) - 0.32) / max(fs / uPer.w, 1e-4) + 0.5, 0.0, 1.0);
    float lineC = max(agLine(x - hw * 0.32, 0.07, fx), agLine(x + hw * 0.32, 0.07, fx)) * dash;
    float paint = max(lineE, lineC) * mix(0.35, 1.0, worn);
    col = mix(col, uLine * 0.85, paint);
    float rough = mix(uStyle.y, uStyle.y * 0.8, paint);
    // water: damp film everywhere, puddles where the ground is low (ruts, edges, noise)
    float low = nz.r * 0.75 + nf.g * 0.30 + 0.10 * exp(-agSq((abs(ld) - 0.9) / 0.5)) + 0.22 * smoothstep(2.6, 0.4, edge);
    float thr = mix(1.15, 0.47, wet), pud = smoothstep(thr, thr + 0.10, low - a.a * 0.05) * smoothstep(0.02, 0.2, wet);
    float film = smoothstep(0.0, 0.55, wet);
    col *= mix(1.0, 0.42, film); col = mix(col, col * 0.55, pud);
    s.gloss = mix(0.02, mix(0.34, 0.66, wet) - a.a * 0.18 + (nz.g - 0.5) * 0.25, film); s.gloss = mix(s.gloss, 0.97, pud); s.gloss = clamp(s.gloss + paint * film * 0.10, 0.0, 1.0);
    slope *= mix(1.0, 0.30, film) * (1.0 - pud);
    if (rainHere > 0.01) {
      vec3 rp = texture(agRipple, vec2(x, per(2.4 * 5.0) * 12.0) / 2.4).xyz; float rk = detail * rainHere;
      slope += (rp.xy - 0.5) * (0.35 * film + 1.1 * pud) * rk; s.emissive += agSky.rgb * rp.z * rk * 0.05 * (0.4 + pud);
      // streaming water: thin sheets sliding across the camber
      float st = texture(agNoiseTex, vec2(x / 3.0 - agTime.x * 0.10, per(uPer.y / 12.0) + agTime.x * 0.02)).g; slope.x += (st - 0.5) * 0.10 * film * detail;
    }
    s.N = bump(N, T, slope); s.albedo = col; s.rough = mix(rough, 0.32, film * 0.7); s.rough = mix(s.rough, 0.07, pud);
  #else
    // cast ceramic panels, staggered courses, hairline joints with a soft bevel; a darker stone course carries the graphics
    float cols = max(2.0, floor(2.0 * hw / 5.2)), cw = 2.0 * hw / cols, cx = (x + hw) / cw, ci = floor(cx);
    float ps = per(uPer.z) + (mod(ci, 2.0) < 0.5 ? 0.0 : 0.5); float pi = floor(ps);
    vec2 pf = vec2(fract(cx), fract(ps)), pd = (0.5 - abs(pf - 0.5)) * vec2(cw, uPer.z);
    float id = agHash21(vec2(ci + 3.0, mod(pi, 977.0))), id2 = agHash11(id * 91.0);
    vec4 a = texture(agAsphalt, vec2(x, SL + mod(S0, 3.0)) / 3.0);
    vec3 col = uBase * (0.90 + 0.13 * id + 0.12 * (nz.r - 0.5) + 0.06 * (nf.g - 0.5)) * (0.985 + 0.03 * a.a);
    float vein = smoothstep(0.03, 0.0, abs(texture(agNoiseTex, vec2(x, per(uPer.y / 2.0) * 21.0 + id * 9.0) / 21.0).g - 0.52)); col *= 1.0 - 0.05 * vein;
    float lx = hw - 2.35, inlay = clamp((abs(x) - lx) / max(fx, 1e-4) + 0.5, 0.0, 1.0);        // outer course
    col = mix(col, uBase * vec3(0.36, 0.345, 0.33) * (0.9 + 0.2 * id2), inlay);
    float tick = clamp((0.5 - abs(fract(per(uPer.w * 0.5)) - 0.5) - 0.34) / max(fs / (uPer.w * 0.5), 1e-4) + 0.5, 0.0, 1.0) * clamp((0.24 - abs(abs(x) - lx + 0.52)) / max(fx, 1e-4) + 0.5, 0.0, 1.0);
    col = mix(col, uBase * 0.20, tick * 0.85);                                               // speed ticks inside the light line
    float j = max(agLine(pd.x, 0.013, fx), agLine(pd.y, 0.013, fs)), bev = max(smoothstep(0.09, 0.0, pd.x), smoothstep(0.09, 0.0, pd.y)) / (1.0 + dist * 0.05);
    vec2 slope = vec2(smoothstep(0.045, 0.0, pd.x) * sign(pf.x - 0.5), smoothstep(0.045, 0.0, pd.y) * sign(pf.y - 0.5)) * 0.35 / (1.0 + dist * 0.08);
    slope += (a.rg - 0.5) * 0.10 / (1.0 + dist * 0.04) + (vec2(id, id2) - 0.5) * 0.012;
    col *= 1.0 - 0.12 * bev; col = mix(col, col * 0.16, j);
    // scuffs and rubber
    col = mix(col, vec3(0.040, 0.038, 0.037), rubber * 0.70);
    col *= mix(1.0, 0.84 + 0.16 * nf.r, smoothstep(3.2, 0.6, edge));
    // embedded light lines
    float le = agLine(abs(x) - lx, 0.034, fx), halo = exp(-agSq((abs(x) - lx) * 4.5));
    float run = 0.45 + 1.9 * pulse(S0 + SL, 90.0, 60.0);
    col = mix(col, vec3(0.02), agLine(abs(x) - lx, 0.062, fx));
    s.emissive += uEdge * uStyle.x * (le * 1.15 + halo * 0.030) * run;
    float dash = clamp((0.5 - abs(fract(per(uPer.w)) - 0.5) - 0.33) / max(fs / uPer.w, 1e-4) + 0.5, 0.0, 1.0);
    float c2 = agLine(abs(x) - 0.17, 0.055, fx) * dash; col = mix(col, uBase * 0.16, c2 * 0.9);
    s.rough = uStyle.y + 0.10 * (nf.r - 0.5) + rubber * 0.16 + (id2 - 0.5) * 0.05; s.gloss = clamp(0.44 - (s.rough - 0.30) * 0.9 - rubber * 0.22 - j * 0.3 - (nf.g - 0.4) * 0.12 + inlay * 0.10, 0.0, 1.0);
    if (wet > 0.0) { float pud = smoothstep(1.1 - wet * 0.55, 1.2 - wet * 0.55, nz.r + nf.g * 0.35); col *= 1.0 - 0.25 * wet; s.gloss = mix(mix(s.gloss, 0.72, wet), 0.96, pud); slope *= 1.0 - pud; s.rough = mix(s.rough, 0.12, max(pud, wet * 0.5)); }
    if (rainHere > 0.01) slope += (texture(agRipple, vec2(x / 2.4, per(2.4))).xy - 0.5) * 0.6 * rainHere / (1.0 + dist * 0.05);
    s.N = bump(N, T, slope); s.albedo = col;
  #endif
  // kerbs: ribbed blocks, only in corners
  float kw = 1.28, ka = x < 0.0 ? ln.z : ln.w;
  if (edge < kw + 0.2 && ka > 0.01) {
    float kp = per(uPer.w * 0.5), blk = clamp((abs(fract(kp) - 0.5) - 0.25) / max(fwidth(SL) / (uPer.w * 0.5), 1e-4) + 0.5, 0.0, 1.0);
    float kin = clamp((kw * ka - edge) / max(fx, 1e-4) + 0.5, 0.0, 1.0), rib = fract((SL + mod(S0, 0.32)) / 0.32), rk = 1.0 / (1.0 + dist * 0.12);
    vec3 kc = mix(uKerbA, uKerbB, blk) * (0.78 + 0.3 * nf.r) * (1.0 - 0.35 * rubber);
    s.albedo = mix(s.albedo, kc, kin); s.rough = mix(s.rough, 0.42, kin); s.gloss = mix(s.gloss, max(s.gloss * 0.7, 0.16), kin);
    s.N = normalize(mix(s.N, bump(N, T, vec2(0.0, (rib - 0.5) * 0.7 * rk)), kin * 0.9));
    s.albedo *= 1.0 - 0.5 * agLine(edge - kw * ka, 0.02, fx);
  }
  // start line, grid boxes
  float ds = wrapD(uStart);
  if (abs(ds) < 80.0) {
    float cs = 0.62; vec2 ck = vec2(x / cs, ds / cs); float inb = clamp((cs - abs(ds)) / max(fs, 1e-4) + 0.5, 0.0, 1.0) * step(1.3, edge);
    vec2 cf = abs(fract(ck) - 0.5), cw2 = max(vec2(fx, fs) / cs, vec2(1e-4)); vec2 sq = clamp((cf - 0.25) / cw2 + 0.5, 0.0, 1.0); float chk = abs(sq.x - sq.y);
    s.albedo = mix(s.albedo, mix(vec3(0.02), uLine, chk), inb * 0.94); s.gloss = mix(s.gloss, max(s.gloss, 0.25), inb);
    float bar = max(agLine(ds - cs - 0.22, 0.06, fs), agLine(ds + cs + 0.22, 0.06, fs)) * step(1.3, edge); s.albedo = mix(s.albedo, uLine, bar); s.emissive += uEdge * uStyle.x * bar * 0.25;
    if (ds < 0.0) for (int i = 0; i < 8; i++) {
      float d = -(9.0 + float(i) * 7.5) + 2.75, sx = (i % 2 == 1 ? 1.0 : -1.0) * min(3.4, hw * 0.36);
      vec2 g = vec2(x - sx, ds - d); if (abs(g.x) > 1.8 || g.y > 0.6 || g.y < -5.6) continue;
      float front = agLine(g.y, 0.075, fs) * step(abs(g.x), 1.36), side = agLine(abs(g.x) - 1.30, 0.06, fx) * step(g.y, 0.0) * step(-1.7, g.y);
      float b = max(front, side); s.albedo = mix(s.albedo, uLine, b * 0.92); s.emissive += uLine * b * 0.02;
    }
  }
  return s;
}

Surf structure(vec3 N, vec3 T, float x, float hw, int part, float dist) {
  Surf s; s.metal = 0.0; s.emissive = vec3(0.0); s.ao = 1.0; s.N = N; s.gloss = 0.0; s.rough = 0.5;
  float fs = fwidth(SL), h = vAux.y, fh = fwidth(h) + 1e-4;
  vec4 nf = texture(agNoiseTex, vec2((abs(x) + h) / 6.0, per(uPer.y / 8.0)));
  #if ROAD_KIND == 0
    vec3 shell = uBase * 0.92, dark = mix(uBase * 0.30, vec3(0.10, 0.09, 0.085), 0.6);
  #elif ROAD_KIND == 1
    vec3 shell = vec3(0.105, 0.11, 0.12), dark = vec3(0.05, 0.053, 0.06);
  #else
    vec3 shell = vec3(0.32, 0.32, 0.34), dark = vec3(0.07, 0.072, 0.08);
  #endif
  float ps = per(4.0), pd = (0.5 - abs(fract(ps) - 0.5)) * 4.0, seam = agLine(pd, 0.014, fs), id = agHash21(vec2(floor(ps), sign(x)));
  if (part == 1) { // lip and fascia
    s.albedo = shell * (0.90 + 0.12 * id + 0.12 * (nf.r - 0.5)); s.albedo *= 1.0 - 0.8 * seam; s.rough = 0.34; s.gloss = 0.22;
    if (h < 0.05) { // outer fascia with a thin position light
      float l = agLine(h + 0.18, 0.018, fh); s.emissive += uEdge * uStyle.x * l * (0.18 + 0.9 * pulse(S0 + SL, 70.0, 48.0)); s.albedo = mix(s.albedo, dark, smoothstep(0.02, 0.0, abs(h + 0.18) - 0.05));
      s.albedo = mix(s.albedo, dark, step(h, -0.40));
    }
  } else if (part == 2) { // edge light strip
    float u = clamp((h - 0.05) / 0.15, 0.0, 1.0), core = smoothstep(0.0, 0.25, u) * smoothstep(1.0, 0.75, u), seg = clamp((pd - 0.05) / max(fs, 1e-4) + 0.5, 0.0, 1.0);
    float p = 0.55 + 1.9 * pulse(S0 + SL, 110.0, 80.0);
    s.albedo = vec3(0.02); s.emissive = uEdge * uStyle.x * core * mix(0.35, 1.0, seg) * p; s.rough = 0.2;
  } else if (part == 3) { // underside
    s.albedo = dark * (0.8 + 0.5 * nf.r); s.metal = 0.0; s.rough = 0.6; s.albedo *= 1.0 - 0.6 * seam; s.ao = 0.85;
  } else if (part == 4) { // rail bodies
    #if RAIL_KIND == 1
      float v = clamp((h - 0.24) / 0.76, 0.0, 1.0), sp = per(8.0), blk = step(0.5, fract(sp)); 
      s.albedo = mix(uRailCol, shell * 0.8, 0.25 + 0.55 * step(v, 0.62)); 
      float stripe = agLine(v - 0.62, 0.012, fwidth(v)); s.albedo = mix(s.albedo, uLine * 0.8, stripe); s.albedo = mix(s.albedo, dark, agLine(v - 0.10, 0.10, fwidth(v)) * 0.7);
      s.albedo *= (1.0 - 0.75 * seam) * (0.86 + 0.24 * nf.r) * (0.94 + 0.10 * id); s.rough = 0.36; s.gloss = 0.18; s.ao = mix(0.55, 1.0, smoothstep(0.0, 0.35, v));
      float scr = smoothstep(0.62, 0.80, texture(agNoiseTex, vec2(h * 0.9, per(uPer.y / 2.0))).b) * smoothstep(0.7, 0.2, v); s.albedo = mix(s.albedo, vec3(0.16), scr * 0.5);
    #else
      s.albedo = mix(uRailCol, vec3(0.6), 0.2) * 0.8; s.metal = 1.0; s.rough = 0.28;
    #endif
  } else if (part == 5) { // rail light
    float p = 0.42 + 1.5 * pulse(S0 + SL, 110.0, 80.0); s.albedo = vec3(0.03); s.emissive = (RAIL_KIND == 1 ? uEdge : mix(uEdge, uRailCol, 0.35)) * uStyle.x * p * (RAIL_KIND == 2 ? 1.0 : 0.75); s.rough = 0.25;
  } else { // 8: cut ends
    float w = clamp((abs(fract((x + h) / 1.2) - 0.5) - 0.25) / max(fwidth(x + h) / 1.2, 1e-4) + 0.5, 0.0, 1.0); s.albedo = mix(dark, uKerbA, w * step(-0.45, h)); s.rough = 0.5;
    s.emissive = uEdge * uStyle.x * agLine(h + 0.06, 0.03, fh) * 1.6;
  }
  return s;
}

void main() {
  S0 = vAux.x; SL = vRoad.x; float x = vRoad.y, hw = vRoad.z; int part = int(vRoad.w + 0.5);
  float dist = length(cameraPosition - vW); vec3 N = normalize(vN), T = normalize(vT - N * dot(N, vT));
  if (part == 0) {
    Surf s = surface(N, T, x, hw, dist);
    gl_FragColor = agShade(s, vW, N, true);
    // EMP front rolling over the surface
    for (int i = 0; i < 4; i++) if (uEmp[i].y > 0.0) { float d = wrapD(uEmp[i].x); float f = exp(-agSq(d / 1.6)) + 0.35 * exp(-max(-d, 0.0) * 0.12) * step(d, 0.0) * step(0.72, agNoise(vec2(x * 1.6, (S0 + SL) * 1.6 + agTime.x * 9.0))); gl_FragColor.rgb += vec3(0.25, 0.55, 1.0) * f * uEmp[i].y * 3.0; }
  } else {
    Surf s = structure(N, T, x, hw, part, dist);
    gl_FragColor = agShade(s, vW, N, false);
  }
}
`,cl=al+ol+`
// distance to hexagon border (0 at the border), cell id
vec3 hex(vec2 p) { const vec2 r = vec2(1.0, 1.7320508); vec2 h = r * 0.5, a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 g = dot(a, a) < dot(b, b) ? a : b; vec2 q = abs(g); return vec3(0.5 - max(dot(q, vec2(0.5, 0.8660254)), q.x), p - g); }
void main() {
  S0 = vAux.x; SL = vRoad.x; float x = vRoad.y, hw = vRoad.z; vec3 N = normalize(vN), T = normalize(vT - N * dot(N, vT)), V = normalize(cameraPosition - vW);
  if (!gl_FrontFacing) N = -N;
  float dist = length(cameraPosition - vW), NoV = max(dot(N, V), 0.02), edge = hw - abs(x), fx = fwidth(x), fs = fwidth(SL);
  vec3 B = normalize(cross(T, N)); vec2 vt = vec2(dot(V, B), dot(V, T)) / NoV; vt *= min(1.0, 3.0 / length(vt));
  float occ = 1.0; vec3 cl = vec3(0.0); agCars(vW, N, occ, cl);
  vec3 col = vec3(0.0); float a = 0.0; vec3 em = vec3(0.0);
  float lod = 1.0 / (1.0 + dist * dist * 0.0009);
  #if ROAD_KIND == 2
    const float HS = 1.5; vec2 uv = vec2(x, SL + mod(S0, HS * 1.7320508 * 64.0));
    vec3 h0 = hex(uv / HS); float fw = clamp(max(fwidth(uv.x), 0.35 * fwidth(uv.y)) / HS, 1e-4, 0.4);
    float line = clamp((0.013 - h0.x) / fw + 0.5, 0.0, 1.0) * min(1.0, 0.030 / fw), glow = exp(-h0.x * 11.0);
    // a deeper layer gives the plate its thickness: dim, offset by parallax
    vec3 h1 = hex((uv - vt * 0.42) / HS); float l1 = smoothstep(0.05 + fw, 0.0, h1.x) * 0.16;
    float id = agHash21(h0.yz * 3.7 + 0.5), id2 = agHash21(h0.yz * 1.9 + 4.0);
    float breathe = 0.5 + 0.5 * sin(agTime.x * (0.6 + id * 1.4) + id2 * 40.0);
    float wave = pow(fract((S0 + SL) / 120.0 - agTime.x * 0.9), 10.0);
    float cell = smoothstep(0.90, 1.0, id) * breathe * 0.30 + wave * step(0.55, id2) * 0.35;
    // wake of light behind every car: cells flare as it passes and ripple outward
    float wake = 0.0; vec3 wakeC = vec3(0.0);
    for (int i = 0; i < 8; i++) { if (uCarS[i].w < 0.5) continue; float d = -wrapD(uCarS[i].x); if (d < -3.0 || d > 70.0) continue; float lat = x - uCarS[i].y, sp = 0.9 + max(d, 0.0) * 0.09;
      float g = exp(-lat * lat / (sp * sp)) * exp(-max(d, 0.0) * 0.06) * smoothstep(-3.0, 0.5, d); float ring = 0.5 + 0.5 * cos(length(vec2(lat * 2.2, d)) * 1.5 - agTime.x * 14.0);
      wake += g * (0.45 + 0.75 * ring) * (0.25 + 0.75 * id2); wakeC += agCarGlow[i].rgb * g; }
    float F = 0.04 + 0.96 * pow(1.0 - NoV, 5.0), rim = smoothstep(3.4, 0.4, edge);
    em = uEdge * uStyle.x * (line * (0.34 + 1.3 * wake + 0.5 * wave + 0.35 * rim) + glow * (0.018 + 0.05 * rim) * lod + l1 * lod * 0.45 + cell * 0.07);
    em += mix(uEdge, vec3(1.0), 0.25) * uStyle.x * wake * (0.07 + 0.35 * line + 0.05 * glow) + wakeC * 0.06 * wake;
    vec3 R = reflect(-V, normalize(N + B * (id - 0.5) * 0.02 + T * (id2 - 0.5) * 0.02));
    col = agEnvRadiance(R, 0.06) * F * mix(1.0, occ, 0.8);
    vec3 tint = uBase; a = clamp(mix(0.60, 0.92, F) + line * 0.2 + wake * 0.1, 0.0, 0.96);
    float sh = agSunShadow(vW, N); vec3 lit = agAmbient(N) + AG_PI * agEnvIrradiance(N) * 0.5 + agSunColor.rgb * max(dot(N, agSunDir.xyz), 0.0) * sh + cl + agFxDiffuse(vW, N, 0.3);
    col += tint * lit / AG_PI * occ + (cl + agFxDiffuse(vW, N, 0.3)) * 0.025;
    vec3 Hh = normalize(V + agSunDir.xyz); col += agSunColor.rgb * min(agGGX(max(dot(N, Hh), 0.0), 0.02), 30.0) * 0.012 * sh;
    em *= mix(0.40, 1.0, occ);
  #else
    // laminated glass with a ceramic frit pattern and steel joints
    float F = 0.04 + 0.96 * pow(1.0 - NoV, 5.0); vec4 nz = texture(agNoiseTex, vec2(x / 9.0, per(uPer.y / 5.0)));
    col = agEnvRadiance(reflect(-V, N), 0.05) * F; a = 0.16 + 0.80 * F;
    vec2 g = vec2(x, SL + mod(S0, 0.24)) / 0.24; vec2 gd = abs(fract(g + vec2(0.0, 0.5 * mod(floor(g.x), 2.0))) - 0.5); float dotm = clamp((0.20 - length(gd)) / max(fwidth(g.x) + fwidth(g.y), 1e-3) + 0.5, 0.0, 1.0);
    dotm = mix(dotm, 0.125, smoothstep(0.25, 0.9, fwidth(g.x) + fwidth(g.y)));
    vec3 lit = (agAmbient(N) + AG_PI * agEnvIrradiance(N)) * occ + agSunColor.rgb * max(dot(N, agSunDir.xyz), 0.0) * agSunShadow(vW, N) + cl + agFxDiffuse(vW, N, 0.3);
    col += (uLine * dotm * 0.55 + vec3(0.02, 0.05, 0.055)) * lit / AG_PI; a = max(a, dotm * 0.62);
    float ps = per(uPer.z), pd = (0.5 - abs(fract(ps) - 0.5)) * uPer.z, st = max(agLine(pd, 0.05, fs), agLine(edge - 1.6, 0.04, fx)); col = mix(col, vec3(0.10) * lit / AG_PI + F * 0.1, st); a = max(a, st);
    em += uEdge * uStyle.x * agLine(pd, 0.012, fs) * 0.5;
    a = max(a, (1.0 - occ) * 0.75); a = clamp(a + (nz.r - 0.5) * 0.05, 0.0, 1.0);
  #endif
  // edge band and boundary lines read the same on every surface
  float le = agLine(edge - 1.55, 0.05, fx); em += uEdge * uStyle.x * le * (0.7 + 1.6 * pulse(S0 + SL, 90.0, 60.0)); a = max(a, le);
  for (int i = 0; i < 4; i++) if (uEmp[i].y > 0.0) { float d = wrapD(uEmp[i].x); em += vec3(0.25, 0.55, 1.0) * (exp(-agSq(d / 1.6)) + 0.12 * exp(-max(-d, 0.0) * 0.12) * step(d, 0.0)) * uEmp[i].y * 3.0; }
  gl_FragColor = vec4(agApplyFog(col / max(a, 0.05) * a + em, vW), a);
}
`,ll=al+ol+`
void main() {
  S0 = vAux.x; SL = vRoad.x; vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.0) N = -N;
  float NoV = max(dot(N, V), 0.02), F = 0.04 + 0.96 * pow(1.0 - NoV, 5.0), h = vAux.y, v = clamp((h - 0.28) / 0.82, 0.0, 1.0);
  float pd = (0.5 - abs(fract(per(4.0)) - 0.5)) * 4.0, fs = fwidth(SL);
  vec3 col = agEnvRadiance(reflect(-V, N), 0.08) * F * 0.9; float a = 0.06 + 0.7 * F;
  float sun = max(dot(N, agSunDir.xyz), 0.0) * agSunShadow(vW, N);
  float frit = smoothstep(0.30, 0.0, v) * 0.35; col += (uRailCol * frit + vec3(0.01, 0.02, 0.02)) * (agAmbient(N) + agSunColor.rgb * sun + agFxDiffuse(vW, N, 0.5)) / AG_PI; a = max(a, frit);
  float joint = agLine(pd, 0.012, fs); a = max(a, joint * 0.6); 
  float eg = smoothstep(0.93, 1.0, v) + smoothstep(0.05, 0.0, v) * 0.6; vec3 em = uEdge * uStyle.x * eg * 0.10 * (0.6 + 1.6 * pulse(S0 + SL, 110.0, 80.0));
  gl_FragColor = vec4(agApplyFog(col + em, vW), clamp(a, 0.0, 1.0));
}
`,ul=`
#include <ag_common>
attribute vec3 tangent3; attribute vec4 aUv; attribute vec4 aKind;
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vUvm; varying vec4 vKind;
void main() { vW = position; vN = normal; vT = tangent3; vUvm = aUv; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`,dl=al+`
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vUvm; varying vec4 vKind;
uniform vec3 uBase; uniform vec3 uLine; uniform vec3 uEdge; uniform vec3 uKerbA; uniform vec3 uBoost; uniform vec4 uStyle; uniform sampler2D agNoiseTex;
// signed chevron coordinate: repeats every 'gap', apex forward
float chev(vec2 p, float gap, float k, float w, out float id) { float y = p.y + abs(p.x) * k, f = y / gap; id = floor(f); float d = abs(fract(f) - 0.5) * gap; return clamp((w - d) / max(fwidth(y), 1e-4) + 0.5, 0.0, 1.0); }
void main() {
  vec3 N = normalize(vN), T = normalize(vT); float dist = length(cameraPosition - vW); int kind = int(vKind.x + 0.5); vec2 p = vUvm.xy, sz = vUvm.zw; float side = vKind.y;
  Surf s; s.N = N; s.metal = 0.0; s.ao = 1.0; s.emissive = vec3(0.0); s.gloss = 0.35; s.rough = 0.3; s.albedo = vec3(0.03); float id;
  if (kind == 0) { // boost pad: black glass panel, chevrons racing forward
    vec2 q = vec2(p.x, p.y); float e = min(sz.x * 0.5 - abs(q.x), min(q.y, sz.y - q.y)), fe = fwidth(e), v = q.y / sz.y;
    float c = chev(vec2(q.x, q.y - agTime.x * 9.0), 1.55, 0.75, 0.34, id), fr = agLine(e - 0.09, 0.045, fe);
    float wave = pow(fract(v * 1.0 - agTime.x * 1.7), 3.0), body = smoothstep(0.0, 0.5, e);
    float soft = exp(-abs(fract((q.y - agTime.x * 9.0 + abs(q.x) * 0.75) / 1.55) - 0.5) * 7.0);
    vec3 hot = mix(uBoost, vec3(1.0, 0.95, 0.85), 0.55);
    s.emissive = (uBoost * (c * (1.6 + 5.0 * wave) + soft * 0.32 + 0.05) + hot * c * wave * 3.5) * step(0.16, e) * body + uBoost * fr * 3.6;
    s.albedo = vec3(0.012); s.rough = 0.12; s.gloss = 0.75; if (side > 0.5) { s.emissive = uBoost * 1.2; }
  } else if (kind == 1) { // ramp
    float e = sz.x * 0.5 - abs(p.x), v = p.y / sz.y, c = chev(vec2(p.x, p.y - agTime.x * 5.0), 2.6, 0.55, 0.30, id), fe = fwidth(e);
    float n = texture(agNoiseTex, p / 6.0).r; s.albedo = mix(vec3(0.05), uBase * 0.35, 0.35) * (0.8 + 0.4 * n);
    if (side < 0.5) { float w = 0.35 + 1.1 * smoothstep(0.2, 1.0, v); s.emissive = uBoost * (c * 0.85 * w * step(0.5, e) + agLine(e - 0.22, 0.07, fe) * 2.6 + agLine(sz.y - p.y - 0.16, 0.10, fwidth(p.y)) * 5.0); s.gloss = 0.40; }
    else { float st = clamp((abs(fract((p.x + p.y) / 0.9) - 0.5) - 0.25) / max(fwidth(p.x + p.y) / 0.9, 1e-4) + 0.5, 0.0, 1.0); s.albedo = mix(vec3(0.03), uKerbA, st); s.emissive = uBoost * st * 0.35; }
  } else if (kind == 2) { // island divider: solid body, light line on top, hazard nose
    float h = vUvm.y, nose = vKind.z, st = clamp((abs(fract((vUvm.x + h * 0.8) / 1.6) - 0.5) - 0.25) / max(fwidth(vUvm.x) / 1.6, 1e-4) + 0.5, 0.0, 1.0);
    s.albedo = mix(uBase * 0.6 + 0.03, mix(vec3(0.02), uKerbA, st), nose); s.rough = 0.35; s.gloss = 0.2; s.ao = mix(0.5, 1.0, smoothstep(0.0, 0.3, h));
    float pd = (0.5 - abs(fract(vUvm.x / 4.0) - 0.5)) * 4.0; s.albedo *= 1.0 - 0.7 * agLine(pd, 0.015, fwidth(vUvm.x));
    s.emissive = uEdge * uStyle.x * side * 1.2 + uKerbA * st * nose * 0.55 * (0.6 + 0.4 * sin(agTime.x * 9.0));
  } else { // chevron board
    vec2 q = p / sz; float e = min(0.5 * sz.x - abs(p.x), 0.5 * sz.y - abs(p.y)); float dir = side; // the tips point towards p.x * dir, the light runs the same way
    float y = p.x * dir + abs(p.y) * 0.62, f = y / 0.95, d = abs(fract(f) - 0.5) * 0.95, c = clamp((0.21 - d) / max(fwidth(y), 1e-4) + 0.5, 0.0, 1.0);
    float led = 0.75 + 0.25 * smoothstep(0.3, 0.7, dist / 40.0), blink = 0.30 + 0.95 * pow(0.5 + 0.5 * sin(floor(f) * 1.1 - agTime.x * 11.0), 2.0);
    vec2 g = abs(fract(p / 0.055) - 0.5); float dots = mix(smoothstep(0.42, 0.25, length(g)), 0.6, smoothstep(0.02, 0.06, fwidth(p.x)));
    s.albedo = vec3(0.015); s.rough = 0.3; s.gloss = 0.0; s.emissive = uKerbA * c * dots * blink * 6.5 * led * step(0.07, e) + uKerbA * agLine(e - 0.03, 0.02, fwidth(e)) * 0.8;
    if (vKind.w > 0.5) { s.emissive = vec3(0.0); s.albedo = vec3(0.05); }
  }
  gl_FragColor = agShade(s, vW, N, kind != 3);
}
`,eu=`
void agBasis(vec3 up, out vec3 a, out vec3 b) { a = normalize(cross(abs(up.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), up)); b = cross(up, a); }
`,tu=`
#include <ag_common>
${eu}
attribute vec3 iPos; attribute vec3 iUp; attribute vec2 iState; attribute vec3 aEdge;
varying vec3 vW; varying vec3 vN; varying vec3 vE; varying float vId; varying vec3 vC; varying float vK;
void main() {
  vec3 a, b; agBasis(iUp, a, b); float t = agTime.x * 1.35 + iState.y * 6.283, tilt = 0.32;
  vec3 p = position * iState.x, n = normal; float c = cos(t), s = sin(t);
  p = vec3(p.x, p.y * cos(tilt) - p.z * sin(tilt), p.y * sin(tilt) + p.z * cos(tilt)); n = vec3(n.x, n.y * cos(tilt) - n.z * sin(tilt), n.y * sin(tilt) + n.z * cos(tilt));
  p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z);
  float bob = 0.10 * sin(agTime.x * 2.1 + iState.y * 17.0);
  vC = iPos + iUp * bob; vW = vC + a * p.x + iUp * p.y + b * p.z; vN = a * n.x + iUp * n.y + b * n.z; vE = aEdge; vId = iState.y; vK = iState.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`,nu=`
#include <ag_common>
#include <ag_env>
uniform sampler2D agSceneColor; uniform vec3 uCol; uniform vec2 uResolution;
varying vec3 vW; varying vec3 vN; varying vec3 vE; varying float vId; varying vec3 vC; varying float vK;
vec3 spec(float t) { return clamp(vec3(abs(fract(t) * 6.0 - 3.0) - 1.0, 2.0 - abs(fract(t) * 6.0 - 2.0), 2.0 - abs(fract(t) * 6.0 - 4.0)), 0.0, 1.0); }
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float NoV = clamp(dot(N, V), 0.0, 1.0), F = 0.06 + 0.94 * pow(1.0 - NoV, 5.0);
  vec2 uv = gl_FragCoord.xy / uResolution; vec3 vn = mat3(viewMatrix) * N; float d = length(cameraPosition - vC); vec2 off = -vn.xy * (0.16 / (1.0 + d * 0.10));
  // bent, dispersed view of what is behind
  vec3 bg = vec3(textureLod(agSceneColor, uv + off * 0.82, 0.0).r, textureLod(agSceneColor, uv + off, 0.0).g, textureLod(agSceneColor, uv + off * 1.22, 0.0).b); bg = min(bg, vec3(12.0));
  vec3 refl = agEnvRadiance(reflect(-V, N), 0.04) * F;
  // internal facets: a second refraction towards the core picks up spectral bands
  vec3 rd = refract(-V, N, 0.66); vec3 q = vW - vC; float tc = -dot(q, rd), md = length(q + rd * tc); 
  float core = exp(-md * md * 26.0), halo = exp(-md * 3.2);
  vec3 band = spec(dot(rd, vec3(0.7, 0.3, 0.5)) * 2.1 + vId + agTime.x * 0.12);
  float e = vE.z > 50.0 ? min(HALF_W - abs(vE.x), HALF_H - abs(vE.y)) : min(vE.x, min(vE.y, vE.z)), fe = fwidth(e), edge = 1.0 - smoothstep(0.02, 0.02 + fe * 1.5 + 0.012, e);
  vec3 col = bg * vec3(0.72, 0.80, 0.86) * 0.75 + refl * 1.2 + band * (0.10 + 0.55 * pow(1.0 - NoV, 2.0)) * 0.9;
  col += uCol * (core * 5.0 + halo * 0.35) + mix(uCol, vec3(1.0), 0.5) * edge * 2.4;
  gl_FragColor = vec4(agApplyFog(col, vW), 0.96);
}
`,ru=`
#include <ag_common>
${eu}
attribute vec3 iPos; attribute vec3 iUp; attribute vec4 iState; // scale, seed, type (0 photon, 1 photon pool, 2 prism pool), hover height
varying vec2 vP; varying vec3 vW; varying float vType; varying float vK; varying float vSeed;
void main() {
  vP = position.xy * 2.0; vType = iState.z; vK = iState.x; vSeed = iState.y; vec3 a, b; agBasis(iUp, a, b);
  if (iState.z < 0.5) {
    vec3 c = iPos + iUp * 0.07 * sin(agTime.x * 2.6 + iState.y * 20.0); float s = 0.62 * iState.x;
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vW = c + (r * position.x + u * position.y) * 2.0 * s;
  } else { float s = (iState.z < 1.5 ? 0.95 : 1.7) * iState.x; vW = iPos - iUp * (iState.w - 0.03) + (a * position.x + b * position.y) * 2.0 * s; }
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`,iu=`
#include <ag_common>
uniform vec3 uCol; uniform vec3 uPhoton; varying vec2 vP; varying vec3 vW; varying float vType; varying float vK; varying float vSeed;
void main() {
  float r = length(vP); if (r > 1.0) discard; vec3 c;
  if (vType < 0.5) {
    // a bead of trapped light: hot core, thin shell, slowly turning four-point glint
    float fw = fwidth(r), t = agTime.x * 0.8 + vSeed * 6.283; vec2 q = mat2(cos(t), -sin(t), sin(t), cos(t)) * vP;
    float core = smoothstep(0.17 + fw, 0.17 - fw, r), shell = exp(-agSq((r - 0.36) / (0.035 + fw))), body = smoothstep(0.38 + fw, 0.38 - fw, r);
    float glint = exp(-abs(q.x) * 26.0) * exp(-abs(q.y) * 3.6) + exp(-abs(q.y) * 26.0) * exp(-abs(q.x) * 3.6);
    float fade = 1.0 - r; fade *= fade;
    c = mix(uPhoton, vec3(1.0), 0.55) * core * 7.0 + uPhoton * (shell * 2.4 + body * 0.35 + glint * 1.6 * fade + 0.55 * fade * fade);
    gl_FragColor = vec4(agApplyFogAdd(c, vW), clamp(core + shell, 0.0, 1.0) * 0.6);
  } else {
    float f = 1.0 - r; f *= f; vec3 k = vType < 1.5 ? uPhoton * 0.16 : uCol * (0.30 + 0.35 * exp(-agSq((r - 0.62 - 0.05 * sin(agTime.x * 3.0)) / 0.03)));
    gl_FragColor = vec4(agApplyFogAdd(k * f, vW), 0.0);
  }
}
`,au=.72,ou=.62,su=au*Math.sqrt(3)/2;function cu(){let e=au,t=ou,n=new h,r=[],i=[],a=[],o=(t,n)=>{let r=t/3*Math.PI*2;return new O(Math.cos(r)*e,n,Math.sin(r)*e)},s=(e,t,n,o)=>{let s=new O().crossVectors(t.clone().sub(e),n.clone().sub(e)).normalize();[e,t,n].forEach((e,t)=>{r.push(e.x,e.y,e.z),i.push(s.x,s.y,s.z),a.push(...o[t])})},c=[0,1,2].map(e=>o(e,t)),l=[0,1,2].map(e=>o(e,-.62)),u=e*1.5;s(c[0],c[2],c[1],[[u,0,0],[0,u,0],[0,0,u]]),s(l[0],l[1],l[2],[[u,0,0],[0,u,0],[0,0,u]]);let d=su;for(let e=0;e<3;e++){let n=(e+1)%3;s(l[e],c[e],c[n],[[-d,-.62,99],[-d,t,99],[d,t,99]]),s(l[e],c[n],l[n],[[-d,-.62,99],[d,t,99],[d,-.62,99]])}let f=e=>new E(new Float32Array(e),3);return n.setAttribute(`position`,f(r)),n.setAttribute(`normal`,f(i)),n.setAttribute(`aEdge`,f(a)),n}var lu=e=>e<=0?1:e<.4?1-e/.4*(e/.4):0,uu=class{group=new f;prism;pState;glow;gState;mats=[];nb=0;np=0;constructor(e,t,r){let i=r.shared,a=[],o=[],s=(t,n,r)=>{let i=new O,a=new O;return e.toWorld(t,n,r,i,a),{p:i,u:a}};for(let t of e.features.items)for(let e of t.xs)a.push(s(t.s,e,1.15));for(let t of e.features.photons)o.push(s(t.s,t.x,.85+e.rampHeight(t.s,t.x)));let c=this.nb=a.length,l=this.np=o.length;this.prism=cu(),this.prism.instanceCount=c;let u=new Float32Array(Math.max(1,c)*3),f=u.slice(),p=new Float32Array(Math.max(1,c)*2);a.forEach((e,t)=>{e.p.toArray(u,t*3),e.u.toArray(f,t*3),p[t*2]=1,p[t*2+1]=t*.381966%1}),this.prism.setAttribute(`iPos`,new d(u,3)),this.prism.setAttribute(`iUp`,new d(f,3)),this.pState=new d(p,2).setUsage(n),this.prism.setAttribute(`iState`,this.pState);let m={value:new k(`#7fe9ff`)},g=new D({name:`agPrism`,vertexShader:tu,fragmentShader:nu,defines:{HALF_W:su.toFixed(4),HALF_H:ou.toFixed(4)},uniforms:{agEnv:i.agEnv,agEnvLod:i.agEnvLod,agSceneColor:i.agSceneColor,uResolution:i.uResolution,uCol:m},transparent:!0,depthWrite:!0}),_=new b(this.prism,g);_.name=`prisms`,_.frustumCulled=!1,_.renderOrder=-20,_.visible=c>0;let v=l*2+c;this.glow=new h;let y=new oe(1,1);this.glow.index=y.index,this.glow.setAttribute(`position`,y.attributes.position),this.glow.instanceCount=v;let x=new Float32Array(Math.max(1,v)*3),S=x.slice(),C=new Float32Array(Math.max(1,v)*4),w=(e,t,n,r)=>{t.p.toArray(x,e*3),t.u.toArray(S,e*3),C[e*4]=1,C[e*4+1]=e*.381966%1,C[e*4+2]=n,C[e*4+3]=r};o.forEach((e,t)=>{w(t,e,0,.85),w(l+t,e,1,.85)}),a.forEach((e,t)=>w(l*2+t,e,2,1.15)),this.glow.setAttribute(`iPos`,new d(x,3)),this.glow.setAttribute(`iUp`,new d(S,3)),this.gState=new d(C,4).setUsage(n),this.glow.setAttribute(`iState`,this.gState);let ee=new D({name:`agPickupGlow`,vertexShader:ru,fragmentShader:iu,uniforms:{uCol:m,uPhoton:{value:new k(`#ffc566`)}},transparent:!0,depthWrite:!1,blending:5,blendSrc:201,blendDst:201,blendSrcAlpha:201,blendDstAlpha:201,side:2,forceSinglePass:!0}),T=new b(this.glow,ee);T.name=`photons`,T.frustumCulled=!1,T.renderOrder=-10,T.visible=v>0,this.mats.push(g,ee),this.group.add(_,T)}update(e,t,n){let r=this.pState.array,i=this.gState.array,a=!1,o=!1;for(let e=0;e<this.nb;e++){let t=n&&n.boxes[e]?lu(n.boxes[e].cooldown):1;r[e*2]!==t&&(r[e*2]=t,i[(this.np*2+e)*4]=t,a=o=!0)}for(let e=0;e<this.np;e++){let t=n&&n.photons[e]?lu(n.photons[e].cooldown):1;i[e*4]!==t&&(i[e*4]=t,i[(this.np+e)*4]=t,o=!0)}a&&(this.pState.needsUpdate=!0),o&&(this.gState.needsUpdate=!0)}dispose(){this.prism.dispose(),this.glow.dispose(),this.mats.forEach(e=>e.dispose())}},du=Math.PI*2,ed=class{pos=[];nor=[];tan=[];road=[];aux=[];idx=[];get n(){return this.pos.length/3}build(){let e=new et,t=(e,t)=>new E(new Float32Array(e),t);return e.setAttribute(`position`,t(this.pos,3)),e.setAttribute(`normal`,t(this.nor,3)),e.setAttribute(`tangent3`,t(this.tan,3)),e.setAttribute(`aRoad`,t(this.road,4)),e.setAttribute(`aAux`,t(this.aux,4)),e.setIndex(this.idx),e}},td=(e,t,n,r,i,a,o,s)=>{let c=e.curl,l=c*t,u,d,f,p;Math.abs(l)<1e-4?(u=t,d=.5*c*t*t,f=1,p=l):(f=Math.cos(l),p=Math.sin(l),u=p/c,d=(1-f)/c);let m=u-p*n,h=d+f*n,g=e.r,_=e.u,v=e.t,y=e.pos;o.push(y.x+g.x*m+_.x*h,y.y+g.y*m+_.y*h,y.z+g.z*m+_.z*h);let b=r*f-i*p,x=r*p+i*f;s.push(g.x*b+_.x*x+v.x*a,g.y*b+_.y*x+v.y*a,g.z*b+_.z*x+v.z*a)},nd=class{track;style;engine;group=new f;chunks=[];mats=[];meshes=[];extra=[];lineTex;uCarS={value:Array.from({length:8},()=>new _)};uEmp={value:Array.from({length:4},()=>new _)};pickups;constructor(e,t,n){this.track=e,this.style=t,this.engine=n,this.group.name=`road`,n.roadWet=t.wetness,n.railAt=t.rail===`barrier`?.12:t.rail===`none`?.05:.3,this.lineTex=this.buildLineTexture(),this.buildRoad(),this.buildFeatures(),this.pickups=new uu(e,t,n),this.group.add(this.pickups.group)}buildLineTexture(){let t=this.track,n=2048,r=new Float32Array(n*4),i=t.makeFrame(),a=t.length,o=new Float32Array(n),s=new Float32Array(n),c=new Float32Array(n),l=a/n;for(let e=0;e<n;e++)o[e]=t.frameAt(e/n*a,i).kappa;let u=Math.ceil(14/l);for(let e=0;e<n;e++){let t=0,i=0,a=0;for(let r=-u;r<=u;r++){let s=o[(e+r+n)%n];t=Math.max(t,s),i=Math.max(i,-s),a+=Math.abs(s)}let l=e=>Math.min(1,Math.max(0,(e-.0042)/.0022));c[e]=Math.max(l(t),l(i)*.75),s[e]=Math.max(l(i),l(t)*.75),r[e*4+1]=Math.min(1,a/(2*u+1)*110+.12)}let d=Math.max(1,Math.ceil(5/l));for(let e=0;e<n;e++){let o=e/n*a;t.frameAt(o,i);let l=Math.abs(i.curl)*i.width>1.2,u=0,f=0;for(let t=-d;t<=d;t++)u+=s[(e+t+n)%n],f+=c[(e+t+n)%n];r[e*4]=t.line(o,100).x,r[e*4+2]=l?0:u/(2*d+1),r[e*4+3]=l?0:f/(2*d+1)}let f=new g(r,n,1,rt,e);return f.wrapS=ce,f.minFilter=f.magFilter=v,f.needsUpdate=!0,f}uniforms(){let e=this.style,t=this.engine.shared,n=this.track.length,r=e=>({value:new k(e)}),i=e=>n/Math.max(1,Math.round(n/e));return{agShadow0:t.agShadow0,agShadow1:t.agShadow1,agShadow2:t.agShadow2,agEnv:t.agEnv,agEnvLod:t.agEnvLod,agAsphalt:t.agAsphalt,agNoiseTex:t.agNoiseTex,agRipple:t.agRipple,tLine:{value:this.lineTex},uBase:r(e.base),uLine:r(e.line),uEdge:r(e.edge),uKerbA:r(e.kerbA),uKerbB:r(e.kerbB),uRailCol:r(e.railColor),uBoost:{value:rd(e)},uStyle:{value:new _(e.edgeEmissive,e.roughness,e.wetness,n)},uPer:{value:new _(i(1.5),i(48),i(6.4),i(9))},uStart:{value:this.track.startS},uCarS:this.uCarS,uEmp:this.uEmp}}outline(e,t,n,r,i,a){let o=[],s=[],c=(e,t,n,r,i,a,o,s)=>e.push({k0:t,o0:n,h0:r,k1:i,o1:a,h1:o,part:s});if(n)return c(i?s:o,-1,0,0,1,0,0,i?10:0),i||c(o,1,0,-.45,-1,0,-.45,3),{solid:o,glass:s};let l=[],u=[],d=r?.06:.24;if(c(l,1,0,0,1,.06,d*.22,1),c(l,1,.06,d*.22,1,.15,d*.86,2),c(l,1,.15,d*.86,1,.2,d,1),c(l,1,.2,d,1,.55,d,1),c(l,1,.55,d,1,.66,d-.12,1),c(l,1,.66,d-.12,1,.66,-.52,1),i?(c(l,1,.66,-.52,1,.3,-.62,1),c(l,1,.3,-.62,1,-.25,-.62,3),c(l,1,-.25,-.62,1,-.25,-.04,3)):a===0?(c(l,1,.66,-.52,1,.2,-.86,1),c(l,1,.2,-.86,.58,0,-.95,3),c(l,.58,0,-.95,.54,0,-1.6,3),c(l,.54,0,-1.6,.36,0,-1.6,3),c(l,.36,0,-1.6,.32,0,-.95,3),c(l,.32,0,-.95,0,0,-.95,3)):(c(l,1,.66,-.52,.5,0,-1.25,3),c(l,.5,0,-1.25,0,0,-1.25,3)),!r&&e!==`none`){if(e===`barrier`)c(l,1,.1,.24,1,.24,.92,4),c(l,1,.24,.92,1,.27,1,5),c(l,1,.27,1,1,.46,1,4),c(l,1,.46,1,1,.54,.24,4);else if(e===`glass`)c(u,1,.3,.26,1,.42,1.1,11),c(l,1,.38,1.1,1,.39,1.16,5),c(l,1,.39,1.16,1,.49,1.17,4),c(l,1,.49,1.17,1,.48,1.09,4),c(l,1,.48,1.09,1,.38,1.1,4);else for(let e of[.56,.98]){let t=e>.8?.05:.032;c(l,1,.36-t,e,1,.36,e+t,5),c(l,1,.36,e+t,1,.36+t,e,4),c(l,1,.36+t,e,1,.36,e-t,4),c(l,1,.36,e-t,1,.36-t,e,5)}}c(i?s:o,-1,0,0,1,0,0,i?10:0);let f=e=>e.map(e=>({k0:-e.k1,o0:-e.o1,h0:e.h1,k1:-e.k0,o1:-e.o0,h1:e.h0,part:e.part}));return o.push(...l,...f(l)),s.push(...u,...f(u)),{solid:o,glass:s}}sweep(e,t,n,r,i,a,o,s){for(let c of t){let t=c.part===0||c.part===10,l=0,u=0;for(let e of n)l=Math.max(l,Math.abs(e.curl)),u=Math.max(u,e.width);let d=Math.abs((c.k1-c.k0)*u*.5+c.o1-c.o0),f=Math.max(t?s?4:8:1,Math.ceil(d*l/(s?.3:.13))),p=e.n,m=[];for(let t=0;t<n.length;t++){let s=n[t],l=s.width*.5,u=c.k0*l+c.o0,d=c.k1*l+c.o1-u,p=c.h1-c.h0,h=Math.hypot(d,p)||1,g=-p/h,_=d/h;for(let n=0;n<=f;n++){let h=n/f,v=u+d*h,y=c.h0+p*h;m.length=0,td(s,v,y,g,_,0,e.pos,m),e.nor.push(m[0],m[1],m[2]),e.tan.push(s.t.x,s.t.y,s.t.z),e.road.push(r[t]-i,v,l,c.part),e.aux.push(this.track.wrap(i),y,a[t],o[t])}}let h=f+1;for(let t=0;t<n.length-1;t++)for(let n=0;n<f;n++){let r=p+t*h+n,i=r+1,a=r+h,o=a+1;e.idx.push(r,i,a,i,o,a)}}}box(e,t,n,r,i,a,o){let s=this.track,c=s.frameAt(t-n/2,s.makeFrame()),l=s.frameAt(t+n/2,s.makeFrame()),u=[],d=s.wrap(a),f=(t,n,r,a,o,s,c)=>{u.length=0,td(t,r,a,o,s,c,e.pos,u),e.nor.push(u[0],u[1],u[2]),e.tan.push(t.t.x,t.t.y,t.t.z),e.road.push(n,r,t.width/2,i),e.aux.push(d,a,0,0)},p=t-n/2-a,m=t+n/2-a;for(let t=0;t<r.length;t++){let[n,i]=r[t],[a,s]=r[(t+1)%r.length],u=a-n,d=s-i,h=Math.hypot(u,d);if(h<1e-4)continue;let g=Math.max(1,Math.ceil(Math.abs(u)/o)),_=e.n,v=-d/h,y=u/h;for(let e=0;e<=g;e++){let t=e/g;f(c,p,n+u*t,i+d*t,v,y,0),f(l,m,n+u*t,i+d*t,v,y,0)}for(let t=0;t<g;t++){let n=_+t*2;e.idx.push(n,n+2,n+1,n+2,n+3,n+1)}}for(let t of[0,1]){let n=t?l:c,i=t?m:p,[a,s,u,d]=r,h=Math.max(1,Math.ceil(Math.max(Math.abs(s[0]-a[0]),Math.abs(u[0]-d[0]))/o)),g=e.n;for(let e=0;e<=h;e++){let r=e/h;f(n,i,d[0]+(u[0]-d[0])*r,d[1]+(u[1]-d[1])*r,0,0,t?1:-1),f(n,i,a[0]+(s[0]-a[0])*r,a[1]+(s[1]-a[1])*r,0,0,t?1:-1)}for(let n=0;n<h;n++){let r=g+n*2;t?e.idx.push(r,r+1,r+2,r+2,r+1,r+3):e.idx.push(r,r+2,r+1,r+2,r+3,r+1)}}}buildRoad(){let e=this.track,t=e.length,n=this.style,r=n.kind===`hardlight`,i=new Set([0]);for(let t of e.features.zones)(t.kind===`gap`||t.kind===`norail`||t.kind===`glass`||r&&t.tag===`deck`)&&(i.add(e.wrap(t.s0)),i.add(e.wrap(t.s1)));let a=e.makeFrame(),o=!1;for(let n=0;n<t;n+=1){e.frameAt(n,a);let t=a.curl*a.width>du*.985;t!==o&&n>0&&i.add(n),o=t}let s=[...i].sort((e,t)=>e-t).filter((e,t,n)=>t===0||e-n[t-1]>.6);s.push(t);let c=[],l=[],u=[];for(let t=0;t<s.length-1;t++){let r=s[t],i=s[t+1];if(i-r<.05)continue;let o=e.frameAt((r+i)/2,e.makeFrame()),d=o.flags;if(d&A.Gap)continue;let f=o.curl*o.width>du*.985,p=!!(d&A.NoRail),m=this.seeThrough((r+i)/2),h=Math.max(1,Math.round((i-r)/56));for(let t=0;t<h;t++){let s=r+(i-r)*t/h,g=r+(i-r)*(t+1)/h,_={s0:s,s1:g,flags:d,center:e.toWorld((s+g)/2,0,0,new O),ids:[],lod:-1};this.chunks.push(_);let v=0;for(let t=0;t<=8;t++)e.frameAt(s+(g-s)*t/8,a),v=Math.max(v,Math.hypot(a.kappa,a.pitch));let y=[];for(let t of[0,1]){let a=t?Math.min(14,Math.max(2.5,Math.sqrt(.5/Math.max(v,1e-4)))):Math.min(4,Math.max(.9,Math.sqrt(.035/Math.max(v,1e-4)))),c=Math.max(1,Math.ceil((g-s)/a)),l=[],u=[],d=[],h=[];for(let t=0;t<=c;t++){let n=s+(g-s)*t/c;l.push(e.frameAt(n,e.makeFrame())),u.push(n);let r=0,i=0;for(let t=-4;t<=4;t++){let a=e.flagsAt(n+t*3);a&A.Wet&&(r+=1/9),a&A.Tunnel&&(i+=1/9)}d.push(r),h.push(i)}let{solid:_,glass:b}=this.outline(n.rail,o.curl,f,p,m,t),x=new ed,S=new ed,C=new ed;this.sweep(x,_,l,u,s,d,h,t),this.sweep(S,b.filter(e=>e.part===10),l,u,s,d,h,t),this.sweep(C,b.filter(e=>e.part===11),l,u,s,d,h,t),t===0&&this.details(x,s,g,f,p,m),this.caps(x,s,g,r,i,f,m),y.push([x,S,C])}let[b,x]=y;b[0].n&&c.push({c:_,g:b[0].build(),far:x[0].build()}),b[1].n&&l.push({c:_,g:b[1].build(),far:x[1].build()}),b[2].n&&u.push({c:_,g:b[2].build(),far:x[2].build()})}}let d=this.uniforms(),f={ROAD_KIND:n.kind===`ceramic`?0:n.kind===`asphalt`?1:2,RAIL_KIND:n.rail===`glass`?0:n.rail===`barrier`?1:2},p=new D({name:`agRoad`,vertexShader:il,fragmentShader:sl,uniforms:d,defines:f}),m=new D({name:`agRoadGlass`,vertexShader:il,fragmentShader:cl,uniforms:d,defines:f,transparent:!0,depthWrite:!0,side:2,forceSinglePass:!0}),h=new D({name:`agRailGlass`,vertexShader:il,fragmentShader:ll,uniforms:d,defines:f,transparent:!0,depthWrite:!1,side:2,forceSinglePass:!0});this.mats.push(p,m,h),this.batch(c,p,`road`,0,!0),this.batch(l,m,`roadGlass`,-50,!1),this.batch(u,h,`roadRail`,20,!1)}batch(e,t,n,r,i){if(!e.length)return;let a=0,o=0;for(let t of e)for(let e of[t.g,t.far])a+=e.attributes.position.count,o+=e.index.count;let s=new T(e.length*2,a,o,t);s.name=n,s.renderOrder=r,s.castShadow=i,s.receiveShadow=!1,s.sortObjects=!1,s.perObjectFrustumCulled=!0,s.frustumCulled=!1;for(let t of e){let e=s.addInstance(s.addGeometry(t.g)),n=s.addInstance(s.addGeometry(t.far));s.setVisibleAt(e,!1),t.c.ids.push({mesh:s,near:e,far:n}),t.g.dispose(),t.far.dispose()}this.meshes.push(s),this.group.add(s)}details(e,t,n,r,i,a){let o=this.track,s=o.makeFrame(),c=this.style.rail,l=(e,r)=>{for(let i=Math.ceil(t/e-1e-6);i*e<n-.001;i++){let t=i*e;o.frameAt(t,s),r(t,s.width/2)}};r?l(8,(n,r)=>{this.box(e,n,.5,[[-r,a?-.05:-.4],[r,a?-.05:-.4],[r,-.85],[-r,-.85]],3,t,1.4)}):(l(8,(n,r)=>this.box(e,n,a?.34:.55,a?[[-r-.3,-.1],[r+.3,-.1],[r+.3,-.52],[-r-.3,-.52]]:[[-r-.45,-.6],[r+.45,-.6],[r*.8,-1.38],[-r*.8,-1.38]],3,t,2.2)),i||c===`none`||c===`barrier`||l(c===`glass`?4:6,(n,r)=>{for(let i of[-1,1]){let a=c===`glass`?[[r+.4,1.1],[r+.5,1.1],[r+.46,.22],[r+.3,.22]]:[[r+.33,1.02],[r+.41,1.02],[r+.44,.22],[r+.3,.22]],o=i>0?a:[[-a[1][0],a[1][1]],[-a[0][0],a[0][1]],[-a[3][0],a[3][1]],[-a[2][0],a[2][1]]];this.box(e,n,.09,o,4,t,9)}}))}seeThrough(e){let t=this.track;return t.flagsAt(e)&A.Glass?!0:this.style.kind===`hardlight`&&!t.features.zones.some(n=>n.kind===`custom`&&n.tag===`deck`&&t.wrap(e-n.s0)<n.s1-n.s0)}caps(e,t,n,r,i,a,o){let s=this.track,c=e=>!!(s.flagsAt(e)&A.Gap)||!o&&this.seeThrough(e);for(let[l,u,d]of[[t,-1,t-r<1e-6],[n,1,i-n<1e-6]]){if(!d||!c(l+u*.7))continue;let n=s.frameAt(l-u*.01,s.makeFrame()),r=n.width/2,i=a?40:14,f=e.n,p=[],m=a?0:.62;for(let c=0;c<=i;c++)for(let d of[0,1]){let f=-r-m+(2*r+2*m)*c/i,h=d?0:a?-.45:o?-.6:-.95-.3*(1-Math.abs(f)/(r+m));p.length=0,td(n,f,h,0,0,u,e.pos,p),e.nor.push(p[0],p[1],p[2]),e.tan.push(n.r.x,n.r.y,n.r.z),e.road.push(l-t,f,r,8),e.aux.push(s.wrap(t),h,0,0)}for(let t=0;t<i;t++){let n=f+t*2;u>0?e.idx.push(n,n+2,n+1,n+2,n+3,n+1):e.idx.push(n,n+1,n+2,n+2,n+1,n+3)}}}buildFeatures(){let e=this.track,t=e.features,n=e.length,r=e.makeFrame(),i=[],a=[],o=[],s=[],c=[],l=[],u=[],d=(t,n,l,d,f,p,m,h)=>{e.frameAt(t,r),u.length=0,td(r,n,l,d,f,p,i,u);let g=Math.hypot(u[0],u[1],u[2])||1;return a.push(u[0]/g,u[1]/g,u[2]/g),o.push(r.t.x,r.t.y,r.t.z),s.push(...m),c.push(...h),i.length/3-1},f=(e,t,n,r=!1)=>{for(let i=0;i<t-1;i++)for(let t=0;t<e-1;t++){let a=n+i*e+t,o=a+1,s=a+e,c=s+1;r?l.push(a,s,o,o,s,c):l.push(a,o,s,o,c,s)}};for(let n of t.boosts){let t=n.w,r=n.len,a=Math.max(4,Math.ceil(r/.8)),o=.035,s=.12,c=i.length/3;for(let i=0;i<=a;i++)for(let s=0;s<=4;s++){let c=r*i/a,l=t*(s/4-.5);d(n.s-r/2+c,n.x+l,o+e.rampHeight(n.s-r/2+c,n.x+l),0,1,0,[l,c,t,r],[0,0,0,0])}f(5,a+1,c);for(let e of[-1,1]){c=i.length/3;for(let i=0;i<=a;i++)for(let c of e>0?[0,1]:[1,0]){let l=r*i/a;d(n.s-r/2+l,n.x+e*(t/2+c*s),c?.002:o,e*.3,1,0,[0,l,t,r],[0,1,0,0])}f(2,a+1,c)}for(let e of[0,1]){c=i.length/3;for(let i of e?[0,1]:[1,0])for(let a of[-t/2,t/2])d(n.s+(e?1:-1)*(r/2+i*s),n.x+a,i?.002:o,0,1,e?.3:-.3,[a,0,t,r],[0,1,0,0]);f(2,2,c)}}for(let n of t.ramps){let t=n.s1-n.s0,a=Math.ceil(t/.8),o=n.w===1/0,s=t=>o?e.frameAt(t,r).width-.02:n.w,c=o?0:n.x,u=i.length/3,p=(t,n)=>(e.rampHeight(t+.2,n)-e.rampHeight(t-.2,n))/.4;for(let r=0;r<=a;r++){let i=n.s0+t*r/a,o=s(i);for(let r=0;r<=8;r++){let a=c+o*(r/8-.5),s=Math.min(i,n.s1-.01);d(i,a,e.rampHeight(s,Math.max(c-o/2+.01,Math.min(c+o/2-.01,a)))+.012,0,1,-p(Math.min(i,n.s1-.3),a),[a-c,i-n.s0,o,t],[1,0,0,0])}}f(9,a+1,u);for(let r of[-1,1]){u=i.length/3;for(let i=0;i<=a;i++){let o=n.s0+t*i/a,l=s(o),u=e.rampHeight(Math.min(o,n.s1-.01),c+r*(l/2-.02));for(let e of r>0?[1,0]:[0,1])d(o,c+r*l*.5,e?u:0,r,0,0,[o,e?u:0,l,t],[1,1,0,0])}f(2,a+1,u)}u=i.length/3;let m=s(n.s1);for(let e=0;e<=8;e++){let r=c+m*(e/8-.5);d(n.s1,r,0,0,0,1,[r,0,m,t],[1,1,0,0]),d(n.s1,r,n.h+.012,0,0,1,[r,n.h,m,t],[1,1,0,0])}for(let e=0;e<8;e++){let t=u+e*2;l.push(t,t+1,t+2,t+2,t+1,t+3)}}for(let e of t.islands){let t=e.s1-e.s0,n=Math.ceil(+t),r=.82,a=[[0,0,.1,.62,0],[.1,.62,.14,.72,1],[.14,.72,.26,r,0]];for(let r of[-1,1])for(let[o,s,c,l,u]of a){let a=i.length/3,p=Math.hypot(c-o,l-s);for(let i=0;i<=n;i++){let a=t*i/n,f=dt(e,Math.min(t-.001,Math.max(.001,a))),m=1-Math.min(1,Math.min(a,t-a)/7);for(let n of r>0?[1,0]:[0,1]){let i=Math.min(f*.7,n?c:o);d(e.s0+a,e.x+r*(f-i),n?l:s,r*(l-s)/p,(c-o)/p,0,[a,n?l:s,f,t],[2,u,m,0])}}f(2,n+1,a)}let o=i.length/3;for(let i=0;i<=n;i++){let a=t*i/n,o=dt(e,Math.min(t-.001,Math.max(.001,a))),s=1-Math.min(1,Math.min(a,t-a)/7);for(let n of[-1,1])d(e.s0+a,e.x+n*(o-Math.min(o*.7,.26)),r,0,1,0,[a,r,o,t],[2,0,s,0])}f(2,n+1,o);for(let n of[0,1]){o=i.length/3;let a=dt(e,.001);for(let i of[0,r])for(let r of n?[1,-1]:[-1,1])d(n?e.s1:e.s0,e.x+r*a*.95,i,0,0,n?1:-1,[r*a,i,a,t],[2,0,1,0]);f(2,2,o)}}if(this.style.rail!==`none`&&this.style.boards!==!1){let t=3.4,a=Math.floor(n/t),o=0;for(let n=0;n<a;n++){let a=n*t,s=0;for(let t=0;t<=9;t++){let n=e.frameAt(a+t*4,r).kappa;Math.abs(n)>Math.abs(s)&&(s=n)}e.frameAt(a,r);let c=r.flags;if(Math.abs(s)<.0095||c&(A.Gap|A.NoRail|A.Grav)||Math.abs(r.curl)*r.width>.6){o=0;continue}if(++o>16)continue;let u=s>0?-1:1,f=2.7,p=1.05,m=1.42,h=i.length/3,g=.1,_=r.width/2+.44;for(let e of[0,1])for(let t of[0,1])d(a+(u>0?1-t:t)*f-f/2,u*(_+g*e),m+e*p,-u,.1,0,[(t-.5)*f,(e-.5)*p,f,p],[3,-u,0,0]);l.push(h,h+1,h+2,h+1,h+3,h+2);let v=i.length/3;for(let e of[0,1])for(let t of[0,1])d(a+(u>0?t:1-t)*f-f/2,u*(_+g*e+.06),m+e*p,u,0,0,[(t-.5)*f,(e-.5)*p,f,p],[3,1,0,1]);l.push(v,v+1,v+2,v+1,v+3,v+2)}}if(!l.length)return;let p=new et,m=(e,t)=>new E(new Float32Array(e),t);p.setAttribute(`position`,m(i,3)),p.setAttribute(`normal`,m(a,3)),p.setAttribute(`tangent3`,m(o,3)),p.setAttribute(`aUv`,m(s,4)),p.setAttribute(`aKind`,m(c,4)),p.setIndex(l);let h=new b(p,new D({name:`agRoadFeatures`,vertexShader:ul,fragmentShader:dl,uniforms:this.uniforms(),polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));h.name=`roadFeatures`,h.frustumCulled=!1,h.castShadow=!0,h.receiveShadow=!1,this.extra.push(p),this.mats.push(h.material),this.group.add(h)}update(e,t,n){let r=this.engine.cameraPos;for(let e of this.chunks){let t=e.center.distanceToSquared(r)<44100?0:1;if(t!==e.lod){e.lod=t;for(let n of e.ids)n.mesh.setVisibleAt(n.near,t===0),n.mesh.setVisibleAt(n.far,t===1)}}let i=this.uCarS.value,a=this.uEmp.value;for(let e=0;e<8;e++){let t=n?.cars[e];t&&t.h<3&&t.respawnTime<=0?i[e].set(t.s,t.x,t.speed,1):i[e].w=0}for(let e=0;e<4;e++){let t=n?.emps[e];t&&t.alive?a[e].set(t.s,Math.min(1,t.age*6),0,0):a[e].y=0}this.pickups.update(e,t,n)}dispose(){this.meshes.forEach(e=>e.dispose()),this.mats.forEach(e=>e.dispose()),this.extra.forEach(e=>e.dispose()),this.lineTex.dispose(),this.pickups.dispose(),this.group.removeFromParent()}};function rd(e){let t=new k(e.edge),n={h:0,s:0,l:0};t.getHSL(n);let r=n.h<.17||n.h>.92;return new k(r?`#19d3c5`:`#ff7a18`)}var id=`
#include <ag_common>
attribute vec4 a0; // spawn position, birth time
attribute vec4 a1; // velocity, life
attribute vec4 a2; // colour, size
attribute vec4 a3; // growth, heat, drag, gravity
attribute vec4 a4; // up, misc
uniform vec3 uCamVel;
float agPixel(float dist) { return dist * 2.0 / (projectionMatrix[1][1] * agRes.y); } // world size of a pixel
#define AG_DEAD { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
// Drag along the ground, ballistic with up to three bounces along 'up'. h0 < 0: no ground.
vec3 agPath(float t, float h0, float bounce, out vec3 vel) {
  vec3 up = a4.xyz; float k = max(a3.z, 0.01), g = a3.w, E = exp(-k * t), vu = dot(a1.xyz, up); vec3 vt = a1.xyz - up * vu;
  if (h0 < 0.0 || g < 0.01) { // drag on every axis, buoyancy or terminal fall
    float s = (1.0 - E) / k; vel = a1.xyz * E - up * g * s; return a0.xyz + a1.xyz * s - up * g * (t - s) / k;
  }
  float h = h0, tt = t, fr = 1.0;
  for (int i = 0; i < 3; i++) { float T = (vu + sqrt(max(vu * vu + 2.0 * g * h, 0.0))) / g; if (tt < T) break; tt -= T; vu = bounce * (g * T - vu); h = 0.0; fr *= 0.82; if (i == 2) { tt = 0.0; vu = 0.0; } }
  vel = vt * E * fr + up * (vu - g * tt);
  return a0.xyz + vt * (1.0 - E) / k + up * (h - h0 + vu * tt - 0.5 * g * tt * tt);
}
vec3 agFire(float t) { t = max(t, 0.0); return vec3(t * 3.2, t * t * 2.3, t * t * t * t * 2.2) * (0.6 + 2.4 * t); }
`,ad=id+`
varying vec2 vQ; varying vec3 vC;
void main() {
  float t = agTime.x - a0.w, a = t / a1.w; if (a < 0.0 || a >= 1.0) AG_DEAD
  vec3 v, p = agPath(t, a4.w, 0.42, v);
  vec3 D = (v - uCamVel * (a3.x > 1.5 ? 0.9 : 0.5)) * min(t, 0.012 + 0.004 * a3.x); float dl = length(D); // growth = shutter time: long ones streak past the camera, not past the road
  vec3 V = cameraPosition - p; float dist = length(V); V /= dist;
  vec3 dir = dl > 1e-4 ? D / dl : a4.xyz, side = normalize(cross(dir, V) + vec3(1e-6, 0.0, 0.0));
  float w0 = a2.w * (1.0 - 0.55 * a), w = max(w0, agPixel(dist) * 0.9);
  vec3 P = p + side * position.x * w - dir * (position.y * max(dl, w) - (1.0 - position.y) * w * 0.5);
  float heat = 1.0 - a; vec3 c = mix(a2.rgb * heat * sqrt(heat), agFire(heat * 1.05) * agLuma(a2.rgb) * 1.4, a3.y);
  c *= (0.6 + 0.8 * fract(float(gl_InstanceID) * 0.618)) * (0.75 + 0.25 * sin(agTime.x * 60.0 + float(gl_InstanceID)));
  vC = c * min(1.0, (w0 * w0) / (w * w) * 1.6) * smoothstep(0.25, 1.2, dist) * agFog(p).a; vQ = position.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}
`,od=`
#include <ag_common>
varying vec2 vQ; varying vec3 vC;
void main() {
  float x = exp(-vQ.x * vQ.x * 3.5) - 0.03, y = smoothstep(1.0, 0.0, vQ.y) * smoothstep(-0.02, 0.05, vQ.y); vec3 c = vC * max(x, 0.0) * y;
  gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)) * agMisc.w, 0.0, 1.0) * 0.55);
}
`,sd=id+`
#include <ag_shadow>
uniform highp sampler2DShadow agShadow1;
varying vec4 vQ; varying vec4 vC; varying vec3 vLit; varying vec3 vSun; varying float vHot; varying vec4 vFog; varying vec3 vR; varying vec3 vU; varying float vNear;
void main() {
  float t = agTime.x - a0.w, a = t / a1.w; if (a < 0.0 || a >= 1.0) AG_DEAD
  vec3 v, p = agPath(t, -1.0, 0.0, v);
  float size = a2.w + a3.x * (1.0 - exp(-3.2 * a)), seed = fract(float(gl_InstanceID) * 0.6180339), rot = seed * 6.28 + (seed - 0.5) * 1.6 * a;
  vec3 V = cameraPosition - p; float dist = length(V); V /= dist; size = min(size, 0.35 + 0.22 * dist); // one puff never takes more than a third of the picture
  float near = smoothstep(0.6, 1.2 + size * 1.3, dist); if (near <= 0.001) AG_DEAD
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float cs = cos(rot), sn = sin(rot); vR = R; vU = U; vec2 q = position.xy; vec2 o = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);
  // stretch along the relative motion so fast spray does not look like beads
  vec3 rel = v - uCamVel * 0.8; float rl = length(rel); vec2 sd = vec2(dot(rel, R), dot(rel, U)) / max(rl, 1.0); float st = min(rl * 0.012 / max(size, 0.2), 1.2) * length(sd); if (st > 0.01) { sd = normalize(sd); o += sd * dot(o, sd) * st; }
  vec3 P = p + (R * o.x + U * o.y) * size; float lift = dot(P - p, a4.xyz); P += a4.xyz * max(0.0, -lift - size * 0.35) * 0.6; // do not dive into the road
  vQ = vec4(q, seed, a);
  // puffs between the camera and the car it follows turn thin, whoever left them
  vec3 hv = agRigHero.xyz - cameraPosition, pv = p - cameraPosition; float along = dot(pv, hv) / max(dot(hv, hv), 1e-3), off = length(pv - hv * along);
  near *= 1.0 - 0.75 * exp(-agSq(off / (0.9 + 1.4 * along + 0.5 * size))) * smoothstep(0.0, 0.2, along) * smoothstep(1.05, 0.7, along);
  float op = a4.w * near * smoothstep(0.0, 0.06, a) * pow(1.0 - a, 1.4); vC = vec4(a2.rgb, op); vHot = a3.y * (1.0 - a * 1.25);
  vec3 h = (agShadowMat[1] * vec4(p, 1.0)).xyz; float sh = agMisc.z > 1.5 && agInside(h) > 0.5 ? texture(agShadow1, h) : 1.0; vSun = agSunColor.rgb * sh;
  vec3 L = agFxDiffuse(p, normalize(V + a4.xyz), 0.8) * 1.2;
  for (int i = 0; i < AG_CARS; i++) { if (agCarPos[i].w > 40.0) continue; vec3 d = p - agCarPos[i].xyz + agCarFwd[i].xyz * agCarFwd[i].w - agCarUp[i].xyz * 0.6; L += agCarGlow[i].rgb * 1.6 * exp(-dot(d, d) * 0.22);
    float z = dot(p - agCarPos[i].xyz, agCarFwd[i].xyz) - agCarFwd[i].w; if (z > 0.0) { float lat = length(p - agCarPos[i].xyz - agCarFwd[i].xyz * (z + agCarFwd[i].w)) / (0.8 + z * 0.22); L += vec3(0.9, 0.95, 1.0) * agCarGlow[i].w * exp(-lat * lat - z * 0.06) * 0.6; } }
  vLit = L; vFog = agFog(p); vNear = distance(cameraPosition, P);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}
`,cd=`
#include <ag_common>
#include <ag_soft>
uniform sampler2D agNoiseTex;
varying vec4 vQ; varying vec4 vC; varying vec3 vLit; varying vec3 vSun; varying float vHot; varying vec4 vFog; varying vec3 vR; varying vec3 vU; varying float vNear;
vec3 fire(float t) { t = max(t, 0.0); return vec3(t * 3.2, t * t * 2.3, t * t * t * t * 2.2) * (0.6 + 2.4 * t); }
void main() {
  float r2 = dot(vQ.xy, vQ.xy); if (r2 > 1.0) discard;
  float a = vQ.w; vec2 s = vec2(vQ.z * 7.3, vQ.z * 3.1); vec4 n = texture(agNoiseTex, vQ.xy * 0.19 + s + a * 0.05), m = texture(agNoiseTex, vQ.xy * 0.47 - s - a * 0.08);
  float nz = n.r * 0.62 + m.g * 0.38, d = 1.0 - r2 - (0.30 + 0.95 * a) * (1.0 - nz), al = smoothstep(0.0, 0.55, d) * vC.a;
  al *= agSoft(0.5) * (vHot > 0.0 ? smoothstep(3.0, 11.0, vNear) : smoothstep(1.4, 6.5, vNear)); if (al < 0.003) discard; // never let a puff wash over the lens
  float z = sqrt(1.0 - r2); vec3 V = normalize(cross(vR, vU)), N = normalize(vR * (vQ.x + (n.g - 0.5) * 0.9) + vU * (vQ.y + (m.r - 0.5) * 0.9) + V * z);
  float mu = 0.5 + 0.5 * dot(N, agSunDir.xyz), back = pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0) * (1.0 - al) * 0.8;
  vec3 light = agAmbient(N) * 1.25 + vSun * (mu * mu * 0.42 + back) / 1.6 + vLit; vec3 c = vC.rgb * light * 0.62 * (0.72 + 0.5 * nz);
  c = c * vFog.a + vFog.rgb; vec3 e = vec3(0.0);
  if (vHot > 0.0) { float T = vHot * (0.25 + 1.15 * smoothstep(0.0, 0.9, d)) * (0.55 + 0.9 * nz); e = fire(T) * vFog.a * smoothstep(0.02, 0.35, T); }
  gl_FragColor = vec4((c + e * 2.2) * al, al);
}
`,ld=id+`
varying vec2 vQ; varying vec4 vC; varying float vK; varying float vA;
void main() {
  float t = agTime.x - a0.w, a = t / a1.w; if (a < 0.0 || a >= 1.0) AG_DEAD
  int k = int(a4.w + 0.5); vec3 v, p = agPath(t, -1.0, 0.0, v), V = cameraPosition - p; float dist = length(V); V /= dist;
  float s = a2.w + a3.x * (1.0 - (1.0 - a) * (1.0 - a)); vec3 X, Y, up = a4.xyz;
  if (k == 2 || k == 3) { X = normalize(cross(up, vec3(0.31, 0.17, 0.93))); Y = cross(X, up); p += up * 0.03 + V * 0.02 * dist * 0.05; }
  else if (k == 5) { X = normalize(cross(up, V)); Y = up; }
  else { X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); p += V * min(0.4, s * 0.3); }
  vec2 q = position.xy; vec3 P = p + (X * q.x + Y * (k == 5 ? (q.y * 0.5 + 0.5) * 0.7 : q.y)) * s;
  vQ = q; vK = float(k); vA = a; vC = vec4(a2.rgb * pow(1.0 - a, a3.y) * agFog(p).a * (k == 0 || k == 1 || k == 4 ? smoothstep(1.0, 6.0, dist) * min(1.0, agSq(dist / (s * 3.0))) : // a light that would fill the picture gives way to it
     k == 2 ? smoothstep(1.0, 9.0, length(cameraPosition - P)) : 1.0), fract(float(gl_InstanceID) * 0.618));
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}
`,ud=`
#include <ag_common>
#include <ag_soft>
varying vec2 vQ; varying vec4 vC; varying float vK; varying float vA;
void main() {
  int k = int(vK + 0.5); float r = length(vQ), i = 0.0; if (r > 1.0 && k != 5) discard;
  float e = 1.0 - r;
  if (k == 0) i = e * e * (0.35 + 1.2 * exp(-r * r * 14.0)) * agSoft(0.8);
  else if (k == 1 || k == 2) { float w = k == 2 ? mix(0.09, 0.022, vA) : mix(0.16, 0.05, vA), d = r - 0.90; float an = atan(vQ.y, vQ.x); float br = 0.75 + 0.5 * agNoise(vec2(an * 5.0, vC.a * 40.0)); i = (exp(-d * d / (w * w)) + smoothstep(0.35, 0.9, r) * smoothstep(0.98, 0.88, r) * 0.07) * br; }
  else if (k == 3) i = e * e * exp(-r * 2.0);
  else if (k == 4) { vec2 q = abs(vQ); i = (exp(-q.x * 5.0) * exp(-q.y * 60.0) + exp(-q.y * 5.0) * exp(-q.x * 60.0)) * e + exp(-r * r * 30.0); }
  else { float cr = abs(vQ.x) - 0.75 * sqrt(vA), h = vQ.y * 0.5 + 0.5; i = smoothstep(0.16, 0.0, abs(cr)) * step(h, 1.0 - vA * 0.8) * (1.0 - h) + exp(-vQ.x * vQ.x * 60.0) * step(h, sin(vA * 3.14)) * 0.6; }
  vec3 c = vC.rgb * i; gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)) * agMisc.w, 0.0, 1.0) * 0.4);
}
`,dd=id+`
varying vec3 vP; varying vec3 vC; varying vec3 vE; varying float vG;
void main() {
  float t = agTime.x - a0.w, a = t / a1.w; if (a < 0.0 || a >= 1.0) AG_DEAD
  float seed = fract(float(gl_InstanceID) * 0.6180339), shape = a3.x; bool conf = shape > 1.5;
  vec3 v, p = agPath(t, conf ? -1.0 : a4.w, 0.38, v), h = agHash31(float(gl_InstanceID) * 1.7);
  vec3 ax = normalize(h - 0.5 + 1e-3); float an = (conf ? 5.0 : 13.0) * (0.4 + h.x) * t * (conf ? 1.0 : exp(-t * 0.6)) + h.y * 6.28, c = cos(an), s = sin(an);
  if (conf) p += vec3(sin(t * (2.0 + h.x * 2.0) + h.y * 6.28), 0.0, cos(t * (1.6 + h.z * 2.0) + h.x * 6.28)) * 0.35 * min(t, 1.0);
  vec3 q = position * (shape < 0.5 ? vec3(1.0, 0.5 + 0.4 * h.y, 0.7) : conf ? vec3(1.0, 0.03, 0.6) : vec3(1.3, 0.22, 0.6 * (0.7 + h.x))); if (shape > 0.5 && !conf) q.x *= 0.5 + position.z;
  q *= a2.w * smoothstep(1.0, 0.85, a) * (conf ? 1.0 : smoothstep(0.8, 5.0, distance(cameraPosition, p))); q = q * c + cross(ax, q) * s + ax * dot(ax, q) * (1.0 - c);
  vP = p + q; vC = a2.rgb; vG = shape; vE = shape > 0.5 ? a2.rgb * a3.y * (1.0 - a) * (0.6 + 0.8 * h.z) : agFire(a3.y * (1.0 - a * 1.6)) ;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`,ef=`
#include <ag_common>
#include <ag_env>
varying vec3 vP; varying vec3 vC; varying vec3 vE; varying float vG;
void main() {
  vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.0) N = -N;
  float F = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 alb = vG < 0.5 ? vec3(0.03) : vC * 0.55; vec3 c = alb * (agAmbient(N) * 1.2 + agSunColor.rgb * max(dot(N, agSunDir.xyz), 0.0) / AG_PI + agFxDiffuse(vP, N, 0.3)) + agEnvRadiance(reflect(-V, N), 0.25) * F * (vG > 0.5 && vG < 1.5 ? 2.5 : 0.8) + vE;
  if (vG > 1.5) { // foil confetti: lit from both sides, with a sharp glint as it tumbles
    float g = pow(abs(dot(N, normalize(V + agSunDir.xyz))), 40.0);
    c = vC * (agAmbient(N) * 0.9 + agAmbient(-N) * 0.6 + agSunColor.rgb * (0.10 + 0.22 * abs(dot(N, agSunDir.xyz))) + 0.35 / agMisc.w) + (vC * 0.6 + 0.4) * (agSunColor.rgb * 0.5 + agSky.rgb) * g + agEnvRadiance(reflect(-V, N), 0.2) * vC * 0.35;
  }
  gl_FragColor = vec4(min(c, vec3(200.0)), 0.0);
}
`,tf=`
#include <ag_common>
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; // position + birth, surface right * half width + distance, colour + strength
attribute vec4 b0; attribute vec4 b1; attribute vec4 b2;
uniform float uLife;
varying vec4 vQ; varying vec4 vC; varying float vW; varying vec4 vFog;
void main() {
  bool dead = b0.w <= a0.w || agTime.x - b0.w > uLife || a2.w + b2.w <= 0.0; vec4 P0 = position.y < 0.5 ? a0 : b0, P1 = position.y < 0.5 ? a1 : b1, P2 = position.y < 0.5 ? a2 : b2;
  vec3 d = b0.xyz - a0.xyz; if (dead || dot(d, d) > 900.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 V = cameraPosition - P0.xyz; float dist = length(V); V /= max(dist, 1e-3); float hw = length(P1.xyz), age = agTime.x - P0.w;
  float px = dist * 2.0 / (projectionMatrix[1][1] * agRes.y); vec3 side; float w;
  #if FACING
    side = normalize(cross(d, V) + 1e-6); w = max(hw, px * 1.2) * 2.6;
  #else
    side = P1.xyz / max(hw, 1e-4); w = hw * HALO;
  #endif
  vec3 P = P0.xyz + side * position.x * w; P += V * min(0.012 + dist * 0.0016, dist * 0.05);
  vQ = vec4(position.x * w, P1.w, age, P2.w * min(1.0, hw / max(px * 0.5, 1e-4))); vC = vec4(P2.rgb, 0.0); vW = max(hw, px * 0.6); vFog = agFog(P);
  vQ.w *= smoothstep(0.35, 1.6, dist);
  #if FACING
    vQ.w *= smoothstep(1.2, 4.5, dist);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}
`,nf=`
#include <ag_common>
uniform float uLife; uniform float uGain; uniform sampler2D agNoiseTex;
varying vec4 vQ; varying vec4 vC; varying float vW; varying vec4 vFog;
void main() {
  float x = vQ.x / vW, a = vQ.z / uLife, t = vQ.z; if (a > 1.0) discard;
  vec4 n = texture(agNoiseTex, vec2(vQ.x * 1.4, vQ.y * 0.11)); float n2 = texture(agNoiseTex, vec2(vQ.x * 0.9 + 0.4, vQ.y * 0.023)).r;
  float fx = fwidth(x), body = clamp((1.0 - abs(x)) / max(fx, 0.12) + 0.4, 0.0, 1.0), groove = 0.55 + 0.45 * smoothstep(0.35, 0.8, abs(x)) + 0.35 * smoothstep(0.55, 0.0, abs(x));
  float heat = exp(-t * 16.0), warm = exp(-t * 3.0), fade = exp(-t * 0.95) * (1.0 - a), ember = smoothstep(0.25 + 0.6 * a, 0.75 + 0.5 * a, n.b * 0.7 + n2 * 0.55);
  vec3 tint = vC.rgb, hot = mix(tint, vec3(1.0, 0.95, 0.88), 0.62 * heat * smoothstep(0.3, 0.8, vQ.w));
  float lit = smoothstep(0.25, 0.7, vQ.w), core = body * groove * mix(ember, 1.0, warm * lit);
  vec3 c = hot * core * (1.6 * heat + mix(0.45, 1.0, lit) * warm + mix(0.05, 1.35, lit) * fade) + tint * exp(-x * x * 0.15) * (0.30 * warm + 0.20 * fade) * (1.0 - body * 0.6);
  float edge = smoothstep(1.0, 0.6, abs(vQ.x) / (vW * HALO)); c *= vQ.w * edge * (1.0 - a) * uGain;
  // the groove itself is dark: on a bright road the colour stays pure instead of adding up to white
  float scorch = (body * (0.62 + 0.25 * n.r) + 0.10 * exp(-x * x * 0.3)) * (1.0 - a) * mix(0.30 + 0.25 * n2, 1.0, lit) * min(1.0, vQ.w * 2.5);
  gl_FragColor = vec4(c * vFog.a + vFog.rgb * scorch, clamp(max(scorch, agLuma(c) * 0.2), 0.0, 0.85));
}
`,rf=`
#include <ag_common>
uniform float uLife; varying vec4 vQ; varying vec4 vC; varying float vW; varying vec4 vFog;
void main() {
  float x = vQ.x / vW, a = vQ.z / uLife; if (a > 1.0) discard; float k = (1.0 - a); k *= k;
  float core = exp(-x * x * 2.2), halo = exp(-abs(x) * 1.8) * 0.14; vec3 c = (mix(vC.rgb, vec3(1.0), 0.12 * core * k) * core + vC.rgb * halo) * k * vQ.w * vFog.a * smoothstep(2.6, 1.6, abs(x));
  gl_FragColor = vec4(c, clamp(agLuma(c) * agMisc.w, 0.0, 1.0) * 0.45);
}
`,af=`
#include <ag_common>
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; varying float vX; varying vec3 vC;
void main() {
  float y = position.y, T = floor(agTime.x * 25.0) + a1.w * 13.0; vec3 d = a1.xyz - a0.xyz; float L = length(d); if (a2.w <= 0.0 || L < 1e-3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 V = normalize(cameraPosition - a0.xyz), s1 = normalize(cross(d, V) + 1e-6), s2 = cross(d / L, s1); float env = sin(y * AG_PI), f = y * 7.0 + T * 3.7;
  float n1 = agNoise(vec2(f, T)) - 0.5 + 0.5 * (agNoise(vec2(f * 2.7, T + 5.0)) - 0.5), n2 = agNoise(vec2(f + 31.0, T)) - 0.5;
  vec3 p = mix(a0.xyz, a1.xyz, y) + (s1 * n1 + s2 * n2) * env * L * 0.55; float px = length(cameraPosition - p) * 2.0 / (projectionMatrix[1][1] * agRes.y), w = max(a0.w, px * 1.1) * 4.0;
  vX = position.x; vC = a2.rgb * a2.w * (0.45 + 0.55 * agHash11(T)) * min(1.0, a0.w / (px * 1.1) + 0.3) * (0.35 + 0.65 * env) * agFog(p).a;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + s1 * position.x * w, 1.0);
}
`,of=`
#include <ag_common>
varying float vX; varying vec3 vC;
void main() { float x = abs(vX) * 4.0; vec3 c = mix(vC, vec3(agLuma(vC) * 1.6), 0.55 * exp(-x * x * 3.0)) * (exp(-x * x * 2.4) + 0.10 * exp(-x * 1.1)) * smoothstep(1.0, 0.7, abs(vX)); gl_FragColor = vec4(c, clamp(agLuma(c), 0.0, 1.0) * 0.4); }
`,sf=`
#include <ag_common>
attribute vec3 aBary; attribute vec3 aIds;
attribute vec4 iP; attribute vec4 iF; attribute vec4 iU; attribute vec4 iC; attribute vec4 iK; attribute vec4 iH; // position+kind, forward+half length, up+half height, colour+half width, appear/age/seed/burst, hit direction + age
varying vec3 vB; varying vec3 vI; varying vec3 vN; varying vec3 vW; varying vec4 vC; varying vec4 vK; varying vec3 vL; varying float vHit; varying float vKind;
void main() {
  if (iK.x <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 R = cross(iF.xyz, iU.xyz), l = position, ext = vec3(iC.w, iU.w, iF.w); vL = l; float kind = iP.w;
  if (kind > 0.5) { float tail = smoothstep(-0.2, 1.0, l.z); float n = agNoise(vec3(l.xy * 2.2, l.z * 1.6 - agTime.x * 7.0)); l *= 1.0 + (0.10 + 0.35 * tail) * n; l.z *= 1.0 + 0.9 * tail; }
  else { float g = 1.0 - (1.0 - iK.w) * (1.0 - iK.w); l *= 1.0 + g * (0.9 + 0.9 * aIds.x); l.y += g * 0.5; } // breaking: outwards at once, slowing down
  vN = normalize(R * l.x / ext.x + iU.xyz * l.y / ext.y - iF.xyz * l.z / ext.z);
  vec3 p = iP.xyz + R * l.x * ext.x + iU.xyz * l.y * ext.y - iF.xyz * l.z * ext.z;
  vHit = iH.w < 1.0 ? acos(clamp(dot(normalize(position), normalize(iH.xyz + 1e-4)), -1.0, 1.0)) : 9.0;
  vB = aBary; vI = aIds; vW = p; vC = vec4(iC.rgb, agFog(p).a); vK = vec4(iK.xyz, iH.w); vKind = kind + iK.w * 0.4;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`,cf=`
#include <ag_common>
#include <ag_env>
#include <ag_soft>
varying vec3 vB; varying vec3 vI; varying vec3 vN; varying vec3 vW; varying vec4 vC; varying vec4 vK; varying vec3 vL; varying float vHit; varying float vKind;
void main() {
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); float nv = abs(dot(N, V)), fr = pow(1.0 - nv, 3.0), dist = length(cameraPosition - vW), near = smoothstep(0.3, 1.2, dist);
  if (vKind >= 1.0) {
    near = smoothstep(4.0, 8.5, dist); // the tail reaches back to the camera: it must not lie over the road ahead
    float n = agFbm(vec3(vL.xy * 3.0, vL.z * 2.0 - agTime.x * 9.0)), tail = smoothstep(-0.7, 1.0, vL.z), d = smoothstep(0.25 + 0.45 * tail, 0.85, n + (1.0 - nv) * 0.35 - tail * 0.1);
    float T = d * (1.0 - 0.45 * tail) * vK.x, nose = pow(max(-vL.z, 0.0), 3.0) * fr; vec3 c = (vec3(T * 3.4, T * T * 1.7, T * T * T * T * 1.2) * (0.35 + 1.1 * T) * (0.12 + 0.75 * fr) + vec3(1.0, 0.50, 0.20) * nose * 3.0) * vK.x * vC.a * near;
    gl_FragColor = vec4(c, clamp(agLuma(c) * 0.3, 0.0, 0.6)); return;
  }
  float burst = vKind * 2.5; vec3 b = vB; float hi = max(b.x, max(b.y, b.z)), lo = min(b.x, min(b.y, b.z)), mid = 1.0 - hi - lo, e = hi - mid, id = b.x == hi ? vI.x : b.y == hi ? vI.y : vI.z;
  float fw = max(fwidth(b.x), max(fwidth(b.y), fwidth(b.z))) + 1e-4, line = clamp((0.045 - e) / fw + 0.5, 0.0, 1.0) * min(1.0, 0.09 / fw), inner = smoothstep(0.30, 0.0, e);
  float grow = smoothstep(0.0, 0.25, vK.x * 1.6 - (vL.z * 0.5 + 0.5) - id * 0.2 + 0.05), scan = exp(-agSq((vK.x * 1.6 - (vL.z * 0.5 + 0.5)) * 6.0)) * step(vK.x, 0.98);
  float tw = 0.5 + 0.5 * sin(agTime.x * (1.0 + id * 3.0) + id * 50.0), rip = 0.0;
  if (vK.w < 1.0) { float r = vK.w * 4.2; rip = exp(-agSq((vHit - r) * 2.6)) * (1.0 - vK.w) * 5.0 + exp(-vHit * 2.5) * exp(-vK.w * 5.0) * 9.0; }
  float cell = 0.03 + 0.10 * tw * step(0.72, id) + rip * (0.25 + 0.5 * id); vec3 col = vC.rgb;
  float i = fr * 0.95 + line * (0.12 + 0.85 * fr + rip * 1.2) + inner * 0.05 * fr + cell * 0.55 + scan * (0.6 + 2.0 * line);
  i *= grow * near; if (burst > 0.0) { // shards shrink to their middles; what lies between the lens and the car is almost clear
    float cut = 0.04 + burst * 0.62, sh = clamp((e - cut) / fw + 0.5, 0.0, 1.0), rimS = sh * exp(-max(e - cut, 0.0) * 16.0);
    i = (rimS * 0.95 + sh * 0.07) * step(burst, id * 0.5 + 0.5) * (1.0 - burst) * (1.0 - burst) * mix(1.0, 0.14, smoothstep(0.35, 0.8, nv)) * near;
  }
  vec3 refl = agEnvRadiance(reflect(-V, N), 0.1) * (0.04 + 0.5 * fr) * grow * near * (1.0 - burst); vec3 c = (mix(col, vec3(1.0), clamp(rip * 0.25 + scan * 0.4, 0.0, 0.7)) * i * 1.7 * agSoft(0.15) + refl) * vC.a;
  gl_FragColor = vec4(c, clamp(0.02 + fr * 0.25 + rip * 0.05, 0.0, 0.5) * grow * near * (1.0 - burst));
}
`,lf=`
#include <ag_common>
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; // base + r0, axis * length + r1, colour + softness
varying vec2 vQ; varying vec3 vC; varying float vS; varying vec3 vW;
void main() {
  if (a2.r + a2.g + a2.b <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float y = position.y; vec3 p = a0.xyz + a1.xyz * y, V = normalize(cameraPosition - p), ax = normalize(a1.xyz), side = normalize(cross(ax, V) + 1e-6); float r = mix(a0.w, a1.w, y);
  p += side * position.x * r; vQ = vec2(position.x, y); vC = a2.rgb * agFog(p).a * (1.0 - pow(abs(dot(ax, V)), 6.0) * 0.8); vS = a2.w; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`,uf=`
#include <ag_common>
#include <ag_soft>
varying vec2 vQ; varying vec3 vC; varying float vS; varying vec3 vW;
void main() {
  float x = vQ.x, y = vQ.y, n = agNoise(vW * 0.55 + vec3(agTime.x * 0.4, -agTime.x * 0.7, 0.0)); float prof = exp(-x * x * 3.6) * (1.0 - x * x) + 0.8 * exp(-x * x * 40.0) * (1.0 - y);
  float i = prof * (vS < 0.5 ? 0.35 + 0.65 * y : pow(1.0 - y, 1.3 * vS)) * smoothstep(1.0, 0.94, y) * smoothstep(0.0, 0.015, y) * (0.65 + 0.6 * n) * agSoft(1.0) * smoothstep(0.4, 3.0, length(cameraPosition - vW)); vec3 c = vC * i; gl_FragColor = vec4(c, clamp(agLuma(c), 0.0, 1.0) * 0.25);
}
`,df=`
#include <ag_common>
attribute vec4 aUv; varying vec4 vQ; varying vec3 vW; void main() { vQ = aUv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`,ep=`
#include <ag_common>
varying vec4 vQ; varying vec3 vW;
float bolt(vec2 p, float t, float s) { float n = agNoise(vec2(p.y * 3.0 + s * 9.0, t)) + 0.5 * agNoise(vec2(p.y * 8.0, t + s * 5.0)) - 0.75; return 0.05 / (abs(p.x + n * 0.9) + 0.02); }
void main() {
  if (vQ.w <= 0.0) discard; float x = vQ.x, h = vQ.y, t = floor(agTime.x * 24.0); vec3 blue = vec3(0.22, 0.50, 1.0);
  float cx = x / 2.6, id = floor(cx), f = fract(cx) - 0.5; float b = bolt(vec2(f * 2.6, h * 2.2), t * 1.31 + id * 7.0, agHash11(id + 3.0)) * step(0.25, agHash21(vec2(id, t))) * smoothstep(0.5, 0.3, abs(f));
  float n = agFbm(vec2(x * 0.9 + agTime.x * 2.0, h * 1.6 - agTime.x * 5.0)), veil = smoothstep(0.35 + 0.5 * h, 1.0, n + 0.25) * (1.0 - h), foot = exp(-h * 14.0);
  vec3 c = blue * (veil * 1.4 + foot * 2.6) + mix(blue, vec3(1.0), 0.6) * b * (1.0 - h) * 1.8; c *= vQ.w * smoothstep(0.0, 1.2, vQ.z) * agFog(vW).a * smoothstep(1.0, 7.0, length(cameraPosition - vW));
  gl_FragColor = vec4(c, clamp(agLuma(c), 0.0, 1.0) * 0.35);
}
`,tp=`
#include <ag_common>
attribute vec4 aR; uniform vec3 uCamVel; uniform vec3 uVel; uniform vec3 uOff; uniform vec4 uW; uniform vec3 uFwd; // kind, box, amount, exposure time
uniform samplerCube agEnv; uniform float agEnvLod;
varying vec2 vQ; varying vec4 vC; varying float vK;
void main() {
  int k = int(uW.x + 0.5); if (aR.w > uW.z && k != 4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float far = fract(aR.w * 97.0), box = uW.y * mix(0.35, 1.0, far); vec3 cam = cameraPosition + uFwd * box * 0.22;
  vec3 sway = k == 1 || k == 3 ? vec3(sin(agTime.x * (0.7 + aR.x) + aR.y * 40.0), sin(agTime.x * 0.9 + aR.z * 30.0) * 0.4, cos(agTime.x * (0.6 + aR.z) + aR.x * 40.0)) * 0.5 : vec3(0.0);
  vec3 p = cam + (fract((aR.xyz * box + uOff * (0.8 + 0.4 * aR.y) + sway - cam) / box) - 0.5) * box; vec3 V = cameraPosition - p; float dist = length(V); V /= max(dist, 1e-3);
  vec3 rel = uVel * (0.8 + 0.4 * aR.y) - uCamVel, D = rel * uW.w; float dl = length(D), px = dist * 2.0 / (projectionMatrix[1][1] * agRes.y), w0, a; vec3 c;
  float edge = smoothstep(0.5, 0.36, max(abs(p.x - cam.x), max(abs(p.y - cam.y), abs(p.z - cam.z))) / box) * smoothstep(0.35, 1.5, dist);
  vec3 bg = textureLod(agEnv, -V, 2.0).rgb * agFogC.w, amb = agSky.rgb * 0.6 + agSunColor.rgb * 0.06 + agFxDiffuse(p, V, 0.8) * 0.5;
  if (k == 0) { w0 = 0.0035 + 0.0045 * far; c = bg * 1.1 + amb * 0.9 + vec3(0.02); a = 0.34; float m = 2.4; if (dl > m) { D *= m / dl; a *= sqrt(m / dl); dl = m; } }
  else if (k == 1) { w0 = 0.018 + 0.026 * aR.y; c = amb * 2.2 + bg * 0.4 + vec3(0.03); a = 1.0; D *= 0.45; }
  else if (k == 2) { w0 = 0.012 + 0.024 * aR.y; c = amb * 1.3 + agSunColor.rgb * 0.5 * pow(max(dot(-V, agSunDir.xyz), 0.0), 4.0) + bg * 0.2; a = 0.55; D *= 0.6; }
  else if (k == 3) { w0 = 0.006 + 0.012 * aR.y; c = vec3(4.5, 1.3, 0.22) * (0.4 + 0.9 * fract(aR.x * 7.0 + agTime.x * 0.7)); a = 1.0; }
  else { float rad = length(cross(p - cameraPosition, uFwd)); w0 = 0.006 + 0.010 * aR.y; c = amb * 0.8 + bg * 0.5 + vec3(0.02); a = uW.z * smoothstep(2.0, 5.0, rad) * step(aR.w, uW.z * 0.8 + 0.2) * 0.11; float m = 3.4; if (dl > m) { D *= m / dl; dl = m; } }
  dl = length(D); float w = max(w0, px * 0.75); a *= edge * (k == 1 || k == 3 ? min(1.0, w0 * w0 / (w * w) * 2.0) : min(1.0, w0 / w)); if (a < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (k == 1 || k == 2 || k == 3) a *= mix(1.0, 0.35, clamp(dl / (w * 30.0), 0.0, 1.0));
  vec3 dir = dl > 1e-4 ? D / dl : vec3(0.0, 1.0, 0.0), side = normalize(cross(dir, V) + 1e-6);
  vec3 P = p + side * position.x * w * 1.6 - dir * ((position.y - 0.5) * (dl + w * 2.0)); vQ = position.xy; vK = k == 0 || k == 4 ? 0.0 : clamp(1.0 - dl / (w * 6.0), 0.0, 1.0); vC = vec4(c, a);
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
}
`,np=`
varying vec2 vQ; varying vec4 vC; varying float vK;
void main() {
  float y = abs(vQ.y * 2.0 - 1.0), line = (1.0 - vQ.x * vQ.x) * (1.0 - y * y * y), dotm = smoothstep(1.0, 0.2, length(vec2(vQ.x, vQ.y * 2.0 - 1.0))), a = mix(line, dotm, vK) * vC.a;
  gl_FragColor = vec4(vC.rgb * a, a * 0.5);
}
`,rp=`
#include <ag_common>
uniform mat4 uM; uniform vec4 uS; varying vec3 vQ; varying vec3 vW; varying vec3 vN;
void main() { float y = position.y, an = position.x * 6.2831853, r = mix(1.25, 2.1, y) + 0.12 * sin(an * 3.0 + y * 5.0 - agTime.x * 6.0); vec3 l = vec3(cos(an) * r * 1.15, sin(an) * r * 0.75 + 0.75, -y * uS.y + 1.0); vec4 w = uM * vec4(l, 1.0); vQ = vec3(position.x, y, uS.x); vW = w.xyz; vN = normalize(mat3(uM) * vec3(cos(an), sin(an), 0.0)); gl_Position = projectionMatrix * viewMatrix * w; }
`,ip=`
#include <ag_common>
#include <ag_soft>
varying vec3 vQ; varying vec3 vW; varying vec3 vN; uniform vec4 uS;
void main() {
  float a = 0.0; for (int i = 0; i < 2; i++) { float n = i == 0 ? 26.0 : 41.0, c = vQ.x * n, id = floor(c), f = fract(c) - 0.5, h = agHash11(id + float(i) * 57.0), p = fract(vQ.y * 0.8 + agTime.x * (2.2 + h) + h * 7.0); a += exp(-f * f * 60.0) * smoothstep(0.0, 0.5, p) * smoothstep(1.0, 0.9, p) * step(0.45, h); }
  a *= smoothstep(0.0, 0.15, vQ.y) * smoothstep(1.0, 0.6, vQ.y) * vQ.z * (0.35 + 0.65 * (1.0 - abs(dot(vN, normalize(cameraPosition - vW))))) * agSoft(0.4) * smoothstep(0.6, 2.5, length(cameraPosition - vW));
  vec3 c = (agSky.rgb * 0.5 + agAmbient(vec3(0, 1, 0)) * 0.4 + vec3(0.25, 0.32, 0.36)) * a * 0.55 / max(agMisc.w, 0.2); gl_FragColor = vec4(c, clamp(a * 0.25, 0.0, 0.5));
}
`,ap=`
attribute vec4 aCol; attribute vec3 iTint; varying vec3 vN; varying vec3 vW; varying vec4 vC; varying vec3 vT;
void main() { vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vC = aCol; vT = iTint; gl_Position = projectionMatrix * viewMatrix * w; }
`,op=`
#include <ag_common>
#include <ag_env>
varying vec3 vN; varying vec3 vW; varying vec4 vC; varying vec3 vT;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), H = normalize(V + agSunDir.xyz); float F = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0), NL = max(dot(N, agSunDir.xyz), 0.0);
  vec3 c = vC.rgb * (agAmbient(N) + agEnvIrradiance(N) * AG_PI + agSunColor.rgb * NL + agFxDiffuse(vW, N, 0.2)) / AG_PI + agEnvRadiance(reflect(-V, N), 0.18) * mix(F, 0.45, 0.35) + agSunColor.rgb * pow(max(dot(N, H), 0.0), 120.0) * NL * 0.9;
  gl_FragColor = vec4(mix(c, vT, vC.a), 0.0);
}
`,sp=id+`
varying vec2 vQ; varying vec4 vC; varying float vZ;
void main() {
  float t = agTime.x - a0.w, a = t / a1.w; if (a < 0.0 || a >= 1.0) AG_DEAD
  vec3 v, p = agPath(t, -1.0, 0.0, v); float s = a2.w + a3.x * (1.0 - (1.0 - a) * (1.0 - a));
  vec4 q = viewMatrix * vec4(p, 1.0); vZ = -q.z; q.xy += position.xy * s; vQ = position.xy; vC = vec4(a2.r * (1.0 - a), a4.w, a, fract(float(gl_InstanceID) * 0.618) * 10.0); gl_Position = projectionMatrix * q;
}
`,cp=`
#include <ag_common>
#include <ag_soft>
varying vec2 vQ; varying vec4 vC; varying float vZ;
void main() {
  float r = length(vQ); if (r > 1.0) discard; float z = agSceneZAt(gl_FragCoord.xy * agRes.zw * 4.0), vis = smoothstep(vZ - 1.0, vZ + 0.2, z); vec2 o;
  if (vC.y < 0.5) { float w = 0.24, d = (r - 0.70) / w; o = vQ / max(r, 1e-3) * d * exp(-d * d * 1.5) * 0.020 * smoothstep(1.0, 0.85, r) * smoothstep(1.5, 5.0, vZ); }
  else { vec2 n = vec2(agNoise(vec2(vQ.x * 4.0 + vC.w, vQ.y * 4.0 - agTime.x * 9.0)), agNoise(vec2(vQ.x * 4.0 + 20.0 + vC.w, vQ.y * 4.0 - agTime.x * 11.0))) - 0.5; o = n * (1.0 - r) * (1.0 - r) * 0.012; }
  gl_FragColor = vec4(o * vC.x * vis / max(1.0, vZ * 0.06), 0.0, 1.0);
}
`,lp=`
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vW; varying float vY;
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0); vN = normalize(mat3(modelMatrix) * objectNormal); vY = transformed.y;
  #ifdef OUTLINE
    w.xyz += vN * max(0.012, 0.0021 * length(cameraPosition - w.xyz)); // about two pixels at any distance
    w.xyz += normalize(w.xyz - cameraPosition) * 0.5; // further back at the same place on the screen: lines round the car, few inside it
  #endif
  vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}
`,up=`
#include <ag_common>
uniform vec3 uColor; uniform float uAmount; varying vec3 vN; varying vec3 vW; varying float vY;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float d = length(cameraPosition - vW), k = uAmount * smoothstep(1.5, 6.0, d), lum = 1.0 / max(agMisc.w, 0.05), flick = 0.93 + 0.07 * sin(agTime.x * 47.0) * sin(agTime.x * 31.0);
  #ifdef OUTLINE
    vec3 c = mix(uColor, vec3(1.0), 0.35) * 1.4 * flick; float a = 1.0;
  #else
    float fr = pow(1.0 - abs(dot(N, V)), 2.2), scan = mix(1.0, 0.65 + 0.35 * sin(vY * 95.0 - agTime.x * 9.0), smoothstep(40.0, 5.0, d)), roll = pow(fract(vY * 0.5 - agTime.x * 0.6), 12.0);
    float a = mix(0.55, 0.9, clamp(fr * 1.5, 0.0, 1.0));
    vec3 c = (vec3(0.010, 0.045, 0.110) * a + uColor * uColor * (0.07 * (0.5 + 0.5 * N.y) + fr * 0.75 + roll * 0.2) * scan) * flick;
  #endif
  gl_FragColor = vec4(agApplyFogAdd(c * lum, vW) * k, a * k);
}
`;function dp(e){let t=new c(1,e).attributes.position,n=t.count,r=new Float32Array(n*3),i=new Float32Array(n*3),a=e=>{let n=Math.sin(Math.round(t.getX(e)*500)*12.9898+Math.round(t.getY(e)*500)*78.233+Math.round(t.getZ(e)*500)*37.719)*43758.5453;return n-Math.floor(n)};for(let e=0;e<n;e+=3){let t=a(e),n=a(e+1),o=a(e+2);for(let a=0;a<3;a++)r[(e+a)*3+a]=1,i.set([t,n,o],(e+a)*3)}let o=new et;return o.setAttribute(`position`,t),o.setAttribute(`aBary`,new E(r,3)),o.setAttribute(`aIds`,new E(i,3)),o}var V=(e,t,n,r=0,i=0,a=0,o=1,s=1,c=1)=>new l().compose(new O(e,t,n),new de().setFromEuler(new p(r,i,a)),new O(o,s,c));function em(){let e=e=>new s(e.map(([e,n])=>new t(e,n)),18).rotateX(-Math.PI/2),n=new tn().add(e([[0,.8],[.035,.74],[.085,.55],[.115,.3],[.12,.1]]),null,`#e9ebee`).add(e([[.12,.1],[.105,.07],[.105,0],[.12,-.03]]),null,`#ff3020`,1).add(e([[.12,-.03],[.12,-.45],[.09,-.62],[.07,-.62]]),null,`#17191d`).add(new S(.07,14),V(0,0,.62),`#ffffff`,1);for(let e=0;e<4;e++){let t=Math.PI/4+e*Math.PI/2;n.add(new ne(.018,.24,.26),new l().makeRotationZ(t).multiply(V(0,.2,.44,.35)),`#2a2d33`).add(new ne(.02,.012,.24),new l().makeRotationZ(t).multiply(V(0,.325,.485,.35)),`#ff3020`,1)}return n.build()}function tm(){let e=new tn().add(new w(.44,.62,.13,28),V(0,.065,0),`#191b20`).add(new st(.47,.022,8,36),V(0,.135,0,Math.PI/2),`#ffffff`,1).add(new w(.2,.27,.1,20),V(0,.17,0),`#30343b`).add(new ae(.115,18,12),V(0,.27,0),`#ffffff`,1);for(let t=0;t<3;t++){let n=t*Math.PI*2/3;e.add(new ne(.06,.4,.045),new l().makeRotationY(n).multiply(V(.4,.27,0,0,0,-.32)),`#8b9099`).add(new ae(.038,10,8),new l().makeRotationY(n).multiply(V(.465,.48,0)),`#ffffff`,1)}return e.build()}function nm(){let e=new tn().add(new st(.92,.07,10,44),V(0,0,0,Math.PI/2,0,0,1,1,1.5),`#e6e4de`).add(new st(.8,.022,8,44),V(0,-.06,0,Math.PI/2),`#ffffff`,1).add(new ae(.3,22,14),V(0,.02,0,0,0,0,1,.55,1),`#22252b`).add(new w(.17,.21,.05,20),V(0,-.16,0),`#ffffff`,1);for(let t=0;t<3;t++)e.add(new ne(.66,.045,.12),new l().makeRotationY(t*Math.PI*2/3).multiply(V(.58,0,0)),`#3a3e46`);return e.build()}function rm(e){let t=[],n=[];for(let r=0;r<=e;r++)if(t.push(-1,r/e,0,1,r/e,0),r<e){let e=r*2;n.push(e,e+1,e+2,e+2,e+1,e+3)}let r=new et;return r.setAttribute(`position`,new se(t,3)),r.setIndex(n),r}function im(e,t){let n=[],r=[];for(let i=0;i<=t;i++)for(let a=0;a<=e;a++)if(n.push(a/e,i/t,0),a<e&&i<t){let t=i*(e+1)+a;r.push(t,t+1,t+e+1,t+e+1,t+1,t+e+2)}let i=new et;return i.setAttribute(`position`,new se(n,3)),i.setIndex(r),i}var am=[[.9,.34,.1],[.55,.8,1],[1,.44,.05],[1,.045,.3]],H=[1,.42,.1],U=[.28,.55,1],om=[1,.52,.1],sm=[1,.36,.06],cm=[1,.2,.06],lm=[1,.1,.05],um=Math.PI*2,W=e=>e<0?0:e>1?1:e,G=Math.random,K=()=>Math.random()*2-1,dm=class{fwd=new O;up=new O;right=new O;road=new O;nrm=new O;glow=new k(1,1,1);base=new k(1,1,1);glowId=``;dist=0;high=0;near=0;trail=0;smoke=0;spark=0;spray=0;fire=0;haze=0;shield=0;shieldOn=!1;hitAge=9;hitDir=new O(0,0,-1);burst=0;comet=0;beam=0;scrape=0;scrapeK=0;wall=0;tierFlash=0;boostFlash=0;boostCol=[1,1,1];wasRespawn=0},eh=class{engine;group=new f;race=null;cars=[];off=[];fx=[];L=0;sparks;smoke;glow;debris;distort;trails;tails;arcs;shells;beams;missiles;mines;drones;emp;slip;slipK=0;weather;wind;uCamVel={value:new O};camPrev=new O(1e9,0,0);camFwd=new O(0,0,-1);flashes=Array.from({length:24},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,r:0,g:0,b:0,k:0,rad:1,t:1,life:0}));flashI=0;cand={n:0,d:new Float32Array(432),used:new Uint8Array(48)};t=0;dt=0;frame=null;lampStage=0;lampT=0;party=0;partyAcc=0;splashAcc=0;mats=[];started=!1;missileOn=new Uint8Array(32);missileAcc=new Float32Array(32);constructor(e){this.engine=e;let t=e.shared,r=e.quality,i=r===`low`?.35:r===`medium`?.65:1,a=(e,t,n={},r={})=>{let i=new D({...nn,vertexShader:e,fragmentShader:t,uniforms:n,...r});return this.mats.push(i),i},o={agSceneDepth:t.agSceneDepth,agProjZ:t.agProjZ},s={agEnv:t.agEnv,agEnvLod:t.agEnvLod},c={uCamVel:this.uCamVel},u=on(0),f=on(-1);this.sparks=new an(Math.round(3600*i),u,a(ad,od,c),40,`fx-sparks`),this.smoke=new an(Math.round(720*i),f,a(sd,cd,{...c,...o,agNoiseTex:t.agNoiseTex,agShadow1:t.agShadow1}),30,`fx-smoke`),this.glow=new an(420,f,a(ld,ud,{...c,...o}),36,`fx-glow`),this.debris=new an(Math.round(640*i),new ne(1,1,1),a(dd,ef,{...c,...s},{transparent:!1,blending:0,depthWrite:!0}),0,`fx-debris`),this.distort=new an(48,f,a(sp,cp,{...c,...o},{blending:5,blendDst:201,depthTest:!1}),0,`fx-distort`),this.trails=new rn(24,r===`low`?120:250,r===`low`?1.8:3.8,a(tf,nf,{uLife:{value:1},uGain:{value:1},agNoiseTex:t.agNoiseTex},{defines:{FACING:0,HALO:`7.0`}}),12,`fx-trails`),this.tails=new rn(28,30,.34,a(tf,rf,{uLife:{value:1}},{defines:{FACING:1,HALO:`1.0`}}),34,`fx-tails`),this.arcs=new sn(96,[`a0`,`a1`,`a2`],rm(14),a(af,of),38,`fx-arcs`),this.shells=new sn(16,[`iP`,`iF`,`iU`,`iC`,`iK`,`iH`],dp(r===`low`?4:6),a(sf,cf,{...o,...s}),44,`fx-shells`),this.beams=new sn(40,[`a0`,`a1`,`a2`],rm(8),a(lf,uf,o),32,`fx-beams`);let p=()=>a(ap,op,s,{transparent:!1,blending:0,depthWrite:!0,side:0});this.missiles=new en(12,em(),p(),`fx-missiles`),this.mines=new en(16,tm(),p(),`fx-mines`),this.drones=new en(8,nm(),p(),`fx-drones`);for(let e of[this.missiles,this.mines,this.drones])e.mesh.castShadow=!0;let m=new Float32Array(984),g=new Float32Array(1312),v=[];for(let e=0;e<4;e++)for(let t=0;t<40;t++){let n=(e*41+t)*2;v.push(n,n+2,n+1,n+1,n+2,n+3)}let y=new et;y.setAttribute(`position`,new E(m,3).setUsage(n)),y.setAttribute(`aUv`,new E(g,4).setUsage(n)),y.setIndex(v);let x=new b(y,a(df,ep));x.frustumCulled=!1,x.visible=!1,x.renderOrder=42,x.name=`fx-emp`,this.emp={mesh:x,pos:m,uv:g,geo:y},this.slip=new b(im(48,10),a(rp,ip,{uM:{value:new l},uS:{value:new _},...o})),this.slip.frustumCulled=!1,this.slip.visible=!1,this.slip.renderOrder=41,this.slip.name=`fx-slip`;let S=(e,t,n)=>{let r=new h,i=new Float32Array(e*4);r.index=u.index,r.setAttribute(`position`,u.attributes.position);for(let t=0;t<e;t++)i[t*4]=G(),i[t*4+1]=G(),i[t*4+2]=G(),i[t*4+3]=(t+G())/e;r.setAttribute(`aR`,new d(i,4)),r.instanceCount=e;let o=a(tp,np,{...c,...s,uVel:{value:new O},uOff:{value:new O},uW:{value:new _(0,60,0,.018)},uFwd:{value:new O(0,0,-1)}}),l=new b(r,o);return l.frustumCulled=!1,l.visible=!1,l.renderOrder=n,l.name=t,{mesh:l,geo:r,mat:o}},C=Math.round(9e3*i);this.weather={...S(C,`fx-weather`,46),off:new O,max:C},this.wind=S(Math.round(520*i),`fx-wind`,45),this.group.name=`vfx`,this.group.matrixAutoUpdate=!1;for(let e of this.meshes())this.group.add(e);e.distort.add(this.distort.mesh),e.noReflect.add(this.group),e.warmers.push(this.warm);for(let e of[this.weather.mesh,this.wind.mesh,this.slip])e.layers.set(1)}warm=e=>{this.distort.mesh.visible=e};meshes(){return[this.debris.mesh,this.trails.mesh,this.smoke.mesh,this.beams.mesh,this.tails.mesh,this.glow.mesh,this.arcs.mesh,this.sparks.mesh,this.shells.mesh,this.missiles.mesh,this.mines.mesh,this.drones.mesh,this.emp.mesh,this.slip,this.weather.mesh,this.wind.mesh]}bind(e,t,n){this.off.forEach(e=>e()),this.off.length=0,this.race=e,this.cars=t,this.L=e.track.length,this.frame=e.track.makeFrame(),this.fx=e.cars.map(()=>new dm),this.lampStage=0,this.party=0,this.engine.movers.length||this.engine.setMovers(t.map((t,n)=>({object:t.group,size:e.cars[n].spec?.size??[2,1.2,4.5]})));let r=(e,t)=>{this.off.push(n.on(e,t))};r(`driftStart`,e=>this.onDriftStart(e.car)),r(`driftTier`,e=>this.onTier(e.car,e.tier)),r(`boost`,e=>this.onBoost(e.car,e.kind)),r(`land`,e=>this.onLand(e.car,e.force)),r(`wall`,e=>this.onWall(e)),r(`bump`,t=>{this.sparkBurst(t.pos,e.cars[t.a].vel,.8,Math.min(26,6+t.force*2),7,H,1,.5,this.fx[t.a].nrm),t.force>4&&this.flash(t.pos,e.cars[t.a].vel,H,5,7,.12)}),r(`hit`,e=>this.onHit(e)),r(`explode`,e=>this.explode(e.pos,e.up,e.item===`mine`)),r(`itemBox`,e=>this.onBox(e)),r(`photon`,e=>this.onPhoton(e)),r(`trick`,e=>this.onTrick(e.car)),r(`jump`,t=>{let n=this.fx[t.car];n.dist<150&&!(e.track.flagsAt(e.cars[t.car].s)&A.Gap)&&this.ground(n.road,n.nrm,2,n.glow,1.2,.8,4.5,.4)}),r(`countdown`,e=>{this.lampStage=4-e.n,this.lampT=0}),r(`go`,()=>{this.lampStage=4,this.lampT=0}),r(`finish`,e=>this.onFinish(e.car)),r(`itemUse`,t=>{let n=this.fx[t.car],r=e.cars[t.car];t.item===`emp`?(this.ring(n,r,U,5,1,9,.5),this.flash(r.pos,r.vel,U,30,26,.35)):t.item===`missile`&&this.glow.put(r.pos.x+n.up.x,r.pos.y+n.up.y,r.pos.z+n.up.z,this.t,r.vel.x,r.vel.y,r.vel.z,.18,6,2.5,.8,.5,1.6,1.5,.01,0,0,1,0,0)})}flash(e,t,n,r,i,a){let o=this.flashes[this.flashI=(this.flashI+1)%this.flashes.length],s=n,c=n,l=c.isColor;o.x=e.x,o.y=e.y,o.z=e.z,o.vx=t?t.x:0,o.vy=t?t.y:0,o.vz=t?t.z:0,o.r=l?c.r:s[0],o.g=l?c.g:s[1],o.b=l?c.b:s[2],o.k=r,o.rad=i,o.t=0,o.life=a}sparkBurst(e,t,n,r,i,a,o,s,c,l=.014){let u=a.isColor,d=u?a.r:a[0],f=u?a.g:a[1],p=u?a.b:a[2],m=this.t;for(let a=0;a<r;a++){let r=G()*um,a=G(),u=Math.sqrt(1-a*a),h=i*(.25+G()*G()*1.1),g=n*(.75+.35*G()),_=Math.cos(r)*u,v=a,y=Math.sin(r)*u,b=_*c.x+v*c.y+y*c.z;b<0&&(_-=2*b*c.x,v-=2*b*c.y,y-=2*b*c.z);let x=9*(.4+G());this.sparks.put(e.x,e.y,e.z,m,_*h+(t?t.x*g:0),v*h+(t?t.y*g:0),y*h+(t?t.z*g:0),s*(.4+.9*G()),d*x,f*x,p*x,l*(.6+.8*G()),1,o,.8,11,c.x,c.y,c.z,.35)}}ground(e,t,n,r,i,a,o,s,c=1.5){let l=r.isColor,u=r,d=r;this.glow.put(e.x,e.y,e.z,this.t,0,0,0,s,(l?u.r:d[0])*i,(l?u.g:d[1])*i,(l?u.b:d[2])*i,a,o,c,.01,0,t.x,t.y,t.z,n)}ring(e,t,n,r,i,a,o){this.ground(e.road,e.nrm,2,n,r,i,a,o)}puff(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h,g){this.smoke.put(e,t,n,this.t,r,i,a,o,s,c,l,u,d,f,p,m,h.x,h.y,h.z,g)}rear(e,t){return this.cars[e].anchors.wheels[t]}onDriftStart(e){let t=this.fx[e],n=this.race.cars[e];if(!(t.dist>160))for(let r of[2,3])this.sparkBurst(this.rear(e,r),n.vel,.7,5,4,H,1,.35,t.nrm)}onTier(e,t){let n=this.fx[e],r=this.race.cars[e],i=am[t];if(n.tierFlash=1,n.dist>220)return;let a=r.info.isPlayer?26+t*10:12;for(let o of[2,3]){let s=this.rear(e,o);this.sparkBurst(s,r.vel,.82,a,6+t*2,i,0,.55,n.nrm,.016),this.glow.put(s.x+n.nrm.x*.2,s.y+n.nrm.y*.2,s.z+n.nrm.z*.2,this.t,r.vel.x,r.vel.y,r.vel.z,.2,i[0]*5,i[1]*5,i[2]*5,.3,.7+t*.2,1.6,.01,0,0,1,0,4),this.glow.put(s.x,s.y,s.z,this.t,r.vel.x,r.vel.y,r.vel.z,.34,i[0]*2.4,i[1]*2.4,i[2]*2.4,.3,1.5+t*.4,1.4,.01,0,n.nrm.x,n.nrm.y,n.nrm.z,2)}this.flash(n.road,r.vel,i,5+2*t,8,.26)}onBoost(e,t){let n=this.fx[e],r=this.race.cars[e],i=t===`drift1`?am[1]:t===`drift2`?am[2]:t===`drift3`?am[3]:t===`pad`?om:t===`comet`?H:t===`slip`||t===`trick`?[.62,.85,1]:[n.glow.r,n.glow.g,n.glow.b];if(n.boostFlash=1,n.boostCol[0]=i[0],n.boostCol[1]=i[1],n.boostCol[2]=i[2],n.dist>260)return;let a=t===`surge`||t===`drift3`||t===`start`||t===`comet`?1.35:t===`drift1`||t===`pad`?.8:1,o=this.cars[e].anchors.exhausts,s=r.vel;for(let e of o)this.glow.put(e.x,e.y,e.z,this.t,s.x,s.y,s.z,.16,i[0]*2.6*a,i[1]*2.6*a,i[2]*2.6*a,.25,.8*a,1.8,.01,0,0,1,0,0),this.sparkBurst(e,s,.55,Math.round(12*a),9,i,.25,.45,n.nrm);let c=o[0]??r.pos,l=o[o.length-1]??r.pos;q.copy(c).add(l).multiplyScalar(.5),this.glow.put(q.x,q.y,q.z,this.t,s.x*.94,s.y*.94,s.z*.94,.2,i[0]*1.1*a,i[1]*1.1*a,i[2]*1.1*a,.25,.75*a,1.6,.01,0,0,1,0,1),this.glow.put(n.road.x,n.road.y,n.road.z,this.t,s.x*.9,s.y*.9,s.z*.9,.3,i[0]*.55*a,i[1]*.55*a,i[2]*.55*a,.9,1.9*a,1.8,.01,0,n.nrm.x,n.nrm.y,n.nrm.z,2),this.distort.put(q.x,q.y,q.z,this.t,s.x*.92,s.y*.92,s.z*.92,.34,.8*a,0,0,.4,2.4*a,0,.01,0,0,1,0,0),this.flash(q,s,i,5*a,10,.3)}onLand(e,t){let n=this.fx[e],r=this.race.cars[e],i=W((t-2)/14);if(i<=0||n.dist>180)return;let a=Math.round(8+8*i),o=this.engine.roadWet>.3?.5:.55;for(let e=0;e<a;e++){let t=(e+G()*.6)/a*um,s=Math.cos(t),c=Math.sin(t),l=(3.5+4*G())*(.5+i),u=n.right.x*s+n.fwd.x*c,d=n.right.y*s+n.fwd.y*c,f=n.right.z*s+n.fwd.z*c;this.puff(n.road.x+u*1.1+n.nrm.x*.15,n.road.y+d*1.1+n.nrm.y*.15,n.road.z+f*1.1+n.nrm.z*.15,u*l+r.vel.x*.5,d*l+r.vel.y*.5,f*l+r.vel.z*.5,.45+.35*G(),o,o,o,.3,1.2+.7*i,0,3,-.6,n.nrm,.14+.14*i)}if(this.ground(n.road,n.nrm,2,[.9,.85,.8],.5*i,.8,5*i+1.5,.35),i>.35)for(let t of this.cars[e].anchors.wheels)this.sparkBurst(t,r.vel,.85,Math.round(14*i),6,H,1,.5,n.nrm);i>.5&&this.distort.put(n.road.x,n.road.y,n.road.z,this.t,r.vel.x*.9,r.vel.y*.9,r.vel.z*.9,.35,.6*i,0,0,.6,3.5,0,.01,0,0,1,0,0)}onWall(e){let t=this.fx[e.car],n=this.race.cars[e.car];if(t.dist>200)return;let r=W(e.force/22),i=e.force>=3.2,a=n.vel,o=this.t,s=e.normal,c=t.nrm,l=n.info.isPlayer?1:.45;if(t.scrape=.14,t.wall=s.dot(t.right)<0?1:-1,t.scrapeK=Math.max(t.scrapeK,i?.6+.4*r:.55),i){for(let t=Math.round((34+110*r)*l);t>0;t--){let t=(1.5+10*G()*G())*(.5+r),n=.5+6*G()*G()*(.5+r),i=.4+.65*G(),l=8+10*G(),u=K()*.25;this.sparks.put(e.pos.x+c.x*u,e.pos.y+c.y*u,e.pos.z+c.z*u,o,a.x*i+s.x*t+c.x*n,a.y*i+s.y*t+c.y*n,a.z*i+s.z*t+c.z*n,.35+.9*G(),l,l*.6,l*.3,.007+.009*G(),4,1,.6,12,c.x,c.y,c.z,.5)}this.glow.put(e.pos.x,e.pos.y,e.pos.z,o,a.x*.95,a.y*.95,a.z*.95,.1,8,4.6,2,.2,.7*(.5+r),1.5,.01,0,0,1,0,4),this.flash(e.pos,a,H,6+14*r,9,.18);for(let n=Math.round((5+16*r)*l);n>0;n--){let n=.45+.4*G(),i=1+5*G(),l=1+4.5*G(),u=G()<.45,d=.03+.09*G()*G()+.05*r;this.debris.put(e.pos.x,e.pos.y,e.pos.z,o,a.x*n+s.x*i+c.x*l,a.y*n+s.y*i+c.y*l,a.z*n+s.z*i+c.z*l,.9+.7*G(),u?t.base.r:.08,u?t.base.g:.08,u?t.base.b:.09,d,+!!u,0,.6,12,c.x,c.y,c.z,.5)}for(let t=Math.round((2+5*r)*l);t>0;t--){let t=.55+.3*G();this.puff(e.pos.x,e.pos.y,e.pos.z,a.x*t+s.x*2+c.x,a.y*t+s.y*2+c.y,a.z*t+s.z*2+c.z,.35+.4*G(),.3,.28,.26,.15,.9+.6*r,0,2,-.6,c,.3)}}}grind(e,t,n,r){let i=this.race.track,a=this.dt,o=this.t,s=t.info.isPlayer,c=t.vel,l=W((Math.abs(t.speed)-8)/50),u=n.scrapeK*l,d=n.nrm,f=n.wall;if(!(u<=.02)){for(let e=a*(s?420:110)*u+G();e>=1;e--){i.toWorld(t.s+K()*1.9,r-f*.1,.22+.35*G(),q);let e=.5+.48*Math.sqrt(G()),n=-f*(.3+4.2*G()*G()),s=.4+4.6*G()*G(),l=6+10*G(),u=G()*a;this.sparks.put(q.x,q.y,q.z,o-u,c.x*e+Q.x*n+d.x*s,c.y*e+Q.y*n+d.y*s,c.z*e+Q.z*n+d.z*s,.25+.75*G(),l,l*.6,l*.3,.006+.007*G(),5,1,.6,12,d.x,d.y,d.z,.4)}G()<a*16*u&&this.puff(q.x,q.y,q.z,c.x*.75-Q.x*f*1.5,c.y*.75+.6,c.z*.75-Q.z*f*1.5,.4+.3*G(),.3,.28,.26,.12,.8,0,2,-.8,d,.22),i.toWorld(t.s+.6,r-f*.25,.45,q),this.light(q,null,0,H[0],H[1],H[2],7*u*(.55+.9*G()),7)}}onHit(e){let t=this.fx[e.car],n=this.race.cars[e.car];t.hitAge=0;let r=this.race.cars[e.by];if(r&&r!==n?t.hitDir.copy(r.pos).sub(n.pos).normalize():t.hitDir.set(K(),.4,K()).normalize(),$.copy(n.quat).invert(),t.hitDir.applyQuaternion($),e.blocked)t.burst=.001,this.flash(n.pos,n.vel,U,26,14,.4),this.sparkBurst(e.pos,n.vel,.9,34,9,[.5,.8,1],0,.6,t.nrm),this.distort.put(e.pos.x,e.pos.y,e.pos.z,this.t,n.vel.x,n.vel.y,n.vel.z,.4,1.2,0,0,.8,4.5,0,.01,0,0,1,0,0);else if(e.item===`emp`)this.flash(n.pos,n.vel,U,20,12,.35),this.sparkBurst(e.pos,n.vel,.9,26,7,U,0,.5,t.nrm);else{for(let r=0;r<16;r++)this.debris.put(e.pos.x,e.pos.y,e.pos.z,this.t,n.vel.x*.75+K()*6,n.vel.y*.75+2+G()*6,n.vel.z*.75+K()*6,1.2+G()*.8,t.base.r,t.base.g,t.base.b,.07+.16*G(),+(G()<.5),0,.5,11,t.nrm.x,t.nrm.y,t.nrm.z,.6);this.sparkBurst(e.pos,n.vel,.8,40,11,H,1,.8,t.nrm)}}explode(e,t,n=!1){let r=this.t,i=e.distanceTo(this.camPrev),a=i<120?1:.5,o=n?U:H;J.copy(e).addScaledVector(t,.5);let s=.42+.58*W((i-6)/26),c=s*s*(1-.45*this.engine.darkness);this.glow.put(J.x,J.y,J.z,r,0,0,0,.16,30*c,22*c,14*c,2*s,5.5*s,1.2,.01,0,t.x,t.y,t.z,0),this.glow.put(J.x,J.y,J.z,r,0,0,0,.22,22*c*(n?.5:1),16*c,(n?26:9)*c,3.5*s,6*s,1.6,.01,0,t.x,t.y,t.z,4),this.ground(e,t,2,n?U:[1,.55,.22],3.6*s,1,11*s,.5),this.ground(e,t,3,o,6*s,3.5,3,.7,2),this.distort.put(J.x,J.y,J.z,r,0,0,0,.6,1.6,0,0,.8,12,0,.01,0,0,1,0,0);for(let e=0;e<20*a;e++){let e=G()*um,n=G(),r=Math.sqrt(1-n*n),i=(5+10*G())*s;Y.set(Math.cos(e)*r,0,Math.sin(e)*r).addScaledVector(t,.2+n),this.puff(J.x+Y.x*.4,J.y+Y.y*.4,J.z+Y.z*.4,Y.x*i,Y.y*i,Y.z*i,.55+.75*G(),.1,.095,.09,.7*s,(2.2+1.4*G())*s,.75+.45*G(),4.2,-2.2,t,.92)}for(let e=0;e<9*a;e++){let e=G()*um;this.puff(J.x+Math.cos(e)*.8,J.y+.4,J.z+Math.sin(e)*.8,Math.cos(e)*4+t.x*3,2.5+3*G(),Math.sin(e)*4+t.z*3,1.6+1*G(),.13,.125,.12,s,3.6*s,0,2.4,-1.6,t,.55*s)}this.sparkBurst(J,null,0,Math.round(90*a),26,n?U:H,+!n,1.1,t,.026),this.sparkBurst(J,null,0,Math.round(40*a),13,n?U:H,n?.1:1,1.5,t,.018);for(let e=0;e<20*a;e++){let e=G()*um,n=5+13*G();this.debris.put(J.x,J.y,J.z,r,Math.cos(e)*n+t.x*6,t.y*(4+9*G())+K(),Math.sin(e)*n+t.z*6,1.3+G(),.05,.05,.05,.1+.22*G()*G(),0,.9,.7,11,t.x,t.y,t.z,.5)}this.flash(J,null,n?[.45,.65,1]:[1,.62,.3],120*c,38,.18),this.flash(J,null,o,46*c,26,.75)}onBox(e){let t=this.race.boxes[e.index],n=this.race.cars[e.car],r=this.fx[e.car];if(!t||r.dist>200)return;let i=t.pos,a=n.vel,o=.55,s=[[1,.62,.22],[.35,.8,1],[1,.35,.45],[.95,.95,1],[.4,1,.7]];for(let e=0;e<30;e++){let n=s[e%5];this.debris.put(i.x+K()*.5,i.y+K()*.5,i.z+K()*.5,this.t,a.x*o*(.5+G())+K()*6,a.y*o+(G()*5-.5),a.z*o*(.5+G())+K()*6,.7+G()*.7,n[0],n[1],n[2],.1+.2*G(),1,2.6,.9,9,t.up.x,t.up.y,t.up.z,1)}this.sparkBurst(i,a,.7,26,8,[1,.85,.6],0,.5,t.up),this.glow.put(i.x,i.y,i.z,this.t,a.x*.9,a.y*.9,a.z*.9,.2,5,4.2,3.2,.5,2.2,1.6,.01,0,0,1,0,4),this.glow.put(i.x,i.y,i.z,this.t,a.x*.8,a.y*.8,a.z*.8,.22,.8,.68,.5,.6,1.6,1.8,.01,0,0,1,0,1),this.flash(i,a,[1,.8,.55],8,9,.2)}onPhoton(e){let t=this.race.photons[e.index],n=this.race.cars[e.car],r=this.fx[e.car];if(!t||r.dist>90)return;let i=n.vel;this.glow.put(t.pos.x,t.pos.y,t.pos.z,this.t,i.x*.92,i.y*.92,i.z*.92,.18,6,4.6,2.2,.25,.9,1.6,.01,0,0,1,0,4),this.sparkBurst(t.pos,i,.8,9,4,[1,.75,.35],0,.35,t.up,.011)}onTrick(e){let t=this.fx[e],n=this.race.cars[e],r=n.vel;if(!(t.dist>160)){this.glow.put(n.pos.x,n.pos.y,n.pos.z,this.t,r.x*.95,r.y*.95,r.z*.95,.45,t.glow.r*3,t.glow.g*3,t.glow.b*3,1,3.2,1.5,.01,0,0,1,0,1);for(let n of this.cars[e].anchors.wheels)this.sparkBurst(n,r,.93,9,5,t.glow,0,.5,t.up)}}onFinish(e){e===this.race.playerIndex&&(this.party=7,this.partyAcc=1,this.confetti(60,200),this.confetti(14,160))}confetti(e,t){let n=this.race.track,r=this.race.cars[this.race.playerIndex],i=[[1,.7,.18],[.95,.95,.92],[1,.16,.1],[.05,.62,.62],[this.fx[r.info.id]?.glow.r??1,this.fx[r.info.id]?.glow.g??1,this.fx[r.info.id]?.glow.b??1]];for(let a=0;a<t;a++){let t=n.wrap(r.s+e*(.4+1.6*G())),o=K(),s=this.frame;n.frameAt(t,s),n.toWorld(t,o*s.width*.55,2+11*G(),q,J);let c=i[a%5];this.debris.put(q.x,q.y,q.z,this.t,K()*2-s.r.x*o*3+r.vel.x*.25,1+G()*3,K()*2-s.r.z*o*3+r.vel.z*.25,2.5+3*G(),c[0],c[1],c[2],.13+.1*G(),2,.15,1.6,4.2,0,1,0,-1)}}update(e,t,n){let r=this.race;if(!r)return;this.started||(this.started=!0,this.camPrev.setFromMatrixPosition(n.matrixWorld)),this.dt=e,this.t=t;let i=ih.setFromMatrixPosition(n.matrixWorld);e>0&&(q.copy(i).sub(this.camPrev).multiplyScalar(1/Math.max(e,.001)),q.lengthSq()<67600?this.uCamVel.value.lerp(q,1-Math.exp(-e/.05)):this.uCamVel.value.set(0,0,0),this.camPrev.copy(i)),this.camFwd.set(0,0,-1).transformDirection(n.matrixWorld),this.cand.n=0,this.trails.mesh.material.uniforms.uGain.value=1-.45*this.engine.darkness,this.trails.begin(t),this.tails.begin(t),this.arcs.begin(),this.shells.begin(),this.beams.begin(),this.missiles.begin(),this.mines.begin(),this.drones.begin();for(let e=0;e<r.cars.length;e++)this.car(e,r.cars[e],i);this.weapons(r,i),this.stage(r,i),this.air(r,i),this.lights(i),this.trails.end(t),this.tails.end(t),this.arcs.end(),this.shells.end(),this.beams.end(),this.missiles.end(),this.mines.end(),this.drones.end(),this.sparks.flush(t),this.smoke.flush(t),this.glow.flush(t),this.debris.flush(t),this.distort.flush(t),this.engine.distortActive=this.distort.mesh.visible}car(e,t,n){let r=this.fx[e],i=this.race.track,a=this.cars[e],o=this.dt,s=this.t,c=this.engine,l=c.darkness,u=a.group.visible;r.glowId!==t.info.livery.glow&&(r.glowId=t.info.livery.glow,r.glow.copy(sa(r.glowId)),r.base.copy(sa(t.info.livery.base))),r.fwd.set(0,0,-1).applyQuaternion(t.quat),r.up.set(0,1,0).applyQuaternion(t.quat),r.right.crossVectors(r.fwd,r.up);let d=i.rampHeight(t.s,t.x);i.toWorld(t.s,t.x,d,r.road,r.nrm),r.high=Math.max(0,t.h-d),r.dist=t.pos.distanceTo(n),r.near=W(1-(r.dist-25)/130);let f=!(i.flagsAt(t.s)&A.Gap)&&t.respawnTime<=0;r.tierFlash*=Math.exp(-o*5),r.boostFlash*=Math.exp(-o*4);let p=t.drift?Math.min(3,Math.floor(t.driftCharge+.001)):0,m=am[p],h=t.drift!==0&&t.grounded,g=t.boostVis,_=r.glow,v=r.boostCol;if(e<8){let n=c.block,i=e*4;!f&&r.high>6||!u?n.set(N.carPos+i,0,0,0,100):n.set(N.carPos+i,r.road.x,r.road.y,r.road.z,Math.min(r.high,30)),q.copy(r.fwd).addScaledVector(r.nrm,-r.fwd.dot(r.nrm)).normalize();let a=t.spec?.size;n.set(N.carFwd+i,q.x,q.y,q.z,(a?a[2]:4.5)*.5),n.set(N.carUp+i,r.nrm.x,r.nrm.y,r.nrm.z,(a?a[0]:2)*.5);let o=(.02+.32*l)*(t.empTime>0?.15:1),s=g*1.1,d=h&&p>0?.7+1.3*r.tierFlash:0;n.set(N.carGlow+i,_.r*o+v[0]*s+m[0]*d,_.g*o+v[1]*s+m[1]*d,_.b*o+v[2]*s+m[2]*d,l*4.5*(t.empTime>0?.1:1))}let y=a.anchors.wheels,b=!u,x=b||!f?0:h?p===0?.08+.2*W(t.driftCharge):.72+.14*p:t.grounded&&Math.abs(t.slip)>7?.1:0;r.trail+=(x-r.trail)*(1-Math.exp(-o/(x>r.trail?.03:.06))),r.trail<.01&&(r.trail=0),q.copy(t.vel),q.addScaledVector(r.nrm,-q.dot(r.nrm)),q.lengthSq()<4&&q.copy(r.fwd),q.normalize(),J.crossVectors(q,r.nrm);let S=.115+.012*p;if(r.trail>0){let n=this.frame;i.frameAt(t.s,n),i.toWorld(t.s,t.x,d,Y,void 0,Q);for(let a=0;a<2;a++){let o=y[2+a];rh.copy(o).sub(r.road);let c=t.s+rh.dot(n.t),l=t.x+rh.dot(Q);i.toWorld(c,l,i.rampHeight(c,l)+.015,Y),this.trails.set(e*2+a,s,Y,J,S,m,t.grounded?r.trail:0)}}else for(let t=0;t<2;t++){let n=y[2+t];this.trails.set(e*2+t,s,n,J,S,m,0)}if(r.scrape=Math.max(0,r.scrape-o),r.scrapeK*=Math.exp(-o*(r.scrape>0?.6:14)),r.scrape>0&&f&&!b){let n=this.frame,a=.5*t.spec?.size[0]||1;i.frameAt(t.s,n);let c=n.width*.5,l=c-t.x*r.wall<a+1.6?r.wall*(c+this.engine.railAt):t.x+r.wall*(a+.05);i.toWorld(t.s+.4,l,.46,Y,rh,Q),this.trails.set(16+e,s,Y,rh,.045,sm,W(.5+r.scrapeK*.5)),o>0&&r.dist<170&&this.grind(e,t,r,l)}else this.trails.set(16+e,s,t.pos,r.nrm,.045,sm,0);let C=t.speed,w=b||t.empTime>0?0:W((C-40)/45)*.24*l+g*(.45+.35*l),ee=a.anchors.tail;nh[0]=_.r+(v[0]-_.r)*g*.7,nh[1]=_.g+(v[1]-_.g)*g*.7,nh[2]=_.b+(v[2]-_.b)*g*.7;for(let t=0;t<2;t++)this.tails.set(e*2+t,s,ee[t],th,.013+.016*g,nh,w*2.4);o>0&&!b&&r.dist<170&&this.emit(e,t,r,p,h,f);let T=t.shieldTime>0;if(T?(r.shieldOn||(r.shieldOn=!0,r.shield=0,r.burst=0),r.shield=Math.min(1,r.shield+o*2.2)):r.shieldOn&&(r.shieldOn=!1,r.burst===0&&(r.burst=.001)),r.burst>0&&(r.burst+=o*3.2,r.burst>=1&&(r.burst=0,r.shield=0)),r.hitAge+=o*1.4,T||r.burst>0){let e=T&&t.shieldTime<1.4?.55+.45*Math.sin(s*26):1;this.shell(r,t,0,.42*e,.8*e,+e,r.shield,r.burst,1.42,.98,2.85,.5),T&&this.light(t.pos,r.up,.8,.35,.7,1,5,8)}if(r.comet+=(+(t.cometTime>.15)-r.comet)*(1-Math.exp(-o/.12)),r.comet>.02&&(this.shell(r,t,1,1,.5,.15,r.comet,0,1.45,1.05,2.9,.45),this.light(t.pos,r.up,1.2,1,.45,.12,11*r.comet,16)),!b&&r.near>0){let e=a.anchors.exhausts[0]??t.pos;g>.05&&this.light(e,r.up,.25,v[0],v[1],v[2],5.5*g*(.85+.3*G()),10),h&&p>0&&this.light(Y.copy(y[2]).add(y[3]).multiplyScalar(.5),r.up,.35,m[0],m[1],m[2],2+1.6*p+6*r.tierFlash,7)}if(t.empTime>0&&r.near>0){for(let n=0;n<5;n++){let r=Math.floor(s*18+n*3.3),i=t=>{let n=Math.sin((r+t*7.7+e*3.1)*127.1)*43758.5;return(n-Math.floor(n))*2-1};this.local(t,i(1)*.95,.35+.6*Math.abs(i(2)),i(3)*2.1,q),this.local(t,i(4)*.95,.3+.75*Math.abs(i(5)),i(6)*2.1,J),this.arc(q,J,.012,U,9,n+r)}this.light(t.pos,r.up,.9,.3,.55,1,9*G(),7)}let te=t.respawnTime>0&&t.respawnStage!==1;if(r.beam+=(+!!te-r.beam)*(1-Math.exp(-o/(te?.08:.35))),r.beam>.03){let e=3.4+(1-r.beam)*9;Y.copy(t.pos).addScaledVector(r.up,e),uh.compose(Y,t.quat,oh),this.drones.add(uh,_.r*4+1.5,_.g*4+1.5,_.b*4+1.5),this.beam(Y.x-r.up.x*.2,Y.y-r.up.y*.2,Y.z-r.up.z*.2,-r.up.x*(e+.3),-r.up.y*(e+.3),-r.up.z*(e+.3),.18,2.1,.55*r.beam,.78*r.beam,.95*r.beam,.4),this.light(t.pos,r.up,2.4,.7,.88,1,12*r.beam,8)}r.wasRespawn>0&&t.respawnTime<=0&&this.ground(r.road,r.nrm,2,[.6,.85,1],2.5,.6,5,.5),r.wasRespawn=t.respawnTime}local(e,t,n,r,i){return i.set(t,n,r).applyQuaternion(e.quat).add(e.pos)}shell(e,t,n,r,i,a,o,s,c,l,u,d){let f=this.shells.next();if(f<0)return;let p=this.shells.d,m=f,h=t.pos,g=e.up,_=e.fwd;p[m++]=h.x+g.x*d,p[m++]=h.y+g.y*d,p[m++]=h.z+g.z*d,p[m++]=n,p[m++]=_.x,p[m++]=_.y,p[m++]=_.z,p[m++]=u,p[m++]=g.x,p[m++]=g.y,p[m++]=g.z,p[m++]=l,p[m++]=r,p[m++]=i,p[m++]=a,p[m++]=c,p[m++]=o,p[m++]=0,p[m++]=0,p[m++]=s,p[m++]=e.hitDir.x,p[m++]=e.hitDir.y,p[m++]=e.hitDir.z,p[m]=Math.min(1,e.hitAge)}arc(e,t,n,r,i,a){let o=this.arcs.next();if(o<0)return;let s=this.arcs.d;s[o]=e.x,s[o+1]=e.y,s[o+2]=e.z,s[o+3]=n,s[o+4]=t.x,s[o+5]=t.y,s[o+6]=t.z,s[o+7]=a,s[o+8]=r[0],s[o+9]=r[1],s[o+10]=r[2],s[o+11]=i}beam(e,t,n,r,i,a,o,s,c,l,u,d){let f=this.beams.next();if(f<0)return;let p=this.beams.d;p[f]=e,p[f+1]=t,p[f+2]=n,p[f+3]=o,p[f+4]=r,p[f+5]=i,p[f+6]=a,p[f+7]=s,p[f+8]=c,p[f+9]=l,p[f+10]=u,p[f+11]=d}light(e,t,n,r,i,a,o,s){let c=this.cand;if(c.n>=48||o<=.05)return;let l=c.n++*9,u=c.d;u[l]=e.x+(t?t.x*n:0),u[l+1]=e.y+(t?t.y*n:0),u[l+2]=e.z+(t?t.z*n:0),u[l+3]=r,u[l+4]=i,u[l+5]=a,u[l+6]=o,u[l+7]=s}emit(e,t,n,r,i,a){let o=this.dt,s=this.t,c=t.info.isPlayer,l=c?1:.55*n.near,u=t.vel,d=this.cars[e].anchors.wheels,f=n.nrm,p=Math.abs(t.speed),m=W(Math.max(this.engine.roadWet,this.race.track.flagsAt(t.s)&A.Wet?.85:0)),h=Math.sign(t.slip)||t.drift||1;if(i&&a){let e=am[r];for(n.spark+=o*l*(28+55*r+90*n.tierFlash);n.spark>1;){n.spark--;let t=d[G()<.5?2:3],i=.45+.4*G(),a=h*(1+5*G()),c=.8+3.6*G()*G(),l=r?11:6;this.sparks.put(t.x,t.y,t.z,s-G()*o,u.x*i+n.right.x*a+f.x*c,u.y*i+n.right.y*a+f.y*c,u.z*i+n.right.z*a+f.z*c,.18+.42*G(),e[0]*l,e[1]*l,e[2]*l,.009+.01*G(),1,r?.05:.9,.9,10,f.x,f.y,f.z,.05)}for(n.smoke+=o*l*(m>.3?10:34)*W(p/40);n.smoke>1;){n.smoke--;let e=d[G()<.5?2:3],t=.3+.3*G(),r=h*2.4*G(),i=G()*o;this.puff(e.x-u.x*i+f.x*.12,e.y-u.y*i+f.y*.12,e.z-u.z*i+f.z*.12,u.x*t+n.right.x*r+f.x*.9,u.y*t+n.right.y*r+f.y*.9,u.z*t+n.right.z*r+f.z*.9,.55+.6*G(),.72,.72,.74,.22,1.5+G(),0,1.8,-.7,f,.26)}}if(m>.08&&t.grounded&&a&&p>22){let e=m*W((p-22)/50);for(n.spray+=o*l*62*e;n.spray>1;){n.spray--;let t=d[G()<.5?2:3],r=.42+.3*G(),i=G()*o,a=K()*1.4,s=1.6+2.6*G();this.puff(t.x-u.x*i+f.x*.1,t.y-u.y*i+f.y*.1,t.z-u.z*i+f.z*.1,u.x*r+n.right.x*a+f.x*s,u.y*r+n.right.y*a+f.y*s,u.z*r+n.right.z*a+f.z*s,.45+.45*G(),.78,.82,.88,.18,1.7+.9*G(),0,1.6,3,f,(c?.15:.24)*(.5+.5*e))}let t=l*80*e*o;for(let e=Math.floor(t+G());e>0;e--){let t=d[2+(e&1)],r=.55+.3*G(),i=K()*1.8,a=1.5+3.5*G(),c=.35+.5*G();this.sparks.put(t.x,t.y,t.z,s-G()*o,u.x*r+n.right.x*i+f.x*a,u.y*r+n.right.y*i+f.y*a,u.z*r+n.right.z*i+f.z*a,.25+.3*G(),c*(.4+n.glow.r),c*(.4+n.glow.g),c*(.45+n.glow.b),.006+.005*G(),1,0,.8,11,f.x,f.y,f.z,.05)}}if(t.boostVis>.25){for(n.haze+=o*26*l;n.haze>1;){n.haze--;let r=this.cars[e].anchors.exhausts,i=r[Math.floor(G()*r.length)]??t.pos;this.distort.put(i.x+n.fwd.x*-.6,i.y+n.fwd.y*-.6+.1,i.z+n.fwd.z*-.6,s,u.x*.85,u.y*.85,u.z*.85,.32,t.boostVis,0,0,.5,1,0,.01,0,0,1,0,1)}if(n.spark+=o*l*26*t.boostVis,!i)for(;n.spark>1;){n.spark--;let r=this.cars[e].anchors.exhausts,i=r[Math.floor(G()*r.length)]??t.pos,a=.55+.25*G(),c=n.boostCol;this.sparks.put(i.x,i.y,i.z,s-G()*o,u.x*a+K()*1.6,u.y*a+K()*1.6,u.z*a+K()*1.6,.15+.3*G(),c[0]*7,c[1]*7,c[2]*7,.008+.008*G(),1,.15,.8,3,f.x,f.y,f.z,.4)}}if(n.comet>.3)for(n.fire+=o*70*Math.max(.6,l);n.fire>1;){n.fire--,this.local(t,K()*.9,.3+G()*.7,1.7+G()*1,q);let e=.62+.2*G();this.puff(q.x,q.y,q.z,u.x*e+K(),u.y*e+K()+.6,u.z*e+K(),.3+.4*G(),.07,.06,.055,.28,1,.42+.3*G(),1.2,-2.5,n.up,.6),G()<.8&&this.sparks.put(q.x,q.y,q.z,s,u.x*e+K()*5,u.y*e+K()*4+2,u.z*e+K()*5,.5+.6*G(),9,4,1.2,.016,1,1,.7,6,f.x,f.y,f.z,.6)}t.grounded&&a&&p>60&&t.heave<-.045&&G()<o*30*l&&(this.local(t,K()*.7,.03,1.6,q),this.sparkBurst(q,u,.85,6,3.2,H,1,.45,f,.01))}weapons(e,t){let n=this.t,r=this.dt;for(let i=0;i<e.missiles.length;i++){let a=e.missiles[i],o=a.alive,s=16+i%6*2;if(!o){(i<6||this.missileOn[i])&&(this.missileOn[i]=0);continue}this.missileOn[i]=1,X.set(0,0,-1).applyQuaternion(a.quat),Z.set(0,1,0).applyQuaternion(a.quat),Q.crossVectors(X,Z),$.setFromAxisAngle(X,n*7),lh.copy($).multiply(a.quat),uh.compose(a.pos,lh,sh),this.missiles.add(uh,9,1.6,.5),q.copy(a.pos).addScaledVector(X,-.85);for(let e=0;e<2;e++){let t=n*26+e*Math.PI;Y.set(q.x+(Q.x*Math.cos(t)+Z.x*Math.sin(t))*.16,q.y+(Q.y*Math.cos(t)+Z.y*Math.sin(t))*.16,q.z+(Q.z*Math.cos(t)+Z.z*Math.sin(t))*.16),this.tails.set(s+e,n,Y,th,.045,cm,5.5)}this.light(a.pos,Z,.1,1,.3,.08,17,13);let c=a.pos.distanceTo(t);if(r>0&&c<200){let e=a.V??110;for(this.glow.put(q.x,q.y,q.z,n,X.x*e,X.y*e,X.z*e,.05,10,3.6,.9,.3,.25,.8,.01,0,0,1,0,0),this.missileAcc[i]+=r*90;this.missileAcc[i]>1;){this.missileAcc[i]--;let t=G()*r*e;this.puff(q.x-X.x*t,q.y-X.y*t,q.z-X.z*t,X.x*e*.25+K()*.5,X.y*e*.25+K()*.5,X.z*e*.25+K()*.5,.7+.5*G(),.42,.4,.4,.12,.75,G()<.5?.55:0,3,-.4,Z,.42),G()<.5&&this.sparks.put(q.x,q.y,q.z,n,X.x*e*.5+K()*3,X.y*e*.5+K()*3,X.z*e*.5+K()*3,.25+.3*G(),9,4,1.4,.01,1,1,.8,8,Z.x,Z.y,Z.z,.8)}}}for(let t=0;t<6;t++){let r=!1;for(let n=t;n<e.missiles.length;n+=6)r||=e.missiles[n].alive;if(!r){let r=e.missiles[t]?.pos??ah;this.tails.set(16+t*2,n,r,th,.04,cm,0),this.tails.set(17+t*2,n,r,th,.04,cm,0)}}for(let r of e.mines){if(!r.alive)continue;let e=r.pos.distanceToSquared(t);if(e>67600)continue;let i=r.armed?.5+.5*Math.sin(r.age*9):1,a=Math.min(1,r.age*4);if($.setFromUnitVectors(ch,r.up),lh.setFromAxisAngle(ch,r.age*1.6),$.multiply(lh),rh.setScalar(a*1.25),uh.compose(r.pos,$,rh),this.mines.add(uh,r.armed?7*i+1:3,r.armed?.5*i+.12:3,r.armed?.25*i+.06:3.2),e<8100&&(this.light(r.pos,r.up,.6,lm[0],lm[1],lm[2],6*i,6),r.armed))for(let e=0;e<4;e++){let t=Math.floor(n*14+e*1.7),i=Math.sin((t+e*7.7+r.id*3.1)*127.1)*43758.5,a=(i-Math.floor(i))*um,o=e<3?1.3:.55;q.copy(r.pos).addScaledVector(r.up,.36),Y.set(Math.cos(a)*o,e<3?.03:.6,Math.sin(a)*o).applyQuaternion($).add(r.pos),this.arc(q,Y,.013,[1,.22,.16],8,e+t)}}let i=e.track,a=this.emp,o=!1;for(let s=0;s<4;s++){let c=e.emps[s],l=s*82;if(!(c&&c.alive&&c.age<3)){for(let e=0;e<82;e++)a.uv[(l+e)*4+3]=0;continue}o=!0;let u=this.frame;i.frameAt(c.s,u);let d=u.width,f=Math.min(1,c.age*5)*W((3-c.age)*2.5);for(let e=0;e<41;e++){let t=(e/40-.5)*d,n=Math.abs(u.curl)*d>6?5:Math.min(e,40-e)/40*d;for(let r=0;r<2;r++){i.toWorld(c.s,t,r*5.2*(Math.abs(u.curl)*d>2?.5:1),q);let o=l+e*2+r;a.pos[o*3]=q.x,a.pos[o*3+1]=q.y,a.pos[o*3+2]=q.z,a.uv[o*4]=t+c.age*3,a.uv[o*4+1]=r,a.uv[o*4+2]=n,a.uv[o*4+3]=f}}if(i.toWorld(c.s,0,1.8,q),this.light(q,null,0,U[0],U[1],U[2],42*f*(.7+.5*G()),26),r>0&&q.distanceTo(t)<160)for(let e=0;e<5;e++)i.toWorld(c.s,K()*d*.5,.1,J,Y),this.sparks.put(J.x,J.y,J.z,n,u.t.x*120+K()*8,u.t.y*120+G()*9,u.t.z*120+K()*8,.3+.3*G(),2.6,5,10,.014,1,0,.8,8,Y.x,Y.y,Y.z,.1)}a.mesh.visible=o,o&&(a.geo.attributes.position.needsUpdate=!0,a.geo.attributes.aUv.needsUpdate=!0)}stage(e,t){let n=e.track,r=this.frame,i=this.dt;this.lampT+=i;let a=this.lampStage===4,o=a?W(1-this.lampT/1.8):1;if(this.lampStage>0&&o>0)for(let t=0;t<3;t++){let i=a||t<this.lampStage,s=n.wrap(e.track.startS+5+t*7);n.frameAt(s,r);let c=i?(a||t===this.lampStage-1?Math.exp(-this.lampT*6)*1.6:0)+1:0,l=a?[.1,1,.42]:t===2?[1,.5,.06]:[1,.09,.04],u=c*o*(a?1.7:1.15);if(!(u<=0))for(let e of[-1,1]){n.toWorld(s,e*(r.width*.5+.6),.5,q);let i=a?this.lampT*.9:.1;this.beam(q.x,q.y,q.z,(r.u.x+r.r.x*e*i)*26,(r.u.y+r.r.y*e*i)*26,(r.u.z+r.r.z*e*i)*26,.22,2,l[0]*u*1.6,l[1]*u*1.6,l[2]*u*1.6,1),(t===1||a)&&this.light(q,r.u,1.4,l[0],l[1],l[2],20*u,22)}}if(this.party>0){this.party-=i;let t=e.cars[e.playerIndex],a=W(this.party/1.5),o=[[1,.66,.24],[.25,.75,.95],[1,.25,.22]];for(let t=0;t<6;t++){let i=n.wrap(e.track.startS+t*26-10);for(let e of[-1,1]){n.frameAt(i,r),n.toWorld(i,e*(r.width*.5+1.5),.3,q);let s=Math.sin(this.t*1.7+t*1.1)*.5,c=o[(t+ +(e>0))%3],l=+a;this.beam(q.x,q.y,q.z,(r.u.x+r.t.x*s-r.r.x*e*.25)*45,(r.u.y+r.t.y*s)*45,(r.u.z+r.t.z*s-r.r.z*e*.25)*45,.25,3.2,c[0]*l,c[1]*l,c[2]*l,1)}}if(this.partyAcc+=i,this.partyAcc>.34&&this.party>1){this.partyAcc=0;let e=n.wrap(t.s+70+130*G());n.frameAt(e,r),n.toWorld(e,K()*34,22+20*G(),q);let i=o[Math.floor(G()*3)];this.sparkBurst(q,null,0,90,24,i,0,1.6,ch,.05),this.sparkBurst(q,null,0,30,10,[1,.9,.7],0,1.2,ch,.04),this.glow.put(q.x,q.y,q.z,this.t,0,0,0,.3,i[0]*14,i[1]*14,i[2]*14,2,7,1.8,.01,0,0,1,0,0),this.flash(q,null,i,60,60,.4),G()<.6&&this.confetti(60,40)}}}air(e,t){let n=this.weather,r=this.engine.weather,i=this.dt,a=n.mat.uniforms,o=this.engine.shared.uSpeedFx.value,s=e.cars[e.playerIndex],c=r.rain>.01?0:r.snow>.01?1:r.dust>.01?2:r.embers>.01?3:-1,l=Math.max(r.rain,r.snow,r.dust,r.embers);if(n.mesh.visible=c>=0,c>=0){let e=a.uVel.value;c===0?e.set(2.2,-21,1):c===1?e.set(1.2,-2,.6):c===2?e.set(2.6,.12,1.2):e.set(1,1.5,.5),n.off.addScaledVector(e,i),a.uOff.value.copy(n.off);let t=Math.round(n.max*(c===0?1:c===1?.75:.35));a.uW.value.set(c,c===0?46:60,l,c===0?.017:.01),a.uFwd.value.copy(this.camFwd),n.geo.instanceCount=Math.max(1,Math.round(t*Math.min(1,l+.02))),a.uW.value.z=1.01}let u=this.wind.mat.uniforms,d=W((o-.35)/.65)*.75+s.boostVis*.45;this.wind.mesh.visible=d>.02,d>.02&&(u.uW.value.set(4,34,Math.min(1,d),.026),u.uFwd.value.copy(this.camFwd));let f=W(s.slipstream*1.3);if(this.slipK+=(f-this.slipK)*(1-Math.exp(-i/.15)),this.slip.visible=this.slipK>.03,this.slip.visible){let t=14;for(let n of e.cars)if(n!==s){let r=e.track.delta(s.s,n.s);r>3&&r<40&&(t=Math.min(Math.max(t===14?r:Math.min(t,r),6),40))}let n=this.slip.material;n.uniforms.uM.value.compose(s.pos,s.quat,oh),n.uniforms.uS.value.set(this.slipK,t,0,0)}if(c===0&&i>0){let t=e.track,n=this.frame;this.splashAcc+=i*620*r.rain*(this.engine.quality===`low`?.3:1),this.splashAcc>24&&(this.splashAcc=24);let a=s.speed*.12;for(;this.splashAcc>1;){this.splashAcc--;let e=a+26*G()*G()+1,r=t.wrap(s.s-5+e);if(t.frameAt(r,n),n.flags&(A.Gap|A.Tunnel)||(t.toWorld(r,K()*n.width*.5,.01,q,J),J.y<.3))continue;let i=.1+.5*(this.engine.block.data[N.sky]+.02);this.glow.put(q.x,q.y,q.z,this.t,0,0,0,.16+.08*G(),i,i*1.05,i*1.12,.05,.08,.7,.01,0,J.x,J.y,J.z,5)}}}lights(e){let t=this.cand,n=this.dt,r=this.engine.fxLights;for(let e of this.flashes){if(e.life<=0||e.t>=e.life)continue;let t=1-e.t/e.life;q.set(e.x,e.y,e.z),this.light(q,null,0,e.r,e.g,e.b,e.k*t*t,e.rad),e.t+=n,e.x+=e.vx*n,e.y+=e.vy*n,e.z+=e.vz*n}for(let n=0;n<t.n;n++){let r=n*9,i=t.d,a=i[r]-e.x,o=i[r+1]-e.y,s=i[r+2]-e.z;i[r+8]=i[r+6]*i[r+7]/(12+Math.sqrt(a*a+o*o+s*s)),t.used[n]=0}for(let e=0;e<r.length;e++){let n=-1,i=0;for(let e=0;e<t.n;e++)!t.used[e]&&t.d[e*9+8]>i&&(i=t.d[e*9+8],n=e);let a=r[e];if(n<0){a.intensity=0;continue}t.used[n]=1;let o=n*9,s=t.d;a.pos.set(s[o],s[o+1],s[o+2]),a.color.setRGB(s[o+3],s[o+4],s[o+5]),a.intensity=s[o+6],a.radius=s[o+7]}}dispose(){this.off.forEach(e=>e()),this.off.length=0;let e=this.engine;e.noReflect.delete(this.group),e.distort.remove(this.distort.mesh),e.distortActive=!1;let t=e.warmers.indexOf(this.warm);t>=0&&e.warmers.splice(t,1);for(let t=0;t<8;t++)e.block.data[N.carPos+t*4+3]=100;for(let t of e.fxLights)t.intensity=0;for(let e of[...this.meshes(),this.distort.mesh])e.geometry.dispose();this.missiles.mesh.dispose(),this.mines.mesh.dispose(),this.drones.mesh.dispose(),this.mats.forEach(e=>e.dispose()),this.race=null}},th=new O(1,0,0),nh=new Float32Array(3),q=new O,J=new O,Y=new O,X=new O,Z=new O,Q=new O,rh=new O,ih=new O,ah=new O,oh=new O(1,1,1),sh=new O(1.25,1.25,1.25),ch=new O(0,1,0),$=new de,lh=new de,uh=new l;function dh(e=`#8fd0ff`,t=1){return new D({...nn,side:0,vertexShader:lp,fragmentShader:up,uniforms:{uColor:{value:new k(e)},uAmount:{value:t}}})}function eg(e,t=`#8fd0ff`,n=1){let r=dh(t,n),i=new D({name:`hologram-depth`,transparent:!0,colorWrite:!1,depthWrite:!0,polygonOffset:!0,polygonOffsetFactor:1,polygonOffsetUnits:2,vertexShader:lp,fragmentShader:`void main() { gl_FragColor = vec4(0.0); }`}),a=[],o=new D({...nn,name:`hologram-line`,side:1,depthWrite:!0,defines:{OUTLINE:1},vertexShader:lp,fragmentShader:up,uniforms:r.uniforms});e.traverse(e=>{let t=e;t.isMesh&&a.push(t)});for(let e of a){let t=Array.isArray(e.material)?e.material[0]:e.material;if(e.castShadow=e.receiveShadow=!1,t.blending!==1&&t.transparent){e.layers.mask=0;continue}let n=e.clone(!1);n.material=i,n.renderOrder=4,n.name=`${e.name}-depth`,e.parent.add(n);let a=e.clone(!1);a.material=o,a.renderOrder=4.5,a.name=`${e.name}-line`,e.parent.add(a),e.material=r,e.renderOrder=5}return[r,i,o]}var tg=ln({DEFAULT_LOOK:()=>ca,DRIFT_TIER_COLORS:()=>am,Engine:()=>uc,FILTERS:()=>ut,PREMULT:()=>nn,createHologramMaterial:()=>dh,createRenderEngine:()=>ng,createRoad:()=>rg,createVfx:()=>ig,makeHologram:()=>eg});function ng(e,t){return new uc(e,t)}function rg(e,t,n){return new nd(e,t,n)}function ig(e){return new eh(e)}export{ca as n,tg as t};