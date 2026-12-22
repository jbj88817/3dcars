/** Night over the ninth level: low cloud lit from below, two rows of far city in the haze, the lower levels glowing under everything, rare soft lightning. */
import * as THREE from 'three';

const FRAG = /* glsl */`
#include <ag_common>
uniform sampler2D agNoiseTex; uniform float uFlash; uniform vec2 uFlashDir; varying vec3 vD;
vec4 nz(vec2 p) { return textureLod(agNoiseTex, p, clamp(log2(length(fwidth(p)) * 512.0), 0.0, 6.0)); }
// a row of far buildings: returns light, height mask in a
vec4 row(vec3 d, float n, float seed, float hMin, float hMax, float lit, float haze) {
  float az = atan(d.x, -d.z) / 6.2831853 + 0.5, u = az * n, i = floor(u), h = agHash11(i + seed), h2 = agHash11(i * 1.7 + seed + 9.0); float f = fract(u), w = 0.32 + 0.18 * h2, y = d.y / max(length(d.xz), 1e-3);
  float big = step(0.86, agHash11(floor(u / 5.0) + seed * 3.0)); float top = mix(hMin, hMax, h * h) * (1.0 + big * 0.9) * (0.75 + 0.5 * agHash11(floor(u / 9.0) + seed)); float step2 = step(0.5, h2) * step(abs(f - 0.5), w * 0.45) * top * 0.18;
  float e = fwidth(y) * 1.2 + 1e-5, m = smoothstep(top + step2 + e, top + step2 - e, y) * smoothstep(w + fwidth(u), w - fwidth(u), abs(f - 0.5)); if (fwidth(u) > 0.4) m = 0.0;
  vec2 c = vec2(f * 9.0, y / hMax * 60.0), id = floor(c); float cl = agHash21(floor(id / vec2(3.0, 5.0)) + i * 13.0), on = step(agHash21(id + i * 7.0 + seed), lit * (0.3 + 1.4 * cl)); vec2 q = abs(fract(c) - 0.5); float win = smoothstep(0.42, 0.25, q.x) * smoothstep(0.4, 0.2, q.y);
  float fade = clamp(1.0 - max(fwidth(c.x), fwidth(c.y)) * 0.7, 0.0, 1.0); vec3 col = mix(vec3(1.0, 0.56, 0.25), vec3(0.55, 0.75, 1.0), step(0.72, agHash21(id * 1.3 + i)));
  vec3 l = col * mix(lit * 0.22, on * win, fade) * haze; l += vec3(1.0, 0.08, 0.05) * 3.0 * haze * smoothstep(e * 2.5, 0.0, abs(y - top - step2)) * step(0.8, h2) * smoothstep(0.03, 0.0, abs(f - 0.5)) * (0.5 + 0.5 * sin(agTime.x * 2.2 + i)); return vec4(l, m);
}
void main() {
  vec3 d = normalize(vD); float y = d.y, hy = y / max(length(d.xz), 1e-3); float t = agTime.x;
  vec3 zen = vec3(0.0032, 0.0062, 0.0145), hor = vec3(0.021, 0.030, 0.050), glow = vec3(0.115, 0.048, 0.016);
  float dirW = 0.55 + 0.45 * sin(atan(d.x, d.z) * 2.0 + 0.7), dirJ = pow(0.5 + 0.5 * sin(atan(d.x, d.z) + 2.1), 4.0);
  vec3 c = mix(hor, zen, pow(clamp(y, 0.0, 1.0), 0.4));
  c += (glow * dirW + vec3(0.004, 0.05, 0.034) * dirJ) * exp(-max(y, 0.0) * 5.5);
  if (y > 0.012) {                                       // cloud base, lit from beneath by the streets
    vec2 p = d.xz / (y + 0.10) * 0.10; vec4 a = nz(p + vec2(t * 0.0011, 0.0)), b = nz(p * 2.7 + vec2(0.0, t * 0.0019) + a.rg * 0.10), e = nz(p * 7.0 - a.gr * 0.2); float dn = a.g * 0.55 + b.r * 0.32 + e.g * 0.13, cov = smoothstep(0.40, 0.68, dn), thick = smoothstep(0.45, 0.8, dn);
    float up = exp(-y * 1.7); vec3 under = (glow * (0.25 + 3.4 * smoothstep(0.35, 0.7, a.r) * (0.4 + 0.6 * b.g)) * dirW * 1.7 + vec3(0.005, 0.045, 0.034) * dirJ * 2.2 + vec3(0.012, 0.022, 0.046)) * up; vec3 cl = under * mix(1.35, 0.35, smoothstep(0.36, 0.66, e.g * 0.45 + b.g * 0.55)) + vec3(0.002, 0.004, 0.009);
    c = mix(c, cl, cov * smoothstep(0.012, 0.10, y));
    float az = dot(normalize(d.xz + 1e-4), uFlashDir), fl = uFlash * (0.15 + 0.85 * pow(max(az, 0.0), 5.0)) * exp(-y * 1.6); c += vec3(0.42, 0.56, 0.95) * fl * (0.18 + 1.1 * (1.0 - thick) * cov + 0.4 * (1.0 - cov));
  }
  if (agCam.w < 0.5) {
    vec4 r1 = row(d, 210.0, 3.0, 0.02, 0.15, 0.55, 0.16); c = mix(c, hor * 0.95 + glow * 0.35 * dirW + r1.rgb, r1.a * 0.85); vec4 r2 = row(d, 120.0, 17.0, 0.015, 0.19, 0.5, 0.30); c = mix(c, hor * 0.62 + glow * 0.18 * dirW + r2.rgb, r2.a * 0.92);
  }
  if (y < 0.0) {                                         // the levels below: streets as rivers of light
    vec3 fogc = hor * 0.8 + glow * 0.8 * dirW; float dist = (cameraPosition.y + 26.0) / max(-y, 1e-3); vec2 p = cameraPosition.xz + d.xz * dist; vec2 g = p / vec2(74.0, 58.0), id = floor(g), q = abs(fract(g) - 0.5); vec2 fw = fwidth(g); float ff = clamp(1.0 - max(fw.x, fw.y) * 1.4, 0.0, 1.0);
    float st = max(smoothstep(0.43 - fw.x, 0.5, q.x), smoothstep(0.42 - fw.y, 0.5, q.y)), h = agHash21(id); vec3 sc = mix(vec3(1.0, 0.42, 0.12), vec3(0.10, 0.75, 0.5), step(0.82, agHash21(floor(p / 330.0)))); float big = nz(p / 2600.0).r;
    float cars = smoothstep(0.05, 0.0, abs(fract(p.x / 21.0 + t * (h > 0.5 ? 0.5 : -0.6) + h * 9.0) - 0.5)) * smoothstep(0.47, 0.49, q.y) + smoothstep(0.05, 0.0, abs(fract(p.y / 23.0 + t * 0.55 + h * 5.0) - 0.5)) * smoothstep(0.47, 0.49, q.x);
    vec2 w = floor(p / 5.0); float win = step(0.93, agHash21(w)) * step(max(q.x, q.y), 0.40) * clamp(1.0 - max(fwidth(p.x), fwidth(p.y)) / 5.0, 0.0, 1.0);
    vec3 floor_ = sc * (st * st * 0.95 + cars * 3.4) * (0.35 + 1.3 * big) + mix(vec3(1.0, 0.6, 0.3), vec3(0.6, 0.8, 1.0), step(0.75, h)) * win * 1.3 + vec3(0.004, 0.007, 0.013); floor_ = mix(sc * 0.20 * (0.4 + big), floor_, ff); float k = 1.0 - exp(-dist * 0.0021); if (agCam.w > 0.5) k = 0.65;
    if (agCam.w < 0.5) floor_ *= mix(1.0, 9.0, smoothstep(-0.10, -0.45, y));   // the pipeline's fog lies thick over the lower levels: their light has to be strong to come through
    c = mix(floor_, fogc, k);
  }
  gl_FragColor = vec4(max(c, 0.0), 0.0);
}`;
export function createSky(shared: Record<string, THREE.IUniform>, flash: THREE.IUniform, dir: THREE.IUniform) {
  const mat = new THREE.ShaderMaterial({ name: 'shinkaiSky', side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { agNoiseTex: shared.agNoiseTex, uFlash: flash, uFlashDir: dir }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }', fragmentShader: FRAG });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 40, 24), mat); m.name = 'sky'; m.frustumCulled = false; return m;
}
