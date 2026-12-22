/** Effect shaders. All are premultiplied (ONE, 1 - a): alpha 0 is purely additive, and the accumulated alpha tells TAA what is reactive. */

/** Shared vertex code: 20 floats per particle, position is an analytic function of age, so nothing is simulated on the CPU. */
export const PARTICLE_VERT = /* glsl */`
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
`;

export const SPARK_VERT = PARTICLE_VERT + /* glsl */`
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
`;
export const SPARK_FRAG = /* glsl */`
#include <ag_common>
varying vec2 vQ; varying vec3 vC;
void main() {
  float x = exp(-vQ.x * vQ.x * 3.5) - 0.03, y = smoothstep(1.0, 0.0, vQ.y) * smoothstep(-0.02, 0.05, vQ.y); vec3 c = vC * max(x, 0.0) * y;
  gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)) * agMisc.w, 0.0, 1.0) * 0.55);
}
`;

/** Lit, soft, eroding puffs: tyre smoke, spray, dust, and (heat > 0) fireballs that cool into smoke. misc = opacity. */
export const SMOKE_VERT = PARTICLE_VERT + /* glsl */`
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
`;
export const SMOKE_FRAG = /* glsl */`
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
`;

/** Flat light shapes. misc = kind: 0 flash, 1 facing ring, 2 ring on the ground, 3 pool on the ground, 4 star, 5 rain splash. heat = fade exponent. */
export const GLOW_VERT = PARTICLE_VERT + /* glsl */`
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
`;
export const GLOW_FRAG = /* glsl */`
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
`;

/** Tumbling solids: shards, chunks, confetti. misc = height above ground at spawn; growth encodes the shape (0 chunk, 1 shard, 2 confetti). */
export const DEBRIS_VERT = PARTICLE_VERT + /* glsl */`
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
`;
export const DEBRIS_FRAG = /* glsl */`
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
`;

/** Ribbons from a shared ring of points: instance i joins point i with the point of the next time slot. */
export const RIBBON_VERT = /* glsl */`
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
`;
/** Light burned into the road: white-hot groove, then the tier colour, then embers and a dark scorch. */
export const TRAIL_FRAG = /* glsl */`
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
`;
export const TAIL_FRAG = /* glsl */`
#include <ag_common>
uniform float uLife; varying vec4 vQ; varying vec4 vC; varying float vW; varying vec4 vFog;
void main() {
  float x = vQ.x / vW, a = vQ.z / uLife; if (a > 1.0) discard; float k = (1.0 - a); k *= k;
  float core = exp(-x * x * 2.2), halo = exp(-abs(x) * 1.8) * 0.14; vec3 c = (mix(vC.rgb, vec3(1.0), 0.12 * core * k) * core + vC.rgb * halo) * k * vQ.w * vFog.a * smoothstep(2.6, 1.6, abs(x));
  gl_FragColor = vec4(c, clamp(agLuma(c) * agMisc.w, 0.0, 1.0) * 0.45);
}
`;

/** Lightning between two points, jagged in the vertex shader, new shape ~25 times a second. */
export const ARC_VERT = /* glsl */`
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
`;
export const ARC_FRAG = /* glsl */`
#include <ag_common>
varying float vX; varying vec3 vC;
void main() { float x = abs(vX) * 4.0; vec3 c = mix(vC, vec3(agLuma(vC) * 1.6), 0.55 * exp(-x * x * 3.0)) * (exp(-x * x * 2.4) + 0.10 * exp(-x * 1.1)) * smoothstep(1.0, 0.7, abs(vX)); gl_FragColor = vec4(c, clamp(agLuma(c), 0.0, 1.0) * 0.4); }
`;

/** Shield bubble (kind 0): geodesic hexagon cells from barycentric coordinates. Comet shell (kind 1): flowing fire. */
export const SHELL_VERT = /* glsl */`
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
`;
export const SHELL_FRAG = /* glsl */`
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
`;

