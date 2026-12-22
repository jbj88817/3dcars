/**
 * The sea. A sum of 40 waves is drawn every frame into two small tiling slope maps (with squared slopes, so the mip chain
 * knows how rough the water is). The surface combines four scales of them: the part a pixel can resolve bends the
 * reflections, the rest widens the sun glitter, so the path to the sun never aliases.
 */
import * as THREE from 'three';
import type { EnvContext } from '../../core/types';
import { PANO } from './glsl';
import { CELL, D, NX, NZ, W, X0, Z0, type Site } from './site';

const WAVES = 40;
const SPEC_FRAG = /* glsl */`
varying vec2 vUv; uniform vec4 uW[${WAVES}]; uniform float uT; uniform float uRate;
void main() {
  vec2 s = vec2(0.0); float jac = 0.0;
  for (int i = 0; i < ${WAVES}; i++) { vec4 w = uW[i]; float ph = 6.2831853 * dot(w.xy, vUv) - w.z * uRate * uT + w.w; float k = length(w.xy), c = cos(ph), a = 0.30 / pow(k, 0.55); s += (w.xy / k) * a * (c + 0.35 * cos(2.0 * ph)); }
  gl_FragColor = vec4(s, s * s);
}
`;
const VERT = /* glsl */`
#include <ag_common>
varying vec3 vW; varying float vHi;
uniform sampler2D tSite; uniform vec4 uSite;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); float d = length(w.xyz - cameraPosition), t = agTime.x; vec4 m = textureLod(tSite, (w.xz - uSite.xy) * uSite.zw, 0.0);
  float amp = mix(0.10, 0.46, smoothstep(9.0, 26.0, m.g)) * smoothstep(420.0, 60.0, d) * smoothstep(1.0, 14.0, m.r);
  vec3 o = vec3(0.0); vHi = 0.0;
  for (int i = 0; i < 4; i++) { float f = float(i), k = 0.16 * pow(1.55, f), a = amp / (1.0 + f * 0.8), an = 0.55 + f * 1.9 - f * f * 0.35; vec2 dr = vec2(cos(an), sin(an)); float ph = dot(dr, w.xz) * k - sqrt(9.8 * k) * t + f * 2.1; o.xz -= dr * a * 0.55 * sin(ph); o.y += a * cos(ph); }
  w.xyz += o; vHi = o.y; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const FRAG = /* glsl */`
