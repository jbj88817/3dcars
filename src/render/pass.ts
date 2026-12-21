/** Fullscreen passes drawn with renderBufferDirect inside the main render call (no scene traversal per pass). */
import * as THREE from 'three';

export const fsTri = new THREE.BufferGeometry();
fsTri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
fsTri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));

export const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export function fsMaterial(name: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name, vertexShader: FS_VERT, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...extra,
  });
  return m;
}

export function makeRT(w: number, h: number, o: Partial<THREE.RenderTargetOptions> = {}): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o,
  });
  return rt;
}

export class Passes {
  readonly cam = new THREE.Camera();
  readonly mesh = new THREE.Mesh(fsTri);
  private gl: WebGL2RenderingContext;
  private inv: number[];
  constructor(private r: THREE.WebGLRenderer) {
    this.gl = r.getContext() as WebGL2RenderingContext;
    this.inv = [this.gl.COLOR_ATTACHMENT0];
    this.mesh.frustumCulled = false;
    (this.cam as unknown as { _reversedDepth: boolean })._reversedDepth = r.capabilities.reversedDepthBuffer;
    this.cam.matrixWorldAutoUpdate = false;
  }
  /** Draw `mat` over the whole target. Only valid inside a render call. `keep` when the pass blends. */
  draw(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, keep = false, face = 0, mip = 0) {
    this.r.setRenderTarget(target, face, mip);
    if (!keep && target) this.gl.invalidateFramebuffer(this.gl.FRAMEBUFFER, this.inv);
    mat.uniformsNeedUpdate = true;
    this.r.renderBufferDirect(this.cam, null as unknown as THREE.Scene, fsTri, mat, this.mesh, null as unknown as Parameters<THREE.WebGLRenderer['renderBufferDirect']>[5]);
  }
}

/** Round-robin GPU timer: measures the whole frame, and one named section per frame while profiling. */
export class GpuTimer {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private gl: WebGL2RenderingContext;
  private pending: { q: WebGLQuery; name: string }[] = [];
  private pool: WebGLQuery[] = [];
  private active: string | null = null;
  private names: string[] = ['frame'];
  private pick = 0;
  private want = 'frame';
  readonly ms: Record<string, number> = { frame: 0 };
  profile = false;
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); }
  get available() { return !!this.ext; }
  frameStart() {
    if (!this.ext) return;
    const gl = this.gl;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i]; if (p.name === this.active) continue;
      if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) continue;
      if (!gl.getParameter(this.ext.GPU_DISJOINT_EXT)) {
        const v = (gl.getQueryParameter(p.q, gl.QUERY_RESULT) as number) / 1e6;
        const old = this.ms[p.name];
        this.ms[p.name] = old ? old + (v - old) * 0.12 : v;
      }
      this.pool.push(p.q); this.pending.splice(i, 1);
    }
    if (this.profile) { this.pick = (this.pick + 1) % (this.names.length * 2); this.want = this.pick % 2 ? this.names[this.pick >> 1] : 'frame'; } else this.want = 'frame';
    if (this.want === 'frame') this.start('frame');
  }
  private start(name: string) {
    if (!this.ext || this.active || this.pending.length > 6) return;
    const q = this.pool.pop() ?? this.gl.createQuery()!;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = name; this.pending.push({ q, name });
  }
  private stop() { if (this.active && this.ext) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.active = null; } }
  /** Marks the start of a section; the previous one ends here. */
  section(name: string) {
    if (!this.ext) return;
    if (this.profile && !this.names.includes(name)) this.names.push(name);
    if (this.want === 'frame') return;
    if (this.active && this.active !== name) this.stop();
    if (this.want === name && !this.active) this.start(name);
  }
  frameEnd() { this.stop(); }
}
