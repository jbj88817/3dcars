/** The one material of the city: kit pieces carry material ids per vertex, instances carry seed, style, sign cell and accent colour. */
import * as THREE from 'three';
import { VOLUME_GLSL } from './light';
import { MIRROR_GLSL } from './mirror';

export const hex = (s: string) => new THREE.Color(s);
const V = (s: string, k = 1) => { const c = hex(s); return `vec3(${(c.r * k).toFixed(4)}, ${(c.g * k).toFixed(4)}, ${(c.b * k).toFixed(4)})`; };

/** The palette. Orange leads, jade follows, crimson is rare. */
export const PAL = {
  orange: '#ff6a12', amber: '#ff9a35', candle: '#ffb469', ivory: '#ffdfb4', jade: '#12d896', mint: '#7cecc4', crimson: '#ff1a30', steel: '#a9c4e6', ink: '#0b1830',
} as const;

const VERT = /* glsl */`
#include <ag_common>
uniform highp sampler2D uInst;
attribute vec4 _mat;
#ifndef STATIC
attribute float aI;
#endif
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vM; varying vec4 vI; varying vec4 vC; varying vec4 vAlb; varying vec3 vUp;
${''}
vec3 paint(float h) {
  float i = floor(h * 12.0);
  return i < 1.0 ? ${V('#6f716c')} : i < 2.0 ? ${V('#8a6f4e')} : i < 3.0 ? ${V('#4a5f5c')} : i < 4.0 ? ${V('#74503f')} : i < 5.0 ? ${V('#9a9282')} : i < 6.0 ? ${V('#52606e')} :
         i < 7.0 ? ${V('#616850')} : i < 8.0 ? ${V('#80705f')} : i < 9.0 ? ${V('#5b5c62')} : i < 10.0 ? ${V('#8f7f63')} : i < 11.0 ? ${V('#3f5054')} : ${V('#7d7a72')};
}
vec3 cloth(float h) {
  float i = floor(h * 8.0);
  return i < 1.0 ? ${V('#b9341f')} : i < 2.0 ? ${V('#d8cdb6')} : i < 3.0 ? ${V('#2b4a63')} : i < 4.0 ? ${V('#c98b36')} : i < 5.0 ? ${V('#5f7f73')} : i < 6.0 ? ${V('#c9c5bb')} : i < 7.0 ? ${V('#39424d')} : ${V('#d9d2c2')};
}
void main() {
  #ifdef STATIC
  vec4 m0 = vec4(1.0, 0.0, 0.0, 0.0), m1 = vec4(0.0, 1.0, 0.0, 0.0), m2 = vec4(0.0, 0.0, 1.0, 0.0); vI = vec4(0.0, 0.0, 1.0, 0.0); vC = vec4(0.0);
  #else
  int id = int(aI + 0.5); ivec2 b = ivec2((id & 255) * 5, id >> 8);
  vec4 m0 = texelFetch(uInst, b, 0), m1 = texelFetch(uInst, b + ivec2(1, 0), 0), m2 = texelFetch(uInst, b + ivec2(2, 0), 0);
  vI = texelFetch(uInst, b + ivec2(3, 0), 0); vC = texelFetch(uInst, b + ivec2(4, 0), 0);
  #endif
  vM = vec4(_mat.x, _mat.yzw / 255.0); vUv = uv; int m = int(_mat.x + 0.5); float seed = vI.x / 255.0;
  vec3 lp = position, c2 = vec3(m0.x * m0.x + m1.x * m1.x + m2.x * m2.x, m0.y * m0.y + m1.y * m1.y + m2.y * m2.y, m0.z * m0.z + m1.z * m1.z + m2.z * m2.z);
  vec3 nl = normal / c2; vN = normalize(vec3(dot(m0.xyz, nl), dot(m1.xyz, nl), dot(m2.xyz, nl)));
  if (m == 21 && vI.y > 19.5) {                          // stretched unit box: windows keep their size
    float f = floor(uv.x / 8.29 + 0.001), w = abs(normal.x) > 0.5 ? sqrt(c2.z) : sqrt(c2.x);
    vUv = vec2((uv.x - f * 8.3) * w + f * 77.0, uv.y * sqrt(c2.y));
  }
  #ifdef MOVE                                             // rows: start xyz + yaw cos/sin, length, speed, phase, bob
    vec3 dir = vec3(m0.x, m1.x, m2.x); float t = mod(vI.z + agTime.x * vI.w, m0.w), k = m1.w;
    float cs = dir.x, sn = -dir.z; vec3 q = vec3(cs * lp.x + sn * lp.z, lp.y, -sn * lp.x + cs * lp.z) * k; vN = normalize(vec3(cs * normal.x + sn * normal.z, normal.y, -sn * normal.x + cs * normal.z));
    vP = vec3(m0.y, m1.y, m2.y) + dir * t + q + vec3(0.0, sin(agTime.x * 0.7 + vI.x) * m2.w, 0.0); vI.zw = vec2(1.0, 0.0);
  #else
    if (m == 8 || m == 17) { float a = agTime.x * 1.3 + vI.x + position.x * 0.4; lp.z += sin(a) * 0.05 * smoothstep(0.0, -2.0, lp.y - 1.0) + (m == 8 ? sin(a * 2.3 + lp.y * 3.0) * 0.02 : 0.0); }
    vP = vec3(dot(m0, vec4(lp, 1.0)), dot(m1, vec4(lp, 1.0)), dot(m2, vec4(lp, 1.0)));
  #endif
  #ifdef MOVE
  vUp = vec3(0.0, 1.0, 0.0);
  #else
  vUp = normalize(vec3(m0.y, m1.y, m2.y));
  #endif
  // base colour and gloss per material
  vec3 a = ${V('#55585c')}; float g = 0.0, p1 = _mat.z / 255.0;
  if (m == 0) a = paint(fract(seed * 7.13 + 0.03)) * 0.78;
  else if (m == 1) a = mix(paint(fract(seed * 7.13 + 0.03)), ${V('#8d8d88')}, 0.6);
  else if (m == 2) a = ${V('#2b2f34')};
  else if (m == 3) a = mix(${V('#1f5a4c')}, ${V('#39434a')}, step(0.45, fract(p1 * 3.7 + seed * 3.1)));
  else if (m == 4) a = mix(${V('#5a524a')}, paint(fract(p1 * 5.1 + seed * 3.7)), 0.6);
  else if (m == 8) a = cloth(fract(p1 + seed * 5.3));
  else if (m == 10) a = p1 > 0.98 ? ${V('#c9a58c')} : mix(${V('#1d3a1c')}, ${V('#3f5a2a')}, p1);
  else if (m == 11) a = ${V('#101215')};
  else if (m == 12) a = mix(${V('#3b4a4c')}, ${V('#6b5a48')}, step(0.5, fract(seed * 3.3)));
  else if (m == 13) a = ${V('#6a130d')};
  else if (m == 15) a = ${V('#34373b')};
  else if (m == 16) a = ${V('#17191c')};
  else if (m == 18) a = cloth(fract(p1 * 1.7 + seed * 9.1)) * 0.35 + 0.004;
  else if (m == 19) a = mix(${V('#b9b5aa')}, vC.rgb, vC.a > 0.0 && p1 > 0.7 ? 0.8 : 0.0);
  else if (m == 22) a = ${V('#8d6a35')};
  else if (m == 24) a = ${V('#6c6d6c')};
  else if (m == 25) a = ${V('#8f979f')};
  else if (m == 26) a = ${V('#7d9490')};
  else if (m == 30) a = ${V('#5d5f63')};
  else if (m == 31) a = mix(${V('#8a5a3e')}, ${V('#c49a78')}, fract(seed * 11.0));
  g = m == 5 ? 0.8 : m == 12 ? 0.55 : m == 13 ? 0.62 : m == 25 ? 0.5 : m == 15 ? 0.5 : m == 11 ? 0.35 : m == 2 || m == 22 || m == 19 ? 0.22 : 0.08;
  vAlb = vec4(a, g);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;

const FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
${VOLUME_GLSL}
${MIRROR_GLSL}
uniform sampler2D agNoiseTex, agRipple, uSigns, uRooms; uniform float uFlash, uStart; uniform vec4 uPlaza;
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vM; varying vec4 vI; varying vec4 vC; varying vec4 vAlb; varying vec3 vUp;
const vec3 ORANGE = ${V(PAL.orange)}, AMBER = ${V(PAL.amber)}, CANDLE = ${V(PAL.candle)}, IVORY = ${V(PAL.ivory)}, JADE = ${V(PAL.jade)}, MINT = ${V(PAL.mint)}, CRIMSON = ${V(PAL.crimson)}, STEEL = ${V(PAL.steel)};

vec3 lampColor(float p) { int k = int(p * 255.0 + 0.5); return k == 0 ? AMBER : k == 1 ? mix(IVORY, MINT, 0.4) : k == 2 ? JADE : k == 3 ? CRIMSON : k == 4 ? CANDLE : k == 5 ? mix(AMBER, IVORY, 0.45) : JADE; }

// room pictures: 8 x 4 tiles, drawn from the front with the back wall at half size
vec3 room(vec2 cell, vec3 d, float tile, float lod) {
  vec3 pos = vec3(cell * 2.0 - 1.0, -1.0), dir = vec3(d.x, d.y * 1.2, max(-d.z, 0.02) * 1.7);
  vec3 inv = 1.0 / dir, k = abs(inv) - pos * inv; float t = min(min(k.x, k.y), k.z); pos += t * dir;
  float z = clamp(pos.z * 0.5 + 0.5, 0.0, 1.0), rz = z + 1.0; z = (1.0 - 1.0 / rz) * 2.0;
  vec2 u = pos.xy * mix(1.0, 0.5, z) * 0.5 + 0.5; u = clamp(u, 0.012, 0.988);
  vec2 o = vec2(mod(tile, 8.0), 3.0 - floor(tile / 8.0)); vec3 c = textureLod(uRooms, (o + u) / vec2(8.0, 4.0), lod).rgb; return c * c * 2.2;
}
vec4 signRect(float c) {                                   // 0-31 blades 1:4, 32-47 banners 4:1, 48-63 squares
  if (c < 32.0) { float i = mod(c, 16.0), j = floor(c / 16.0); return vec4(i / 16.0, 1.0 - (j + 1.0) * 0.25, (i + 1.0) / 16.0, 1.0 - j * 0.25); }
  if (c < 48.0) { c -= 32.0; float i = mod(c, 4.0), j = floor(c / 4.0); return vec4(i * 0.25, 0.5 - (j + 1.0) / 16.0, (i + 1.0) * 0.25, 0.5 - j / 16.0); }
  c -= 48.0; float i = mod(c, 8.0), j = floor(c / 8.0); return vec4(i * 0.125, 0.25 - (j + 1.0) * 0.125, (i + 1.0) * 0.125, 0.25 - j * 0.125);
}
vec3 signSdf(float cell, vec2 u) { vec4 r = signRect(cell); u = clamp(u, 0.01, 0.99); return texture2D(uSigns, mix(r.xy, r.zw, u), -0.5).rgb; }

vec3 signGlow(vec2 u, out vec3 alb) {
  float seed = vI.x / 255.0; int st = int(vI.y + 0.5); vec3 c = vC.rgb; float on = 1.0, h = agHash11(vI.x * 7.3 + vI.w);
  if (h > 0.94) { float t = floor(agTime.x * 11.0 + seed * 90.0); on = agHash11(t) > 0.3 + 0.5 * step(0.5, sin(agTime.x * 0.8 + seed * 40.0)) ? 1.0 : 0.25; }
  vec3 s = signSdf(vI.w, u); float w = max(fwidth(u.x), fwidth(u.y)) * 3.0 + 0.012; alb = vec3(0.012);
  float frame = smoothstep(0.5 - w, 0.5 + w, s.g);
  if (st == 0) {                                            // tubes
    float d = abs(s.r - 0.5), tube = smoothstep(0.075 + w, 0.075 - w * 0.6, d), core = smoothstep(0.03 + w, 0.0, d), halo = exp(-d * 9.0) * smoothstep(0.0, 0.25, s.r) * 0.5 + s.b * 0.22;
    return (c * (tube * 3.6 + halo) + mix(c, vec3(1.0), 0.55) * core * 2.6 + c * frame * 1.6) * vC.a * on;
  }
  float ink = smoothstep(0.5 - w, 0.5 + w, s.r);
  if (st == 1) {                                            // light box
    float grad = 0.72 + 0.28 * smoothstep(0.0, 0.35, min(min(u.x, 1.0 - u.x) * 3.0, min(u.y, 1.0 - u.y) * 3.0));
    vec2 pq = vI.w < 32.0 ? vec2(1.0, 4.0) : vI.w < 48.0 ? vec2(4.0, 1.0) : vec2(2.0); float tb = 0.80 + 0.26 * cos((vI.w < 32.0 ? u.x * 2.0 : u.y * 3.0) * 6.2832 + 3.1416); vec2 jn = abs(fract(u * pq) - 0.5), jw = fwidth(u * pq); float joint = smoothstep(0.5 - jw.x * 1.5 - 0.004, 0.5, jn.x) * step(0.04, min(u.x, 1.0 - u.x)) + smoothstep(0.5 - jw.y * 1.5 - 0.004, 0.5, jn.y) * step(0.04, min(u.y, 1.0 - u.y)); float dirt = texture2D(agNoiseTex, u * vec2(0.6, 0.3) + seed).g;
    vec3 bg = c * grad * tb * (0.62 + 0.6 * dirt) * (1.0 - 0.45 * min(joint, 1.0)); return mix(bg, mix(vec3(0.02), IVORY * 1.6, step(0.62, h)), max(ink, frame * 0.85)) * vC.a * 1.15 * on;
  }
  if (st == 2) {                                            // dot matrix, scrolls
    vec2 n = vI.w < 32.0 ? vec2(18.0, 72.0) : vI.w < 48.0 ? vec2(96.0, 24.0) : vec2(48.0);
    vec2 g = u * n, q = (floor(g) + 0.5) / n; if (vI.w >= 32.0 && vI.w < 48.0) q.x = fract(q.x + floor(agTime.x * 9.0) / n.x * 0.5); else if (vI.w < 32.0) q.y = fract(q.y - floor(agTime.x * 7.0) / n.y * 0.5);
    float v = smoothstep(0.44, 0.56, signSdf(vI.w, q).r), dot_ = smoothstep(0.46, 0.3, length(fract(g) - 0.5)), f = clamp(1.6 - fwidth(g.x) * 1.3, 0.0, 1.0);
    return c * (v * mix(0.5, dot_ * 1.9, f) * 1.9 + 0.035) * vC.a * on;
  }
  alb = mix(c * 0.35, vec3(0.6, 0.55, 0.45), ink); return vec3(0.0);     // paint
}

// flat building windows; far away the pattern turns into its average
vec3 grid(vec3 rd, vec3 T, vec3 N, int st, float br, float dist, inout vec3 alb, inout float gloss) {
  vec2 cell = st == 8 ? vec2(9.0, 6.6) : st == 1 ? vec2(2.0, 3.3) : st == 9 ? vec2(4.0, 7.0) : st == 3 ? vec2(3.0, 9.9) : st == 2 ? vec2(2.4, 3.3) : vec2(3.0, 3.3);
  float seed = floor(vI.x), bs = seed * 1.37; vec2 g = vUv / cell, id = floor(g), f = fract(g); vec2 fw = fwidth(g); float far = smoothstep(0.35, 1.1, max(fw.x, fw.y));
  vec2 lo = st == 1 ? vec2(0.03, 0.22) : st == 2 ? vec2(0.27, 0.3) : st == 3 ? vec2(0.36, 0.1) : st == 8 ? vec2(0.08, 0.18) : vec2(0.14, 0.26), hi = st == 1 ? vec2(0.97, 0.86) : st == 2 ? vec2(0.73, 0.76) : st == 3 ? vec2(0.64, 0.9) : st == 8 ? vec2(0.92, 0.8) : vec2(0.86, 0.8);
  vec2 e = fw * 0.7 + 0.004; vec2 a = smoothstep(lo - e, lo + e, f) * (1.0 - smoothstep(hi - e, hi + e, f)); float win = a.x * a.y;
  vec2 bl = floor(id / (st == 8 ? vec2(3.0, 5.0) : vec2(3.0, 4.0))); float cl = agHash21(bl + bs), h = agHash21(id + bs * 3.1 + 11.0), floorOn = agHash21(vec2(id.y, bs + 5.0));
  float dens = (st == 1 ? 0.16 + 0.75 * step(0.72, floorOn) : st == 8 ? 0.42 : st == 9 ? 0.85 : 0.26) * (0.10 + 1.9 * cl * cl) * br * 1.7;
  float on = step(h, dens), v = 0.45 + 1.1 * fract(h * 37.0);
  float tone = agHash21(id * 1.7 + bs); vec3 col = st == 1 ? mix(STEEL, IVORY, step(0.6, floorOn)) * 0.75 : tone < 0.6 ? CANDLE : tone < 0.82 ? IVORY : tone < 0.93 ? mix(MINT, STEEL, 0.6) : AMBER;
  float area = (hi.x - lo.x) * (hi.y - lo.y); vec3 avgCol = st == 1 ? mix(STEEL, IVORY, 0.4) * 0.7 : mix(CANDLE, STEEL, 0.18);
  vec3 near_ = col * on * v * win; vec3 avg = avgCol * min(dens, 1.0) * 0.95 * area * (0.6 + 0.8 * agHash21(floor(id / 2.0) + bs));
  alb = mix(alb * paintTone(seed), vec3(0.01, 0.014, 0.02), win * (1.0 - far)); float nf = (1.0 - far) * smoothstep(230.0, 90.0, dist), lines = smoothstep(0.06, 0.02, min(f.y, 1.0 - f.y)); alb *= 1.0 - 0.4 * lines * (1.0 - far); gloss = win * 0.6 * (1.0 - far);
  if (nf > 0.0 && st != 1) {                                // concrete that has seen weather: stained sills, slab edges, joints, the odd air-con box and its shadow
    float ww = agHash21(id * 2.3 + bs + 3.0), run = texture2D(agNoiseTex, vec2(vUv.x * 0.31 + bs, vUv.y * 0.03)).b, blot = texture2D(agNoiseTex, vUv * 0.021 + bs).g, k = 1.0 - win; vec2 am = (lo + hi) * 0.5;
    float under = smoothstep(lo.x - 0.03, lo.x + 0.03, f.x) * smoothstep(hi.x + 0.03, hi.x - 0.03, f.x) * step(f.y, lo.y) * smoothstep(0.0, lo.y, f.y), sill = smoothstep(0.02, 0.008, abs(f.y - lo.y + 0.018)) * step(lo.x - 0.05, f.x) * step(f.x, hi.x + 0.05), head = smoothstep(0.03, 0.0, abs(f.y - hi.y - 0.02)) * step(lo.x, f.x) * step(f.x, hi.x);
    float m1 = (0.62 + 0.75 * blot) * (1.0 - 0.5 * under * smoothstep(0.35, 0.75, run)) * (1.0 - 0.32 * smoothstep(0.5, 0.8, run)) * (1.0 + 0.75 * sill) * (1.0 - 0.55 * head); if (ww > 0.55) { vec2 q = (f - vec2(ww > 0.8 ? hi.x - 0.13 : lo.x + 0.13, lo.y * 0.42)) * cell; float bx = step(max(abs(q.x) - 0.42, abs(q.y) - 0.29), 0.0), sh = step(max(abs(q.x - 0.1) - 0.46, abs(q.y + 0.13) - 0.34), 0.0), fan = smoothstep(0.24, 0.21, length(q - vec2(0.12, 0.0))); m1 = mix(m1 * (1.0 - 0.6 * sh), 2.1 * (1.0 - 0.75 * fan), bx); }
    alb *= mix(1.0, m1, nf * k); if (ww < 0.10 && st == 0) { vec2 q = vec2(f.x * cell.x, vUv.y); alb *= mix(1.0, 0.45, nf * k * smoothstep(0.09, 0.06, abs(q.x - 0.14))); }
  }
  if (dist < 130.0 && on > 0.5 && win > 0.01 && st != 1 && st != 3) { // close enough to look in
    vec2 q = clamp((f - lo) / (hi - lo), 0.0, 1.0); vec3 Up = normalize(vUp); vec3 rm = room(q, vec3(dot(rd, T), dot(rd, Up), dot(rd, N)), floor(fract(h * 53.0) * 16.0), clamp(log2(dist * 0.05), 0.0, 5.0)); float cu = fract(h * 17.0), drape = cu < 0.4 ? step(abs(q.x - 0.5), 0.5 - 0.30 * fract(h * 29.0) - 0.05) : cu < 0.6 ? step(q.y, 0.35 + 0.6 * fract(h * 29.0)) : 1.0, bar = smoothstep(0.012, 0.022, abs(q.x - 0.5)) * smoothstep(0.015, 0.03, abs(q.y - 0.72));
    vec3 ro = mix(col * (0.30 + 0.12 * sin(q.x * 70.0)), rm * col * 1.9, drape) * (0.25 + 0.75 * bar) * win; near_ = mix(near_, ro, smoothstep(130.0, 85.0, dist)); if (dist < 85.0) { return ro * 1.25 * (1.0 - far) + avg * far * 1.25; }
  }
  if (dist < 260.0 && win > 0.01) {                         // a little depth behind the pane
    vec2 q = clamp((f - lo) / (hi - lo), 0.0, 1.0); float up = q.y + dot(rd, normalize(vUp)) * 0.6; near_ *= 0.55 + 0.75 * smoothstep(0.2, 1.0, up) + 0.6 * smoothstep(0.1, 0.0, abs(up - 0.95)); if (fract(h * 91.0) > 0.55) near_ *= smoothstep(0.0, 0.08, abs(fract(q.x + h) - 0.5) - 0.1) * 0.5 + 0.5;
  }
  return mix(near_, avg, far) * (st == 8 ? 1.5 : 1.25);
}
void main() {
  int m = int(vM.x + 0.5); vec3 N = normalize(vN), Vv = cameraPosition - vP; float dist = length(Vv); vec3 Vd = Vv / max(dist, 1e-3), rd = -Vd; float ao = vM.y, seed = vI.x / 255.0;
  vec3 alb = vAlb.rgb, em = vec3(0.0); float gloss = vAlb.a, out_ = 0.0; vec3 Up = normalize(vUp), T = abs(dot(N, Up)) > 0.98 ? vec3(1.0, 0.0, 0.0) : normalize(cross(Up, N));
  vec2 wu = abs(N.y) > 0.7 ? vP.xz : vec2(dot(vP, T), vP.y); float nearF = smoothstep(170.0, 60.0, dist);
  if (m == 9) { vec3 a2; em = signGlow(vUv, a2); alb = a2; gloss = 0.35; }
  else if (m == 5) {                                        // panes
    float kind = vM.w * 255.0, pr = vM.z * 255.0; vec2 g = kind > 1.5 && kind < 2.5 ? vec2((vUv.x + 6.0) / 6.0, vUv.y / 4.2) : vec2((vUv.x + 6.0) / 4.0, vUv.y / 3.3); vec2 id = floor(g), f = fract(g);
    float h = agHash21(id * vec2(3.1, 7.7) + vI.x * 1.913 + pr * 0.37), h2 = fract(h * 57.31), h3 = fract(h * 913.7);
    float on = kind < 0.5 ? step(h, 0.36 * vI.z) : kind < 1.5 ? step(agHash21(vec2(id.y, vI.x)), 0.5 * vI.z) * step(h, 0.8) : kind < 2.5 ? step(h, 0.94 * vI.z) : kind < 3.5 ? step(h, 0.55) : 1.0;
    float tile = kind > 1.5 && kind < 2.5 ? 24.0 + floor(h2 * 8.0) : kind > 0.5 && kind < 1.5 ? 16.0 + floor(h2 * 4.0) : floor(h2 * 16.0); if (kind > 2.5) tile = 20.0 + floor(h2 * 4.0);
    vec3 d = vec3(dot(rd, T), dot(rd, Up), dot(rd, N)); float lod = clamp(log2(dist * 0.055), 0.0, 6.0);
    vec3 r = room(f, d, tile, lod); vec3 tint = kind < 0.5 ? (h3 < 0.7 ? CANDLE * 1.25 : h3 < 0.88 ? IVORY : mix(MINT, STEEL, 0.5)) : kind < 1.5 ? mix(STEEL, IVORY, 0.5) : kind < 2.5 ? mix(IVORY, vC.rgb, vC.a > 0.0 ? 0.35 : 0.0) * 1.3 : mix(CANDLE, IVORY, 0.4);
    r *= tint * (kind < 0.5 ? 1.5 : kind > 1.5 && kind < 2.5 ? 0.62 : 1.6); if (kind > 1.5 && kind < 2.5) { float sh = h2 * 6.0; r *= 0.7 + 0.5 * smoothstep(0.35, 1.0, f.y); r = mix(r, r * r * 1.5, 0.5); if (h3 > 0.62) { float bl = step(fract(f.y * 9.0), 0.82) * step(0.52 + 0.3 * fract(sh), f.y); r = mix(r, tint * 0.30 * (0.7 + 0.3 * f.y), bl); } }
    if (kind < 0.5) {                                       // curtains and blinds
      float cv = fract(h * 311.0), cw = 0.12 + 0.75 * fract(h * 77.0); float fold = 0.75 + 0.25 * sin(f.x * 95.0 + h * 40.0);
      float cur = cv < 0.55 ? smoothstep(0.01, 0.0, f.x - cw * 0.5) + smoothstep(-0.01, 0.0, f.x - 1.0 + cw * 0.5) : cv < 0.8 ? step(1.0 - cw, f.y) * (0.7 + 0.3 * step(0.4, fract(f.y * 26.0))) : 0.0;
      r = mix(r, tint * fold * 0.34 * (0.6 + 0.5 * f.y), min(cur, 1.0) * 0.94);
    }
    em = r * on; alb = vec3(0.012, 0.016, 0.02); gloss = 0.75;
  }
  else if (m == 21) { int st = int(vM.z * 255.0 + 0.5); if (st == 20) st = int(vI.w + 0.5); alb = vec3(1.0); em = grid(rd, T, N, st, vM.w * (vI.z > 0.0 ? vI.z : 1.0), dist, alb, gloss); em *= 0.9; }
  else if (m == 6) em = mix(AMBER, vC.rgb, vC.a > 0.0 ? 1.0 : 0.0) * 6.5;
  else if (m == 7) em = (vC.a > 0.0 ? mix(IVORY, STEEL, 0.5) : STEEL) * 5.0;
  else if (m == 23) em = AMBER * 9.0;
  else if (m == 17) { float f = 0.5 + 0.5 * sin(vUv.y * 26.0), fl = 0.88 + 0.12 * sin(agTime.x * 5.0 + vI.x + vM.z * 40.0); vec3 lc = vC.a > 0.0 ? vC.rgb : mix(ORANGE, AMBER, 0.45); float rim = pow(max(dot(N, Vd), 0.0), 0.8); em = mix(lc * lc * 0.7, lc * 1.25 + 0.12, rim) * (0.62 + 0.38 * f) * fl * 2.3; float gy = signSdf(48.0 + floor(vM.z * 15.9), clamp(vec2(vUv.x * 1.6 - floor(vUv.x * 1.6), 0.5 + vUv.y * 0.9), 0.0, 1.0)).r; if (dist < 90.0) em *= 1.0 - 0.75 * smoothstep(0.48, 0.55, gy); }
  else if (m == 20) em = (vC.a > 0.0 ? vC.rgb * vC.a : lampColor(vM.z)) * vM.w * 3.4 * (vM.z * 255.0 > 3.5 && vM.z * 255.0 < 4.5 ? 0.7 + 0.3 * sin(vUv.x * 7.0) * sin(vUv.y * 5.0) : 1.0);
  else if (m == 28) { float t = fract(agTime.x * 0.45 + seed); em = CRIMSON * (0.5 + 9.0 * smoothstep(0.14, 0.0, abs(t - 0.5))); }
  else if (m == 14) em = screen(vUv, int(vM.w * 255.0 + 0.5), int(vM.z * 255.0 + 0.5));
  else {
    vec4 n = texture2D(agNoiseTex, wu * 0.057 + seed * 3.0), n2 = texture2D(agNoiseTex, wu * 0.31 + 0.3);
    if (m == 25) {                                          // rolling stock
      float y = vUv.y, x = vUv.x; float band = smoothstep(1.72, 1.76, y) * smoothstep(2.98, 2.94, y), col = abs(fract((x + 9.75) / 4.875) - 0.5) * 4.875; float door = smoothstep(0.78, 0.74, col), post = smoothstep(0.05, 0.03, abs(col - 0.8)) + smoothstep(0.03, 0.01, abs(col)), win = band * (1.0 - min(post, 1.0)); if (vM.z > 0.002 && x > 6.6) win *= step(x, 6.7);
      float pw = agHash21(floor(vec2(x * 1.7, seed * 200.0))), bodyH = 2.35 + 0.35 * pw; float who = step(0.45, pw) * smoothstep(0.24, 0.16, abs(fract(x * 1.7) - 0.5) + max(0.0, y - bodyH) * 2.0) * step(y, bodyH + 0.16);
      em = win * mix(IVORY, STEEL, 0.25) * (1.15 + 0.7 * smoothstep(2.6, 2.95, y)) * (1.0 - 0.8 * who); alb = mix(alb, ${V('#0c6b50')}, smoothstep(1.2, 1.22, y) * smoothstep(1.5, 1.48, y)); alb = mix(alb, ${V('#b5521a')}, smoothstep(0.98, 1.0, y) * smoothstep(1.1, 1.08, y)); alb = mix(alb, vec3(0.01), win); gloss = mix(0.45, 0.8, win);
    } else if (m == 16) { vec2 q = vUv; float a = atan(q.y, q.x) + agTime.x * (6.0 + 5.0 * fract(vM.z * 9.0)), r = length(q); alb *= 0.6 + 1.6 * smoothstep(0.2, 0.7, sin(a * 5.0)) * smoothstep(0.95, 0.8, r) * smoothstep(0.12, 0.2, r); }
    else {
      if (m == 0 || m == 1 || m == 24 || m == 30 || m == 4 || m == 3) {
        float streak = texture2D(agNoiseTex, vec2(wu.x * 0.21 + seed, wu.y * 0.021)).b; float grime = smoothstep(0.42, 0.78, streak * 0.75 + n.g * 0.4); alb *= mix(1.12, 0.42, grime * (abs(N.y) > 0.7 ? 0.3 : 1.0)) * (0.8 + 0.45 * n2.r);
        gloss = max(gloss, 0.16 + 0.22 * smoothstep(0.5, 0.75, streak));
        if (m == 0 && seed > 0.55 && nearF > 0.0 && abs(N.y) < 0.5) { vec2 t = wu * vec2(5.0, 8.0); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 q = abs(fract(t) - 0.5); alb *= 1.0 - 0.38 * nearF * smoothstep(0.4, 0.47, max(q.x, q.y)); gloss += 0.1 * nearF; }
        if (m == 4) { float c = sin(vUv.x * 38.0); N = normalize(N + T * c * 0.4 * nearF); alb = mix(alb, ${V('#5a2f18')} * 0.7, smoothstep(0.55, 0.8, n.a) * 0.6); }
      } else if (m == 12) { vec2 q = abs(fract(wu * vec2(3.3, 6.6)) - 0.5); alb *= 1.0 - 0.45 * nearF * smoothstep(0.42, 0.48, max(q.x, q.y)); alb *= 0.7 + 0.6 * n.g; }
      else if (m == 8 || m == 26) { if (m == 26) { float lf = texture2D(agNoiseTex, wu * 0.19 + seed).r, bar = smoothstep(0.46, 0.49, abs(fract(wu.x * 0.66) - 0.5)); em += min(cityLight(vP - N * 3.0), vec3(8.0)) * 0.012 * mix(vec3(0.16, 0.30, 0.12), vec3(1.0), smoothstep(0.40, 0.58, lf + 0.12 * n2.g)) * (1.0 - 0.6 * bar); alb *= 0.16; } }
      if (m == 27) { vec2 rp = (texture2D(agRipple, vP.xz / 2.4).rg + texture2D(agRipple, vP.xz / 3.7 + 0.4).rg - 1.0) * nearF; N = normalize(vec3(rp.x * 0.45, 1.0, rp.y * 0.45)); alb = vec3(0.004, 0.009, 0.011); gloss = 0.98; out_ = gloss * smoothstep(260.0, 160.0, dist); em += holoMirror(vP, reflect(-Vd, N)) * (0.12 + 0.88 * pow(1.0 - max(dot(N, Vd), 0.0), 3.0)) * 1.3; float q = length(vP.xz - uPlaza.xz); for (int i = 0; i < 5; i++) { float R = 15.0 + 17.5 * float(i); em += mix(JADE, IVORY, 0.25) * smoothstep(0.22 + fwidth(q), 0.12, abs(q - R)) * (0.7 + 0.6 * sin(agTime.x * 1.1 - float(i) * 1.2)) * 1.6; } }
      else if (N.y > 0.6) {                                      // rain stands on everything flat
        float pud = smoothstep(0.45, 0.62, n.g * 0.75 + n2.g * 0.25 + (m == 15 ? 0.06 : -0.08)); vec2 rp = (texture2D(agRipple, vP.xz / 2.4).rg * 2.0 - 1.0) * nearF; vec2 joint = abs(fract(vP.xz * 0.5) - 0.5);
        if (m == 15) alb *= 1.0 - 0.35 * nearF * smoothstep(0.47, 0.49, max(joint.x, joint.y));
        alb *= mix(0.75, 0.42, pud); gloss = mix(0.42, 0.92, pud); N = normalize(N + vec3(rp.x, 0.0, rp.y) * 0.35 * mix(0.35, 1.0, pud)); out_ = gloss * smoothstep(140.0, 90.0, dist);
      }
    }
  }
  float NoV = max(dot(N, Vd), 0.0); vec3 L = cityLight(vP + N * 3.2); float occ = mix(0.45, 1.0, ao) * ao;
  vec3 c = alb * (L * occ + agAmbient(N) * ao + agFxDiffuse(vP, N, 0.25) + uFlash * (0.35 + 0.65 * max(N.y, 0.0)) * vec3(0.55, 0.7, 1.0) * ao) + em;
  if (gloss > 0.02) {
    vec3 R = reflect(-Vd, N); float mir = agMirror(gloss, NoV); vec3 rf = agEnvRadiance(R, agGlossToRough(gloss));
    if (out_ < 0.01) rf = mix(rf, cityLight(vP + R * 7.0) * 0.55, 0.65);
    else c += cityLight(vP + R * 5.0) * 0.10 * mir;
    c += rf * mir * mix(ao, 1.0, 0.4);
  }
  if (dist > 140.0) { float hz = 1.0 - exp(-(dist - 140.0) * 0.00115); vec3 haze = mix(vec3(0.060, 0.034, 0.022), vec3(0.020, 0.030, 0.052), smoothstep(20.0, 210.0, vP.y)) + uFlash * vec3(0.05, 0.07, 0.12); c = mix(c, haze, hz * 0.88); }   // rain and city glow between here and there
  gl_FragColor = vec4(min(c, vec3(60.0)), out_);
}`;

