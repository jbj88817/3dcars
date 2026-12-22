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
    #ifdef LOOSE
      vN = mat3(batchingMatrix) * normal;
    #endif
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

export interface Land { group: THREE.Group; update(cam: THREE.Camera): void; uniforms: Record<string, THREE.IUniform>; iceMat: THREE.ShaderMaterial; looseMat: THREE.ShaderMaterial; dispose(): void }

/** Shadow camera of a wide cascade: its texels are bigger than half a metre. */
export const wide = (cam: THREE.Camera) => (cam as THREE.OrthographicCamera).isOrthographicCamera === true && cam.projectionMatrix.elements[0] < 1 / 200;

function batch(meshes: THREE.Mesh[], mat: THREE.Material, name: string): THREE.BatchedMesh {
  let v = 0, i = 0; for (const m of meshes) { v += m.geometry.attributes.position.count; i += m.geometry.index!.count; }
  const b = new THREE.BatchedMesh(meshes.length, v, i, mat); b.name = name; b.sortObjects = true; b.perObjectFrustumCulled = true; b.frustumCulled = false; b.receiveShadow = false;
  for (const m of meshes) b.addInstance(b.addGeometry(m.geometry)); return b;
}

export async function buildLand(ctx: EnvContext): Promise<Land> {
  const S = ctx.shared, group = new THREE.Group(); group.name = 'borealLand';
  const [terrain, ice, li, lo, snow, iceN, iceB] = await Promise.all([ctx.loadModel('boreal/terrain.glb'), ctx.loadModel('boreal/ice.glb'), loadTexture('land_in.webp', { mips: false }), loadTexture('land_out.webp', { mips: false }), loadTexture('snow.webp', { repeat: true }), loadTexture('ice_n.webp', { repeat: true, aniso: 4 }), loadTexture('ice_b.webp', { repeat: true, aniso: 2 })]);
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
      float st = 1.0 - Ng.y, nf = smoothstep(2600.0, 500.0, dist), rk = smoothstep(0.392 - 0.005 * (1.0 - nf), 0.480 + 0.075 * (1.0 - nf), st + (m.a - 0.62) * 0.22 + (r2.r - 0.5) * 0.13 * nf + (r1.g - 0.5) * 0.16 + (texture(agNoiseTex, vP.xz / 1250.0).b - 0.5) * 0.22 + (r3.g - 0.5) * 0.07 * nf) * smoothstep(70.0, 160.0, vP.y + r1.r * 60.0);
      if (rk > 0.003) {
        vec3 rn = normalize(Ng + vec3(r3.r - 0.5, 0.0, r2.g - 0.5) * 1.1); vec3 alb = mix(vec3(0.036, 0.046, 0.074), vec3(0.108, 0.108, 0.128), r2.b * 0.6 + r3.b * 0.4) * (0.7 + 0.6 * r3.r);
        vec3 rc = alb / AG_PI * (agSunColor.rgb * max(dot(rn, agSunDir.xyz), 0.0) * lit + (agAmbient(rn) + AG_PI * agEnvIrradiance(rn)) * m.a); c = mix(c, rc, rk * 0.94);
      }
      // cold air lies in the valley: the ranges stand behind it, layer by layer, and take on the colour of the sky
      if (dist > 500.0) {
        float su = pow(max(dot(-V, agSunDir.xyz), 0.0), 3.0), far = smoothstep(500.0, 4200.0, dist), w = texture(agNoiseTex, vP.xz / 2900.0 + agTime.x * 0.0006).r - 0.5; vec3 air = agFogA.rgb * 1.10 + agFogC.rgb * su * 0.9;
        float sea = far * exp(-max(0.0, vP.y - 85.0 - 90.0 * w) / 75.0) * 0.72, veil = smoothstep(900.0, 7000.0, dist) * 0.36; c = mix(c, air + agSunColor.rgb * 0.035 * m.b, 1.0 - (1.0 - sea) * (1.0 - veil));
      }
      gl_FragColor = vec4(c, 0.0);
    }` });
  const iceFrag = HEAD + ICE + /* glsl */`
    varying vec4 vI; varying vec4 vJ;
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec3 Ng = normalize(vN); vec4 d = vI;
      #ifdef LOOSE
        float lit = min(smoothstep(0.2, 0.7, landMap(vP).b), agSunShadow(vP, Ng));
      #else
        float lit = min(d.w * 1.2, agSunShadow(vP, Ng));
      #endif
      vec4 nz = texture(agNoiseTex, vP.xz / 17.0);
      #ifdef LOOSE
        float drift = vJ.w; vec4 j = vec4(vJ.xyz, 0.0); vec2 dq = vP.xz + vP.y * vec2(0.9, 0.7); d.y = max(d.y, 0.30); d.z *= 0.55; float top = max(smoothstep(0.34, 0.58, vJ.x * 2.0 - 1.0 + (nz.r - 0.5) * 0.24) * smoothstep(0.08, 0.26, d.x), smoothstep(0.42, 0.60, drift + (texture(agNoiseTex, dq / 17.0).g - 0.5) * 0.5 + (texture(agNoiseTex, dq / 5.0).r - 0.5) * 0.3)); d.x = max(d.x, drift * 0.85); vec3 Ns_ = normalize(mix(Ng, vec3(0.0, 1.0, 0.0), 0.75 * drift));
      #else
      vec4 j = vJ; vec3 Ns_ = Ng; float top = smoothstep(0.56, 0.74, vJ.x * 2.0 - 1.0 + (nz.r - 0.5) * 0.24) * smoothstep(0.10, 0.34, d.x + (nz.g - 0.5) * 0.2) * smoothstep(118.0, 136.0, length((vP - vec3(-250.3, 88.0, -1941.7)) * vec3(1.0, 1.1, 1.0)));
      #endif
      vec3 c = vec3(0.0); float gloss = 0.0;
      if (top < 0.99) { IceOut o = iceShade(vP, Ng, V, d, j, lit, dist); c = o.c; gloss = o.gloss; }
      if (top > 0.01) { float shade; vec3 N = snowDetail(vP, Ns_, dist, shade); vec3 s = snowLight(vP, N, Ns_, V, lit, 0.12 + 0.88 * d.x, shade, dist) + LAMP * vJ.z * 1.7; s += iceAbsorb(1.6) * d.z * agSky.rgb * 0.10; c = mix(c, s, top); gloss *= 1.0 - top; }
      gl_FragColor = vec4(c, gloss);
    }`, iceMat = new THREE.ShaderMaterial({ name: 'borealIce', uniforms, defines: { USE_ICE: '' }, vertexShader: VERT, fragmentShader: iceFrag }), looseMat = new THREE.ShaderMaterial({ name: 'borealSerac', uniforms, defines: { USE_ICE: '', LOOSE: '' }, vertexShader: VERT, fragmentShader: iceFrag });
  const tm: THREE.Mesh[] = [], im: THREE.Mesh[] = []; terrain.updateMatrixWorld(true);
  terrain.traverse((o) => { if ((o as THREE.Mesh).isMesh) tm.push(o as THREE.Mesh); }); ice.traverse((o) => { if ((o as THREE.Mesh).isMesh) im.push(o as THREE.Mesh); });
  const coarse = /^lo/, land = batch(tm.filter((m) => !coarse.test(m.name)), landMat, 'land'), iceB_ = batch(im.filter((m) => !coarse.test(m.name)), iceMat, 'ice'), landR = batch(tm.filter((m) => coarse.test(m.name)), landMat, 'landReflected'), iceR = batch(im.filter((m) => coarse.test(m.name)), iceMat, 'iceReflected'); iceB_.castShadow = true; land.layers.set(1); iceB_.layers.set(1); landR.layers.set(2); iceR.layers.set(2); group.add(land, iceB_, landR, iceR);
  const sm = new THREE.MeshBasicMaterial();
  // far tiles of the glacier are drawn from their coarse twins
  const fine = im.filter((m) => !coarse.test(m.name)), twin = fine.map((m) => im.find((q) => q.name === 'low' + m.name) ?? null), lodAt: { x: number; z: number; near: number; far: number; on: boolean }[] = [], far = new THREE.BatchedMesh(Math.max(1, twin.length), twin.reduce((a, m) => a + (m ? m.geometry.attributes.position.count : 0), 3), twin.reduce((a, m) => a + (m ? m.geometry.index!.count : 0), 3), iceMat), at = new THREE.Vector3();
  far.name = 'iceFar'; far.frustumCulled = false; far.layers.set(1); group.add(far);
  fine.forEach((m, i) => { const t = twin[i]; if (!t) return; m.geometry.computeBoundingSphere(); const c = m.geometry.boundingSphere!.center, id = far.addInstance(far.addGeometry(t.geometry)); far.setVisibleAt(id, false); lodAt.push({ x: c.x, z: c.z, near: i, far: id, on: false }); });
  // and so are the shadows of all tiles in the wide cascade
  const cast = batch(fine.map((m, i) => twin[i] ?? m), sm, 'iceShadow'), draw = THREE.BatchedMesh.prototype.onBeforeShadow, only = (b: THREE.BatchedMesh, w: boolean) => { b.castShadow = true; b.onBeforeShadow = function (this: THREE.BatchedMesh, r, o, c, sc, g, m, gr) { if (wide(sc) === w) draw.call(this, r, o, c, sc, g, m, gr); else (this as unknown as { _multiDrawCount: number })._multiDrawCount = 0; }; }; cast.layers.set(3); group.add(cast); only(iceB_, false); only(cast, true);
  const update = (cam: THREE.Camera) => { at.setFromMatrixPosition(cam.matrixWorld); for (const q of lodAt) { const d2 = (q.x - at.x) ** 2 + (q.z - at.z) ** 2, on = d2 > (q.on ? 460 * 460 : 520 * 520); if (on !== q.on) { q.on = on; iceB_.setVisibleAt(q.near, !on); far.setVisibleAt(q.far, on); } } };
  // hills shade the road through a lowered copy that only exists for the shadow maps: no self-shadowing at this low sun
  const near = tm.filter((m) => !m.name.startsWith('out')), sh = batch(near.filter((m) => m.name.startsWith('in')), sm, 'landShadow'); sh.position.y = -1.6; sh.castShadow = true; sh.layers.set(3); group.add(sh);
  group.add(makeWater(ctx, uniforms), makeFloor(uniforms));
  return { group, uniforms, iceMat, looseMat, update, dispose() { looseMat.dispose(); [land, iceB_, landR, iceR, far, cast, sh].forEach((b) => b.dispose()); landMat.dispose(); iceMat.dispose(); sm.dispose(); inRT.dispose(); outRT.dispose(); snow.dispose(); iceN.dispose(); iceB.dispose(); } };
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

/** Mirror ice on the floor of the cathedral: black and clear, white fracture planes going down into it, wind-swept snow along the walls. */
function makeFloor(uniforms: Record<string, THREE.IUniform>): THREE.Mesh {
  const m = new THREE.ShaderMaterial({ name: 'borealFloor', uniforms, vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: /* glsl */`
    #include <ag_common>
    #include <ag_env>
    varying vec3 vP; uniform sampler2D agNoiseTex; uniform sampler2D uIceN; uniform sampler2D uIceB;
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; vec2 u = vP.xz / 34.0; vec4 n = texture(agNoiseTex, vP.xz / 41.0), n2 = texture(agNoiseTex, vP.xz / 9.0); vec3 R = refract(-V, vec3(0, 1, 0), 1.0 / 1.31); vec2 r = R.xz / max(-R.y, 0.2);
      vec4 a = texture(uIceN, u), b = texture(uIceN, u * 0.8 + r * 0.030 + 0.3), c = texture(uIceN, u.yx * 0.55 + r.yx * 0.075 + 0.6); float mid = 1.0 / (1.0 + dist * 0.004);
      vec3 toA = vec3(-246.0, 70.0, -1938.0) - vP, toB = vec3(-284.0, 70.0, -1962.0) - vP; float pool = exp(-dot(toA.xz, toA.xz) / 620.0) * 1.5 + exp(-dot(toB.xz, toB.xz) / 300.0) * 1.0, la = 1.0 / (1.0 + dot(toA, toA) / 2600.0); vec3 day = vec3(0.62, 0.88, 1.05), L = day * (0.42 + 0.75 * la + 2.6 * pool), warm = vec3(1.0, 0.50, 0.17) * 0.9 / (1.0 + dot(toA, toA) / 500.0);
      float cr = a.b * 0.9 + b.b * 0.55 + c.b * 0.35, cloud = smoothstep(0.45, 0.8, n.r); vec3 ice = vec3(0.012, 0.085, 0.150) * (0.8 + 2.4 * cloud * (0.6 + 0.8 * b.r) + 1.2 * smoothstep(0.4, 0.8, texture(agNoiseTex, u * 0.7 + r * 0.12).g)) + cr * vec3(0.20, 0.42, 0.50) * (0.35 + 0.65 * mid) + texture(uIceB, u * 1.4 + r * 0.04).b * vec3(0.16, 0.30, 0.36);
      float rad = length(vP.xz - vec2(-250.3, -1941.7)), sn = smoothstep(0.60, 0.74, n.g * 0.60 + n2.r * 0.32 + smoothstep(96.0, 122.0, rad) * 0.22 - 0.02); vec3 col = ice * (L + warm * 0.6); col = mix(col, vec3(0.74, 0.82, 0.90) * (L + warm) * 0.55, sn * 0.9);
      float g = mix(0.93, 0.0, sn); vec2 sl = (a.rg - 0.5) * 0.02 + (n2.rg - 0.5) * 0.010; vec3 N = normalize(vec3(sl.x, 1.0, sl.y)); col += agEnvRadiance(reflect(-V, N), agGlossToRough(g)) * agMirror(g, max(dot(N, V), 0.0)) * 0.16 + agFxDiffuse(vP, N, 0.4) * 0.1; gl_FragColor = vec4(col, g);
    }` });
  const o = new THREE.Mesh(new THREE.CircleGeometry(150, 48).rotateX(-Math.PI / 2).translate(-250.3, 65, -1941.7), m); o.name = 'mirrorFloor'; return o;
}
