/** Terrain, glacier, lake: loads the sculpted meshes and owns their materials. */
import * as THREE from 'three';
import { assetUrl } from '../../app/loader';
import type { EnvContext } from '../../core/types';
import { ICE, LAND, SNOW } from './glsl';

export const IN_RECT = { x: 576 - 2048, z: -848 - 2048, size: 4096 }, OUT_RECT = { x: 576 - 8192, z: -848 - 8192, size: 16384 }, LAKE_Y = 47;
const VERT = /* glsl */`
#include <common>
#include <batching_pars_vertex>
varying vec3 vP; varying vec3 vN;
#ifdef USE_ICE
attribute vec4 _ice; attribute vec4 _ice2; varying vec4 vI; varying vec4 vJ;
#endif
void main() {
  #include <batching_vertex>
  vec4 p = vec4(position, 1.0);
  #ifdef USE_BATCHING
    p = batchingMatrix * p;
  #endif
  p = modelMatrix * p; vP = p.xyz;
  #ifdef USE_ICE
    vN = normal; vI = _ice; vJ = _ice2;
  #else
    vN = vec3(0.0, 1.0, 0.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * p;
}`;

export async function loadTexture(name: string, opts: { repeat?: boolean; aniso?: number; mips?: boolean } = {}): Promise<THREE.Texture> {
  const blob = await (await fetch(assetUrl(`boreal/${name}`))).blob(), bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(bmp as unknown as HTMLImageElement); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = opts.mips ?? true; t.minFilter = t.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = opts.aniso ?? 8; t.needsUpdate = true; return t;
}

/** Four grey tiles (normal x, normal z, sun, sky) → one RGBA map with mipmaps. */
function unpack(r: THREE.WebGLRenderer, src: THREE.Texture, size: number): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 }); rt.texture.colorSpace = THREE.NoColorSpace;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: src } }, vertexShader: 'varying vec2 u; void main() { u = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { vec2 q = u * 0.5; gl_FragColor = vec4(textureLod(t, q, 0.0).r, textureLod(t, q + vec2(0.5, 0.0), 0.0).r, textureLod(t, q + vec2(0.0, 0.5), 0.0).r, textureLod(t, q + 0.5, 0.0).r); }' });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const q = new THREE.Mesh(g, m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q);
  const old = r.getRenderTarget(); r.setRenderTarget(rt); r.render(s, new THREE.OrthographicCamera()); r.setRenderTarget(old); g.dispose(); m.dispose(); src.dispose(); (src.image as ImageBitmap).close?.(); return rt;
}

export interface Land { group: THREE.Group; uniforms: Record<string, THREE.IUniform>; iceMat: THREE.ShaderMaterial; dispose(): void }

function batch(meshes: THREE.Mesh[], mat: THREE.Material, name: string): THREE.BatchedMesh {
  let v = 0, i = 0; for (const m of meshes) { v += m.geometry.attributes.position.count; i += m.geometry.index!.count; }
  const b = new THREE.BatchedMesh(meshes.length, v, i, mat); b.name = name; b.sortObjects = false; b.perObjectFrustumCulled = true; b.frustumCulled = false; b.receiveShadow = false;
  for (const m of meshes) b.addInstance(b.addGeometry(m.geometry)); return b;
}