const SCREENS = /* glsl */`
vec3 paintTone(float s) { float i = mod(s, 5.0); return i < 1.0 ? ${V('#4c5157')} : i < 2.0 ? ${V('#5b5145')} : i < 3.0 ? ${V('#3c4a50')} : i < 4.0 ? ${V('#4a4646')} : ${V('#59605f')}; }
vec3 screen(vec2 u, int prog, int p) {
  float t = agTime.x; vec2 px = fwidth(u);
  if (prog == 1) {                                          // vending machine: rows of bottles behind glass
    vec2 g = u * vec2(5.0, 5.0), f = fract(g), i = floor(g); float h = agHash21(i + vI.x + vM.z * 99.0); vec3 k = h < 0.35 ? AMBER : h < 0.6 ? JADE : h < 0.7 ? CRIMSON : IVORY; float b = smoothstep(0.34, 0.26, abs(f.x - 0.5)) * smoothstep(0.86, 0.8, f.y) * smoothstep(0.1, 0.14, f.y); float shelf = smoothstep(0.08, 0.03, f.y);
    return mix(vec3(0.75, 0.86, 0.95) * 1.3, k * 0.9, b) * (1.0 - shelf * 0.8);
  }
  if (prog == 2) { float s = smoothstep(0.45, 0.55, signSdf(32.0 + mod(vI.x, 16.0), u).r); float run = step(0.5, fract(u.x * 12.0 - t * 1.5)) * step(0.88, abs(u.y - 0.5) * 2.0); vec3 k = vC.a > 0.0 ? vC.rgb : ORANGE; return mix(k * 1.3, IVORY * 2.2, s) + run * AMBER * 3.0; }
  if (prog == 4) {                                          // timing tower: position, code, gap
    vec2 g = vec2(u.x, u.y * 14.0); float row = floor(g.y), f = fract(g.y); float sw = floor(t * 0.2 + row * 0.13); float cell = mod(row * 5.0 + sw + vI.x, 16.0); vec3 k = row > 12.5 ? AMBER : row > 11.5 ? JADE : IVORY * 0.7;
    float tx = smoothstep(0.42, 0.58, signSdf(32.0 + cell, vec2(clamp((u.x - 0.28) / 0.7, 0.0, 1.0), clamp((f - 0.15) / 0.7, 0.0, 1.0))).r) * step(0.28, u.x) * step(0.15, f) * step(f, 0.85); float box = step(u.x, 0.2) * step(0.12, f) * step(f, 0.88); return k * (tx * 2.2 + box * 1.5) + vec3(0.006, 0.01, 0.016);
  }
  if (prog == 5) { vec2 g = fract(u * 9.0) - 0.5; float d = smoothstep(0.45, 0.25, length(g)); float a = 0.35 + 0.65 * step(0.5, fract(t * 0.6)); return JADE * d * a * 3.0; }
  if (prog == 6) { float k = float(p); float on = uStart < 0.0 ? 1.0 : step(k + 0.5, uStart); return (uStart < 0.0 ? JADE : CRIMSON) * (on * 9.0 + 0.05); }
  // big advert: four slow pictures made of the city's own signs
  float k = t * 0.09 + vI.x * 0.37, sl = floor(k), fr = fract(k), w = smoothstep(0.0, 0.08, fr); vec2 q = u; vec3 a = vC.a > 0.0 ? vC.rgb : ORANGE; float id = mod(sl + vI.x, 16.0); int kind = int(mod(sl + vI.x * 3.0, 6.0));
  vec3 c; float asp = max(vI.y, 0.2);
  if (kind == 0) { vec2 z = (q - vec2(0.5)) * vec2(asp, 1.0); float r = length(z), disc = smoothstep(0.31, 0.30, r); float wv = smoothstep(0.02, 0.0, abs(z.y + 0.08 * sin(z.x * 9.0 + t) + 0.12)); c = mix(a * 0.16, a * 1.9, disc) + IVORY * wv * 0.9; }
  else if (kind == 1) { float ring = smoothstep(0.02, 0.0, abs(fract(length((q - vec2(0.5)) * vec2(asp, 1.0)) * 5.0 - t * 0.06) - 0.5) - 0.18); float s = smoothstep(0.46, 0.54, signSdf(48.0 + id, clamp((q - vec2(0.5)) * vec2(asp, 1.0) * 1.3 + 0.5, 0.0, 1.0)).r) * step(abs(q.x - 0.5) * asp, 0.385); c = mix(a * (0.42 + 0.34 * q.y) * (0.8 + 0.45 * ring), IVORY * 2.0, s); }
  else if (kind == 2) { float b = 0.0; for (int i = 0; i < 5; i++) { float fi = float(i); b += smoothstep(0.025, 0.0, abs(q.y - 0.18 * fi - 0.12 - 0.05 * sin(q.x * (4.0 + fi) + t * (0.5 + 0.2 * fi)))); } c = mix(${V('#06222a')}, JADE * 1.1, q.y * 0.35) + mix(JADE, IVORY, q.x) * b * 1.2; }
  else if (kind == 3) {                                     // lotus, opening
    vec2 z = (q - vec2(0.5, 0.42)) * vec2(asp, 1.0) / min(asp, 1.0) * 2.3; float an = atan(z.x, z.y), r = length(z), b = 0.0, fl = 0.0; for (int i = 0; i < 4; i++) { float fi = float(i), R = (0.92 - 0.2 * fi) * (0.86 + 0.14 * sin(t * 0.5 - fi)), pt = R * (0.55 + 0.45 * pow(abs(cos(an * 4.0 + fi * 0.785 + t * 0.05)), 0.7)); fl = max(fl, step(r, pt) * (0.25 + 0.2 * fi) * (0.4 + 0.6 * r / R)); b += smoothstep(0.022, 0.0, abs(r - pt)); }
    c = mix(${V('#081a22')} * (1.0 + q.y), a * 1.5, fl) + mix(a, IVORY, 0.6) * b * 0.9 + IVORY * smoothstep(0.02, 0.0, abs(q.y - 0.10 - 0.008 * sin(q.x * 40.0 + t * 2.0))) * 0.4;
  } else if (kind == 4) {                                   // a fish crossing, seen from above
    vec2 z = (q - 0.5) * vec2(asp, 1.0) / min(asp, 1.0) * 2.4; float ca = 0.85, sa = 0.53; z = vec2(z.x * ca + z.y * sa, -z.x * sa + z.y * ca); z.x += mod(t * 0.35, 4.4) - 2.2; z.y += 0.10 * sin(z.x * 3.0 - t * 3.0) * smoothstep(-0.6, 0.8, z.x);
    float bw = 0.24 * sqrt(max(0.0, 1.0 - pow(abs(z.x + 0.1) / 0.75, 2.0))) * (z.x < -0.1 ? 1.0 : 0.85), body = smoothstep(0.02, 0.0, abs(z.y) - bw), tail = smoothstep(0.03, 0.0, abs(abs(z.y) - (z.x - 0.55) * 0.55) - 0.07 * smoothstep(1.1, 0.6, z.x)) * step(0.55, z.x) * step(z.x, 1.1), fin = smoothstep(0.03, 0.0, abs(abs(z.y) - 0.30 + (z.x + 0.35) * -0.35) - 0.05) * step(-0.38, z.x) * step(z.x, -0.02);
    float patch_ = smoothstep(0.52, 0.56, textureLod(agNoiseTex, z * 0.35 + 0.2, 2.0).r); float rip = 0.0; for (int i = 0; i < 3; i++) { float R = fract(t * 0.16 + float(i) * 0.33) * 1.8; rip += smoothstep(0.03, 0.0, abs(length((q - 0.5) * vec2(asp, 1.0) / min(asp, 1.0) * 2.4 + vec2(0.5 * float(i) - 0.5, 0.3)) - R)) * (1.0 - R / 1.8); }
    c = mix(${V('#04252a')} * (0.8 + 0.8 * q.y), ${V('#0a5a50')}, 0.25) + JADE * rip * 0.35; c = mix(c, a * 0.9, max(tail, fin) * 0.8); c = mix(c, mix(IVORY * 1.25, a * 1.7, patch_), body);
  }
  else {                                                    // brand sheet: word, icon above it when the board is tall
    float tall = step(asp, 1.25), cy = mix(0.5, 0.30, tall); vec2 w2 = vec2((q.x - 0.5) * 1.18 + 0.5, (q.y - cy) * 4.0 * 1.18 / asp + 0.5); float s = smoothstep(0.46, 0.54, signSdf(32.0 + id, clamp(w2, 0.0, 1.0)).r) * step(0.0, w2.y) * step(w2.y, 1.0);
    vec2 ic = (q - vec2(0.5, 0.64)) * vec2(asp, 1.0) / min(asp, 1.0) * 1.9 + 0.5; s = max(s, tall * smoothstep(0.46, 0.54, signSdf(48.0 + mod(id * 3.0, 16.0), clamp(ic, 0.0, 1.0)).r) * step(max(abs(ic.x - 0.5), abs(ic.y - 0.5)), 0.5)); float ray = step(0.5, fract(atan(q.x - 0.5, (q.y - 0.64) / asp) * 2.5465 + t * 0.03));
    c = mix(IVORY * (0.62 + 0.10 * ray), a * 0.42, s);
  }
  if (kind != 2) { float y0 = 0.115; vec2 tx = vec2(q.x * asp / y0 / 4.0 * 1.6 - t * 0.05, (q.y / y0 - 0.5) * 1.6 + 0.5); float g = smoothstep(0.45, 0.55, signSdf(32.0 + mod(floor(tx.x) * 5.0 + vI.x, 16.0), vec2(fract(tx.x), clamp(tx.y, 0.0, 1.0))).r); float band = step(q.y, y0); c = mix(c, vec3(0.012, 0.016, 0.022) + a * 0.9 * g, band); c *= 1.0 - 0.8 * smoothstep(0.004, 0.0, abs(q.y - y0)); }   // running line underneath
  float scan = 0.88 + 0.12 * smoothstep(0.8, 0.3, abs(fract(u.y * 90.0) - 0.5) * 2.0 * step(px.y * 90.0, 0.7)); float led = px.x < 0.004 ? 0.75 + 0.5 * smoothstep(0.7, 0.2, length(fract(u * vec2(128.0 * asp, 128.0)) - 0.5) * 1.4) : 1.0; return c * (0.35 + 0.65 * w) * scan * led;
}
`;

export function cityMaterial(uniforms: Record<string, THREE.IUniform>, opts: { move?: boolean; double?: boolean; flat?: boolean } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ name: 'shinkaiCity', uniforms, vertexShader: VERT, fragmentShader: FRAG.replace('// flat building windows', SCREENS + '\n// flat building windows'), side: opts.double ? THREE.DoubleSide : THREE.FrontSide, defines: opts.move ? { MOVE: 1 } : opts.flat ? { STATIC: 1 } : {} });
}