/** Volumetric-looking beams as camera-facing trapezoids. */
export const BEAM_VERT = /* glsl */`
#include <ag_common>
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; // base + r0, axis * length + r1, colour + softness
varying vec2 vQ; varying vec3 vC; varying float vS; varying vec3 vW;
void main() {
  if (a2.r + a2.g + a2.b <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float y = position.y; vec3 p = a0.xyz + a1.xyz * y, V = normalize(cameraPosition - p), ax = normalize(a1.xyz), side = normalize(cross(ax, V) + 1e-6); float r = mix(a0.w, a1.w, y);
  p += side * position.x * r; vQ = vec2(position.x, y); vC = a2.rgb * agFog(p).a * (1.0 - pow(abs(dot(ax, V)), 6.0) * 0.8); vS = a2.w; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
export const BEAM_FRAG = /* glsl */`
#include <ag_common>
#include <ag_soft>
varying vec2 vQ; varying vec3 vC; varying float vS; varying vec3 vW;
void main() {
  float x = vQ.x, y = vQ.y, n = agNoise(vW * 0.55 + vec3(agTime.x * 0.4, -agTime.x * 0.7, 0.0)); float prof = exp(-x * x * 3.6) * (1.0 - x * x) + 0.8 * exp(-x * x * 40.0) * (1.0 - y);
  float i = prof * (vS < 0.5 ? 0.35 + 0.65 * y : pow(1.0 - y, 1.3 * vS)) * smoothstep(1.0, 0.94, y) * smoothstep(0.0, 0.015, y) * (0.65 + 0.6 * n) * agSoft(1.0) * smoothstep(0.4, 3.0, length(cameraPosition - vW)); vec3 c = vC * i; gl_FragColor = vec4(c, clamp(agLuma(c), 0.0, 1.0) * 0.25);
}
`;

/** EMP front: an electric curtain that follows the road's cross-section. uv = metres across, 0..1 up. */
export const EMP_VERT = /* glsl */`
#include <ag_common>
attribute vec4 aUv; varying vec4 vQ; varying vec3 vW; void main() { vQ = aUv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`;
export const EMP_FRAG = /* glsl */`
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
`;

/** Weather and wind streaks: a box of particles wrapped around the camera. kind 0 rain, 1 snow, 2 dust, 3 embers, 4 wind streaks. */
export const WEATHER_VERT = /* glsl */`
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
`;
export const WEATHER_FRAG = /* glsl */`
varying vec2 vQ; varying vec4 vC; varying float vK;
void main() {
  float y = abs(vQ.y * 2.0 - 1.0), line = (1.0 - vQ.x * vQ.x) * (1.0 - y * y * y), dotm = smoothstep(1.0, 0.2, length(vec2(vQ.x, vQ.y * 2.0 - 1.0))), a = mix(line, dotm, vK) * vC.a;
  gl_FragColor = vec4(vC.rgb * a, a * 0.5);
}
`;

/** Slipstream: air being pulled along a tunnel between you and the car ahead. */
export const SLIP_VERT = /* glsl */`
#include <ag_common>
uniform mat4 uM; uniform vec4 uS; varying vec3 vQ; varying vec3 vW; varying vec3 vN;
void main() { float y = position.y, an = position.x * 6.2831853, r = mix(1.25, 2.1, y) + 0.12 * sin(an * 3.0 + y * 5.0 - agTime.x * 6.0); vec3 l = vec3(cos(an) * r * 1.15, sin(an) * r * 0.75 + 0.75, -y * uS.y + 1.0); vec4 w = uM * vec4(l, 1.0); vQ = vec3(position.x, y, uS.x); vW = w.xyz; vN = normalize(mat3(uM) * vec3(cos(an), sin(an), 0.0)); gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const SLIP_FRAG = /* glsl */`
#include <ag_common>
#include <ag_soft>
varying vec3 vQ; varying vec3 vW; varying vec3 vN; uniform vec4 uS;
void main() {
  float a = 0.0; for (int i = 0; i < 2; i++) { float n = i == 0 ? 26.0 : 41.0, c = vQ.x * n, id = floor(c), f = fract(c) - 0.5, h = agHash11(id + float(i) * 57.0), p = fract(vQ.y * 0.8 + agTime.x * (2.2 + h) + h * 7.0); a += exp(-f * f * 60.0) * smoothstep(0.0, 0.5, p) * smoothstep(1.0, 0.9, p) * step(0.45, h); }
  a *= smoothstep(0.0, 0.15, vQ.y) * smoothstep(1.0, 0.6, vQ.y) * vQ.z * (0.35 + 0.65 * (1.0 - abs(dot(vN, normalize(cameraPosition - vW))))) * agSoft(0.4) * smoothstep(0.6, 2.5, length(cameraPosition - vW));
  vec3 c = (agSky.rgb * 0.5 + agAmbient(vec3(0, 1, 0)) * 0.4 + vec3(0.25, 0.32, 0.36)) * a * 0.55 / max(agMisc.w, 0.2); gl_FragColor = vec4(c, clamp(a * 0.25, 0.0, 0.5));
}
`;

/** Solid props: missile, mine, drone. Vertex colour rgb, a = emissive amount (tinted by the instance colour when a < 0.5 is false). */
export const PROP_VERT = /* glsl */`
attribute vec4 aCol; attribute vec3 iTint; varying vec3 vN; varying vec3 vW; varying vec4 vC; varying vec3 vT;
void main() { vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vC = aCol; vT = iTint; gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const PROP_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
varying vec3 vN; varying vec3 vW; varying vec4 vC; varying vec3 vT;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), H = normalize(V + agSunDir.xyz); float F = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0), NL = max(dot(N, agSunDir.xyz), 0.0);
  vec3 c = vC.rgb * (agAmbient(N) + agEnvIrradiance(N) * AG_PI + agSunColor.rgb * NL + agFxDiffuse(vW, N, 0.2)) / AG_PI + agEnvRadiance(reflect(-V, N), 0.18) * mix(F, 0.45, 0.35) + agSunColor.rgb * pow(max(dot(N, H), 0.0), 120.0) * NL * 0.9;
  gl_FragColor = vec4(mix(c, vT, vC.a), 0.0);
}
`;

/** Screen distortion, written as uv offsets. kind 0 shock ring, 1 heat haze. */
export const DISTORT_VERT = PARTICLE_VERT + /* glsl */`
varying vec2 vQ; varying vec4 vC; varying float vZ;
void main() {
  float t = agTime.x - a0.w, a = t / a1.w; if (a < 0.0 || a >= 1.0) AG_DEAD
  vec3 v, p = agPath(t, -1.0, 0.0, v); float s = a2.w + a3.x * (1.0 - (1.0 - a) * (1.0 - a));
  vec4 q = viewMatrix * vec4(p, 1.0); vZ = -q.z; q.xy += position.xy * s; vQ = position.xy; vC = vec4(a2.r * (1.0 - a), a4.w, a, fract(float(gl_InstanceID) * 0.618) * 10.0); gl_Position = projectionMatrix * q;
}
`;
export const DISTORT_FRAG = /* glsl */`
#include <ag_common>
#include <ag_soft>
varying vec2 vQ; varying vec4 vC; varying float vZ;
void main() {
  float r = length(vQ); if (r > 1.0) discard; float z = agSceneZAt(gl_FragCoord.xy * agRes.zw * 4.0), vis = smoothstep(vZ - 1.0, vZ + 0.2, z); vec2 o;
  if (vC.y < 0.5) { float w = 0.24, d = (r - 0.70) / w; o = vQ / max(r, 1e-3) * d * exp(-d * d * 1.5) * 0.020 * smoothstep(1.0, 0.85, r) * smoothstep(1.5, 5.0, vZ); }
  else { vec2 n = vec2(agNoise(vec2(vQ.x * 4.0 + vC.w, vQ.y * 4.0 - agTime.x * 9.0)), agNoise(vec2(vQ.x * 4.0 + 20.0 + vC.w, vQ.y * 4.0 - agTime.x * 11.0))) - 0.5; o = n * (1.0 - r) * (1.0 - r) * 0.012; }
  gl_FragColor = vec4(o * vC.x * vis / max(1.0, vZ * 0.06), 0.0, 1.0);
}
`;

/** Hologram look for ghost cars and projections. */
export const HOLO_VERT = /* glsl */`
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
`;
// Has to read on a pale road and on a black one: a dark see-through body inside a bright outline. Brightness counts on the screen, so it follows the exposure.
export const HOLO_FRAG = /* glsl */`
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
`;
