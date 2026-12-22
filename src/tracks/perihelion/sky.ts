/** Deep space: star with granulation, corona and prominences, a banded giant with storms, rings with thousands of ringlets, dust and stars. */
import * as THREE from 'three';
import type { EnvContext } from '../../core/types';
import { HAZE, PLANET, PLANET_R, RING_N, SUN } from './space';

const NOISE = /* glsl */`
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0; }
float gn(vec3 p) { vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(dot(h33(i), f), dot(h33(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x), mix(dot(h33(i + vec3(0,1,0)), f - vec3(0,1,0)), dot(h33(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
             mix(mix(dot(h33(i + vec3(0,0,1)), f - vec3(0,0,1)), dot(h33(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x), mix(dot(h33(i + vec3(0,1,1)), f - vec3(0,1,1)), dot(h33(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z); }
float fbm(vec3 p, int n) { float a = 0.5, s = 0.0; for (int i = 0; i < n; i++) { s += a * gn(p); p = p * 2.07 + vec3(13.1, 7.7, 3.9); a *= 0.52; } return s; }
`;

/** Cloud tops, unrolled (u = longitude, v = latitude). rgb = sqrt(colour), a = height. Baked once on the GPU. */
const BAKE_PLANET = NOISE + /* glsl */`
varying vec2 vUv;
const int NS = 11;
// storms: longitude, latitude, radius, spin
vec4 storm(int i) {
  if (i == 0) return vec4(3.36, -0.30, 0.150, 5.0);
  if (i == 1) return vec4(2.72, 0.34, 0.062, -4.4);
  if (i == 2) return vec4(3.98, 0.13, 0.050, 4.0);
  if (i == 3) return vec4(2.95, -0.62, 0.055, 4.4);
  if (i == 4) return vec4(3.13, -0.66, 0.042, 4.2);
  if (i == 5) return vec4(3.30, -0.63, 0.048, 4.4);
  if (i == 6) return vec4(4.35, -0.42, 0.075, 4.6);
  if (i == 7) return vec4(2.20, -0.12, 0.060, 4.2);
  if (i == 8) return vec4(3.62, 0.52, 0.058, -4.6);
  if (i == 9) return vec4(1.70, 0.30, 0.085, -4.4);
  return vec4(4.9, 0.05, 0.07, 4.0);
}
vec3 sph(float lo, float la) { return vec3(cos(la) * cos(lo), sin(la), cos(la) * sin(lo)); }
float bandN(float y, float s) { return gn(vec3(y * s, s * 1.7, 4.2)); }
void main() {
  float lon = vUv.x * 6.2831853, lat = (vUv.y - 0.5) * 3.14159265;
  vec3 P = sph(lon, lat); float eye = 0.0, swirl = 0.0;
  for (int i = 0; i < NS; i++) {
    vec4 st = storm(i); vec3 C = sph(st.x, st.y), E = normalize(cross(vec3(0,1,0), C)), N = cross(C, E);
    vec2 q = vec2(dot(P, E) * 0.62, dot(P, N)); float d = length(q) / st.z; if (dot(P, C) < 0.0 || d > 4.0) continue;
    float a = st.w * 0.62 * exp(-d * d * 0.8); float c = cos(a), s = sin(a); vec2 r = mat2(c, -s, s, c) * q; vec2 dl = (r - q); dl.x /= 0.62;
    P = normalize(P + E * dl.x + N * dl.y); eye = max(eye, exp(-d * d * 2.6) * (i == 0 ? 1.0 : 0.75)); swirl += exp(-pow(d - 1.35, 2.0) * 3.0) * 0.6;
  }
  float y = P.y; vec3 q = P * vec3(2.6, 13.0, 2.6);
  // shear: where neighbouring jets differ, the edge curls up
  float jet = gn(vec3(y * 8.0, 2.0, 7.0)), shear = 0.30 + 1.25 * smoothstep(0.06, 0.30, abs(gn(vec3(y * 8.0 + 0.6, 2.0, 7.0)) - jet));
  vec3 w1 = vec3(fbm(q + 3.1, 5), fbm(q * 1.1 + 17.0, 5), fbm(q + 41.0, 5));
  vec3 q2 = P * vec3(5.5, 26.0, 5.5) + w1 * vec3(2.6, 2.2, 2.6);
  vec3 w2 = vec3(fbm(q2, 6), fbm(q2 + 9.4, 6), fbm(q2 + 23.0, 6));
  float curl = fbm(P * vec3(9.0, 34.0, 9.0) + w2 * vec3(3.4, 3.4, 3.4) + w1 * 2.0, 8), streak = fbm(P * vec3(3.2, 120.0, 3.2) + w2 * vec3(1.2, 2.4, 1.2), 6);
  float yy = y + (w1.y * 0.034 + w2.y * 0.022 + curl * 0.010) * shear;
  // belts and zones: broad alternation first, then finer and finer lanes
  float b = 0.50 + 0.36 * sin(yy * 21.0 + 2.6 * bandN(yy, 3.0) + 0.7) + bandN(yy, 9.0) * 0.55 + bandN(yy, 24.0) * 0.40 + bandN(yy, 66.0) * 0.26 + bandN(yy, 190.0) * 0.14 + bandN(yy, 520.0) * 0.07;
  b = mix(b, 0.30, smoothstep(0.50, 0.95, abs(y)) * 0.75) + (curl * 0.24 + w2.z * 0.14) * shear + streak * 0.15 + clamp(swirl, 0.0, 1.0) * 0.16;
  vec3 ox = vec3(0.105, 0.014, 0.012), crim = vec3(0.40, 0.045, 0.026), emb = vec3(0.70, 0.165, 0.060), gold = vec3(0.92, 0.47, 0.21), cream = vec3(1.0, 0.84, 0.63);
  float k = clamp(b, 0.0, 1.0);
  vec3 c = mix(ox, crim, smoothstep(0.02, 0.30, k)); c = mix(c, emb, smoothstep(0.28, 0.52, k)); c = mix(c, gold, smoothstep(0.52, 0.70, k)); c = mix(c, cream, smoothstep(0.68, 0.95, k));
  // white ovals and the great ember eye
  c = mix(c, vec3(0.86, 0.150, 0.050) * (0.95 + curl * 0.8), eye * 0.9);
  c *= 1.0 + 0.34 * curl + 0.22 * streak;
  float hgt = clamp(0.5 + curl * 0.9 + (b - 0.5) * 0.35 + eye * 0.2, 0.0, 1.0);
  gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), hgt);
}`;

