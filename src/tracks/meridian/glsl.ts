/** Shaders of Meridian Bay: one "stone and glass" material for the whole kit, foliage, land. Lighting follows the road shader. */
export const PANO = /* glsl */`
uniform sampler2D tPano;
// The baked cloud panorama: radiance in the direction d, a = share of the sun that gets through. y < 0 mirrors to the horizon colour.
vec4 panoAt(vec3 d, float lod) {
  float az = atan(d.x, -d.z) / 6.2831853, el = degrees(asin(clamp(d.y, -1.0, 1.0)));
  vec4 t = textureLod(tPano, vec2(az, sqrt(clamp(el, 0.02, 61.5) / 62.0)), lod);
  float mu = dot(d, vec3(0.8317, 0.1962, -0.5198)); // hold the haze round the sun back, so clouds keep their edges against it
  return vec4(pow(t.rgb, vec3(2.2)) * 6.0 * mix(vec3(1.0), vec3(0.62, 0.52, 0.46), smoothstep(0.55, 0.99, mu)), t.a);
}
`;

const LIGHT = /* glsl */`
vec3 agIrr(vec3 N) { return agAmbient(N) + AG_PI * agEnvIrradiance(N); }
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (AG_PI * d * d); }
// warm the light that bounces inside creases
vec3 warmAo(float ao) { return vec3(pow(ao, 0.72), ao, pow(ao, 1.25)); }
`;

