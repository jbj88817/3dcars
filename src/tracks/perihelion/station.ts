/**
 * The two materials everything solid is made of, both patched MeshStandardMaterials so light, shadows, reflections and effect lights just work.
 * Station: vertex colour = (baked AO, material id, parameter), uv in metres. Rock: triplanar regolith with ore veins.
 * Neither uses fog; a thin glow of dust towards the star separates near from far.
 */
import * as THREE from 'three';
import { HAZE, SUN } from './space';

export interface StationMaps { hull: THREE.Texture; foil: THREE.Texture; rock: THREE.Texture; signs: THREE.Texture }

const DUST = /* glsl */`
${HAZE}vec3 periDust(vec3 c, vec3 P) {
  vec3 v = P - cameraPosition; float L = length(v), s = max(dot(v / L, periSun), 0.0), f = 1.0 - exp(-L * 0.000105);
  return mix(c, HAZE(s) + vec3(0.030, 0.012, 0.009), f);
}`;
const PARS = /* glsl */`
varying vec4 vCol4; varying vec2 vUvM; varying float vInst; varying float vPic; varying vec3 vW;
uniform sampler2D tHull, tFoil, tSigns; uniform float uTime; uniform vec3 periSun;
float ph(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ph1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
// one room behind a window: walls, ceiling light, furniture and sometimes somebody standing there
vec3 room(vec2 uv, vec3 V, float lit, float seed) {
  const vec3 S = vec3(3.6, 3.1, 4.2); vec2 q = uv / S.xy, id = floor(q), f = fract(q); float h = ph(id + seed * 37.0), h2 = ph(id * 1.7 + 11.0 + seed * 13.0), h3 = ph(id * 2.3 + 5.0);
  float aa = max(fwidth(q.x), fwidth(q.y)), on = step(1.0 - lit * 0.95, h);
  vec3 tone = mix(vec3(1.0, 0.63, 0.32), vec3(1.0, 0.84, 0.62), h2); tone = mix(tone, vec3(0.62, 0.80, 1.0), step(0.90, h3)); float power = mix(0.22, 1.25, h3 * h3) * on + 0.012;
  vec3 far = tone * power * 0.50; if (aa > 0.55) return far;
  vec3 d = -V; d.z = min(d.z, -0.05); vec3 p = vec3(f * S.xy, 0.0), t3 = vec3((d.x > 0.0 ? S.x - p.x : -p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), (d.y > 0.0 ? S.y - p.y : -p.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y), -S.z / d.z);
  float t = min(t3.x, min(t3.y, t3.z)); vec3 hp = p + d * t; float z = -hp.z / S.z; vec3 c;
  if (t == t3.y) c = d.y > 0.0 ? vec3(0.55) + 2.6 * smoothstep(0.13, 0.10, abs(hp.x / S.x - 0.5)) * step(0.12, z) * step(z, 0.86) : vec3(0.20, 0.17, 0.15);
  else if (t == t3.z) { vec2 w = hp.xy; float col = floor(w.x / 0.9), sh = step(w.y, 0.7 + 1.5 * ph(vec2(col, id.x + id.y * 7.0))); c = mix(vec3(0.62), vec3(0.22, 0.20, 0.20) + 0.25 * ph(vec2(col, h * 90.0)), sh * step(0.35, h2)); }
  else c = vec3(0.46) * (0.8 + 0.4 * step(0.5, fract(hp.z * 0.7)));
  c *= mix(1.0, 0.55, z);
  float tp = 1.3 / -d.z; vec2 pp = p.xy + d.xy * tp; float who = step(0.62, ph(id + 3.7)); // people and tables near the glass
  if (tp < t) { float px = S.x * (0.25 + 0.5 * h2) + 0.25 * sin(uTime * 0.3 + h * 40.0); float b = max(smoothstep(0.24, 0.20, abs(pp.x - px)) * step(pp.y, 1.42), smoothstep(0.15, 0.12, length(pp - vec2(px, 1.62)))); b = max(b * who, step(pp.y, 0.75) * step(0.5, h3) * step(abs(pp.x - S.x * 0.6), 0.8)); c = mix(c, vec3(0.05), b); }
  float blind = step(ph(id + 21.0), 0.22) * step(f.y, 0.98) * step(ph(id + 8.0) * 0.8, f.y); c = mix(c, vec3(0.75) * (0.7 + 0.3 * step(0.5, fract(uv.y * 9.0))), blind * 0.9);
  float mul = smoothstep(0.0, 0.02 + aa, min(f.x, 1.0 - f.x) - 0.025);
  return mix(tone * power * c * 1.15 * mix(0.1, 1.0, mul), far, smoothstep(0.25, 0.55, aa));
}
${DUST}
`;

