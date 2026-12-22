/** GLSL shared by the car materials. Everything is prefixed `cr` so it cannot clash with the render pipeline's `ag` helpers. */

export const CR_NOISE = /* glsl */`
float crHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 crHash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float crNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(crHash(i), crHash(i + vec3(1, 0, 0)), f.x), mix(crHash(i + vec3(0, 1, 0)), crHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(crHash(i + vec3(0, 0, 1)), crHash(i + vec3(1, 0, 1)), f.x), mix(crHash(i + vec3(0, 1, 1)), crHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

export const VERT_PARS = /* glsl */`
attribute vec4 aCol;
attribute vec4 aMat;
varying vec4 vCrCol; varying vec4 vCrMat; varying vec3 vCrP; varying vec3 vCrN; varying vec2 vCrUv; varying vec3 vCrB;
uniform vec4 uWheelC; // x track half width, y wheel centre height, z grav-lock, w unused
`;
export const VERT_MAIN = /* glsl */`
vCrCol = aCol; vCrMat = aMat; vCrP = position; vCrN = normal; vCrUv = uv;
`;
/** After skinning: position in the car frame (used to shade tyres inside the arches). */
export const VERT_POST = /* glsl */`
vCrB = transformed;
`;

export const FRAG_PARS = /* glsl */`
varying vec4 vCrCol; varying vec4 vCrMat; varying vec3 vCrP; varying vec3 vCrN; varying vec2 vCrUv; varying vec3 vCrB;
uniform vec3 uBase; uniform vec3 uAccent; uniform vec3 uInk; uniform vec3 uGlow; uniform vec3 uShift;
uniform vec4 uFin;    // x metalness, y roughness, z flake, w pearl
uniform vec4 uCoat;   // x clearcoat, y coat roughness, z carbon weave 0/1, w edge darkening of the flop
uniform vec3 uDim;    // half width, height, half length
uniform float uTime;
uniform float uDirt;
${CR_NOISE}
float crSat(float x) { return clamp(x, 0.0, 1.0); }
float crAO = 1.0;

// 2x2 twill. Returns x = albedo factor, yzw = tangent-space tilt mapped to the projection axes.
vec4 crTwill(vec3 p, vec3 n, float scale) {
  vec3 a = abs(n); vec2 uv; vec3 ax, ay;
  if (a.y > a.x && a.y > a.z) { uv = p.xz; ax = vec3(1, 0, 0); ay = vec3(0, 0, 1); }
  else if (a.x > a.z) { uv = p.zy; ax = vec3(0, 0, 1); ay = vec3(0, 1, 0); }
  else { uv = p.xy; ax = vec3(1, 0, 0); ay = vec3(0, 1, 0); }
  uv = mat2(0.7071, -0.7071, 0.7071, 0.7071) * uv * scale;
  float px = max(length(dFdx(uv)), length(dFdy(uv)));
  float fade = 1.0 - smoothstep(0.18, 0.75, px);
  vec2 c = floor(uv), f = fract(uv) - 0.5;
  float over = step(1.5, mod(c.x + c.y, 4.0));
  vec2 t = over > 0.5 ? vec2(f.x * 1.5, 0.0) : vec2(0.0, f.y * 1.5);
  float strand = over > 0.5 ? 1.0 - 1.6 * f.x * f.x : 1.0 - 1.6 * f.y * f.y;
  float k = mix(0.72, 1.36, over) * strand;
  t = mat2(0.7071, 0.7071, -0.7071, 0.7071) * t;
  return vec4(mix(1.0, k, fade), (ax * t.x + ay * t.y) * fade);
}
`;

/** Livery: up to six flat colour layers defined in normalised car space, so graphics wrap the body without seams. */
export const LIVERY_PARS = /* glsl */`
#define CR_LAYERS 6
uniform vec4 uLayA[CR_LAYERS]; // dir.xyz (in |x|, y, z), offset
uniform vec4 uLayB[CR_LAYERS]; // lo, hi, repeat period, repeat duty
uniform vec4 uLayC[CR_LAYERS]; // mask dir.xyz, mask offset (kept where > 0)
uniform vec4 uLayD[CR_LAYERS]; // colour 0 base 1 accent 2 ink 3 carbon, mode, min normal.y, max normal.y
uniform sampler2D uDecals;
uniform vec3 uDecDigit; uniform vec3 uDecPlate; uniform vec3 uDecText;
uniform vec4 uDecalFit;        // half length, half width, height, 0 off / 1 + how far from the centre line side graphics start
float crEdge(float d) { float w = max(fwidth(d), 1e-5); return clamp(d / w + 0.5, 0.0, 1.0); }

