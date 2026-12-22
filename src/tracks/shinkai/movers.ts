/** Trains and flying cars: rows in a float texture say where a lane starts, where it goes and how fast; the vertex shader does the driving. */
import * as THREE from 'three';
import type { Kit } from './field';

export class Movers {
  readonly group = new THREE.Group(); readonly tex: { value: THREE.DataTexture | null } = { value: null };
  private rows: number[] = []; private by = new Map<string, number[]>(); private geos: THREE.InstancedBufferGeometry[] = []; n = 0;
  constructor(private kit: Kit) {}
  /** Lane start, unit direction, length; phase in metres, speed m/s, bob in metres, scale, seed, accent. */
  add(name: string, x: number, y: number, z: number, dx: number, dz: number, len: number, phase: number, speed: number, seed: number, c: readonly number[] = [0, 0, 0, 0], bob = 0, scale = 1) {
    this.rows.push(dx, x, 0, len, 0, y, 0, scale, dz, z, 0, bob, seed, 0, phase, speed, c[0], c[1], c[2], c[3]); let l = this.by.get(name); if (!l) this.by.set(name, l = []); l.push(this.n++);
  }
  finish(material: THREE.Material, lod: (name: string) => number) {
    const rows = Math.max(1, Math.ceil(this.n / 256)), T = new Float32Array(256 * 5 * 4 * rows); T.set(this.rows); const t = new THREE.DataTexture(T, 1280, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.tex.value = t;
    for (const [name, ids] of this.by) { const src = this.kit.get(name)!.lods[lod(name)]!, g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const a of ['position', 'normal', 'uv', '_mat']) g.setAttribute(a, src.attributes[a]); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(ids), 1)); g.instanceCount = ids.length; const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.layers.set(1); m.renderOrder = 2; m.name = `mover:${name}`; this.geos.push(g); this.group.add(m); }
  }
  dispose() { this.tex.value?.dispose(); for (const g of this.geos) g.dispose(); }
}
