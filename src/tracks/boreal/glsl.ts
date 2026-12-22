/** Shared GLSL of the circuit: baked land light, snow, ice. */
export const LAND = /* glsl */`
uniform sampler2D uIn; uniform sampler2D uOut; uniform vec4 uInR; uniform vec4 uOutR; uniform sampler2D uSnow;
// baked at 2 m near the circuit, 8 m in the ranges: rg = normal xz, b = long sun shadow, a = sky visibility
vec4 landMap(vec3 P) {
  vec2 a = (P.xz - uInR.xy) * uInR.zw, e = min(a, 1.0 - a); float k = smoothstep(0.0, 0.02, min(e.x, e.y));
  vec4 o = k < 1.0 ? texture(uOut, (P.xz - uOutR.xy) * uOutR.zw) : vec4(0.0);
  return k > 0.0 ? mix(o, texture(uIn, a), k) : o;
}
vec3 landNormal(vec4 m) { vec2 q = m.rg * 2.0 - 1.0; return normalize(vec3(q.x, sqrt(max(0.02, 1.0 - dot(q, q))), q.y)); }
`;

/** Snow lighting: chalk white, blue bounce in the shade, light that leaks past the terminator, stable glints. */
export const SNOW = /* glsl */`
vec3 snowDetail(vec3 P, vec3 N, float dist, out float shade) {
  vec4 a = texture(uSnow, P.xz * mat2(0.8, -0.6, 0.6, 0.8) / 23.0), b = texture(uSnow, P.xz * mat2(0.94, 0.34, -0.34, 0.94) / 6.1); float k1 = 1.0 / (1.0 + dist * 0.006), k2 = 1.0 / (1.0 + dist * 0.05);
  vec2 s = (a.rg - 0.5) * 0.95 * k1 + (b.rg - 0.5) * 0.45 * k2; shade = mix(1.0, 0.72 + 0.56 * a.b, k1);
  s = mat2(0.8, 0.6, -0.6, 0.8) * s; return normalize(N - vec3(s.x, 0.0, s.y));
}
// one glint per cell and level; the level follows the pixel footprint so the grid never undersamples
float glints(vec3 P, vec3 V, float dist) {
  float px = dist * 2.4 / agRes.y, lv = max(0.0, log2(max(px, 1e-4) / 0.011)), l0 = floor(lv), f = lv - l0, s = 0.0;
  for (int i = 0; i < 2; i++) {
    float c = 0.028 * exp2(l0 + float(i)); vec2 q = P.xz / c, id = floor(q), h = agHash22(id + 17.0 * (l0 + float(i))); vec2 o = fract(q) - 0.25 - 0.5 * h; float d = smoothstep(0.32, 0.05, length(o));
    vec3 n = normalize(vec3(agHash21(id + 3.7) - 0.5, 0.55, agHash21(id + 9.1) - 0.5)); vec3 H = normalize(V + agSunDir.xyz); s += d * smoothstep(0.988, 0.9995, dot(n, H)) * (i == 0 ? 1.0 - f : f);
  }
  return s * exp(-dist * 0.012);
}
vec3 snowLight(vec3 P, vec3 N, vec3 Ng, vec3 V, float lit, float ao, float shade, float dist) {
  float nl = dot(N, agSunDir.xyz), w = max(0.0, (nl + 0.12) / 1.12); vec3 alb = vec3(0.80, 0.845, 0.90) * shade;
  vec3 sun = agSunColor.rgb * mix(w, w * w * (3.0 - 2.0 * w), 0.25) * lit;
  // light scattered out of lit crests reddens at the terminator
  sun += agSunColor.rgb * vec3(0.30, 0.10, 0.06) * exp(-agSq((nl - 0.02) * 9.0)) * lit * 0.5;
  vec3 amb = (agAmbient(N) + AG_PI * agEnvIrradiance(N) * 0.85) * ao; amb *= mix(vec3(0.78, 0.92, 1.14), vec3(1.0), ao);
  vec3 c = alb / AG_PI * (sun + amb + agFxDiffuse(P, N, 0.35));
  // grazing sheen towards the sun
  float g = pow(1.0 - max(dot(N, V), 0.0), 4.0) * pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0); c += agSunColor.rgb * g * 0.10 * lit;
  return c + agSunColor.rgb * glints(P, V, dist) * lit * 2.2;
}
`;

