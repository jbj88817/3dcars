/** Blurred mirror images for wet ground, where screen-space reflections cannot see: the dancer, and for the road the koi wheel, the moon and the lit windows of the trains. */
export const MIRROR_GLSL = /* glsl */`
uniform vec4 uHolo;
vec3 holoMirror(vec3 P, vec3 R) { vec2 d = uHolo.xz - P.xz; float rr = max(dot(R.xz, R.xz), 1e-4), t = dot(d, R.xz) / rr; if (t < 0.0) return vec3(0.0); float miss = length(P.xz + R.xz * t - uHolo.xz), h = P.y + R.y * t - uHolo.y, L = t * sqrt(rr), w = uHolo.w * 0.072 + L * 0.025; return vec3(0.0060, 0.6867, 0.3050) * exp(-miss * miss / (w * w)) * smoothstep(-2.0, 6.0, h) * smoothstep(uHolo.w, uHolo.w * 0.7, h) * smoothstep(560.0, 260.0, L); }
`;
export const DISC_GLSL = /* glsl */`
uniform vec4 uWheel, uWheelN, uMoon, uMoonN; // centre + radius, axis + angular speed
vec3 discMirror(vec3 P, vec3 R) {
  vec3 c = vec3(0.0); float dn = dot(R, uWheelN.xyz), t = dot(uWheel.xyz - P, uWheelN.xyz) / dn;
  if (t > 0.0 && t < 460.0) { vec3 q = P + R * t - uWheel.xyz, e = normalize(cross(vec3(0.0, 1.0, 0.0), uWheelN.xyz)); vec2 v = vec2(dot(q, e), dot(q, cross(uWheelN.xyz, e))) / uWheel.w; float r = length(v), a = atan(v.y, v.x) - agTime.x * uWheelN.w, fish = smoothstep(0.62, 0.0, abs(fract(a / 3.14159265 + 0.5) - 0.5) * 2.0) * smoothstep(0.42, 0.0, abs(r - 1.0)); c += (vec3(1.0, 0.30, 0.06) * fish * 1.1 + vec3(0.004, 0.42, 0.19) * smoothstep(1.5, 0.2, r) * 0.16 + vec3(1.0, 0.50, 0.17) * smoothstep(0.16, 0.0, abs(r - 1.42)) * 0.35) * smoothstep(460.0, 260.0, t); }
  dn = dot(R, uMoonN.xyz); t = dot(uMoon.xyz - P, uMoonN.xyz) / dn; if (t > 0.0) { vec3 q = P + R * t - uMoon.xyz; float r = length(q) / uMoon.w; c += vec3(1.0, 0.56, 0.24) * smoothstep(1.25, 0.55, r) * 0.42; }
  return c;
}
`;