const BODY = /* glsl */`
float sRough = 0.5, sMetal = 0.0, sAO = vCol4.r; vec3 sAlb = vec3(0.5), sEm = vec3(0.0); vec2 sSl = vec2(0.0);
{
  int id = int(vCol4.g * 255.0 + 0.5); float par = vCol4.b; vec2 uv = vUvM; float dist = length(vViewPosition), near = 1.0 / (1.0 + dist * 0.004);
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(uv), duy = dFdy(uv); vec3 Ng = normalize(vNormal);
  vec3 c1 = cross(dpy, Ng), c2 = cross(Ng, dpx), pT = c1 * dux.x + c2 * duy.x, pB = c1 * dux.y + c2 * duy.y; float im = inversesqrt(max(max(dot(pT, pT), dot(pB, pB)), 1e-20)); pT *= im; pB *= im;
  vec3 Vv = normalize(vViewPosition); vec3 Vt = vec3(dot(Vv, pT), dot(Vv, pB), max(dot(Vv, Ng), 0.02));
  if (id <= 4 || id == 9 || id == 15 || id == 17) {
    vec4 d = texture2D(tHull, uv / 16.0), m = texture2D(tHull, uv.yx / 97.0 + 0.37); float tone = d.b * 2.0, big = m.b * 2.0;
    sSl = (d.rg - 0.5) * 2.0; float groove = smoothstep(0.55, 0.30, d.b);
    if (id == 0) {
      vec2 pc = uv / vec2(8.0, 6.0), pi = floor(pc), pf = fract(pc); float h = ph(pi + 3.0), h2 = ph(pi * 1.3 + 17.0);
      sAlb = mix(vec3(0.56, 0.535, 0.49), vec3(0.42, 0.405, 0.385), ph1(vInst * 91.0)) * mix(1.0, tone, 0.95) * mix(1.0, big, 0.75) * (0.86 + 0.28 * h); sRough = 0.40 + 0.28 * d.b;
      sAlb = mix(sAlb, h2 < 0.055 ? vec3(0.46, 0.09, 0.03) : vec3(0.075, 0.078, 0.085), step(h2, 0.13) * step(0.12, pf.y) * step(pf.y, 0.12 + 0.35 * h) * step(0.06, pf.x) * step(pf.x, 0.94) * 0.92); // painted bands and dark service panels
      sAlb *= mix(1.0, 0.72 + 0.28 * smoothstep(0.0, 0.5, sAO), 0.8);
    }
    else if (id == 1) { sAlb = vec3(0.060, 0.062, 0.070) * mix(0.6, tone, 0.9) * (0.7 + 0.6 * m.b); sRough = 0.42; sMetal = 0.25; }
    else if (id == 2) { vec4 fo = texture2D(tFoil, uv / 3.0), f2 = texture2D(tFoil, uv.yx / 7.3); sSl = (fo.rg - 0.5) * 1.7 + (f2.rg - 0.5) * 1.1; sAlb = mix(vec3(0.95, 0.56, 0.20), vec3(1.0, 0.74, 0.38), fo.b) * (0.55 + 0.9 * f2.b); sRough = 0.30; sMetal = 1.0; }
    else if (id == 3) { sAlb = vec3(0.56, 0.55, 0.54) * mix(0.8, tone, 0.5); sRough = 0.36 + 0.2 * (1.0 - d.b); sMetal = 0.9; sSl *= 0.5; }
    else if (id == 4) { sAlb = vec3(0.60, 0.105, 0.035) * mix(1.0, tone, 0.6) * mix(1.0, big, 0.3); sRough = 0.44; }
    else if (id == 9) { vec2 q = uv / vec2(2.8, 5.6), qf = abs(fract(q) - 0.5), aw = fwidth(q); float h = ph(floor(q)), seam = max(smoothstep(0.455 - aw.x, 0.475, qf.x), smoothstep(0.475 - aw.y, 0.488, qf.y)), tube = abs(fract(uv.x * 1.43) - 0.5) * 2.0, w = 1.0 / (1.0 + fwidth(uv.x) * 6.0);
      sSl = vec2((fract(uv.x * 1.43) - 0.5) * 0.9 * w, 0.0); sAlb = vec3(0.25, 0.235, 0.225) * (0.6 + 0.6 * h) * mix(1.0, 0.55 + 0.6 * tube, w); sAlb = mix(sAlb, vec3(0.05), seam); sRough = 0.36; sMetal = 0.35; sEm = vec3(0.60, 0.075, 0.016) * (0.05 + 0.22 * pow(1.0 - par, 2.0) * h) * (1.0 - seam); }
    else if (id == 17) { float st = smoothstep(-0.05, 0.05, abs(fract((uv.x + uv.y) / 1.6) - 0.5) - 0.25); sAlb = mix(vec3(0.03), vec3(0.85, 0.42, 0.05), st) * mix(0.7, tone, 0.5); }
    else sAlb = vec3(0.25);
  } else if (id == 5) { sAlb = vec3(0.012, 0.013, 0.016); sRough = 0.10; sEm = room(uv, Vt, par, vInst) * 1.35; }
  else if (id == 6) { float r = fract(uv.y / 46.0 - uTime * 1.1); sAlb = vec3(0.02); sEm = vec3(0.13, 0.52, 1.0) * (2.4 + 4.0 * r * r * r * r); }
  else if (id == 7) { sAlb = vec3(0.1); sEm = vec3(1.0, 0.62, 0.27) * 3.6; }
  else if (id == 8) { vec2 g = uv / vec2(1.3, 0.65), gf = abs(fract(g) - 0.5), aw = fwidth(g); float ln = max(smoothstep(0.47 - aw.x, 0.485, gf.x), smoothstep(0.455 - aw.y, 0.48, gf.y)) * (1.0 - smoothstep(0.3, 1.0, max(aw.x, aw.y))) + 0.06 * smoothstep(0.3, 1.0, max(aw.x, aw.y)); float h = ph(floor(g) + vInst * 9.0);
    sAlb = mix(mix(vec3(0.010, 0.013, 0.034), vec3(0.030, 0.020, 0.040), h), vec3(0.75, 0.46, 0.18), ln * 0.8); sRough = 0.16 + 0.2 * ln; sMetal = 0.5 * ln; sSl = (vec2(h, ph(floor(g) + 5.0)) - 0.5) * 0.02; }
  else if (id == 10) { float bl = step(fract(uTime * 0.62 + vInst * 7.0), 0.10); sAlb = vec3(0.2, 0.01, 0.01); sEm = vec3(1.0, 0.07, 0.03) * mix(0.5 + 16.0 * bl, 5.0, par); }
  else if (id == 11) { sAlb = mix(vec3(0.010, 0.012, 0.015), vec3(0.02, 0.09, 0.10), step(0.35, par) * step(par, 0.45)); sRough = 0.06; sSl = vec2(sin(uv.y * 1.7 + uTime), cos(uv.x * 1.3 + uTime * 1.2)) * 0.03 * step(0.35, par) * step(par, 0.45); }
  else if (id == 12) { // terraces: crop rows, lawns, flower beds between narrow paths; par > 0.1 = crowns of trees and hedges
    vec4 r1 = texture2D(tFoil, uv / 6.0), r2 = texture2D(tFoil, uv.yx / 1.9); vec3 g;
    if (par < 0.1) { vec2 q = uv / vec2(11.0, 6.5) + vec2(0.0, 0.5), k = floor(q), f = fract(q); float h = ph(k + 2.0), h2 = ph(k * 1.7 + 9.0), wv = 1.0 / (1.0 + fwidth(uv.y) * 5.0), row = 0.5 + 0.5 * sin(uv.y * (h2 < 0.5 ? 6.3 : 4.2)), path = max(step(f.x, 0.06), step(f.y, 0.09));
      g = mix(vec3(0.026, 0.060, 0.012), vec3(0.075, 0.105, 0.020), h2); g = h < 0.45 ? mix(vec3(0.050, 0.034, 0.020), g * 1.3, mix(0.6, row, wv)) : h < 0.53 ? mix(g, h2 < 0.5 ? vec3(0.36, 0.18, 0.03) : vec3(0.24, 0.05, 0.02), step(0.56, r2.b) * 0.7 * row) : g * (0.7 + 0.8 * r1.b); g = mix(g * (0.6 + 0.8 * r2.b), vec3(0.20, 0.175, 0.14), path); }
    else { sSl = ((r1.rg - 0.5) * 1.2 + (r2.rg - 0.5) * 2.2) * 1.3; g = mix(vec3(0.020, 0.052, 0.012), vec3(0.090, 0.112, 0.020), par); if (par > 0.88) g = vec3(0.22, 0.085, 0.012); g *= 0.35 + 1.3 * r2.b * r1.b * 2.0; }
    sAlb = g * 1.25; sRough = 0.82; sEm = g * vec3(1.0, 0.86, 0.62) * (0.25 + 0.75 * sAO) * 1.15; }
  else if (id == 13) { vec2 s = uv; if (par > 0.5) { float k = floor(vPic + 0.5); s = vec2((mod(k, 2.0) + uv.x) * 0.5, (floor(k / 2.0) + uv.y) * (0.875 / 6.0)); } vec3 pic = texture2D(tSigns, s).rgb; float scan = 0.88 + 0.12 * sin(uv.y * 210.0); sAlb = vec3(0.02); sRough = 0.25; sEm = pic * pic * 1.9 * mix(1.0, scan, near); }
  else if (id == 14) { // spectators: one person per 0.58 m, jittered, some seats empty, some on their feet
    float gx = uv.x / 0.58, k = floor(gx), r = vInst * 77.0 + floor(par * 9.0 + 0.5) * 3.0, h = ph(vec2(k, r)), h2 = ph(vec2(k, r + 4.0)), h3 = ph(vec2(k, r + 9.0)), aw = fwidth(gx);
    float up = step(0.72, h2) * abs(sin(uTime * (2.2 + 2.5 * h) + h3 * 30.0)) * 0.10; vec2 q = vec2((fract(gx) - 0.5) * 0.58 + (h3 - 0.5) * 0.10, uv.y - up - 0.10 * h); float e = 0.012 + aw * 0.4;
    float torso = smoothstep(e, -e, max(length(vec2(q.x, max(q.y - 0.66, 0.0) * 1.15)) - 0.215, q.y - 0.95)), hd = length((q - vec2(0.0, 1.02)) * vec2(1.12, 0.92)) - 0.112, head = smoothstep(e, -e, hd), arm = step(0.84, h) * smoothstep(e, -e, abs(abs(q.x) - 0.17 - max(q.y - 0.8, 0.0) * 0.25) - 0.04) * step(0.6, q.y) * step(q.y, 1.32);
    float seat = step(0.08, h3); vec3 cl = h < 0.24 ? vec3(0.42, 0.065, 0.028) : h < 0.40 ? vec3(0.50, 0.47, 0.42) : h < 0.52 ? vec3(0.52, 0.27, 0.06) : h < 0.62 ? vec3(0.06, 0.13, 0.28) : h < 0.82 ? vec3(0.055, 0.055, 0.062) : vec3(0.19, 0.17, 0.15); vec3 skin = mix(vec3(0.42, 0.25, 0.165), vec3(0.12, 0.065, 0.042), h2);
    vec3 c = vec3(0.016, 0.015, 0.016); c = mix(c, cl * (0.55 + 0.6 * smoothstep(0.35, 0.9, q.y)), max(torso, arm) * seat); c = mix(c, q.y + 0.35 * abs(q.x) > 1.055 ? vec3(0.035, 0.024, 0.018) * (1.0 + 3.0 * step(0.8, h3)) : skin, head * seat); sSl = vec2(q.x * 3.0 * max(torso, head), 0.0) * seat;
    sAlb = mix(c, vec3(0.105, 0.078, 0.062) * (0.7 + 0.6 * ph(vec2(floor(k / 3.0), r))), smoothstep(0.45, 1.2, aw)); sRough = 0.92;
    float fl = step(0.9994, ph(vec2(k + floor(uTime * 9.0) * 3.0, r))); sEm = vec3(0.9, 0.95, 1.0) * fl * 26.0 * head; }
  else if (id == 16) { sAlb = vec3(0.5); sEm = vec3(1.0, 0.90, 0.74) * 13.0; }
  else if (id == 18) { vec4 d = texture2D(tHull, uv / 7.0); sSl = (d.rg - 0.5) * 1.2; sAlb = mix(vec3(0.21, 0.18, 0.145), vec3(0.13, 0.095, 0.07), texture2D(tFoil, uv / 9.0).b) * (0.6 + 0.8 * d.b); sRough = 0.85; sEm = sAlb * 0.35; }
  else { vec2 s = vec2((1.0 + uv.x) * 0.5, (5.0 + uv.y) * (0.875 / 6.0)); vec3 pic = texture2D(tSigns, s).rgb; float w = pow(fract(uv.y - uTime * 0.12), 12.0); sAlb = vec3(0.02); sEm = pic * pic * 1.7 + vec3(0.1, 0.4, 0.9) * w * 0.25; }
  sSl *= mix(1.0, near, 0.7);
  if (dot(sSl, sSl) > 1e-7) periN = normalize(normalize(vNormal) + (pT * sSl.x + pB * sSl.y) * 1.0); else periN = normalize(vNormal);
}
diffuseColor.rgb = sAlb * mix(0.72, 1.0, sAO);
`;