/**
 * Glacier ice. Baked per vertex: d = (sky visibility, thickness / 14 m, light arriving inside, sun), j = (slope of the plain form, convexity, lamp light, frozen falls).
 * A dark blue body, turquoise where it is thin, milk bands and fracture planes at parallax depth, a frosted skin on ledges and worn edges.
 */
export const ICE = /* glsl */`
uniform sampler2D uIceN; uniform sampler2D uIceB;
struct IceOut { vec3 c; float gloss; };
const vec3 LAMP = vec3(1.0, 0.50, 0.17);
vec3 iceAbsorb(float m) { return exp(-vec3(0.400, 0.078, 0.040) * m); }
IceOut iceShade(vec3 P, vec3 Ng, vec3 V, vec4 d, vec4 j, float lit, float dist) {
  vec3 an = abs(Ng); bool sx = an.x > an.z; vec2 uv = (sx ? P.zy : P.xy) / 15.0;
  if (an.y > 0.75) uv = P.xz / 15.0;
  vec3 Tu = sx ? vec3(0, 0, 1) : vec3(1, 0, 0); if (an.y > 0.75) Tu = vec3(1, 0, 0); Tu = normalize(Tu - Ng * dot(Tu, Ng)); vec3 Tv = normalize(cross(Ng, Tu)); if (Tv.y < 0.0) Tv = -Tv;
  float near = 1.0 / (1.0 + dist * 0.030), mid = 1.0 / (1.0 + dist * 0.010), conv = j.y * 2.0 - 1.0, fall = j.w;
  vec4 n1 = texture(uIceN, uv), n2 = vec4(0.5, 0.5, 0.0, 0.0), b1 = texture(uIceB, uv * vec2(0.6, 1.0)), nz = texture(agNoiseTex, uv * 0.31 + 0.17), fl = vec4(0.5), fm = vec4(0.5); vec2 gx = dFdx(uv), gy = dFdy(uv);
  if (dist < 260.0) n2 = textureGrad(uIceN, uv.yx * 3.7 + 0.37, gx.yx * 3.7, gy.yx * 3.7);
  if (fall > 0.004) { fl = textureGrad(agNoiseTex, vec2(uv.x * 0.55, uv.y * 0.10) + 0.2, gx * vec2(0.55, 0.10), gy * vec2(0.55, 0.10)); fm = textureGrad(agNoiseTex, vec2(uv.x * 1.9, uv.y * 0.22) + 0.6, gx * vec2(1.9, 0.22), gy * vec2(1.9, 0.22)); }
  vec2 sl = (n1.rg - 0.5) * 0.70 * mid * (1.0 - fall * 0.7) + (n2.rg - 0.5) * 0.40 * near; sl.x += ((fl.b - 0.5) * 1.1 + (fm.b - 0.5) * 0.45 * mid) * fall; vec3 N = normalize(Ng - Tu * sl.x - Tv * sl.y);
  float NoV = max(dot(N, V), 0.03);
  // look into the volume: refracted ray in the tangent frame, planes at two depths
  vec3 R = refract(-V, normalize(mix(Ng, N, 0.6)), 1.0 / 1.31); vec2 r = clamp(vec2(dot(R, Tu), dot(R, Tv)) / max(0.25, -dot(R, Ng)), -1.6, 1.6);
  vec4 p1 = texture(uIceN, uv * 0.93 + r * 0.045 + 0.13), p2 = texture(uIceN, uv.yx * 0.61 + r.yx * 0.085 + 0.53), q1 = texture(uIceB, uv * vec2(0.45, 0.8) + r * 0.07 + 0.3);
  // annual layers: long level bands, warped, some clear and dark, some full of air
  float yy = P.y + (nz.r - 0.5) * 7.0 + (b1.r - 0.5) * 1.4, band = texture(agNoiseTex, vec2(0.37, yy * 0.021)).r * 0.6 + texture(agNoiseTex, vec2(0.81, yy * 0.083)).g * 0.4;
  float milk = smoothstep(0.40, 0.72, band + (q1.r - 0.5) * 0.20 + (q1.g - 0.5) * 0.15); milk = mix(milk, smoothstep(0.30, 0.78, fl.b * 0.80 + fm.b * 0.25), fall * 0.85);
  float back = pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0); vec3 sk = agSky.rgb + AG_PI * agEnvIrradiance(vec3(0, 1, 0)) * 0.8; sk = mix(vec3(agLuma(sk)), sk, 0.45) * vec3(0.86, 1.02, 1.04);
  float edge = smoothstep(0.06, 0.50, conv), hollow = smoothstep(0.02, -0.45, conv), thin = clamp(1.0 - d.y + edge * 0.45 - hollow * 0.25 + (nz.g - 0.5) * 0.5, 0.0, 1.0 - 0.35 * fall);
  vec3 sunI = agLuma(agSunColor.rgb) * vec3(0.66, 0.84, 1.06);   // light inside the ice has lost its warmth
  float path = mix(8.6, 0.9, thin) * (1.18 - 0.55 * milk) * (0.80 + 0.22 / (0.35 + NoV));
  vec3 arrive = sk * (0.42 + 0.75 * d.x + 1.5 * d.z * (1.0 - 0.55 * fall)) + sunI * d.z * (1.0 - 0.6 * fall) * (0.30 + 1.3 * back) * (0.35 + 0.65 * lit);
  // the cathedral: daylight from its two openings, the glow of the camp on the floor
  float cv = 1.0 - smoothstep(118.0, 135.0, length((P - vec3(-250.3, 88.0, -1941.7)) * vec3(1.0, 1.1, 1.0))); vec3 camp = vec3(0.0);
  if (cv > 0.0) {
    vec3 a = vec3(-228.0, 96.0, -1935.0) - P, b = vec3(-290.0, 98.0, -1970.0) - P, f = vec3(-256.0, 70.0, -1944.0) - P; float la = dot(a, a), lb = dot(b, b), lf = dot(f, f);
    arrive += vec3(0.62, 0.92, 1.10) * cv * (2.6 * (0.45 + 0.55 * max(dot(Ng, a) / sqrt(la), 0.0)) / (1.0 + la / 2300.0) + 1.3 * (0.45 + 0.55 * max(dot(Ng, b) / sqrt(lb), 0.0)) / (1.0 + lb / 1200.0)) * (0.35 + 0.8 * thin); camp = LAMP * cv * 1.5 * (0.25 + 0.75 * max(dot(N, f) / sqrt(lf), 0.0)) / (1.0 + lf / 700.0);
  }
  float facet = 0.78 + 0.62 * max(dot(Ng, normalize(vec3(agSunDir.x, 1.1, agSunDir.z))), 0.0) + 0.16 * max(Ng.y, 0.0); facet = mix(facet, 1.0, 0.45 * cv + 0.5 * fall);
  vec3 body = facet * iceAbsorb(path) * arrive * (0.30 + 0.42 * milk + 0.18 * thin + 0.42 * fall * (0.4 + 0.6 * milk));
  #ifndef LOOSE
  // light travels far inside the glacier: where little sky arrives, veins and thin edges glow by themselves, in large uneven patches
  { float rift = 1.0 - smoothstep(0.30, 0.95, d.x), vein = smoothstep(0.40, 0.72, texture(agNoiseTex, uv * 0.085 + 0.41).r * 0.65 + texture(agNoiseTex, uv * 0.21 + r * 0.03).b * 0.35), rim = edge * edge * (1.0 - fall * 0.5); vec3 deepc = mix(vec3(0.010, 0.120, 0.245), vec3(0.020, 0.330, 0.430), vein);
    body += rift * (deepc * (0.20 + 0.95 * vein) * (0.45 + 0.75 * milk) + vec3(0.050, 0.470, 0.560) * thin * thin * (0.12 + 0.75 * vein) + vec3(0.30, 0.95, 1.05) * rim * (0.10 + 0.40 * vein) + vec3(0.12, 0.62, 0.74) * p1.b * vein * 0.40) * (1.0 + 0.25 * cv); }
  #endif
  // fracture planes flash where they face the light
  float cr = mix(0.25, 1.0, mid); vec3 fr = (p1.b * 0.30 * iceAbsorb(1.3) + p2.b * 0.20 * iceAbsorb(3.0)) * arrive * 0.6 * cr; fr += smoothstep(0.72, 0.98, p1.r) * smoothstep(0.35, 0.9, p1.g) * iceAbsorb(1.6) * arrive * 0.20;
  fr += q1.b * iceAbsorb(2.0) * arrive * 0.24 * cr + b1.b * arrive * 0.15 * cr; fr *= facet;
  // frosted skin: ledges, worn edges, drifts of rime
  float rime = nz.r * 0.55 + b1.r * 0.45, frost = clamp(0.04 + 0.80 * smoothstep(0.12, 0.62, mix(N.y, Ng.y, 0.6) + (rime - 0.5) * 0.55) + 0.70 * edge * smoothstep(0.25, 0.70, rime) + 0.22 * milk * smoothstep(0.25, 0.75, rime) + 0.20 * n1.b * mid + 0.22 * fall * smoothstep(0.35, 0.75, fl.b * 0.6 + fm.b * 0.4) + lit * (0.16 + 0.16 * smoothstep(0.25, 0.70, rime + (nz.g - 0.5) * 0.5)), 0.0, 0.92);
  float nl = max((dot(N, agSunDir.xyz) + 0.25) / 1.25, 0.0);
  vec3 amb = (agAmbient(N) + AG_PI * agEnvIrradiance(N) * 0.8) * (0.10 + 0.90 * d.x), dif = vec3(0.70, 0.80, 0.88) / AG_PI * (agSunColor.rgb * nl * lit + amb + agFxDiffuse(P, N, 0.5));
  // sun that enters the lit skin: pale, its warmth survives only near the surface
  vec3 sss = sunI * lit * (0.04 + 0.20 * nl) * iceAbsorb(1.0 + 3.6 * (1.0 - thin));
  IceOut o; o.gloss = clamp(0.66 - 0.60 * frost - 0.10 * milk, 0.04, 0.7);
  o.c = mix(body + fr + sss, dif, frost * 0.72);
  // lamps at the foot of the wall soak into it
  o.c += LAMP * j.z * (iceAbsorb(0.8) * (0.55 + 0.5 * milk + 0.5 * p1.b) + frost * 0.6) * 2.6 + camp * (iceAbsorb(0.9) * (0.3 + 0.6 * milk) + frost * 0.6);
  vec3 H = normalize(V + agSunDir.xyz); float a = mix(0.10, 0.45, frost), a2 = a * a; float nh = max(dot(N, H), 0.0), D = a2 / (AG_PI * agSq(nh * nh * (a2 - 1.0) + 1.0));
  o.c += agSunColor.rgb * lit * min(D * 0.02, 3.0) * max(dot(N, agSunDir.xyz), 0.0) * (0.3 + 2.0 * pow(1.0 - max(dot(V, H), 0.0), 5.0));
  o.c += agEnvRadiance(reflect(-V, N), agGlossToRough(o.gloss)) * agMirror(o.gloss, NoV) * (0.25 + 0.75 * d.x) + agFxDiffuse(P, N, 0.8) * iceAbsorb(1.5) * 0.10;
  return o;
}
`;