export const KIT_VERT = /* glsl */`
#include <ag_common>
#include <batching_pars_vertex>
attribute vec4 aDat;
varying vec3 vW; varying vec3 vN; varying vec2 vU; varying float vAo; varying vec3 vL;
flat varying float vMat; flat varying float vTag; flat varying vec4 vI;
uniform float uDepthPass;
void main() {
  mat4 M = modelMatrix; vI = vec4(1.0, 1.0, 1.0, 0.5);
  #ifdef USE_BATCHING
    float bi = getIndirectIndex(gl_DrawID); M = M * getBatchingMatrix(bi);
    #ifdef USE_BATCHING_COLOR
      vI = getBatchingColor(bi);
    #endif
  #endif
  vMat = floor(aDat.x * 255.0 + 0.5); vTag = aDat.z; vAo = aDat.y; vU = uv; vL = position;
  vec3 p = position, n = normal;
  float kind = floor(vI.w), seed = fract(vI.w); vec3 o = M[3].xyz;
  float wind = 0.6 + 0.4 * sin(agTime.x * 0.35 + o.x * 0.004);
  if (kind == 1.0) { // palms and trees: the whole plant leans, fronds flutter
    float hgt = max(position.y, 0.0), t = agTime.x * 0.9 + seed * 40.0 + o.x * 0.03 + o.z * 0.02;
    vec3 sw = vec3(sin(t) + 0.5 * sin(t * 2.3 + 1.0), 0.0, cos(t * 0.8)) * 0.0022 * hgt * hgt * wind;
    #ifdef FOLIAGE
      float r = length(position.xz) * 0.2; sw.y += sin(agTime.x * 2.1 + position.x * 0.9 + position.z * 1.3 + seed * 30.0) * 0.07 * r * wind; sw += normal * sin(agTime.x * 5.0 + position.x * 3.0 + position.z * 4.0) * 0.018 * wind;
    #endif
    p += inverse(mat3(M)) * sw;
  }
  #ifdef FOLIAGE
    else { vec3 q = position * 1.7 + o; p += normal * (sin(agTime.x * 2.3 + q.x + q.z) + sin(agTime.x * 3.9 + q.y * 1.7 + q.x)) * 0.022 * wind; if (uv.y > 1.0) p.xz += vec2(sin(agTime.x * 1.1 + q.x + q.z)) * 0.05 * (2.0 - uv.y); }
  #endif
  if (vMat == 8.0) { // cloth
    float k = uv.x * uv.x; p += n * sin(agTime.x * 6.0 + seed * 50.0 - uv.x * 5.0 + uv.y * 3.0) * 0.20 * k * (0.7 + wind * 0.5) * step(kind, 1.5);
  }
  if (kind == 2.0) { // afloat: heave, roll, pitch
    float a = agTime.x * 0.7 + seed * 60.0, ro = sin(a) * 0.028, pi = sin(a * 0.8 + 1.7) * 0.012; p.y += sin(a * 0.9) * 0.10; p.xy = mat2(cos(ro), sin(ro), -sin(ro), cos(ro)) * p.xy; p.yz = mat2(cos(pi), sin(pi), -sin(pi), cos(pi)) * p.yz;
  }
  vec4 w = M * vec4(p, 1.0); vW = w.xyz;
  vN = normalize(mat3(M) * (n / vec3(dot(M[0].xyz, M[0].xyz), dot(M[1].xyz, M[1].xyz), dot(M[2].xyz, M[2].xyz))));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** Material ids, see tools/blender/meridian/base.py. */
export const KIT_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
#include <ag_sun>
${PANO}
${LIGHT}
uniform sampler2D tSigns; uniform sampler2D agNoiseTex; uniform vec4 uGrid; // start lamps: x lit count, y green
varying vec3 vW; varying vec3 vN; varying vec2 vU; varying float vAo; varying vec3 vL;
flat varying float vMat; flat varying float vTag; flat varying vec4 vI;

vec3 skyRefl(vec3 R, float rough) { // crisp clouds above, live surroundings below the horizon
  vec3 e = agEnvRadiance(R, rough), p = panoAt(normalize(vec3(R.x, max(R.y, 0.004), R.z)), rough * 7.0).rgb * agFogC.w;
  return mix(e, p, smoothstep(0.02, 0.16, R.y) * 0.85);
}
// A room behind the glass: d = ray in room space (x right, y up, z inwards), p = entry point 0..1
vec3 room(vec2 p, vec3 d, vec3 size, float id, float lit) {
  vec3 q = vec3(p, 0.0) * size, inv = 1.0 / (abs(d) + 1e-4) , t3 = vec3(d.x > 0.0 ? size.x - q.x : q.x, d.y > 0.0 ? size.y - q.y : q.y, size.z) * inv;
  float t = min(t3.x, min(t3.y, t3.z)); vec3 h = q + d * t; float dep = h.z / size.z;
  vec3 wall = mix(vec3(0.42, 0.30, 0.20), vec3(0.30, 0.33, 0.32), step(0.5, fract(id * 7.3))), c;
  if (t == t3.y) c = d.y > 0.0 ? vec3(0.75, 0.62, 0.46) : vec3(0.20, 0.12, 0.07);
  else if (t == t3.z) { c = wall; vec2 w = h.xy / size.xy; float pic = step(abs(w.x - 0.3 - 0.4 * fract(id * 3.1)), 0.13) * step(abs(w.y - 0.55), 0.14); c = mix(c, mix(vec3(0.6, 0.16, 0.08), vec3(0.05, 0.30, 0.32), fract(id * 5.7)), pic); }
  else c = wall * 0.8;
  // furniture line and a lamp
  float furn = step(h.y, 0.75 + 0.5 * step(0.6, fract(h.x * 0.45 + id * 9.0))) * step(0.35, dep); c = mix(c, vec3(0.10, 0.07, 0.05), furn * 0.8);
  vec3 lamp = vec3(1.0, 0.62, 0.30) * lit * (0.55 + 0.9 * smoothstep(0.5, 1.0, h.y / size.y)) * (0.4 + 0.6 * dep);
  return c * (lamp * 1.1 + vec3(0.10, 0.085, 0.07) * (1.0 - 0.75 * dep));
}

void main() {
  vec3 V = normalize(cameraPosition - vW), Ng = normalize(vN), N = Ng; if (!gl_FrontFacing && dot(N, V) < 0.0) N = -N;
  float dist = length(cameraPosition - vW); vec2 fw = fwidth(vU) + 1e-5; float seed = fract(vI.w);
  vec3 L = agSunDir.xyz, sun = agSunColor.rgb; float nl = dot(N, L), ao = vAo;
  int m = int(vMat + 0.5);
  float sh = agSunShadow(vW, N);
  vec4 gr = texture(agNoiseTex, vW.xz * 0.021 + vW.y * 0.013), g2 = texture(agNoiseTex, vec2(vW.x + vW.z, vW.y * 0.22) * 0.11);
  vec3 alb = vec3(0.7), emi = vec3(0.0), spec = vec3(0.0); float rough = 0.5, f0 = 0.04, trans = 0.0, alpha = 0.0, env = 1.0; vec3 tint = vec3(1.0), tcol = vec3(1.0, 0.50, 0.24);
  if (m == 0 || m == 1) { // ivory, trim
    alb = m == 0 ? vec3(0.80, 0.705, 0.585) : vec3(0.84, 0.80, 0.74);
    vec2 pn = vec2(2.4, 3.2), c = vU / pn, id = floor(c); float fade = 1.0 - smoothstep(0.25, 0.9, max(fw.x / pn.x, fw.y / pn.y) * 4.0);
    alb *= 1.0 + (agHash21(id + floor(seed * 97.0)) - 0.5) * 0.07 * fade;
    float j = max(agLine((fract(c.y + 0.5) - 0.5) * pn.y, 0.016, fw.y), agLine((fract(c.x + 0.5) - 0.5) * pn.x, 0.012, fw.x) * 0.8); alb *= 1.0 - 0.55 * j * fade;
    float streak = smoothstep(0.50, 0.80, g2.r) * (1.0 - abs(N.y)) * 0.8 + smoothstep(0.45, 0.8, gr.r) * 0.35;
    alb = mix(alb, alb * vec3(0.70, 0.62, 0.50), streak * (0.35 + 0.65 * (1.0 - ao)));
    alb = mix(alb, vec3(0.52, 0.40, 0.27), (1.0 - ao) * 0.30);
    rough = 0.42; trans = 0.10 + vTag * 0.55;
    if (abs(vTag - 0.51) < 0.004) { // mother of pearl: thin-film colour that drifts with the angle
      float ph = dot(N, V) * 1.35 + vU.y * 0.012 + gr.r * 0.55 + vU.x * 0.018; vec3 film = 0.5 + 0.5 * cos(6.2832 * (ph + vec3(0.0, 0.30, 0.62))); alb = mix(vec3(0.80, 0.75, 0.68), vec3(0.62, 0.55, 0.52) + 0.42 * film, 0.42) * mix(0.62, 1.0, ao); rough = 0.27; trans = 0.12; }
    if (abs(vTag - 0.7843) < 0.004) { // glazed tile mural of the trench: waves rising from the road, suns above them. vU = metres along, metres up (road at 3.4)
      const float TS = 0.36; float tf = 1.0 - smoothstep(0.25, 0.8, max(fw.x, fw.y) / TS); vec2 ti = floor(vU / TS); float s = vU.x, y = vU.y - 3.4, r = agHash21(ti), e = max(fw.y + fw.x * 0.3, 0.02);
      float a1 = 0.85 + 0.50 * sin(s * 0.115) + 0.22 * sin(s * 0.27 + 1.0), a2 = 1.95 + 0.60 * sin(s * 0.093 + 1.7) + 0.22 * sin(s * 0.31), a3 = 3.0 + 0.65 * sin(s * 0.071 + 3.1) + 0.25 * sin(s * 0.22 + 0.6);
      vec3 sky = mix(vec3(0.86, 0.72, 0.52), vec3(0.84, 0.42, 0.22), smoothstep(3.0, 8.0, y)); vec2 sc = vec2((fract(s / 46.8 + 0.5) - 0.5) * 46.8, y - 3.9); float rr = length(sc);
      sky = mix(sky, vec3(0.78, 0.17, 0.06), smoothstep(e, -e, rr - 1.75) * step(0.16 - 0.05 * sc.y, abs(fract(sc.y * 1.6) - 0.5))); sky = mix(sky, vec3(0.90, 0.52, 0.22), smoothstep(e, -e, abs(rr - 2.3) - 0.10));
      vec3 mu = mix(vec3(0.16, 0.52, 0.47), sky, smoothstep(-e, e, y - a3)); mu = mix(vec3(0.035, 0.30, 0.32), mu, smoothstep(-e, e, y - a2)); mu = mix(vec3(0.020, 0.15, 0.19), mu, smoothstep(-e, e, y - a1));
      mu = mix(mu, vec3(0.86, 0.80, 0.70), max(max(smoothstep(e, -e, abs(y - a1) - 0.10), smoothstep(e, -e, abs(y - a2) - 0.13)), smoothstep(e, -e, abs(y - a3) - 0.10)));
      vec2 g = abs(fract(vU / TS) - 0.5) * TS; alb = mu * (1.0 + (r - 0.5) * 0.34 * tf) * (1.0 - 0.45 * tf * max(agLine(TS * 0.5 - g.x, 0.012, fw.x), agLine(TS * 0.5 - g.y, 0.012, fw.y))); N = normalize(N + (agHash22(ti) .xyx - 0.5) * 0.05 * tf); rough = 0.31; trans = 0.0; }
  } else if (m == 2) { // golden glass skin
    vec2 pn = vec2(1.75, 3.9), c = vU / pn, id = floor(c), f = fract(c); float fade = 1.0 - smoothstep(0.15, 0.6, max(fw.x / pn.x, fw.y / pn.y));
    float mul = max(agLine((fract(c.x + 0.5) - 0.5) * pn.x, 0.045, fw.x), max(agLine((fract(c.y + 0.5) - 0.5) * pn.y, 0.09, fw.y), agLine((f.y - 0.24) * pn.y, 0.035, fw.y)));
    vec2 tl = (agHash22(id + vTag * 61.0) - 0.5) * vec2(0.030, 0.022) * fade; N = normalize(N + tl.x * normalize(cross(vec3(0, 1, 0), N) + 1e-4) + vec3(0, tl.y, 0));
    float nv = max(dot(N, V), 0.02), F = pow(1.0 - nv, 5.0), h = agHash21(id * 1.7 + vTag * 37.0);
    float gold = smoothstep(2.9, 3.0, vI.r + vI.g + vI.b); vec3 F0 = mix(mix(vec3(0.54, 0.31, 0.11), vec3(0.62, 0.38, 0.16), h * fade), vI.rgb * (0.38 + 0.08 * h * fade), 1.0 - gold), rf = skyRefl(reflect(-V, N), 0.06);
    float fl = agHash21(vec2(floor(c.x / 6.0), id.y) + vTag * 91.0), lit = step(0.72, fl) * step(0.25, h) * (0.55 + 0.45 * h); // offices light up in runs along a floor
    vec3 inside = vec3(0.085, 0.040, 0.014) * (0.75 + 0.5 * h) + vec3(1.0, 0.46, 0.15) * (lit * (0.10 + 0.30 * smoothstep(0.24, 0.95, f.y)) * fade + 0.045 * (1.0 - fade));
    float thru = pow(max(dot(-V, L), 0.0), 3.0); inside *= mix(vec3(0.45, 0.6, 0.7), vec3(1.0), gold); inside += sun * mix(vI.rgb * vI.rgb * 0.30, vec3(0.50, 0.21, 0.05), gold) * (0.035 + 0.20 * thru) * (0.6 + 0.4 * f.y); // low sun shines through both skins
    vec3 H = normalize(L + V); spec = sun * sh * max(nl, 0.0) * ggx(max(dot(N, H), 0.0), 0.012) * 0.02 * F0;
    vec3 c0 = inside * (1.0 - F) + rf * mix(F0, vec3(1.0), F);
    // with the sun behind us the skin glows warm, and panes that stand a little open flash
    c0 += sun * sh * max(dot(Ng, L), 0.0) * mix(vI.rgb * 0.10, vec3(0.105, 0.055, 0.020), gold);
    { float lv = exp2(ceil(log2(max(max(fw.x / pn.x, fw.y / pn.y) * 2.5, 1.0)))); vec2 gi = floor(c / lv), gt = (agHash22(gi * 1.31 + lv * 7.0 + vTag * 19.0) - 0.5) * 0.34; vec3 Nf = normalize(Ng + gt.x * normalize(cross(vec3(0, 1, 0), Ng) + 1e-4) + vec3(0, gt.y, 0)); c0 += sun * sh * F0 * 2.6 * smoothstep(0.9965, 0.9995, dot(reflect(-V, Nf), L)) * step(0.35, agHash21(gi + 3.7)); }
    vec3 fr = vec3(0.70, 0.55, 0.38) * (agIrr(Ng) * ao + sun * max(dot(Ng, L), 0.0) * sh) / AG_PI;
    gl_FragColor = vec4(mix(c0 + min(spec, vec3(30.0)), fr, mul * 0.85), 0.0); return;
  } else if (m == 3) { // facade with rooms
    vec3 sz = vec3(4.2, 3.35, 5.2); vec2 c = vU / sz.xy, id = floor(c), f = fract(c); float hs = agHash21(id + floor(vTag * 255.0) * 1.37 + floor(seed * 31.0)), fade = 1.0 - smoothstep(0.10, 0.35, max(fw.x / sz.x, fw.y / sz.y));
    vec3 p1 = dFdx(vW), p2 = dFdy(vW); vec2 u1 = dFdx(vU), u2 = dFdy(vU); float det = u1.x * u2.y - u2.x * u1.y; vec3 T = normalize(p1 * u2.y - p2 * u1.y) * sign(det), B = normalize(p2 * u1.x - p1 * u2.x) * sign(det);
    vec3 d = vec3(dot(-V, T), dot(-V, B), dot(V, N)); float lit = smoothstep(0.45, 0.75, hs) * (0.35 + 0.5 * fract(hs * 13.0));
    vec3 rm = mix(vec3(0.10, 0.075, 0.05), room(f, d, sz, hs, lit), fade);
    float cur = step(fract(hs * 5.3), 0.45) * step(abs(f.x - step(0.5, fract(hs * 9.1))), 0.16 + 0.22 * fract(hs * 17.0)); rm = mix(rm, vec3(0.42, 0.33, 0.24) * (0.8 + 0.2 * sin(f.x * 90.0)) * (0.16 + lit * 0.35), cur * fade);
    float nv = max(dot(N, V), 0.02), F = 0.05 + 0.95 * pow(1.0 - nv, 5.0); vec3 rf = skyRefl(reflect(-V, N), 0.08);
    float fr = max(max(agLine((fract(c.x * 2.0 + 0.5) - 0.5) * 2.1, 0.05, fw.x), agLine((f.y - 0.985) * sz.y, 0.10, fw.y)), agLine((f.y - 0.02) * sz.y, 0.07, fw.y));
    vec3 c0 = rm * (0.45 + 0.55 * ao) + rf * F * (0.35 + 0.65 * ao), fc = vec3(0.30, 0.19, 0.10) * (agIrr(N) * ao + sun * max(nl, 0.0) * sh) / AG_PI;
    vec3 H = normalize(L + V); c0 += sun * sh * max(nl, 0.0) * min(ggx(max(dot(N, H), 0.0), 0.02) * 0.02, 6.0);
    gl_FragColor = vec4(mix(c0, fc, fr), 0.0); return;
  } else if (m == 4) { // sandstone paving and plinths
    vec2 pn = vec2(1.2, 0.6), c = vU / pn; c.x += 0.5 * mod(floor(c.y), 2.0); vec2 id = floor(c); float fade = 1.0 - smoothstep(0.2, 0.7, max(fw.x / pn.x, fw.y / pn.y));
    alb = mix(vec3(0.56, 0.465, 0.355), vec3(0.64, 0.545, 0.43), agHash21(id)) ; alb = mix(vec3(0.60, 0.505, 0.39), alb, fade);
    float j = max(agLine((fract(c.x + 0.5) - 0.5) * pn.x, 0.008, fw.x), agLine((fract(c.y + 0.5) - 0.5) * pn.y, 0.008, fw.y)); alb *= 1.0 - 0.5 * j * fade; alb *= 0.86 + 0.28 * gr.r; rough = 0.45; trans = 0.0;
  } else if (m == 5) { alb = mix(vec3(0.075, 0.14, 0.03), vec3(0.17, 0.22, 0.06), gr.g) * (0.7 + 0.6 * g2.g); rough = 0.8; trans = 0.25; tcol = vec3(0.5, 0.8, 0.15); }
  else if (m == 6) { alb = vec3(0.0); f0 = 1.0; tint = vec3(0.78, 0.48, 0.22) * (0.8 + 0.4 * gr.r); rough = 0.28; }
  else if (m == 7) { // lamps
    vec3 c = vec3(1.0, 0.60, 0.26) * 2.6; float t = floor(vTag * 255.0 + 0.5);
    if (t >= 220.0 && t < 230.0) { float i = t - 220.0; c = uGrid.y > 0.5 ? vec3(0.10, 1.0, 0.45) * 7.0 : i < uGrid.x ? vec3(1.0, 0.09, 0.02) * 9.0 : vec3(0.05, 0.012, 0.008); }
    else if (t >= 250.0) c = vec3(1.0, 0.68, 0.36) * 7.0;
    gl_FragColor = vec4(c, 0.0); return;
  } else if (m == 8) { // cloth: flags use the atlas, sails the instance colour
    alb = vI.rgb; if (abs(vTag - 0.502) < 0.004 && vI.w < 1.0) { float k = floor(seed * 8.0), ux = dFdx(vU.x) * dFdy(vU.y) - dFdx(vU.y) * dFdy(vU.x) < 0.0 ? 1.0 - vU.x : vU.x; alb = textureGrad(tSigns, vec2((384.0 + 208.0 * (k + clamp(ux, 0.01, 0.99))) / 2048.0, 896.0 / 2048.0 * clamp(vU.y, 0.01, 0.99)), dFdx(vU) * vec2(0.1016, 0.4375), dFdy(vU) * vec2(0.1016, 0.4375)).rgb; }
    else { float seam = agLine((fract(vU.y * 9.0) - 0.5) / 9.0, 0.002, fw.y); alb *= 1.0 - 0.25 * seam; }
    rough = 0.7; trans = 0.75; tcol = alb * 1.2 + vec3(0.06, 0.03, 0.0);
  } else if (m == 9) { // pools
    vec2 q = vW.xz; float t = agTime.x; vec2 w = vec2(agNoise(q * 2.1 + t * 0.9), agNoise(q * 2.1 + 31.0 - t * 0.7)) - 0.5; N = normalize(vec3(w.x * 0.10, 1.0, w.y * 0.10));
    float ca = agNoise(q * 1.6 + w * 2.0 + t * 0.4); alb = mix(vec3(0.03, 0.30, 0.30), vec3(0.16, 0.55, 0.48), smoothstep(0.35, 0.85, ca)) * 0.8; alpha = 1.72; rough = agGlossToRough(0.72);
    vec3 c = alb * (agIrr(N) * ao + sun * max(nl, 0.0) * sh) / AG_PI + agEnvRadiance(reflect(-V, N), rough) * agMirror(0.72, dot(N, V)); vec3 H = normalize(L + V); c += sun * sh * min(ggx(max(dot(N, H), 0.0), 0.03) * 0.012, 8.0);
    gl_FragColor = vec4(c, alpha); return;
  } else if (m == 10) { alb = vec3(0.10); f0 = 0.55; tint = vec3(0.95, 0.93, 0.9); rough = 0.35; }
  else if (m == 11) { float pl = 0.22, c = vU.x / pl; alb = mix(vec3(0.30, 0.165, 0.08), vec3(0.42, 0.25, 0.13), agHash11(floor(c))) * (0.8 + 0.4 * g2.b) * (1.0 - 0.6 * agLine((fract(c + 0.5) - 0.5) * pl, 0.008, fw.x)); rough = 0.5; }
  else if (m == 12) { // screens
    vec2 u = clamp(vU, 0.0, 1.0); vec2 uvS = vTag * 255.0 < 1.5 ? vec2(u.x, (2048.0 - 1056.0 + 256.0 * u.y) / 2048.0) : vec2(200.0 * u.x, 896.0 * u.y) / 2048.0; vec3 c = texture(tSigns, uvS).rgb;
    float scan = smoothstep(0.35, 0.0, abs(fract(agTime.x * 0.11) * 1.6 - 0.3 - u.x)); c *= 0.95 + 0.5 * scan; vec2 px = fract(vU * vec2(328.0, 41.0)); c *= mix(0.9, 0.75 + 0.35 * smoothstep(0.5, 0.2, length(px - 0.5)), 1.0 - smoothstep(0.2, 0.6, fw.x * 328.0));
    gl_FragColor = vec4(c * 1.05 + 0.04 * skyRefl(reflect(-V, N), 0.2), 0.0); return;
  } else if (m == 13) { alb = vec3(0.012, 0.014, 0.018); rough = 0.12; f0 = 0.05; }
  else if (m == 14) { alb = mix(vec3(0.72, 0.56, 0.37), vec3(0.80, 0.66, 0.46), gr.r); rough = 0.8; }
  else if (m == 15) { alb = vec3(0.84, 0.83, 0.80) * mix(vec3(1.0), vI.rgb, 0.25); rough = 0.18; f0 = 0.05;
    if (vI.w >= 2.0 && vI.w < 3.0) { float y = vL.y; alb = mix(alb, vI.rgb * 0.7, smoothstep(0.02, 0.0, abs(y - 0.62) - 0.10)); alb = mix(vec3(0.05, 0.11, 0.13), alb, smoothstep(0.22, 0.30, y)); } }
  else if (m == 16) { float r = fract(vU.y * 3.2 + 0.15 * sin(vU.x * 6.0)); alb = mix(vec3(0.22, 0.155, 0.10), vec3(0.38, 0.29, 0.20), smoothstep(0.0, 0.5, r)) * (0.75 + 0.5 * g2.r); rough = 0.8; }
  else if (m == 19) { // rock with moss
    float st = agNoise(vec2(vW.y * 0.35 + gr.r * 3.0, 3.0)); alb = mix(vec3(0.25, 0.215, 0.18), vec3(0.46, 0.39, 0.31), st * 0.6 + 0.4 * gr.g); float mo = smoothstep(0.35, 0.75, N.y + (gr.r - 0.5) * 0.9) * smoothstep(1.0, 4.0, vW.y);
    if (vTag > 0.7) { float vs = agNoise(vec2((vW.x + vW.z) * 0.075, vW.y * 0.010)), v2 = agNoise(vec2((vW.x - vW.z) * 0.021, vW.y * 0.016) + 7.0); alb = mix(vec3(0.33, 0.255, 0.20), vec3(0.66, 0.51, 0.38), vs * 0.65 + 0.35 * v2); mo = smoothstep(0.42, 0.60, N.y * 0.9 + 0.55 * v2 - 0.18 * vs); } alb = mix(alb, mix(vec3(0.05, 0.10, 0.025), vec3(0.12, 0.16, 0.04), gr.g), mo); alb = mix(alb, alb * 0.45, smoothstep(1.6, 0.3, vW.y)); rough = 0.8; }
  else if (m == 23) { // sponsor boards
    float rep = vU.x * (floor(vI.w) == 4.0 ? 1.0 : 2.0); vec2 u = vec2(fract(rep), clamp(vU.y, 0.0, 1.0)); float k = floor(mod(seed * 10.0 + floor(rep) * 3.0, 10.0));
    vec2 a = vec2(mod(k, 2.0), floor(k / 2.0)); vec2 uvS = vec2((a.x + clamp(u.x, 0.004, 0.996)) * 0.5, 1.0 - (a.y + 1.0 - clamp(u.y, 0.02, 0.98)) * 160.0 / 2048.0);
    alb = textureGrad(tSigns, uvS, dFdx(vU) * vec2(floor(vI.w) == 4.0 ? 0.5 : 1.0, 0.078), dFdy(vU) * vec2(floor(vI.w) == 4.0 ? 0.5 : 1.0, 0.078)).rgb * 0.92; emi = alb * 0.16; rough = 0.35; }
  // shared lighting
  float nv = max(dot(N, V), 0.02), F = pow(1.0 - nv, 5.0);
  vec3 occ = warmAo(ao), irr = agIrr(N) * occ + sun * max(nl, 0.0) * sh + agFxDiffuse(vW, N, 0.2);
  vec3 c = alb * irr / AG_PI;
  if (trans > 0.0) c += alb * tcol * trans * sun * (max(-nl, 0.0) * 0.55 + 0.10 * (1.0 - abs(nl))) * mix(0.35, 1.0, sh) / AG_PI;
  vec3 H = normalize(L + V), Fs = mix(vec3(f0) * tint, vec3(1.0), F * (1.0 - rough * 0.7));
  float a = rough * rough; c += sun * sh * max(nl, 0.0) * Fs * min(ggx(max(dot(N, H), 0.0), max(a, 0.02)) / (4.0 * mix(nv, 1.0, a)), 20.0);
  vec3 R = reflect(-V, N); c += (rough < 0.3 ? skyRefl(R, rough) : agEnvRadiance(R, rough)) * Fs * (0.3 + 0.7 * ao) * (1.0 - rough * 0.55);
  gl_FragColor = vec4(c + emi, 0.0);
}
`;

