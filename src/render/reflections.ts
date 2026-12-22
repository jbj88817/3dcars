/**
 * Live reflection cubemap around the player. Each frame one or two faces are rendered to a 2D target, fogged, copied into
 * a source cube, and prefiltered (GGX) into a cube laid out exactly like three's own PMREM, so every MeshStandardMaterial
 * can use it directly as an env map without conversion.
 */
import * as THREE from 'three';
import { fsMaterial, makeRT, type Passes } from './pass';

// Direction for texel (u, v) of cube face f is F + u * R + v * U (GL cube map convention, v up in framebuffer space).
const FACES: { f: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3 }[] = [
  { f: new THREE.Vector3(1, 0, 0), r: new THREE.Vector3(0, 0, -1), u: new THREE.Vector3(0, -1, 0) },
  { f: new THREE.Vector3(-1, 0, 0), r: new THREE.Vector3(0, 0, 1), u: new THREE.Vector3(0, -1, 0) },
  { f: new THREE.Vector3(0, 1, 0), r: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 0, 1) },
  { f: new THREE.Vector3(0, -1, 0), r: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 0, -1) },
  { f: new THREE.Vector3(0, 0, 1), r: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, -1, 0) },
  { f: new THREE.Vector3(0, 0, -1), r: new THREE.Vector3(-1, 0, 0), u: new THREE.Vector3(0, -1, 0) },
];