const ROCK_BODY = /* glsl */`
float sRough = 0.92, sMetal = 0.0, sAO = vCol4.r; vec3 sEm = vec3(0.0);
{
  vec3 P = vObj, N = normalize(vObjN), w = pow(abs(N), vec3(4.0)); w /= w.x + w.y + w.z; float dist = length(vViewPosition);
  vec3 tx = texture2D(tRock, P.zy / 38.0).rgb, ty = texture2D(tRock, P.xz / 38.0).rgb, tz = texture2D(tRock, P.xy / 38.0).rgb;
  vec3 qx = texture2D(tRock, P.zy / 7.0).rgb, qy = texture2D(tRock, P.xz / 7.0).rgb, qz = texture2D(tRock, P.xy / 7.0).rgb; float dt = 1.0 / (1.0 + dist * 0.012);
  float tone = dot(vec3(tx.b, ty.b, tz.b), w), fine = dot(vec3(qx.b, qy.b, qz.b), w);
  vec2 a = (tx.rg - 0.5) * 1.5 + (qx.rg - 0.5) * 1.3 * dt, b = (ty.rg - 0.5) * 1.5 + (qy.rg - 0.5) * 1.3 * dt, c = (tz.rg - 0.5) * 1.5 + (qz.rg - 0.5) * 1.3 * dt;
  vec3 n = normalize(N + vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z);
  { float cut = vCol4.b * step(0.55, vCol4.b) / (1.0 + dist * 0.03), g = P.y * 5.2 + 0.6 * tone; n = normalize(n + vec3(0.0, cos(g) * 0.42 * cut * (1.0 - abs(N.y)), 0.0)); } // drill rows on the quarry faces
  periN = normalize(mat3(viewMatrix) * (vObjM * n));
  vec3 base = mix(vec3(0.120, 0.108, 0.102), vec3(0.315, 0.285, 0.258), clamp(tone * 1.3 - 0.15, 0.0, 1.0)) * (0.62 + 0.76 * fine);
  float strata = sin(P.y * 0.55 + tone * 9.0 + P.x * 0.03) * 0.5 + 0.5; base *= 0.82 + 0.3 * strata; base = mix(base, vec3(0.30, 0.115, 0.055), smoothstep(0.66, 0.94, strata) * 0.22);
  float vein = smoothstep(0.045, 0.0, abs(tone - 0.50 + 0.03 * sin(P.y * 0.2 + P.x * 0.07))) * smoothstep(0.50, 0.58, fine) * vCol4.b; // native metal, only where people dig
  diffuseColor.rgb = mix(base, vec3(1.0, 0.66, 0.28), vein) * mix(0.55, 1.0, sAO); sMetal = vein; sRough = mix(0.94, 0.34, vein);
  float lamp = vCol4.a * vCol4.a * 4.2; sEm = (mix(base, vec3(1.0, 0.66, 0.28) * 0.6, vein)) * mix(vec3(1.0, 0.36, 0.10), vec3(1.0, 0.80, 0.52), clamp(lamp * 0.7, 0.0, 1.0)) * lamp * (0.45 + 0.55 * clamp(dot(n, N) * 3.0 - 2.0, 0.0, 1.0)) * sAO;
}
`;