export async function buildLand(ctx: EnvContext): Promise<Land> {
  const S = ctx.shared, group = new THREE.Group(); group.name = 'borealLand';
  const [terrain, ice, li, lo, snow, iceN, iceB] = await Promise.all([ctx.loadModel('boreal/terrain.glb'), ctx.loadModel('boreal/ice.glb'), loadTexture('land_in.webp', { mips: false }), loadTexture('land_out.webp', { mips: false }), loadTexture('snow.webp', { repeat: true }), loadTexture('ice_n.webp', { repeat: true }), loadTexture('ice_b.webp', { repeat: true })]);
  const inRT = unpack(ctx.renderer, li, 2048), outRT = unpack(ctx.renderer, lo, 2048), rect = (r: typeof IN_RECT) => new THREE.Vector4(r.x, r.z, 1 / r.size, 1 / r.size);
  const uniforms: Record<string, THREE.IUniform> = {
    agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod, agNoiseTex: S.agNoiseTex,
    uIn: { value: inRT.texture }, uOut: { value: outRT.texture }, uInR: { value: rect(IN_RECT) }, uOutR: { value: rect(OUT_RECT) }, uSnow: { value: snow }, uIceN: { value: iceN }, uIceB: { value: iceB },
  };
  const HEAD = '#include <ag_common>\n#include <ag_env>\n#include <ag_sun>\nvarying vec3 vP; varying vec3 vN; uniform sampler2D agNoiseTex;\n' + LAND + SNOW;
  const landMat = new THREE.ShaderMaterial({ name: 'borealLand', uniforms, vertexShader: VERT, fragmentShader: HEAD + /* glsl */`
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec4 m = landMap(vP); vec3 Ng = landNormal(m); float shade; vec3 N = snowDetail(vP, Ng, dist, shade);
      float lit = m.b; if (dist < 900.0) lit = min(lit, agSunShadow(vP, Ng));
      vec3 c = snowLight(vP, N, Ng, V, lit, m.a, shade, dist);
      // rock breaks through where the slope sheds its snow
      vec4 r1 = texture(agNoiseTex, vP.xz / 310.0), r2 = texture(agNoiseTex, vec2(vP.x + vP.z, vP.y * 2.6) / 74.0), r3 = texture(agNoiseTex, vec2(vP.x - vP.z, vP.y * 1.5) / 21.0);
      float st = 1.0 - Ng.y, rk = smoothstep(0.36, 0.52, st + (r2.r - 0.5) * 0.34 + (r1.g - 0.5) * 0.16 + (r3.g - 0.5) * 0.10 * smoothstep(1500.0, 300.0, dist)) * smoothstep(70.0, 160.0, vP.y + r1.r * 60.0);
      if (rk > 0.003) {
        vec3 rn = normalize(Ng + vec3(r3.r - 0.5, 0.0, r2.g - 0.5) * 1.1); vec3 alb = mix(vec3(0.050, 0.062, 0.090), vec3(0.130, 0.135, 0.158), r2.b * 0.6 + r3.b * 0.4) * (0.7 + 0.6 * r3.r);
        vec3 rc = alb / AG_PI * (agSunColor.rgb * max(dot(rn, agSunDir.xyz), 0.0) * lit + (agAmbient(rn) + AG_PI * agEnvIrradiance(rn)) * m.a); c = mix(c, rc, rk * 0.94);
      }
      gl_FragColor = vec4(c, 0.0);
    }` });
  const iceMat = new THREE.ShaderMaterial({ name: 'borealIce', uniforms, defines: { USE_ICE: '' }, vertexShader: VERT, fragmentShader: HEAD + ICE + /* glsl */`
    varying vec4 vI; varying vec4 vJ;
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec3 Ng = normalize(vN); vec4 d = vI;
      float lit = min(d.w * 1.2, agSunShadow(vP, Ng)); vec4 nz = texture(agNoiseTex, vP.xz / 17.0);
      float top = smoothstep(0.56, 0.74, vJ.x * 2.0 - 1.0 + (nz.r - 0.5) * 0.24) * smoothstep(0.10, 0.34, d.x + (nz.g - 0.5) * 0.2);
      vec3 c = vec3(0.0); float gloss = 0.0;
      if (top < 0.99) { IceOut o = iceShade(vP, Ng, V, d, vJ, lit, dist); c = o.c; gloss = o.gloss; }
      if (top > 0.01) { float shade; vec3 N = snowDetail(vP, Ng, dist, shade); vec3 s = snowLight(vP, N, Ng, V, lit, 0.12 + 0.88 * d.x, shade, dist) + LAMP * vJ.z * 1.7; s += iceAbsorb(1.6) * d.z * agSky.rgb * 0.10; c = mix(c, s, top); gloss *= 1.0 - top; }
      gl_FragColor = vec4(c, gloss);
    }` });
  const tm: THREE.Mesh[] = [], im: THREE.Mesh[] = []; terrain.updateMatrixWorld(true);
  terrain.traverse((o) => { if ((o as THREE.Mesh).isMesh) tm.push(o as THREE.Mesh); }); ice.traverse((o) => { if ((o as THREE.Mesh).isMesh) im.push(o as THREE.Mesh); });
  const land = batch(tm, landMat, 'land'), iceB_ = batch(im, iceMat, 'ice'); iceB_.castShadow = true; group.add(land, iceB_);
  // hills shade the road through a lowered copy that only exists for the shadow maps: no self-shadowing at this low sun
  const near = tm.filter((m) => !m.name.startsWith('out')), sm = new THREE.MeshBasicMaterial(), sh = batch(near.filter((m) => m.name.startsWith('in')), sm, 'landShadow'); sh.position.y = -1.6; sh.castShadow = true; sh.layers.set(3); group.add(sh);
  group.add(makeWater(ctx, uniforms));
  return { group, uniforms, iceMat, dispose() { [land, iceB_, sh].forEach((b) => b.dispose()); landMat.dispose(); iceMat.dispose(); sm.dispose(); inRT.dispose(); outRT.dispose(); snow.dispose(); iceN.dispose(); iceB.dispose(); } };
}

