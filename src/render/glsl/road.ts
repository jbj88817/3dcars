/** Road shaders. Coordinates are metres along (s) and across (x) the road; every line is analytically anti-aliased. */
export const ROAD_VERT = /* glsl */`
#include <ag_common>
attribute vec3 tangent3;   // forward direction
attribute vec4 aRoad;      // s inside the chunk, x, half width, part id
attribute vec4 aAux;       // chunk start s, height above road, wet 0..1, tunnel 0..1
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vRoad; varying vec4 vAux;
void main() {
  vW = position; vN = normal; vT = tangent3; vRoad = aRoad; vAux = aAux;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

/** Shared by every road-side material: lighting model, contact shadows, car light. */
export const ROAD_LIGHT = /* glsl */`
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
`;

export const ROAD_PARS = /* glsl */`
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
`;

/** Opaque road: surface, kerbs, edge lights, structure, rails, ramps, islands. `ROAD_KIND`: 0 ceramic, 1 asphalt, 2 hard light (structure only). */
export const ROAD_FRAG = ROAD_LIGHT + ROAD_PARS + /* glsl */`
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
`;

/** Blended road surface: glass zones and the hard-light hexagon road. */
export const ROAD_GLASS_FRAG = ROAD_LIGHT + ROAD_PARS + /* glsl */`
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
`;

/** Glass rail panels (blended, drawn after the surface). */
export const RAIL_GLASS_FRAG = ROAD_LIGHT + ROAD_PARS + /* glsl */`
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
`;

/** Ramps, islands, boost pads, chevron boards: one small uber shader. kind: 0 pad, 1 ramp, 2 island, 3 chevron board. */
export const FEATURE_VERT = /* glsl */`
#include <ag_common>
attribute vec3 tangent3; attribute vec4 aUv; attribute vec4 aKind;
varying vec3 vW; varying vec3 vN; varying vec3 vT; varying vec4 vUvm; varying vec4 vKind;
void main() { vW = position; vN = normal; vT = tangent3; vUvm = aUv; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`;
export const FEATURE_FRAG = ROAD_LIGHT + /* glsl */`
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
`;