/** Leaves and blossoms: alpha-tested cards from the painted atlas, palm fronds cut from strips. */
export const LEAF_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
#include <ag_sun>
${LIGHT}
uniform sampler2D tLeaf;
varying vec3 vW; varying vec3 vN; varying vec2 vU; varying float vAo; varying vec3 vL;
flat varying float vMat; flat varying float vTag; flat varying vec4 vI;
float leafAlpha(out vec4 t) {
  t = vec4(0.10, 0.17, 0.03, 1.0);
  if (vMat < 17.5 && vTag > 0.385) { // frond: u across, v metres along
    float x = abs(vU.x - 0.5) * 2.0, y = vU.y * 11.0 - x * 5.2, f = abs(fract(y) - 0.5) * 2.0, w = fwidth(y);
    float gap = mix(0.30 + 0.62 * x * x, 0.0, smoothstep(0.3, 1.1, w)); t.rgb = mix(vec3(0.085, 0.145, 0.025), vec3(0.20, 0.235, 0.05), x * 0.6 + 0.4 * fract(vTag * 17.0)); t.rgb = mix(t.rgb, vec3(0.30, 0.26, 0.10), smoothstep(0.10, 0.03, x)); t.rgb *= 0.8 + 0.3 * f;
    return x < 0.07 ? 1.0 : smoothstep(gap - 0.10 - w * 0.5, gap + 0.10 + w * 0.5, 1.0 - f + 0.5 * step(f, 0.0));
  }
  vec2 u = vec2(vU.x * 0.5 + (vMat > 17.5 ? 0.5 : 0.0), vU.y * 0.5); t = texture(tLeaf, u, -0.6); t.rgb = t.rgb / max(t.a, 0.35);
  float lod = max(0.0, log2(max(fwidth(vU.x), fwidth(vU.y)) * 512.0)); return t.a * (1.0 + lod * 0.28);
}
#ifdef DEPTH_ONLY
void main() { vec4 t; if (leafAlpha(t) < 0.5) discard; gl_FragColor = vec4(1.0); }
#else
void main() {
  vec4 t; if (leafAlpha(t) < 0.5) discard;
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN), L = agSunDir.xyz, sun = agSunColor.rgb; bool frond = vMat < 17.5 && vTag > 0.385;
  if (frond && dot(N, V) < 0.0) N = -N;
  vec3 alb = t.rgb; float g = max(t.r, max(t.g, t.b)) - min(t.r, min(t.g, t.b));
  if (vMat > 17.5) { vec3 tc = vI.r + vI.g + vI.b > 2.9 ? mix(vec3(0.95, 0.16, 0.20), vec3(1.0, 0.42, 0.10), fract(vTag * 23.0)) : vI.rgb; alb = mix(t.rgb * tc * 1.2, t.rgb, smoothstep(0.10, 0.22, g)); }
  else alb *= mix(vec3(0.85, 1.0, 0.75), vec3(1.25, 1.10, 0.8), fract(vTag * 11.0 + fract(vI.w) * 3.0)) * (frond ? 1.0 : 1.35);
  float nl = dot(N, L), sh = agSunShadow(vW + L * 0.35, L), ao = mix(0.35, 1.0, vAo), back = pow(max(dot(-V, L), 0.0), 2.0);
  vec3 c = alb * (agIrr(N) * ao + sun * max(nl * 0.75 + 0.25, 0.0) * sh + agFxDiffuse(vW, N, 0.6)) / AG_PI;
  c += alb * (vMat > 17.5 ? vec3(1.3, 0.9, 0.7) : vec3(1.5, 1.35, 0.35)) * sun * sh * (0.16 + 0.75 * back) * max(0.25 - nl * 0.75, 0.10) * 0.9 / AG_PI * 2.0;
  float F = pow(1.0 - max(dot(N, V), 0.0), 4.0); c += agEnvRadiance(reflect(-V, N), 0.5) * (0.02 + 0.10 * F) * ao;
  gl_FragColor = vec4(c, 0.0);
}
#endif
`;

/** Parapets: faint tint, sky glint, sun kiss. Blended (premultiplied). */
export const PARAPET_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
varying vec3 vW; varying vec3 vN; varying vec2 vU; varying float vAo; varying vec3 vL;
flat varying float vMat; flat varying float vTag; flat varying vec4 vI;
void main() {
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float F = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 c = agEnvRadiance(reflect(-V, N), 0.12) * F + vec3(0.02, 0.05, 0.05) * agAmbient(N); float a = min(0.9, 0.10 + F * 0.8);
  vec4 f = agFog(vW); gl_FragColor = vec4(c * f.a + f.rgb * a, a);
}
`;