const COPY = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec3 uF; uniform vec3 uR; uniform vec3 uU; uniform vec3 uCR; uniform vec3 uCU; uniform vec2 uPZ;
void main() {
  vec2 n = vUv * 2.0 - 1.0; vec3 d = uF + n.x * uR + n.y * uU;
  vec2 uv = vec2(dot(d, uCR), dot(d, uCU)) * 0.5 + 0.5;
  float z = textureLod(tDepth, uv, 0.0).r;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    float dist = z <= 0.0 ? 40000.0 : uPZ.y / (z + uPZ.x);
  #else
    float dist = z >= 1.0 ? 40000.0 : uPZ.y / (z * 2.0 - 1.0 + uPZ.x);
  #endif
  vec3 c = textureLod(tColor, uv, 0.0).rgb; if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0);
  vec4 f = agFog(cameraPosition + d * dist); c = c * f.a + f.rgb;
  float m = max(c.r, max(c.g, c.b)); c *= min(1.0, 48.0 / max(m, 1e-4));
  gl_FragColor = vec4(c, 1.0);
}
`;

const FILTER = /* glsl */`
#include <ag_common>
varying vec2 vUv; uniform samplerCube tSrc; uniform vec3 uF; uniform vec3 uR; uniform vec3 uU; uniform float uRough; uniform float uSize;
float vdc(uint b) { b = (b << 16u) | (b >> 16u); b = ((b & 0x55555555u) << 1u) | ((b & 0xAAAAAAAAu) >> 1u); b = ((b & 0x33333333u) << 2u) | ((b & 0xCCCCCCCCu) >> 2u); b = ((b & 0x0F0F0F0Fu) << 4u) | ((b & 0xF0F0F0F0u) >> 4u); b = ((b & 0x00FF00FFu) << 8u) | ((b & 0xFF00FF00u) >> 8u); return float(b) * 2.3283064365386963e-10; }
void main() {
  vec2 n = vUv * 2.0 - 1.0; vec3 N = normalize(uF + n.x * uR + n.y * uU);
  if (uRough < 0.01) { gl_FragColor = vec4(textureLod(tSrc, N, 0.0).rgb, 1.0); return; }
  float a = uRough * uRough, a2 = a * a;
  vec3 T = normalize(cross(abs(N.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), N)), B = cross(N, T);
  vec3 s = vec3(0.0); float w = 0.0;
  for (uint i = 0u; i < NS; i++) {
    vec2 x = vec2((float(i) + 0.5) / float(NS), vdc(i));
    float ct = sqrt((1.0 - x.x) / (1.0 + (a2 - 1.0) * x.x)), st = sqrt(1.0 - ct * ct), ph = 6.2831853 * x.y;
    vec3 H = T * (cos(ph) * st) + B * (sin(ph) * st) + N * ct, L = 2.0 * dot(N, H) * H - N; float nl = dot(N, L);
    if (nl <= 0.0) continue;
    float D = a2 / (AG_PI * agSq(ct * ct * (a2 - 1.0) + 1.0)), pdf = D * 0.25 + 1e-4;
    float lod = max(0.0, 0.5 * log2(6.0 * uSize * uSize / (4.0 * AG_PI * float(NS) * pdf)) + 0.75);
    s += textureLod(tSrc, L, lod).rgb * nl; w += nl;
  }
  gl_FragColor = vec4(s / max(w, 1e-4), 1.0);
}
`;

export class ReflectionProbe {
  readonly texture: THREE.CubeTexture;
  readonly maxLod: number;
  private rt: THREE.WebGLRenderTarget;
  private src: THREE.WebGLCubeRenderTarget;
  private out: THREE.WebGLCubeRenderTarget;
  private cams: THREE.PerspectiveCamera[] = [];
  private copy: THREE.ShaderMaterial;
  private filt: THREE.ShaderMaterial;
  private next = 0;
  private filled = 0;
  constructor(private r: THREE.WebGLRenderer, readonly size: number, samples: number, reversed: boolean) {
    this.rt = makeRT(size, size, { depthBuffer: true, samples: size >= 256 ? 4 : 0 }); // thin light bars break into dots otherwise
    this.rt.depthTexture = new THREE.DepthTexture(size, size, THREE.FloatType);
    this.src = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    this.out = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    this.maxLod = Math.log2(size) - 3;
    for (let l = 0; l <= this.maxLod; l++) (this.out.texture.mipmaps as unknown[]).push({ width: size >> l, height: size >> l });
    this.out.texture.mapping = THREE.CubeReflectionMapping;
    (this.out.texture as unknown as { isPMREMTexture: boolean }).isPMREMTexture = true;
    this.out.texture.name = 'agReflections';
    this.texture = this.out.texture as unknown as THREE.CubeTexture;
    for (let i = 0; i < 6; i++) {
      const c = new THREE.PerspectiveCamera(90, 1, 0.3, 60000);
      (c as unknown as { _reversedDepth: boolean })._reversedDepth = reversed;
      c.updateProjectionMatrix();
      c.up.set(0, 1, 0); if (i === 2) c.up.set(0, 0, 1); if (i === 3) c.up.set(0, 0, -1);
      c.lookAt(FACES[i].f);
      c.updateMatrixWorld();
      c.layers.set(0); c.layers.enable(2);
      this.cams.push(c);
    }
    this.copy = fsMaterial('agCubeCopy', COPY, {
      tColor: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, uF: { value: null }, uR: { value: null }, uU: { value: null },
      uCR: { value: new THREE.Vector3() }, uCU: { value: new THREE.Vector3() }, uPZ: { value: new THREE.Vector2(this.cams[0].projectionMatrix.elements[10], this.cams[0].projectionMatrix.elements[14]) },
    });
    this.filt = fsMaterial('agCubeFilter', FILTER, { tSrc: { value: this.src.texture }, uF: { value: null }, uR: { value: null }, uU: { value: null }, uRough: { value: 0 }, uSize: { value: size } }, { defines: { NS: `${samples}u` } });
  }

  /** Render `count` faces around `center`. `run` executes passes inside a render call. */
  update(scene: THREE.Scene, center: THREE.Vector3, count: number, passes: Passes, run: (fn: () => void) => void) {
    if (this.filled < 6) count = 6;
    const r = this.r, gl = r.getContext() as WebGL2RenderingContext;
    for (let k = 0; k < count; k++) {
      const i = this.next; this.next = (this.next + 1) % 6; this.filled = Math.min(6, this.filled + 1);
      const cam = this.cams[i], face = FACES[i];
      cam.position.copy(center); cam.updateMatrixWorld();
      r.setRenderTarget(this.rt); r.clear(true, true, false);
      r.render(scene, cam);
      run(() => {
        const u = this.copy.uniforms, e = cam.matrixWorld.elements;
        u.uF.value = face.f; u.uR.value = face.r; u.uU.value = face.u;
        u.uCR.value.set(e[0], e[1], e[2]); u.uCU.value.set(e[4], e[5], e[6]);
        passes.cam.matrixWorld.copy(cam.matrixWorld); passes.cam.matrixWorldInverse.copy(cam.matrixWorldInverse);
        passes.draw(this.copy, this.src, false, i);
        const last = k === count - 1;
        if (count < 6 || last) {
          r.setRenderTarget(null);
          const glTex = (r.properties.get(this.src.texture) as { __webglTexture: WebGLTexture }).__webglTexture;
          r.state.bindTexture(gl.TEXTURE_CUBE_MAP, glTex, undefined as unknown as number);
          gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
          for (let q = count < 6 ? i : 0; q < (count < 6 ? i + 1 : 6); q++) {
            const g = FACES[q], v = this.filt.uniforms; v.uF.value = g.f; v.uR.value = g.r; v.uU.value = g.u;
            for (let l = 0; l <= this.maxLod; l++) {
              v.uRough.value = 1 - Math.sqrt(1 - l / this.maxLod);
              const s = this.size >> l; this.out.viewport.set(0, 0, s, s); this.out.scissor.set(0, 0, s, s);
              passes.draw(this.filt, this.out, false, q, l);
            }
          }
          this.out.viewport.set(0, 0, this.size, this.size); this.out.scissor.set(0, 0, this.size, this.size);
          r.setRenderTarget(null);
        }
      });
    }
  }
  /** Re-render everything on the next update (track change, teleport). */
  invalidate() { this.filled = 0; }
  dispose() { this.rt.dispose(); this.rt.depthTexture?.dispose(); this.src.dispose(); this.out.dispose(); this.copy.dispose(); this.filt.dispose(); }
}
