/**
 * Bakes the golden-hour sky of Meridian Bay: a volumetric cumulus field raymarched on the GPU into one panorama.
 *   node tools/blender/meridian/sky.mjs [width=6144] [--preview]
 * rgb = pow(radiance / 6, 1/2.2), a = 1 - cloud cover (what is left of the sun). u = azimuth / 360° (0 = -Z, clockwise), v = sqrt(elevation / 62°).
 * --preview writes perspective crops to shots/meridian/sky-*.png instead.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..'), preview = process.argv.includes('--preview');
const W = +(process.argv[2]?.startsWith('--') ? 6144 : process.argv[2] ?? 6144), H = Math.round(W * 0.15625 / 64) * 64, TMP = join(ROOT, 'node_modules/.cache/meridian'); mkdirSync(TMP, { recursive: true }); mkdirSync(join(ROOT, 'shots/meridian'), { recursive: true });

const FRAG = /* glsl */`#version 300 es
precision highp float; precision highp int; precision highp sampler3D; out vec4 o; uniform vec4 uTile; uniform vec4 uView; uniform float uMode; uniform sampler3D tN; uniform sampler2D tT;
const vec3 SUN = normalize(vec3(0.848, 0.20, -0.53));
float h31(vec3 p) { uvec3 q = uvec3(ivec3(p) + 32768) * uvec3(1597334673u, 3812015801u, 2798796415u); uint n = (q.x ^ q.y ^ q.z) * 1597334673u; return float(n) * (1.0 / 4294967295.0); }
vec3 h33(vec3 p) { uvec3 q = uvec3(ivec3(p) + 32768) * uvec3(1597334673u, 3812015801u, 2798796415u); uvec3 n = (q.x ^ q.y ^ q.z) * uvec3(1597334673u, 3812015801u, 2798796415u); return vec3(n) * (1.0 / 4294967295.0); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p, int n) { float a = 0.5, s = 0.0, w = 0.0; for (int i = 0; i < n; i++) { s += a * vn(p); w += a; p = p * 2.03 + 11.3; a *= 0.5; } return s / w; }
// inverted Worley: round billows
float wo(vec3 p) { vec3 i = floor(p), f = fract(p); float d = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), r = g + h33(i + g) - f; d = min(d, dot(r, r)); } return 1.0 - sqrt(d); }
// tiling versions for the noise volume
float woP(vec3 p, float n) { p *= n; vec3 i = floor(p), f = fract(p); float d = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), r = g + h33(mod(i + g, n) + n * 3.0) - f; d = min(d, dot(r, r)); } return 1.0 - sqrt(d); }
// billows of a cell size in metres: r 8 cells, g 16, b 32 per period
float W8(vec3 p) { return textureLod(tN, p / 8.0, 0.0).r; } float W16(vec3 p) { return textureLod(tN, p / 16.0, 0.0).g; } float W32(vec3 p) { return textureLod(tN, p / 32.0, 0.0).b; }
const float BASE = 1150.0, R = 6371000.0;
float alt(vec3 p) { return p.y + dot(p.xz, p.xz) / (2.0 * R); }
// how tall the cloud over a ground point grows, 0 = none
float towerRaw(vec2 q) {
  vec3 a = vec3(q / 15500.0 + vec2(3.7, 8.1), 2.0);
  float c = fbm(a, 3), m = fbm(vec3(q / 5200.0 + 40.0, 5.0), 3);
  float v = smoothstep(0.475, 0.74, c * 0.72 + m * 0.28);
  // keep a clean window round the sun and a grand cloud bank left of it and behind the city
  vec2 d = normalize(q + 1e-3); float az = atan(d.x, -d.y), sunAz = atan(SUN.x, -SUN.z), L = length(q);
  float da = az - sunAz; da = atan(sin(da), cos(da));
  v *= mix(1.0, 0.25, exp(-da * da / 0.016) * smoothstep(5e3, 1.2e4, L));
  v += 0.55 * exp(-pow((da + 0.62) / 0.26, 2.0)) * exp(-pow((L - 26000.0) / 6500.0, 2.0));
  v += 0.50 * exp(-pow((da - 0.75) / 0.30, 2.0)) * exp(-pow((L - 30000.0) / 7000.0, 2.0));
  v += 0.55 * exp(-pow((abs(da) - 2.75) / 0.34, 2.0)) * exp(-pow((L - 24000.0) / 6500.0, 2.0));
  v *= smoothstep(4500.0, 9500.0, L);  // open sky overhead
  return clamp(v, 0.0, 1.05);
}
const float TR = 131072.0;
float tower(vec2 q) { return textureLod(tT, q / (2.0 * TR) + 0.5, 0.0).r; }
float dens(vec3 p, bool fine) {
  float y = alt(p) - BASE; if (y < 0.0 || y > 6200.0) return 0.0;
  float t = tower(p.xz); if (t < 0.01) return 0.0;
  t += (0.50 * (W8(p / 3700.0 + 2.3) - 0.52) + 0.24 * (W8(p / 1750.0) - 0.52)) * smoothstep(0.0, 0.35, t); if (t < 0.02) return 0.0;
  float top = 350.0 + 5600.0 * pow(t, 1.55), h = y / top; if (h > 1.0) return 0.0;
  float bill = W8(p / 1500.0) * 0.62 + W16(p / 720.0 + 7.0) * 0.38;
  float prof = smoothstep(0.0, 0.055, h) * (1.0 - smoothstep(0.35, 1.0, h));
  float shape = t * 1.05 + 0.62 * bill + 0.25 * textureLod(tN, p / 19200.0, 0.0).a - 0.62;
  float d = shape - (1.0 - prof) * 0.92 - h * 0.18;
  if (d <= -0.12) return 0.0;
  if (fine) { d -= (1.0 - (W16(p / 330.0 + 3.0) * 0.62 + W32(p / 150.0) * 0.38)) * 0.30 * (0.5 + 0.8 * h); d -= (1.0 - W32(p / 78.0)) * 0.10; } else d -= 0.13;
  return clamp(d * 5.5, 0.0, 1.0);
}
float hg(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566 * k * sqrt(k)); }
vec3 skyc(vec3 d) {
  float e = max(d.y, 0.0), mu = dot(d, SUN); vec2 a = normalize(d.xz), s = normalize(SUN.xz); float ca = dot(a, s), toward = max(0.0, 0.5 + 0.5 * ca);
  vec3 zen = vec3(0.045, 0.165, 0.360), mid = mix(vec3(0.170, 0.350, 0.500), vec3(0.440, 0.470, 0.420), toward * toward);
  vec3 hor = mix(vec3(0.700, 0.390, 0.350), vec3(1.55, 0.74, 0.27), pow(toward, 2.0));
  vec3 c = mix(zen, mid, exp(-e * 3.1)); c = mix(c, hor, exp(-e * mix(9.0, 6.0, toward)));
  c = mix(c, vec3(0.42, 0.36, 0.50), 0.55 * exp(-pow((e - 0.02) / 0.06, 2.0)) * (1.0 - toward)); // belt of Venus
  c += vec3(1.0, 0.47, 0.15) * (pow(max(mu, 0.0), 6.0) * 0.26 + pow(max(mu, 0.0), 36.0) * 0.70 + pow(max(mu, 0.0), 300.0) * 1.5);
  return c;
}
vec4 clouds(vec3 rd, float jit) {
  // where the ray is between base and top, with earth curvature
  float A = dot(rd.xz, rd.xz) / (2.0 * R), B = rd.y; 
  float t0 = (-B + sqrt(B * B + 4.0 * A * BASE)) / (2.0 * A), t1 = (-B + sqrt(B * B + 4.0 * A * 7000.0)) / (2.0 * A);
  t1 = min(t1, 125000.0); if (t0 > t1) return vec4(0.0, 0.0, 0.0, 1.0);
  float T = 1.0, t = t0; vec3 L = vec3(0.0); float mu = dot(rd, SUN), wt = 0.0, wd = 0.0;
  float big = max(160.0, (t1 - t0) / 420.0); t += big * jit; bool inside = false; int empty = 0;
  for (int i = 0; i < 900; i++) {
    if (t > t1 || T < 0.012) break; vec3 p = rd * t;
    if (!inside) { if (dens(p, false) > 0.0) { inside = true; empty = 0; t = max(t0, t - big); continue; } t += big * (1.0 + t * 6e-6); continue; }
    float st = 42.0 + t * 0.0009, d = dens(p, true);
    if (d > 0.0) {
      empty = 0; float sig = d * 0.0135, od = 0.0, q = 40.0, s0 = 0.0;
      for (int k = 0; k < 9; k++) { vec3 lp = p + SUN * (s0 + q * 0.5); od += dens(lp, k < 4) * 0.0135 * q; s0 += q; q *= 1.62; }
      float h = clamp((alt(p) - BASE) / 4200.0, 0.0, 1.0), sc = 0.0, a = 1.0, b = 1.0, c = 1.0;
      for (int k = 0; k < 4; k++) { sc += b * exp(-od * a) * (0.72 * hg(mu, 0.72 * c) + 0.28 * hg(mu, -0.22 * c)); a *= 0.32; b *= 0.62; c *= 0.55; }
      sc *= mix(1.0, 1.0 - exp(-d * 9.0), 0.35);
      vec3 sunC = vec3(1.0, 0.50, 0.22) * mix(vec3(1.0, 0.66, 0.52), vec3(1.0, 1.0, 1.0), smoothstep(0.0, 0.42, h)) * 11.5;
      vec3 up = vec3(0.17, 0.25, 0.44), down = vec3(0.66, 0.29, 0.22);
      float amb = 0.55 + 0.45 * h; vec3 am = mix(down * 0.62, up, smoothstep(-0.05, 0.42, h)) * amb * (0.45 + 0.55 * exp(-d * 1.4));
      float tr = exp(-sig * st); L += T * (1.0 - tr) * (sunC * sc + am); wd += T * (1.0 - tr) * t; wt += T * (1.0 - tr); T *= tr;
    } else if (++empty > 14) { inside = false; }
    t += st;
  }
  // aerial perspective
  if (wt > 0.0) { float D = wd / wt, f = 1.0 - exp(-D / 62000.0); L = mix(L, skyc(normalize(vec3(rd.x, max(rd.y, 0.012), rd.z))) * (1.0 - T), f); }
  return vec4(L, T);
}
// high thin ice clouds: combed streaks
float cirrus(vec3 d) { if (d.y < 0.03) return 0.0; vec2 q = d.xz / (d.y + 0.10) * 1.15; float a = 0.62, ca = cos(a), sa = sin(a); q = mat2(ca, -sa, sa, ca) * q;
  vec2 w = q + 0.55 * vec2(fbm(vec3(q * 0.7, 1.0), 4), fbm(vec3(q * 0.7, 9.0), 4)); float s = fbm(vec3(w.x * 0.9, w.y * 5.5, 3.0), 6), m = fbm(vec3(w * 0.55, 20.0), 4), r = fbm(vec3(w.x * 4.0, w.y * 22.0, 6.0), 5);
  return smoothstep(0.44, 0.86, s * 0.62 + r * 0.38) * smoothstep(0.42, 0.66, m) * smoothstep(0.03, 0.20, d.y); }
// low evening bars round the sun: x = colour mix (thin, glowing rim -> mauve core), y = cover
vec2 bars(vec3 d) {
  float e = asin(clamp(d.y, 0.0, 1.0)), da = atan(d.x, -d.z) - atan(SUN.x, -SUN.z); da = atan(sin(da), cos(da)); if (e < 0.012 || e > 0.42) return vec2(0.0);
  float w = exp(-da * da / 0.9), wob = 0.020 * (fbm(vec3(da * 3.0, 4.0, 8.0), 3) - 0.5); float y = (e + wob + da * 0.018) * 34.0 / (0.55 + e * 2.6);
  float big = fbm(vec3(da * 2.1 + 7.0, y * 0.75, 31.0), 3), s = fbm(vec3(da * 4.6, y * 2.1, 12.0), 5), t = fbm(vec3(da * 15.0, y * 7.0, 3.0), 4);
  float v = s * 0.62 + t * 0.20 + big * 0.30 - 0.055 * smoothstep(0.17, 0.40, e); float c = smoothstep(0.555, 0.70, v) * w * smoothstep(0.012, 0.05, e) * smoothstep(0.42, 0.30, e);
  return vec2(smoothstep(0.15, 0.85, c), c);
}
vec3 dirAt(vec2 uv) {
  if (uMode < 0.5) { float az = uv.x * 6.2831853, el = uv.y * uv.y * 1.0821041; return vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)); }
  float a = uView.x, e = uView.y, f = uView.z; vec3 F = vec3(sin(a) * cos(e), sin(e), -cos(a) * cos(e)), Rr = normalize(cross(F, vec3(0, 1, 0))), U = cross(Rr, F); vec2 n = (uv * 2.0 - 1.0) * vec2(f * uView.w, f); return normalize(F + Rr * n.x + U * n.y);
}
void main() {
  if (uMode > 2.5) { vec3 q = vec3(gl_FragCoord.xy / 128.0, uView.x); float f = 0.0, a = 0.5; for (int k = 0; k < 3; k++) { float n = 4.0 * exp2(float(k)); vec3 z = q * n, i = floor(z), r = fract(z); r = r * r * (3.0 - 2.0 * r); float v = 0.0; for (int c = 0; c < 8; c++) { vec3 e = vec3(c & 1, (c >> 1) & 1, c >> 2); vec3 w = mix(1.0 - r, r, e); v += w.x * w.y * w.z * h31(mod(i + e, n) + 50.0); } f += v * a; a *= 0.5; } o = vec4(woP(q, 8.0), woP(q, 16.0), woP(q, 32.0), f / 0.875); return; }
  if (uMode > 1.5) { o = vec4(towerRaw((gl_FragCoord.xy / 2048.0 * 2.0 - 1.0) * TR), 0.0, 0.0, 1.0); return; }
  vec4 acc = vec4(0.0); const int S = 2; float cov = 0.0;
  for (int j = 0; j < S; j++) for (int i = 0; i < S; i++) {
    vec2 px = gl_FragCoord.xy + uTile.xy - 0.5 + (vec2(i, j) + 0.5) / float(S); vec3 d = dirAt(px / uTile.zw);
    if (uMode > 0.5 && d.y < 0.0) { acc += vec4(vec3(0.02, 0.10, 0.11), 1.0); continue; }
    vec3 c = skyc(d); float ci = cirrus(d), mu = max(dot(d, SUN), 0.0); c = mix(c, vec3(1.35, 0.76, 0.52) * (0.62 + 0.9 * pow(mu, 5.0)), ci * 0.55);
    vec2 br = bars(d); vec3 bc = mix(vec3(2.1, 1.02, 0.42) * (0.55 + 1.5 * pow(mu, 24.0)), mix(vec3(0.54, 0.31, 0.33), vec3(0.80, 0.37, 0.19), pow(mu, 18.0)), br.x); c = mix(c, bc, br.y * 0.80);
    vec4 k = clouds(d, h31(vec3(floor(gl_FragCoord.xy + uTile.xy), float(i + j * 2)))); c = c * k.a + k.rgb;
    if (uMode > 0.5) c += vec3(1.0, 0.8, 0.5) * 30.0 * smoothstep(0.99965, 0.99975, dot(d, SUN)) * k.a;
    acc += vec4(c, k.a * (1.0 - ci * 0.5) * (1.0 - br.y * 0.75));
  }
  acc /= float(S * S); vec3 c = acc.rgb;
  if (uMode > 0.5) { c *= 0.95; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); o = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); }
  else o = vec4(pow(clamp(c / 6.0, 0.0, 1.0), vec3(1.0 / 2.2)) + (h31(vec3(gl_FragCoord.xy + uTile.xy, 7.0)) - 0.5) / 255.0, acc.a);
}`;

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); p.on('console', (m) => console.log(m.text().slice(0, 900))); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.setContent('<canvas id=c></canvas>');
await p.evaluate((src) => {
  const c = document.getElementById('c'), T = 64; c.width = c.height = T; const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, src)); gl.linkProgram(pr); gl.useProgram(pr); gl.viewport(0, 0, T, T);
  const U = (n) => gl.getUniformLocation(pr, n); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
  const mk = (tgt, wrap) => { const t = gl.createTexture(); gl.bindTexture(tgt, t); gl.texParameteri(tgt, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(tgt, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(tgt, k, wrap); return t; };
  const n3 = mk(gl.TEXTURE_3D, gl.REPEAT); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, 128, 128, 128); const t2 = mk(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, 2048, 2048);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.uniform1i(U('tN'), 0); gl.uniform1i(U('tT'), 1); const nul3 = mk(gl.TEXTURE_3D, gl.REPEAT); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, 1, 1, 1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, nul3); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);
  gl.uniform1f(U('uMode'), 3); gl.viewport(0, 0, 128, 128); for (let z = 0; z < 128; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, n3, 0, z); gl.uniform4f(U('uView'), (z + 0.5) / 128, 0, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); }
  gl.uniform1f(U('uMode'), 2); gl.viewport(0, 0, 2048, 2048); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t2, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, T, T); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, n3); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t2);
  window.bake = async (W, H, mode, view) => {
    const out = new Uint8Array(W * H * 4), buf = new Uint8Array(T * T * 4); gl.uniform1f(U('uMode'), mode); gl.uniform4f(U('uView'), ...view);
    for (let y = 0; y < H; y += T) { for (let x = 0; x < W; x += T) { if (x % 256 === 0) await new Promise((r) => setTimeout(r)); gl.uniform4f(U('uTile'), x, y, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, T, T, gl.RGBA, gl.UNSIGNED_BYTE, buf); for (let r = 0; r < T && y + r < H; r++) out.set(buf.subarray(r * T * 4, r * T * 4 + Math.min(T, W - x) * 4), ((H - 1 - y - r) * W + x) * 4); } await new Promise((r) => setTimeout(r)); }
    let s = ''; const K = 0x8000; for (let i = 0; i < out.length; i += K) s += String.fromCharCode.apply(null, out.subarray(i, i + K)); return btoa(s);
  };
}, FRAG);
const run = async (name, w, h, mode, view, fin) => { const t = Date.now(), raw = Buffer.from(await p.evaluate(([a, c, d, e]) => window.bake(a, c, d, e), [w, h, mode, view]), 'base64'), f = join(TMP, `${name}.rgba`); writeFileSync(f, raw); fin(f, w, h); rmSync(f); console.log(name, `${((Date.now() - t) / 1000).toFixed(1)} s`); };
const png = (out) => (f, w, h) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', f, out]);
if (preview) {
  const asp = 1280 / 512, t = Math.tan((62 * Math.PI) / 360) * 0.62;
  for (const [n, az] of [['sun', 58], ['north', 16], ['west', 270], ['south', 175]]) await run(n, 1280, 512, 1, [(az * Math.PI) / 180, 0.26, t, asp], png(join(ROOT, `shots/meridian/sky-${n}.png`)));
  execFileSync('magick', ['montage', ...['sun', 'north', 'west', 'south'].map((n) => join(ROOT, `shots/meridian/sky-${n}.png`)), '-tile', '2x2', '-geometry', '960x384+4+4', join(ROOT, 'shots/meridian/sky.jpg')]);
} else await run('sky', W, H, 0, [0, 0, 0, 0], (f, w, h) => { const q = join(TMP, 'sky.png'); png(q)(f, w, h); execFileSync('cwebp', ['-quiet', '-q', '90', '-alpha_q', '70', '-m', '6', '-exact', q, '-o', join(ROOT, 'public/assets/meridian/sky.webp')]); });
await b.close();
