/** Blurred mirror image of the dancer for wet ground, where screen-space reflections cannot see her. */
export const MIRROR_GLSL = /* glsl */`
uniform vec4 uHolo;
vec3 holoMirror(vec3 P, vec3 R) { vec2 d = uHolo.xz - P.xz; float rr = max(dot(R.xz, R.xz), 1e-4), t = dot(d, R.xz) / rr; if (t < 0.0) return vec3(0.0); float miss = length(P.xz + R.xz * t - uHolo.xz), h = P.y + R.y * t - uHolo.y, L = t * sqrt(rr), w = 5.5 + L * 0.03; return vec3(0.0060, 0.6867, 0.3050) * exp(-miss * miss / (w * w)) * smoothstep(-2.0, 6.0, h) * smoothstep(uHolo.w, uHolo.w * 0.7, h) * smoothstep(420.0, 160.0, L); }
`;
