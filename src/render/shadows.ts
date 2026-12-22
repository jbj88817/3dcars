/**
 * Cascaded sun shadows. Each cascade is a DirectionalLight that only exists for its shadow map; light 0 also shades.
 * Cascades are fixed-radius spheres snapped to whole texels in light space, so nothing swims when the camera moves or
 * turns. The far cascades are refreshed every few frames and keep the matrix they were rendered with.
 */
import * as THREE from 'three';
import { F, type FrameBlock } from './frame';
import type { Quality } from '../core/types';

interface CascadeCfg { radius: number; size: number; every: number; ahead: number; blur: number }
const CFG: Record<Quality, CascadeCfg[]> = {
  low: [{ radius: 48, size: 1024, every: 1, ahead: 0.62, blur: 1 }, { radius: 260, size: 1024, every: 3, ahead: 0.75, blur: 1.6 }],
  medium: [{ radius: 34, size: 1536, every: 1, ahead: 0.6, blur: 1 }, { radius: 150, size: 1536, every: 2, ahead: 0.75, blur: 1.4 }, { radius: 620, size: 1024, every: 6, ahead: 0.7, blur: 1.5 }],
  high: [{ radius: 30, size: 2048, every: 1, ahead: 0.6, blur: 1 }, { radius: 130, size: 2048, every: 2, ahead: 0.75, blur: 1.4 }, { radius: 700, size: 2048, every: 6, ahead: 0.7, blur: 1.6 }],
  ultra: [{ radius: 28, size: 3072, every: 1, ahead: 0.6, blur: 1 }, { radius: 130, size: 3072, every: 1, ahead: 0.75, blur: 1.4 }, { radius: 800, size: 3072, every: 4, ahead: 0.7, blur: 1.8 }],
};

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3();
const DEPTH = 900;

export class SunShadows {
  readonly lights: THREE.DirectionalLight[] = [];
  private cfg: CascadeCfg[] = [];
  private frame = 0;
  private dirty = true;
  private lastDir = new THREE.Vector3();
  private at = [0, 1, 2].map(() => new THREE.Vector3(1e9, 0, 0));
  /** Samplers for custom materials (engine.shared.agShadow0..2). */
  constructor(private scene: THREE.Scene, private shared: Record<string, THREE.IUniform>, private block: FrameBlock, private reversed: boolean) {}

  configure(q: Quality) {
    for (const l of this.lights) { this.scene.remove(l, l.target); l.shadow.dispose(); l.dispose(); }
    this.lights.length = 0;
    this.cfg = CFG[q];
    this.cfg.forEach((c, i) => {
      const l = new THREE.DirectionalLight(0xffffff, 0);
      l.name = `agSun${i}`;
      l.castShadow = true;
      l.shadow.mapSize.set(c.size, c.size);
      l.shadow.autoUpdate = false;
      l.shadow.needsUpdate = true;
      const cam = l.shadow.camera;
      cam.left = -c.radius; cam.right = c.radius; cam.top = c.radius; cam.bottom = -c.radius;
      cam.near = 0; cam.far = DEPTH * 2;
      (cam as unknown as { _reversedDepth: boolean })._reversedDepth = this.reversed;
      cam.layers.mask = 0b1011; // 0 everything, 1 main view only, 3 shadow only
      cam.updateProjectionMatrix();
      this.lights.push(l);
      this.scene.add(l, l.target);
    });
    this.dirty = true;
  }
  get count() { return this.lights.length; }

  /** Force all cascades to refresh (teleport, look change, load). */
  invalidate() { this.dirty = true; }

  update(camera: THREE.PerspectiveCamera, dir: THREE.Vector3, color: THREE.Color, intensity: number) {
    this.frame++;
    const main = this.lights[0];
    main.color.copy(color); main.intensity = intensity;
    if (dir.dot(this.lastDir) < 0.99999) { this.dirty = true; this.lastDir.copy(dir); }
    // light basis, identical to Object3D.lookAt with y up
    _z.copy(dir).normalize();
    _y.set(0, 1, 0); if (Math.abs(_z.y) > 0.999) _y.set(0, 0, 1);
    _x.crossVectors(_y, _z).normalize(); _y.crossVectors(_z, _x);
    _f.set(0, 0, -1).transformDirection(camera.matrixWorld);
    const d = this.block.data;
    for (let i = 0; i < this.lights.length; i++) {
      const c = this.cfg[i], l = this.lights[i];
      _c.setFromMatrixPosition(camera.matrixWorld).addScaledVector(_f, c.radius * c.ahead);
      // the maps are shared by the views of a split screen: a view that looks at another part of the track brings its own
      const due = this.dirty || (this.frame + i) % c.every === 0 || this.at[i].distanceToSquared(_c) > c.radius * c.radius * 0.09;
      const on = intensity > 0;
      l.shadow.needsUpdate = due && on;
      if (!due || !on) continue;
      this.at[i].copy(_c);
      const texel = (2 * c.radius) / c.size;
      const cx = Math.round(_c.dot(_x) / texel) * texel, cy = Math.round(_c.dot(_y) / texel) * texel, cz = Math.round(_c.dot(_z) / 8) * 8;
      _c.set(0, 0, 0).addScaledVector(_x, cx).addScaledVector(_y, cy).addScaledVector(_z, cz);
      l.target.position.copy(_c);
      l.position.copy(_c).addScaledVector(_z, DEPTH);
      l.shadow.camera.up.set(0, 1, 0); if (Math.abs(_z.y) > 0.999) l.shadow.camera.up.set(0, 0, 1);
      l.updateMatrixWorld(); l.target.updateMatrixWorld();
      const s = l.shadow;
      s.updateMatrices(l);
      const o = F.shadowMat + i * 16; for (let k = 0; k < 16; k++) d[o + k] = s.matrix.elements[k];
      const info = F.shadowInfo + i * 4;
      d[info] = 1 / c.size; d[info + 1] = texel; d[info + 2] = (texel * 0.6 + 0.004) / (DEPTH * 2); d[info + 3] = c.blur;
    }
    this.dirty = false;
  }

  /** Profiling: keep the maps as they are. */
  idle() { for (const l of this.lights) l.shadow.needsUpdate = false; }

  /** Call after the first shadow render of a frame: keeps custom materials pointing at the live maps. */
  bindSamplers() {
    for (let i = 0; i < 3; i++) {
      const l = this.lights[Math.min(i, this.lights.length - 1)];
      this.shared[`agShadow${i}`].value = l?.shadow.map?.depthTexture ?? null;
    }
  }
}
