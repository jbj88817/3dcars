/**
 * Planar reflection for the floor of a set (y = 0). Screen-space reflections cannot show what is above the frame or under a car, and on a polished
 * showroom floor that is most of the picture, so the sets render the scene once more from below. Call `render` after the cars have moved and before
 * `engine.updateReflections`.
 */
import * as THREE from 'three';
import type { Quality, RenderEngine } from '../../core/types';

const _n = new THREE.Matrix4(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _s = new THREE.Vector2();
export class FloorMirror {
  readonly uniforms = { tMirror: { value: null as THREE.Texture | null }, tMirrorZ: { value: null as THREE.Texture | null }, uMirrorVP: { value: new THREE.Matrix4() }, uMirrorPZ: { value: new THREE.Vector2() }, uMirrorCam: { value: new THREE.Vector3() } };
  private rt: THREE.WebGLRenderTarget; private cam = new THREE.PerspectiveCamera();
  constructor(private engine: RenderEngine) {
    const t = this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true, samples: 0 });
    t.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; t.texture.name = 'floor-mirror';
    this.uniforms.tMirror.value = t.texture; this.uniforms.tMirrorZ.value = t.depthTexture;
    this.cam.layers.set(0); this.cam.layers.enable(1); this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false;
    (this.cam as unknown as { _reversedDepth: boolean })._reversedDepth = !!(engine.renderer.capabilities as unknown as { reversedDepthBuffer?: boolean }).reversedDepthBuffer;
  }
  /** `hide` = the floor itself and anything that lies flat on it. */
  render(main: THREE.PerspectiveCamera, hide: THREE.Object3D[], quality: Quality) {
    const r = this.engine.renderer, k = { low: 0.35, medium: 0.5, high: 0.6, ultra: 0.75 }[quality]; r.getDrawingBufferSize(_s); const cap = Math.min(1, Math.sqrt(3.8e6 / (_s.x * _s.y)));
    const w = Math.max(8, Math.round(_s.x * cap * k)), h = Math.max(8, Math.round(_s.y * cap * k)); if (w !== this.rt.width || h !== this.rt.height) this.rt.setSize(w, h);
    // mirrored eye: position, forward and up are reflected, so the picture comes out flipped left to right and the horizontal lens shift changes sign
    const c = this.cam, e = main.matrixWorld.elements; _p.set(e[12], -e[13], e[14]); _f.set(e[8], -e[9], e[10]); _u.set(e[4], -e[5], e[6]); _r.crossVectors(_u, _f);
    c.matrixWorld.makeBasis(_r, _u, _f).setPosition(_p); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.near = main.near; c.far = main.far;
    c.projectionMatrix.copy(main.projectionMatrix); c.projectionMatrix.elements[8] *= -1; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.uniforms.uMirrorVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.uniforms.uMirrorPZ.value.set(c.projectionMatrix.elements[10], c.projectionMatrix.elements[14]); this.uniforms.uMirrorCam.value.copy(_p);
    void _n;
    for (const o of hide) o.visible = false;
    r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(this.engine.scene, c); r.setRenderTarget(null);
    for (const o of hide) o.visible = true;
  }
  dispose() { this.rt.depthTexture?.dispose(); this.rt.dispose(); }
}