/** Faint dust along an inclined band, plus a density for stars. rgb = sqrt(colour * 12), a = star density. */
const BAKE_DUST = NOISE + /* glsl */`
varying vec2 vUv;
void main() {
  float lon = vUv.x * 6.2831853, lat = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  vec3 ax = normalize(vec3(0.42, 0.62, 0.66)); float g = dot(d, ax);
  vec3 w = vec3(fbm(d * 2.1 + 4.0, 6), fbm(d * 2.1 + 19.0, 6), fbm(d * 2.1 + 31.0, 6));
  float band = exp(-pow((g + w.x * 0.22) / 0.20, 2.0)), n = 0.5 + 0.5 * fbm(d * 3.7 + w * 2.0, 7) * 1.7, lanes = smoothstep(-0.05, 0.30, fbm(d * vec3(5.0) + w * 2.6 + 60.0, 7) + 0.05);
  float a = band * pow(clamp(n, 0.0, 1.0), 1.7) * mix(0.22, 1.0, lanes);
  float core = exp(-pow(g / 0.30, 2.0)) * exp(-pow(length(d - normalize(vec3(0.75, 0.02, -0.66) )) / 0.75, 2.0));
  vec3 c = mix(vec3(0.040, 0.050, 0.075), vec3(0.120, 0.070, 0.045), smoothstep(0.35, 0.8, n)) * a * 0.55 + vec3(0.10, 0.060, 0.034) * core * lanes * 0.5;
  c += vec3(0.085, 0.020, 0.012) * pow(clamp(0.5 + fbm(d * 1.6 + w + 80.0, 6) * 1.5, 0.0, 1.0), 4.0) * (0.25 + band) * 0.55;
  gl_FragColor = vec4(sqrt(clamp(c * 6.0, 0.0, 1.0)), clamp(0.12 + band * 0.9 * lanes + core * 0.5, 0.0, 1.0));
}`;