function patch(m: THREE.MeshStandardMaterial, u: Record<string, THREE.IUniform>, rock: boolean, tail = '') {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCol; varying vec4 vCol4; varying vec2 vUvM; varying float vInst; varying float vPic; varying vec3 vW; varying vec3 vObj; varying vec3 vObjN; varying mat3 vObjM; uniform float uTime;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vCol4 = aCol; vUvM = uv; mat4 pM = modelMatrix;
        #ifdef USE_INSTANCING
          pM = modelMatrix * instanceMatrix;
        #endif
        #ifdef USE_BATCHING
          pM = modelMatrix * batchingMatrix;
        #endif
        #ifdef USE_BATCHING_COLOR
          vec4 bc = getBatchingColor(getIndirectIndex(gl_DrawID)); vInst = bc.r; vPic = bc.g;
        #else
          vInst = fract(sin(dot(floor(pM[3].xyz * 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453); vPic = 0.0;
        #endif
        vW = (pM * vec4(transformed, 1.0)).xyz; ${rock ? 'vObj = transformed * length(pM[0].xyz); vObjN = objectNormal; vObjM = mat3(pM[0].xyz / length(pM[0].xyz), pM[1].xyz / length(pM[1].xyz), pM[2].xyz / length(pM[2].xyz));' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${rock ? `varying vec4 vCol4; varying vec3 vW; varying vec3 vObj; varying vec3 vObjN; varying mat3 vObjM; uniform sampler2D tRock; uniform vec3 periSun; ${DUST}` : PARS}\nvec3 periN;`)
      .replace('#include <color_fragment>', rock ? ROCK_BODY : BODY).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = periN;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sEm;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= sAO; reflectedLight.indirectSpecular *= mix(0.35, 1.0, sAO); reflectedLight.directDiffuse *= mix(0.75, 1.0, sAO);')
      .replace('#include <opaque_fragment>', `outgoingLight = periDust(outgoingLight, vW);\n${tail}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (rock ? 'periRock' : 'periStation') + tail.length;
}

export function createMaterials(maps: StationMaps, time: THREE.IUniform) {
  const sun = { value: SUN.clone() }, u = { tHull: { value: maps.hull }, tFoil: { value: maps.foil }, tSigns: { value: maps.signs }, uTime: time, periSun: sun };
  const station = new THREE.MeshStandardMaterial({ name: 'periStation' }), rock = new THREE.MeshStandardMaterial({ name: 'periRock', roughness: 1 });
  patch(station, u, false); patch(rock, { tRock: { value: maps.rock }, uTime: time, periSun: sun }, true);
  return { station, rock, dispose() { station.dispose(); rock.dispose(); } };
}