/** Proglacial lake and river: still black water between plates of young ice. */
function makeWater(ctx: EnvContext, uniforms: Record<string, THREE.IUniform>): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ name: 'borealWater', uniforms, vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: /* glsl */`
    #include <ag_common>
    #include <ag_env>
    #include <ag_sun>
    varying vec3 vP; uniform sampler2D agNoiseTex;` + LAND + SNOW + /* glsl */`
    vec3 vor(vec2 p) { vec2 n = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), o = agHash22(n + g); vec2 r = g + o - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = agHash21(n + g + 5.0); } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b) - sqrt(a), id); }
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec4 m = landMap(vP); float lit = min(m.b, agSunShadow(vP, vec3(0, 1, 0)));
      vec4 w = texture(agNoiseTex, vP.xz / 260.0), w2 = texture(agNoiseTex, vP.xz / 61.0); vec2 q = vP.xz + (w2.rg - 0.5) * 16.0; vec3 a = vor(q / 21.0), b = vor(q / 6.3 + 9.0);
      float cover = smoothstep(0.40, 0.62, w.r * 0.75 + w2.g * 0.25), big = step(0.42 - cover * 0.35, a.z), fw = fwidth(q.x) + fwidth(q.y);
      float plate = smoothstep(0.055, 0.075 + fw * 0.04, a.y) * big * cover; float brash = smoothstep(0.09, 0.13 + fw * 0.12, b.y) * step(0.62, b.z) * (1.0 - plate) * smoothstep(0.30, 0.5, w.r);
      float ice = max(plate, brash * 0.9); float rim = plate * smoothstep(0.17, 0.08, a.y);
      vec3 N = vec3(0, 1, 0); vec3 sky = agSky.rgb + AG_PI * agEnvIrradiance(N);
      vec3 deep = vec3(0.006, 0.030, 0.045) * sky; float g = 0.93; vec2 rp = (texture(agNoiseTex, vP.xz / 9.0 + agTime.x * 0.012).rg - texture(agNoiseTex, vP.xz / 7.0 - agTime.x * 0.010).gr) * 0.016; vec3 Nw = normalize(vec3(rp.x, 1.0, rp.y));
      vec3 wc = deep + agEnvRadiance(reflect(-V, Nw), agGlossToRough(g)) * agMirror(g, max(dot(Nw, V), 0.0));
      vec3 H = normalize(V + agSunDir.xyz); wc += agSunColor.rgb * lit * pow(max(dot(Nw, H), 0.0), 900.0) * 6.0;
      float sh; vec3 Ns = snowDetail(vP, N, dist, sh); vec3 ic = snowLight(vP, Ns, N, V, lit, m.a * 0.5 + 0.5, sh, dist) * mix(vec3(0.55, 0.78, 0.92), vec3(1.0), 0.35 + 0.65 * smoothstep(0.3, 0.7, w2.r + a.z * 0.3)); ic *= 1.0 + 0.25 * rim;
      gl_FragColor = vec4(mix(wc, ic, ice), mix(1.0 + g, 0.12, ice));
    }` });
  const g = new THREE.PlaneGeometry(1010, 1500, 1, 1).rotateX(-Math.PI / 2).translate(625, LAKE_Y, -1370), o = new THREE.Mesh(g, m); o.name = 'water'; void ctx; return o;
}