#include <ag_common>
#include <ag_env>
#include <ag_sun>
${PANO}
uniform sampler2D tSlopeA; uniform sampler2D tSlopeB; uniform sampler2D tSite; uniform sampler2D agNoiseTex; uniform vec4 uSite; uniform float uUnder;
varying vec3 vW; varying float vHi;
void add(sampler2D t, vec2 uv, mat2 r, float amp, inout vec2 s, inout vec2 v) { vec4 q = texture(t, uv); vec2 e = max(q.zw - q.xy * q.xy, 0.0); s += (r * q.xy) * amp; v += (r[0].x * r[0].x * e + r[1].x * r[1].x * e.yx) * amp * amp; }
float foamTex(vec2 p) { vec4 a = texture(agNoiseTex, p * 0.055 + agTime.x * vec2(0.004, 0.003)), b = texture(agNoiseTex, p.yx * 0.17 - agTime.x * vec2(0.006, 0.002)); return smoothstep(0.30, 0.0, abs(a.r - 0.5)) * 0.55 + smoothstep(0.22, 0.0, abs(b.g - 0.5)) * 0.6; }
void main() {
  vec2 p = vW.xz, su = (p - uSite.xy) * uSite.zw; vec4 m = texture(tSite, clamp(su, 0.0, 1.0));
  float out_ = max(max(-su.x, su.x - 1.0), max(-su.y, su.y - 1.0)); float dep = mix(m.g, 60.0, smoothstep(0.0, 0.4, out_)), shore = m.r + max(out_, 0.0) * 2000.0;
  if (out_ < 0.0 && m.b < 0.0) discard;
  vec3 Vv = cameraPosition - vW; float dist = length(Vv); vec3 V = Vv / dist, L = agSunDir.xyz;
  // slopes: resolved part s, unresolved variance v
  float calm = smoothstep(9.0, 30.0, dep), gust = smoothstep(0.35, 0.65, texture(agNoiseTex, p * 0.0011 + agTime.x * 0.0008).r), amp = mix(0.55, 1.0, calm) * mix(0.72, 1.12, gust) * mix(0.35, 1.0, smoothstep(0.0, 18.0, shore));
  vec2 s = vec2(0.0), v = vec2(0.0); float t = agTime.x;
  const mat2 r1 = mat2(0.927, 0.375, -0.375, 0.927), r2 = mat2(0.602, -0.799, 0.799, 0.602), r3 = mat2(-0.317, 0.948, -0.948, -0.317);
  add(tSlopeA, p * r1 / 71.0, r1, 0.052 * amp * mix(0.6, 1.2, calm), s, v); add(tSlopeA, p * r2 / 163.0, r2, 0.045 * amp * calm, s, v);
  add(tSlopeB, p * r2 / 19.0, r2, 0.050 * amp, s, v); add(tSlopeB, p * r3 / 5.3, r3, 0.036 * amp * smoothstep(420.0, 40.0, dist), s, v); v += 0.0013 * smoothstep(40.0, 420.0, dist) * amp * amp;
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  if (uUnder > 0.5 && cameraPosition.y < 0.5) { // from below: Snell's window, total reflection outside
    vec3 I = -V, Nd = normalize(vec3(s.x * 1.6, -1.0, s.y * 1.6)), rf = refract(I, Nd, 1.333); vec3 c = vec3(0.012, 0.16, 0.19);
    if (dot(rf, rf) > 0.0) { float F = pow(1.0 - max(rf.y, 0.0), 4.0); vec3 sky = panoAt(rf, 1.0).rgb * vec3(0.55, 0.95, 0.92); sky += vec3(1.0, 0.95, 0.75) * 9.0 * smoothstep(0.955, 0.995, dot(rf, normalize(vec3(0.848, 0.20, -0.53)))); c = mix(sky, c, F * 0.85); }
    c += vec3(0.10, 0.50, 0.46) * smoothstep(0.10, 0.30, length(s)) * 0.5; gl_FragColor = vec4(c, 0.0); return;
  }
  float nv = max(dot(N, V), 0.0), sig = sqrt(v.x + v.y + 0.0008);
  // body colour: light scattered back from the depth, sand shining through the shallows
  float sh = agSunShadow(vW, vec3(0.0, 1.0, 0.0)); vec3 irr = agAmbient(vec3(0, 1, 0)) + AG_PI * agEnvIrradiance(vec3(0, 1, 0)) + agSunColor.rgb * (0.10 + 0.20 * L.y) * sh;
  float dv = dep * (1.0 + 0.35 * (texture(agNoiseTex, p * 0.004).g - 0.5));
  vec2 rp = p + s * min(dep, 12.0) * 1.6; vec4 b1 = texture(agNoiseTex, rp * 0.0062), b2 = texture(agNoiseTex, rp * 0.041); // the bottom wobbles behind the waves
  float weed = smoothstep(0.50, 0.66, b1.r * 0.75 + b2.g * 0.28), net = pow(1.0 - abs(texture(agNoiseTex, rp * 0.055 + t * 0.006).r - texture(agNoiseTex, rp.yx * 0.061 - t * 0.005).g) * 2.2, 6.0) * smoothstep(260.0, 60.0, dist);
  vec3 T = exp(-dv * vec3(0.42, 0.085, 0.060) * 1.1), sand = mix(vec3(0.66, 0.56, 0.41), vec3(0.09, 0.12, 0.07), weed) * (0.92 + 0.5 * max(net, 0.0)), scat = mix(vec3(0.014, 0.155, 0.190), vec3(0.003, 0.050, 0.085), smoothstep(4.0, 26.0, dv));
  vec3 body = (sand * T + scat * (1.0 - T)) * irr / AG_PI;
  float back = pow(max(dot(-V, normalize(vec3(L.x, 0.0, L.z))), 0.0), 3.0); body += vec3(0.02, 0.30, 0.24) * agSunColor.rgb * sh * (0.010 + 0.05 * max(vHi, 0.0)) * (0.4 + back) * (0.5 + 2.5 * max(dot(s, -normalize(L.xz)), 0.0));
  // foam: lapping bands at the shore, streaks offshore
  float ft = foamTex(p), band = sin(shore * 0.75 + t * 0.85 + ft * 2.2 + 3.0 * texture(agNoiseTex, p * 0.012).r), near = 1.0 - smoothstep(1.0, 11.0, shore), foam = smoothstep(0.55, 0.95, band * near + near * 0.55 + ft * 0.4 * near) * near + smoothstep(2.0, 0.2, shore + ft) * 0.85;
  foam = max(foam, smoothstep(2.4, 0.3, m.b + ft * 0.8) * 0.8 * step(out_, 0.0)); foam = clamp(foam + smoothstep(0.86, 1.02, ft + vHi * 0.7) * 0.30 * calm, 0.0, 1.0) * mix(0.55, 1.0, ft);
  // reflections: baked clouds, SSR adds the shore on top
  float gloss = 0.80 * smoothstep(1000.0, 450.0, dist) * step(agCam.w, 0.5), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5)), mir = agMirror(gloss, V.y);
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.35 * sig * (1.0 - V.y); R = normalize(R); vec4 pn = panoAt(R, 1.0 + 9.0 * sig); vec3 sky = pn.rgb * agFogC.w * 1.1;
  vec3 c = mix(body, vec3(0.80, 0.76, 0.70) * irr / AG_PI * 0.9, foam) * (1.0 - F * (1.0 - foam)) + sky * max(F - mir, 0.0) * (1.0 - foam * 0.8) + agEnvRadiance(R, agGlossToRough(gloss)) * mir * (1.0 - foam);
  // sun glitter: probability that a facet of this pixel mirrors the sun
  vec3 H = normalize(L + V); vec2 hs = -H.xz / H.y - vec2(s.x, s.y); vec2 vv = v + 0.0011 + 0.0000012 * dist; float pd = exp(-0.5 * dot(hs * hs, 1.0 / vv)) / (6.2831853 * sqrt(vv.x * vv.y));
  float hF = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0), g = pd * hF / (4.0 * pow(H.y, 4.0) * max(V.y, 0.02 + sig * 0.6)); c += agSunColor.rgb * sh * min(g * 0.6, 5.0) * (1.0 - foam);
  // near the camera the screen-space pass swaps the cubemap term for the real picture: alpha and weight must agree
  gl_FragColor = vec4(max(c, 0.0), gloss > 0.02 && foam < 0.5 ? 1.0 + gloss : 0.0);
}
`;

export class Ocean {
  mesh: THREE.Mesh; site: THREE.DataTexture; private rt: THREE.WebGLRenderTarget[] = []; private mat: THREE.ShaderMaterial; private spec: THREE.ShaderMaterial; private quad: THREE.Mesh; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene(); private r: THREE.WebGLRenderer;
  constructor(ctx: EnvContext, site: Site, pano: THREE.Texture, under: THREE.IUniform<number>, tier: number) {
    this.r = ctx.renderer; const n = NX * NZ, d = new Uint16Array(n * 4), H = THREE.DataUtils.toHalfFloat;
    for (let k = 0; k < n; k++) { d[k * 4] = H(Math.min(400, Math.max(-20, -site.land[k]))); d[k * 4 + 1] = H(Math.max(0, -site.h[k])); d[k * 4 + 2] = H(site.cut[k]); d[k * 4 + 3] = 15360; }
    this.site = new THREE.DataTexture(d, NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType); this.site.minFilter = this.site.magFilter = THREE.LinearFilter; this.site.needsUpdate = true;
    const size = tier >= 2 ? 256 : 128; for (let i = 0; i < 2; i++) this.rt.push(new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: tier >= 2 ? 8 : 2 }));
    let q = 11; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, w: THREE.Vector4[] = [];
    for (let i = 0; i < WAVES; i++) { const k = 1.6 * Math.pow(15, i / (WAVES - 1)), a = 0.62 + (R() + R() - 1) * 1.7; let x = Math.round(k * Math.cos(a)), y = Math.round(k * Math.sin(a)); if (!x && !y) x = 1; w.push(new THREE.Vector4(x, y, Math.sqrt(9.81 * 6.2831853 * Math.hypot(x, y)), R() * 6.283)); }
    this.spec = new THREE.ShaderMaterial({ name: 'mbWaves', depthTest: false, depthWrite: false, uniforms: { uW: { value: w }, uT: { value: 0 }, uRate: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SPEC_FRAG });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.spec); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const S = ctx.shared; this.mat = new THREE.ShaderMaterial({ name: 'mbOcean', side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG, uniforms: { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod, agNoiseTex: S.agNoiseTex, tPano: { value: pano }, tSlopeA: { value: this.rt[0].texture }, tSlopeB: { value: this.rt[1].texture }, tSite: { value: this.site }, uSite: { value: new THREE.Vector4(X0 - CELL / 2, Z0 - CELL / 2, 1 / (W + CELL), 1 / (D + CELL)) }, uUnder: under } });
    // rings that grow with distance, out to the horizon
    const seg = tier >= 2 ? 144 : 96, radii: number[] = [0]; for (let r = 1.2; r < 42000; r *= r < 260 ? 1.075 : 1.28) radii.push(r); const pos: number[] = [], idx: number[] = [];
    radii.forEach((r) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } });
    for (let j = 0; j < radii.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'mb.sea'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(time: number, cam: THREE.Vector3) {
    this.mesh.position.set(cam.x, 0, cam.z); const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    for (let i = 0; i < 2; i++) { this.spec.uniforms.uT.value = time % 3600; this.spec.uniforms.uRate.value = i ? 1 / Math.sqrt(16) : 1 / Math.sqrt(80); r.setRenderTarget(this.rt[i]); r.render(this.scene, this.cam); }
    r.setRenderTarget(old); r.autoClear = ac;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); this.spec.dispose(); this.quad.geometry.dispose(); this.site.dispose(); this.rt.forEach((t) => t.dispose()); }
}