const VERT = 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }';
const FRAG = /* glsl */`
#include <ag_common>
varying vec3 vD;
uniform sampler2D tPlanet, tDust, tRing;
${HAZE}
uniform vec3 uS, uC, uN; uniform vec4 uAxisX;  // sun dir, planet centre (radii), ring normal / spin axis, x axis of the planet
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }

// one layer of stars: cube-map cells, each star a tiny gaussian that never gets smaller than a pixel
vec3 stars(vec3 d, float n, float thr, float px, float dens) {
  vec3 a = abs(d); vec3 f; float face; if (a.x > a.y && a.x > a.z) { f = vec3(d.zy / a.x, a.x); face = d.x > 0.0 ? 0.0 : 1.0; } else if (a.y > a.z) { f = vec3(d.xz / a.y, a.y); face = d.y > 0.0 ? 2.0 : 3.0; } else { f = vec3(d.xy / a.z, a.z); face = d.z > 0.0 ? 4.0 : 5.0; }
  vec2 u = f.xy * n, i = floor(u); vec3 k = vec3(i, face * 17.0 + n); float h = hash3(k); if (h < 1.0 - thr * dens) return vec3(0.0);
  vec2 o = vec2(hash3(k + 7.1), hash3(k + 13.7)) * 0.6 + 0.2, q = (u - i - o) / (n * px); float m = hash3(k + 29.3), t = hash3(k + 3.3);
  float b = 0.10 + 1.5 * pow(m, 7.0); vec3 col = mix(vec3(1.0, 0.66, 0.42), vec3(0.62, 0.78, 1.0), smoothstep(0.25, 0.85, t)); col = mix(col, vec3(1.0), 0.45);
  return col * b * exp(-dot(q, q) * 1.35);
}

vec4 ringTex(float r, float fw) { return textureGrad(tRing, vec2((r - 1.18) / 1.62, 0.5), vec2(fw / 1.62, 0.0), vec2(0.0)); }
float lane(float u, float fw) { return textureGrad(tRing, vec2(u, 0.5), vec2(fw, 0.0), vec2(0.0)).g - 0.5; }
// optical depth at a radius: four scales of the same table give thousands of ringlets
vec2 ringTau(float r, float fw) {
  vec4 a = ringTex(r, fw); float env = a.r;
  float fine = exp(lane(r * 0.9, fw * 0.9) * 2.2 + lane(r * 4.7 + 0.2, fw * 4.7) * 1.7 + lane(r * 23.0 + 0.3, fw * 23.0) * 1.0 + lane(r * 117.0, fw * 117.0) * 0.7);
  return vec2(env * env * 3.4 * fine, a.b);
}

vec3 cloud(vec3 Q, out float h) { // Q on the unit sphere in the planet's own frame
  float lat = asin(clamp(Q.y, -1.0, 1.0)), lon = atan(-Q.z, -Q.x) + 3.14159265; vec2 uv = vec2(lon / 6.2831853, lat / 3.14159265 + 0.5);
  // jets: neighbouring bands slide past each other, two phases hide the reset
  float jet = sin(Q.y * 26.0) * 0.6 + sin(Q.y * 61.0 + 1.0) * 0.4, T = 90.0, p = agTime.x / T, f0 = fract(p), f1 = fract(p + 0.5);
  float w = abs(f0 * 2.0 - 1.0); vec2 dx = dFdx(uv), dy = dFdy(uv); if (abs(dx.x) > 0.3) dx = vec2(0.0); if (abs(dy.x) > 0.3) dy = vec2(0.0);
  float drift = agTime.x * 0.00010, j = jet * 0.012;
  vec4 a = textureGrad(tPlanet, uv + vec2(drift + j * (f0 - 0.5), 0.0), dx, dy), b = textureGrad(tPlanet, uv + vec2(drift + j * (f1 - 0.5), 0.0), dx, dy);
  vec4 c = mix(a, b, w); h = c.a; return c.rgb * c.rgb;
}

float arc(vec2 p, float r, float w) { return exp(-agSq((length(p) - r) / w)); }

vec3 sun(vec3 d) {
  float c = dot(d, uS); if (c < 0.55) return vec3(0.0);
  vec3 X = normalize(cross(vec3(0.0, 1.0, 0.0), uS)), Y = cross(uS, X); vec2 p = vec2(dot(d, X), dot(d, Y)) / 0.060; // disc radius = 1 (3.4 degrees)
  float r = length(p), an = atan(p.y, p.x), t = agTime.x; vec3 o = vec3(0.0);
  // disc: limb darkening, granules, spots
  float px = fwidth(r), in1 = clamp((1.0 - r) / max(px, 1e-4) + 0.5, 0.0, 1.0);
  if (in1 > 0.0) {
    float mu = sqrt(max(0.0, 1.0 - r * r)); vec3 S = vec3(p, mu);
    vec2 g = p / (0.55 + 0.45 * mu); float n = agNoise(vec3(g * 13.0, t * 0.20)) * 0.6 + agNoise(vec3(g * 29.0 + 5.0, t * 0.35)) * 0.4, big = agFbm(vec3(g * 2.3, t * 0.02 + 3.0));
    float spot = smoothstep(0.66, 0.74, big); float I = (0.42 + 0.58 * mu) * mix(0.72, 1.22, n) * (1.0 - 0.75 * spot) + 0.5 * smoothstep(0.35, 0.30, big) * n;
    float lane = smoothstep(0.62, 0.36, n);
    o += mix(mix(vec3(1.0, 0.40, 0.09), vec3(1.0, 0.80, 0.50), pow(mu, 0.7)), vec3(1.0, 0.46, 0.13), lane * 0.75) * I * 9.0 * in1;
  }
  float out1 = 1.0 - in1, h = max(r - 1.0, 0.0);
  // chromosphere and corona streamers
  o += vec3(1.0, 0.30, 0.07) * 6.0 * exp(-h * 34.0) * out1;
  float st = 0.55 + 0.45 * agNoise(vec2(an * 5.0 + 20.0, h * 0.7 - t * 0.03)) + 0.35 * (agNoise(vec2(an * 17.0 + 60.0, h * 0.35)) - 0.5), str = pow(0.5 + 0.5 * cos(an * 2.0 - 0.5), 2.0);
  o += vec3(1.0, 0.76, 0.46) * out1 * (0.85 * exp(-h * 3.0) * st + (0.35 + 0.65 * str) * 0.30 / (1.0 + h * h * 0.9) * st + 0.060 / (1.0 + h * 0.3) * exp(-h * 0.13));
  // prominences: twisted loops standing on the limb
  if (r > 0.96 && r < 2.2) for (int i = 0; i < 7; i++) {
    float fi = float(i), a0 = fi * 1.13 + 0.45 + 0.25 * sin(fi * 7.0), R = 0.13 + 0.24 * agHash11(fi + 2.3), e = 0.75 + 0.45 * agHash11(fi + 9.1); vec2 ax = vec2(cos(a0), sin(a0)), q = vec2(dot(p, vec2(-ax.y, ax.x)), (dot(p, ax) - 0.98) / e);
    if (length(q) > R * 2.0 || q.y < -0.05) continue;
    float wob = (agNoise(vec3(q * 14.0, t * 0.25 + fi * 9.0)) - 0.5) * 0.055, l = arc(q + wob, R, 0.013) + 0.55 * arc(q * vec2(1.12, 0.93) + wob * 1.6, R, 0.010) + 0.30 * arc(q * vec2(0.92, 1.16) - wob, R, 0.022);
    float run = 0.55 + 0.75 * agNoise(vec2(atan(q.y, q.x) * 6.0 - t * 0.5, fi * 3.0)), veil = exp(-agSq(length(q) / R * 1.0)) * 0.10;
    o += vec3(1.0, 0.27, 0.07) * (l * run * 7.0 + veil * 2.0) * smoothstep(-0.02, 0.05, q.y) * out1;
  }
  return o;
}

void main() {
  vec3 d = normalize(vD); vec3 fw = fwidth(d); float px = max(max(fw.x, max(fw.y, fw.z)), 2e-4);
  // planet
  float b = dot(d, uC), cc = dot(uC, uC) - 1.0, D = b * b - cc; float tp = 1e9; vec3 col = vec3(0.0); float cover = 0.0;
  float miss = sqrt(max(0.0, dot(uC, uC) - b * b)); // closest approach to the centre
  float limbW = fwidth(miss) + 1e-5, body = b > 0.0 ? clamp((1.0 - miss) / limbW + 0.5, 0.0, 1.0) : 0.0;
  vec3 Z = cross(uAxisX.xyz, uN);
  if (body > 0.0) {
    tp = b - sqrt(max(D, 0.0)); vec3 n = normalize(d * tp - uC), q = vec3(dot(n, uAxisX.xyz), dot(n, uN), dot(n, Z)); float h, h2;
    vec3 a = cloud(q, h); float NoL = dot(n, uS), NoV = max(-dot(n, d), 0.0);
    vec3 qs = normalize(q + vec3(dot(uS, uAxisX.xyz), dot(uS, uN), dot(uS, Z)) * 0.0045); cloud(qs, h2); float relief = clamp((h - h2) * 0.95, -0.14, 0.16);
    float light = smoothstep(-0.10, 1.0, NoL + relief * smoothstep(0.75, 0.05, NoL)); light *= light * (3.0 - 2.0 * light) * 0.35 + 0.65;
    float ts = -dot(n, uN) / dot(uS, uN); float rs = 1.0; if (ts > 0.0) { float rr = length(n + uS * ts); if (rr > 1.2 && rr < 2.78) rs = exp(-ringTau(rr, 0.004).x * 1.25); }
    vec3 term = mix(vec3(1.0, 0.34, 0.13), vec3(1.0), smoothstep(-0.05, 0.42, NoL));
    vec3 pc = a * light * mix(vec3(0.13, 0.085, 0.075), vec3(1.0), rs) * term * 1.25;
    pc *= mix(0.45, 1.0, pow(NoV, 0.45));
    float air = pow(1.0 - NoV, 4.0) * smoothstep(-0.22, 0.45, NoL); pc += vec3(1.0, 0.50, 0.22) * air * 0.85;
    pc += a * vec3(0.55, 0.30, 0.20) * 0.030 * (1.0 - light) + vec3(0.010, 0.0035, 0.003) * (1.0 - light);
    // lightning on the night side
    float cell = agTime.x * 0.7, id = floor(cell); vec3 lp = normalize(agHash31(id) * 2.0 - 1.0); float fl = pow(max(0.0, 1.0 - fract(cell) * 2.2), 2.0) * step(0.35, agHash11(id + 0.5)) * (0.6 + 0.4 * sin(agTime.x * 60.0));
    pc += vec3(0.45, 0.62, 1.0) * fl * exp(-agSq(length(n - lp) / 0.05)) * smoothstep(0.02, -0.2, NoL) * (0.4 + h) * 1.6;
    col = pc * body; cover = body;
  }
  if (b > 0.0 && miss < 1.12) { vec3 n = normalize(d * b - uC); float lit = smoothstep(-0.25, 0.35, dot(n, uS)), e = max(miss - 1.0, 0.0); col += (1.0 - body) * lit * (vec3(1.0, 0.50, 0.23) * exp(-e * 190.0) * 1.1 + vec3(0.95, 0.28, 0.13) * exp(-e * 42.0) * 0.18); }
  // rings
  float dn = dot(d, uN), t = -dot(-uC, uN) / dn; float ringA = 0.0; vec3 ringC = vec3(0.0);
  if (t > 0.0) {
    vec3 hp = d * t - uC; float r = length(hp), fr = min(fwidth(r), 0.2);
    if (r > 1.17 && r < 2.82 && t < (body > 0.5 ? tp : 1e8)) {
      vec2 ta = ringTau(r, fr); float tau = ta.x, mu = max(abs(dn), 0.02), mu0 = abs(dot(uS, uN));
      vec2 ang = vec2(atan(dot(hp, Z), dot(hp, uAxisX.xyz)), r); float g1 = agNoise(vec2(ang.x * 220.0 + r * 900.0, r * 420.0)), g2 = agNoise(vec2(ang.x * 1500.0 - r * 3000.0, r * 2600.0));
      tau *= 1.0 + (g1 - 0.5) * 0.5 * smoothstep(0.006, 0.0008, fr) + (g2 - 0.5) * 0.7 * smoothstep(0.0012, 0.0002, fr);
            float cs = dot(d, uS), fwd = 0.9 * pow(max(cs, 0.0), 14.0) + 0.30 * pow(max(cs, 0.0), 3.0), back = 0.55 + 0.45 * pow(max(-cs, 0.0), 2.0);
      float near = smoothstep(1.3, 0.25, t); tau *= mix(1.0, 0.16, near); // the plane thins out where we are inside it
      float refl = mu0 / (mu0 + mu) * (1.0 - exp(-tau * (1.0 / mu + 1.0 / mu0)));
      vec3 tone = mix(vec3(0.46, 0.36, 0.31), vec3(0.86, 0.80, 0.70), clamp(ta.y + lane(r * 2.3, fr * 2.3) * 0.9, 0.0, 1.0)); tone = mix(tone, vec3(0.62, 0.36, 0.25), smoothstep(1.62, 1.3, r) * 0.7);
      ringA = 1.0 - exp(-tau / mu);
      float ps = dot(hp, uS), pr = length(hp - uS * ps), sh = ps < 0.0 ? smoothstep(0.985, 1.012, pr) : 1.0;
      vec3 pen = mix(vec3(1.0, 0.28, 0.10), vec3(1.0), smoothstep(0.0, 0.8, sh));
      float spark = pow(agHash21(floor(vec2(ang.x * 5200.0, r * 5200.0))), 24.0) * smoothstep(0.0006, 0.0001, fr);
      ringC = tone * tone * vec3(1.0, 0.90, 0.76) * (refl * (back * 0.62 + fwd * 1.9) * (0.72 + 0.56 * g1) + exp(-tau / mu0) * tau * fwd * 1.2 + spark * 0.5 * ringA) * sh * pen + tone * vec3(0.55, 0.16, 0.08) * 0.035 * ringA;
    }
  }
  float behind = (1.0 - cover), bgHaze = 0.5;
  if (behind * (1.0 - ringA) > 0.01) {
    vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); vec2 dx = dFdx(uv), dy = dFdy(uv); if (abs(dx.x) > 0.3) dx = vec2(0.0); if (abs(dy.x) > 0.3) dy = vec2(0.0);
    vec4 du = textureGrad(tDust, uv, dx, dy); vec3 bg = du.rgb * du.rgb / 6.0 * 0.95; bgHaze = du.a;
    float gl = smoothstep(0.55, 0.98, dot(d, uS)); // eyes adapt to the glare: fewer stars near the star
    if (agCam.w < 0.5) { float s = px * 0.62; bg += (stars(d, 30.0, 0.07, s * 1.4, 1.0) * 2.4 + stars(d, 84.0, 0.10, s, 0.25 + du.a) + stars(d, 190.0, 0.20, s * 0.9, du.a * 1.2) * 0.40) * (1.0 - gl * 0.92); }
    col += bg * behind;
  }
  { float hz = max(dot(d, uS), 0.0); col += HAZE(hz) * (0.70 + 0.6 * bgHaze) * behind; } // zodiacal dust: far trusses melt into it
  col += sun(d) * behind;
  col = mix(col, ringC, ringA) ;
  gl_FragColor = vec4(min(col, vec3(60.0)), 0.0);
}`;