// returns colour in rgb and the bare-carbon weight in a
vec4 crLivery(vec3 p, vec3 n) {
  vec3 q = vec3(abs(p.x) / uDim.x, p.y / uDim.y, p.z / uDim.z);
  vec4 col = vec4(uBase, uCoat.z);
  for (int i = 0; i < CR_LAYERS; i++) {
    vec4 A = uLayA[i], B = uLayB[i], C = uLayC[i], D = uLayD[i];
    if (D.x < -0.5) continue;
    float d = dot(q, A.xyz) + A.w;
    float m;
    if (D.y > 2.5) {            // topographic contours
      float h = crNoise(p * vec3(1.7, 2.6, 1.15) + 3.7) * 9.0 + d * 2.0;
      float f = abs(fract(h) - 0.5), w = fwidth(h);
      m = clamp((B.w * 0.5 - f) / max(w, 1e-4) + 0.5, 0.0, 1.0) * crEdge(d - B.x) * crEdge(B.y - d) * (1.0 - smoothstep(0.35, 0.9, w));
    } else if (D.y > 1.5) {     // halftone: dots that shrink along the direction
      vec3 a = abs(n); vec2 g = (a.y > a.x && a.y > a.z) ? p.xz : (a.x > a.z ? p.zy : p.xy);
      g = mat2(0.866, 0.5, -0.5, 0.866) * g / B.z; vec2 c = fract(g) - 0.5;
      float s = crSat((d - B.x) / (B.y - B.x)) * 0.76, w = fwidth(g.x) + fwidth(g.y);
      float dots = clamp((s - length(c)) / max(w * 0.7, 1e-4) + 0.5, 0.0, 1.0);
      m = mix(dots, crSat(s * s * 3.1), smoothstep(0.5, 1.2, w));
    } else {
      m = crEdge(d - B.x) * crEdge(B.y - d);
      if (B.z > 0.0) { float r = (d - B.x) / B.z, w = max(fwidth(r), 1e-5), f = fract(r); m *= clamp((B.w - f) / w + 0.5, 0.0, 1.0) * clamp(f / w + 0.5, 0.0, 1.0); }
    }
    m *= crEdge(dot(q, C.xyz) + C.w) * smoothstep(D.z - 0.04, D.z + 0.04, n.y) * smoothstep(D.w + 0.04, D.w - 0.04, n.y);
    vec4 t = D.x > 2.5 ? vec4(vec3(0.03), 1.0) : vec4(D.x > 1.5 ? uInk : D.x > 0.5 ? uAccent : uBase, 0.0);
    col = mix(col, t, m);
  }
  if (uDecalFit.w > 0.5) {
    vec2 uv = vec2(-1.0); float u = (p.z + uDecalFit.x) / (2.0 * uDecalFit.x);
    // side graphics: outer flanks, plus upright plates seen from inside; slopes that face the centre line
    // and the foot of a dorsal fin stay clean
    if (n.y > 0.52) uv = vec2(u, (p.x + uDecalFit.y) / (2.0 * uDecalFit.y) * 0.4);
    else if (abs(n.x) > (n.x * p.x < 0.0 ? 0.985 : 0.45) && (abs(p.x) > uDecalFit.w - 1.0 || p.y > 0.78)) uv = vec2(u, (n.x > 0.0 ? 0.7 : 1.0) - crSat(p.y / uDecalFit.z) * 0.3);
    vec2 dx = vec2(dFdx(p.z) / (2.0 * uDecalFit.x), 0.0), dy = vec2(dFdy(p.z) / (2.0 * uDecalFit.x), 0.0);
    if (n.y > 0.52) { dx.y = dFdx(p.x) / (2.0 * uDecalFit.y) * 0.4; dy.y = dFdy(p.x) / (2.0 * uDecalFit.y) * 0.4; }
    else { dx.y = -dFdx(p.y) / uDecalFit.z * 0.3; dy.y = -dFdy(p.y) / uDecalFit.z * 0.3; }
    vec3 t = textureGrad(uDecals, uv, dx, dy).rgb; float a = t.r + t.g + t.b;
    if (uv.x > 0.0 && uv.x < 1.0 && a > 0.004) col = mix(col, vec4((uDecDigit * t.r + uDecPlate * t.g + uDecText * t.b) / a, 0.0), min(a, 1.0));
  }
  return col;
}
`;