export const LAND_VERT = /* glsl */`
#include <ag_common>
#include <batching_pars_vertex>
attribute vec4 aLand; // road distance / 60, city, shore distance / 60, unused
varying vec3 vW; varying vec3 vN; varying vec4 vD;
void main() { vW = position; vN = normal; vD = aLand; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`;
export const LAND_FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
#include <ag_sun>
${LIGHT}
uniform sampler2D agNoiseTex; uniform float uUnder;
varying vec3 vW; varying vec3 vN; varying vec4 vD;
// moving light net under water
float caustic(vec2 p, float t) { float s = 0.0; for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 1.0 : 1.63) + vec2(t * 0.21, -t * 0.17) * (i == 0 ? 1.0 : -1.3); vec2 w = vec2(agNoise(q * 0.8 + 7.0), agNoise(q * 0.8 + 19.0)) * 1.7; float n = abs(agNoise(q + w + t * 0.15) - 0.5) * 2.0; s += pow(1.0 - n, 7.0); } return s; }
void main() {
  #ifdef CUT
    if (vD.w > 0.5) discard;
  #endif
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN), L = agSunDir.xyz;
  vec4 a = texture(agNoiseTex, vW.xz * 0.013), b = texture(agNoiseTex, vW.xz * 0.11), d = texture(agNoiseTex, vW.zx * 0.61);
  float shore = vD.z * 60.0, slope = 1.0 - N.y;
  vec3 sand = mix(vec3(0.70, 0.54, 0.35), vec3(0.82, 0.68, 0.48), b.r) * (0.92 + 0.16 * d.r); sand *= mix(0.55, 1.0, smoothstep(0.05, 0.75, vW.y + (b.g - 0.5) * 0.5));
  vec3 grass = mix(vec3(0.060, 0.115, 0.022), vec3(0.165, 0.190, 0.048), a.r * 0.6 + b.g * 0.5) * (0.62 + 0.75 * d.g);
  vec3 rock = mix(vec3(0.27, 0.23, 0.19), vec3(0.45, 0.38, 0.30), b.b * 0.6 + a.g * 0.4) * (0.7 + 0.6 * d.r);
  float g = smoothstep(1.5, 2.7, vW.y + (a.g - 0.5) * 1.6 + (b.r - 0.5) * 1.2); vec3 alb = mix(sand, grass, g); alb = mix(alb, rock, smoothstep(0.30, 0.46, slope + (b.r - 0.5) * 0.16));
  // city ground: pale stone slabs with lawns
  if (vD.y > 0.01) { vec2 q = vW.xz / 2.4, f = fwidth(q); float j = max(agLine(fract(q.x + 0.5) - 0.5, 0.006, f.x), agLine(fract(q.y + 0.5) - 0.5, 0.006, f.y)); vec3 pv = mix(vec3(0.50, 0.42, 0.32), vec3(0.60, 0.51, 0.40), agHash21(floor(q)) * 0.5 + b.r * 0.5) * (1.0 - 0.35 * j);
    alb = mix(alb, mix(pv, grass, smoothstep(0.42, 0.62, a.a * 0.7 + b.r * 0.25) * 0.75), smoothstep(0.3, 0.7, vD.y)); }
  float sh = agSunShadow(vW, N), nl = max(dot(N, L), 0.0), ao = mix(0.75, 1.0, d.r);
  vec3 c;
  if (uUnder > 0.5) { // sea bed seen from the tunnel
    float dep = max(-vW.y, 0.0); vec3 sb = mix(vec3(0.50, 0.46, 0.36), vec3(0.62, 0.58, 0.46), b.r); float rp = sin((vW.x * 0.6 + vW.z * 1.1) * 3.0 + b.r * 9.0) * 0.5 + 0.5; sb *= 0.82 + 0.25 * rp * (1.0 - smoothstep(20.0, 60.0, length(cameraPosition - vW)));
    float wall = smoothstep(0.22, 0.42, slope + (b.r - 0.5) * 0.2); vec4 st = texture(agNoiseTex, vec2((vW.x + vW.z) * 0.035, vW.y * 0.16)), s2 = texture(agNoiseTex, vec2((vW.x - vW.z) * 0.12, vW.y * 0.19)); vec3 rk = mix(vec3(0.22, 0.19, 0.20), vec3(0.50, 0.43, 0.38), st.r * 0.6 + s2.g * 0.5); rk = mix(rk, vec3(0.62, 0.20, 0.32), smoothstep(0.56, 0.70, s2.r) * 0.75); rk = mix(rk, vec3(0.66, 0.44, 0.14), smoothstep(0.60, 0.72, s2.b) * 0.7); sb = mix(sb, rk, wall); sb = mix(sb, vec3(0.06, 0.12, 0.05), smoothstep(0.60, 0.72, a.r) * 0.7);
    vec3 down = vec3(0.10, 0.62, 0.66) * exp(-dep * 0.020); c = sb * down * (0.62 + 0.38 * N.y + 0.25 * wall) * (0.34 + 0.35 * wall + 0.95 * caustic(vW.xz * 0.33 + vW.y * 0.1, agTime.x * 1.6) * smoothstep(0.1, 0.8, N.y));
  } else c = alb * (agIrr(N) * ao + agSunColor.rgb * nl * sh + agFxDiffuse(vW, N, 0.2)) / AG_PI;
  gl_FragColor = vec4(c, 0.0);
}
`;