function ringTable() {
  const n = 4096, d = new Uint8Array(n * 4); let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const oct = (cells: number) => { const a = Array.from({ length: cells + 1 }, rnd); a[cells] = a[0]; return (u: number) => { const f = u * cells, i = Math.floor(f), t = f - i, k = t * t * (3 - 2 * t); return a[i % cells] * (1 - k) + a[(i + 1) % (cells + 1)] * k; }; };
  const N = [11, 29, 73, 190, 480, 1100].map(oct), F = [16, 47, 128, 320, 900, 1900].map(oct), W = [7, 23, 90].map(oct);
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const gap = (r: number, c: number, w: number) => sm(w * 0.5, w * 0.62, Math.abs(r - c));
  for (let i = 0; i < n; i++) {
    const u = i / n, r = 1.18 + 1.62 * u; let v = 0, f = 0; N.forEach((g, k) => { v += (g(u) - 0.5) * [0.8, 0.7, 0.55, 0.45, 0.35, 0.3][k]; }); F.forEach((g, k) => { f += (g(u) - 0.5) * [0.5, 0.55, 0.55, 0.5, 0.45, 0.4][k]; });
    // inner veil, broad bright ring, dark division, outer ring, thin braided outliers
    let den = 0.10 * sm(1.20, 1.28, r) + 0.30 * sm(1.34, 1.42, r) + 0.38 * sm(1.52, 1.56, r); den *= 1 - 0.90 * sm(2.03, 2.045, r); den += 0.44 * sm(2.12, 2.135, r) * (1 - sm(2.44, 2.452, r));
    den *= Math.max(0.12, 1 + v * 0.95); den *= gap(r, 1.475, 0.016) * gap(r, 1.83, 0.012) * gap(r, 2.36, 0.020) * gap(r, 2.41, 0.006);
    den += 0.40 * Math.exp(-(((r - 2.52) / 0.006) ** 2)) + 0.24 * Math.exp(-(((r - 2.545) / 0.004) ** 2)) + 0.12 * Math.exp(-(((r - 2.68) / 0.03) ** 2));
    const o = i * 4; d[o] = Math.min(255, Math.max(0, den) * 255); d[o + 1] = Math.min(255, Math.max(0, 0.5 + f * 0.62) * 255); d[o + 2] = Math.min(255, Math.max(0, 0.30 + 0.5 * W[0](u) * 0.7 + 0.35 * W[1](u) + 0.25 * W[2](u)) * 255); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function createSky(ctx: EnvContext) {
  const r = ctx.renderer, low = ctx.quality === 'low';
  const cam = new THREE.Camera(); (cam as unknown as { _reversedDepth: boolean })._reversedDepth = r.capabilities.reversedDepthBuffer; const sc = new THREE.Scene(), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; sc.add(quad);
  const bake = (w: number, h: number, frag: string) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, anisotropy: 8 });
    const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    const old = r.getRenderTarget(); quad.material = m; r.setRenderTarget(rt); r.render(sc, cam); r.setRenderTarget(old); m.dispose(); return rt;
  };
  const planet = bake(low ? 2048 : 4096, low ? 1024 : 2048, BAKE_PLANET), dust = bake(1024, 512, BAKE_DUST), ring = ringTable();
  tri.dispose();
  const dist = 1 / Math.sin(PLANET_R), C = PLANET.clone().multiplyScalar(dist);
  // longitude pi of the map looks at us
  const X = C.clone().addScaledVector(RING_N, -C.dot(RING_N)).normalize();
  const mat = new THREE.ShaderMaterial({ name: 'periSky', vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: { tPlanet: { value: planet.texture }, tDust: { value: dust.texture }, tRing: { value: ring }, uS: { value: SUN.clone() }, uC: { value: C }, uN: { value: RING_N.clone() }, uAxisX: { value: new THREE.Vector4(X.x, X.y, X.z, 0) } } });
  const geo = new THREE.SphereGeometry(1000, 48, 24), mesh = new THREE.Mesh(geo, mat); mesh.name = 'sky'; mesh.frustumCulled = false;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); planet.dispose(); dust.dispose(); ring.dispose(); } };
}
