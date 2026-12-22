/**
 * Placement. A `Yard` collects pieces of the kit and turns them into two draw calls:
 * a detailed batch for the main view (LOD per instance, culled per instance, nearest first) and a light one, built from the far versions, for shadows and reflections.
 */
import * as THREE from 'three';
import type { TrackRuntime as Track } from '../../core/types';

interface Geo { near: THREE.BufferGeometry; far: THREE.BufferGeometry; tiny: THREE.BufferGeometry }
export type Kit = Map<string, Geo>;

/** Kit GLB → geometries with tightly packed attributes the batches can swallow. */
export function readKit(root: THREE.Object3D): Kit {
  const kit: Kit = new Map(), lower: [string, 'far' | 'tiny', THREE.BufferGeometry][] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; const s = m.geometry, g = new THREE.BufferGeometry(), n = s.getAttribute('position').count;
    const raw = (name: string) => { const a = s.getAttribute(name) as THREE.BufferAttribute & { data?: { array: ArrayLike<number> } }; return (a.data ? a.data.array : a.array) as Float32Array; };
    g.setAttribute('position', new THREE.BufferAttribute(raw('position'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(raw('normal'), raw('normal').length / n, true)); g.setAttribute('uv', new THREE.BufferAttribute(raw('uv'), 2)); g.setAttribute('aCol', new THREE.BufferAttribute(raw('color'), 4, true));
    g.setIndex(s.getIndex()); g.computeBoundingSphere(); g.computeBoundingBox();
    const l = /^(.*)_(far|tiny)$/.exec(m.name); if (l) lower.push([l[1], l[2] as 'far', g]); else kit.set(m.name, { near: g, far: g, tiny: g });
  });
  for (const [k, lv, g] of lower) if (lv === 'far') { kit.get(k)!.far = g; kit.get(k)!.tiny = g; } for (const [k, lv, g] of lower) if (lv === 'tiny' && g.getIndex()!.count > 0) kit.get(k)!.tiny = g; return kit;
}

const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _p = new THREE.Vector3();
/** BatchedMesh with its own culling loop: about ten times cheaper than the stock one, which matters with four passes a frame. */
export class Batch extends THREE.BatchedMesh {
  count = 0; private sph: Float32Array; private gid: Uint16Array; private near: Uint16Array; private far: Uint16Array; private min: Uint16Array; private sw: Float32Array; private order: Uint32Array; private keys: Uint32Array; private starts: number[] = []; private counts: number[] = []; private spheres: THREE.Sphere[] = []; private tick = 0; private live: Uint32Array = new Uint32Array(0); private bytes = 4;
  /** Smallest radius / distance that is drawn in the main view. */
  tiny = 0.0021;
  constructor(n: number, nv: number, ni: number, mat: THREE.Material, private lodScale: number) {
    super(n, nv, ni, mat); this.sph = new Float32Array(n * 4); this.gid = new Uint16Array(n); this.near = new Uint16Array(n); this.far = new Uint16Array(n); this.min = new Uint16Array(n); this.sw = new Float32Array(n); this.order = new Uint32Array(n); this.keys = new Uint32Array(n); this.frustumCulled = false; this.sortObjects = false; this.perObjectFrustumCulled = false; this.matrixAutoUpdate = false;
  }
  geo(g: THREE.BufferGeometry) { const id = this.addGeometry(g); this.bytes = (this.geometry.getIndex()!.array as Uint16Array).BYTES_PER_ELEMENT; const r = this.getGeometryRangeAt(id)!; this.starts[id] = r.start * this.bytes; this.counts[id] = r.count; this.spheres[id] = g.boundingSphere!; return id; }
  put(near: number, far: number, min: number, m: THREE.Matrix4, seed: number, pic: number, lod: number) {
    const i = this.addInstance(near); this.near[i] = near; this.far[i] = far; this.min[i] = min; this.gid[i] = far; this.sw[i] = lod; this.order[i] = i; this.count = i + 1; this.setColorAt(i, _col.set(seed, pic, 0)); this.move(i, m); return i;
  }
  /** New position of an instance. */
  move(i: number, m: THREE.Matrix4) {
    const e = m.elements, s = this.spheres[this.near[i]], c = s.center, o = i * 4; this.setMatrixAt(i, m);
    this.sph[o] = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12]; this.sph[o + 1] = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13]; this.sph[o + 2] = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14];
    this.sph[o + 3] = s.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
  }
  /** Takes an instance out of this batch for good. */
  hide(i: number) { this.sph[i * 4 + 3] = -1; }
  /** Picks levels of detail and the drawing order. Cheap enough for every few frames. */
  update(cam: THREE.Vector3, force = false) {
    if (!force && this.tick++ % 5) return; const { sph, keys, order } = this, n = this.count;
    for (let i = 0; i < n; i++) { const o = i * 4, dx = sph[o] - cam.x, dy = sph[o + 1] - cam.y, dz = sph[o + 2] - cam.z, r = sph[o + 3], d = Math.max(Math.sqrt(dx * dx + dy * dy + dz * dz) - r, 0); const w = this.sw[i] * this.lodScale, was = this.gid[i]; this.gid[i] = d < w * (was === this.near[i] ? 1.06 : 1) ? this.near[i] : d < w * (was === this.min[i] ? 3.4 : 3.6) ? this.far[i] : this.min[i]; keys[i] = (Math.min(d >> 2, 4095) << 14) | i; }
    if (this.live.length !== n) this.live = keys.subarray(0, n); this.live.sort(); for (let i = 0; i < n; i++) order[i] = keys[i] & 16383;
  }
  private cull(cam: THREE.Camera, tiny: number, flat: number) {
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _f.setFromProjectionMatrix(_m, cam.coordinateSystem, (cam as THREE.PerspectiveCamera).reversedDepth); _p.setFromMatrixPosition(cam.matrixWorld);
    const t = this as unknown as { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _mergedDrawCount: number; _multiDrawBytesPerElement: number; _indirectTexture: THREE.DataTexture }, out = t._indirectTexture.image.data as Uint32Array, st = t._multiDrawStarts, ct = t._multiDrawCounts, { sph, order, gid, starts, counts } = this, P = _f.planes; let k = 0;
    next: for (let j = 0; j < this.count; j++) {
      const i = order[j], o = i * 4, x = sph[o], y = sph[o + 1], z = sph[o + 2], r = sph[o + 3]; if (r <= 0) continue;
      if (flat) { if (r < flat) continue; } else { const dx = x - _p.x, dy = y - _p.y, dz = z - _p.z; if (r * r < tiny * tiny * (dx * dx + dy * dy + dz * dz)) continue; }
      for (let q = 0; q < 6; q++) { const pl = P[q], N = pl.normal; if (N.x * x + N.y * y + N.z * z + pl.constant < -r) continue next; }
      const g = gid[i]; st[k] = starts[g]; ct[k] = counts[g]; out[k++] = i;
    }
    t._multiDrawCount = k; t._mergedDrawCount = 0; t._multiDrawBytesPerElement = this.bytes; t._indirectTexture.needsUpdate = true;
  }
  override onBeforeRender = (_r: THREE.WebGLRenderer, _s: THREE.Scene, cam: THREE.Camera) => { this.cull(cam, (cam as THREE.PerspectiveCamera).fov > 80 ? 0.02 : this.tiny, 0); };
  override onBeforeShadow = (_r: THREE.WebGLRenderer, _o: THREE.Object3D, _c: THREE.Camera, sc: THREE.Camera) => { this.cull(sc, 0, Math.max(0.3, (sc as THREE.OrthographicCamera).right * 0.011)); };
}
const _col = new THREE.Color();

interface Item { n: string; m: THREE.Matrix4; seed: number; pic: number; lod: number; shadow: boolean; reflect: boolean }
export interface PutOptions { seed?: number; pic?: number; lod?: number; shadow?: boolean }

export class Yard {
  items: Item[] = [];
  constructor(public kit: Kit, public track: Track) {}
  /** Adds a piece. Returns its number, which is also its instance id in both batches. */
  put(n: string, m: THREE.Matrix4, o: PutOptions = {}) {
    const g = this.kit.get(n); if (!g) throw new Error(`perihelion: no piece ${n}`); const r = g.near.boundingSphere!.radius * m.getMaxScaleOnAxis(), k = this.items.length;
    this.items.push({ n, m: m.clone(), seed: o.seed ?? ((k * 0.61803 + 0.137) % 1), pic: o.pic ?? 0, lod: o.lod ?? Math.min(45 + r * 2, 260), shadow: o.shadow ?? true, reflect: true }); return k;
  }
  build(mat: THREE.Material, lodScale: number, name: string) {
    const make = (light: boolean) => {
      const used = new Map<THREE.BufferGeometry, number>(); let nv = 0, ni = 0; const need = (g: THREE.BufferGeometry) => { if (!used.has(g)) { used.set(g, -1); nv += g.getAttribute('position').count; ni += g.getIndex()!.count; } };
      for (const it of this.items) { const g = this.kit.get(it.n)!; if (!light) need(g.near); need(g.far); need(g.tiny); }
      const b = new Batch(this.items.length, nv, ni, mat, lodScale), ids = new Map<THREE.BufferGeometry, number>(); for (const g of used.keys()) ids.set(g, b.geo(g));
      for (const it of this.items) { const g = this.kit.get(it.n)!; const i = b.put(ids.get(light ? g.far : g.near)!, ids.get(g.far)!, ids.get(g.tiny)!, it.m, it.seed, it.pic, it.lod); if (light && !it.shadow) b.hide(i); }
      b.name = name + (light ? 'Light' : ''); if (light) { b.layers.set(2); b.layers.enable(3); b.castShadow = true; } else { b.layers.set(1); } b.receiveShadow = !light; return b;
    };
    return { main: make(false), light: make(true) };
  }
}

// ───────────── matrices ─────────────
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3(), Q = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
/** Piece on the road: s along, x across (right +), h above the surface; yaw in degrees (+ turns it left), scale. */
export function onRoad(track: Track, s: number, x: number, h: number, yaw = 0, scale = 1, level = false) {
  track.toWorld(s, x, h, O, Y, X); const m = new THREE.Matrix4(); if (level) { X.y = 0; X.normalize(); Y.copy(up); } Z.crossVectors(X, Y).normalize(); m.makeBasis(X, Y, Z).setPosition(O); if (yaw) m.multiply(Q.makeRotationY((yaw * Math.PI) / 180)); if (scale !== 1) m.multiply(Q.makeScale(scale, scale, scale)); return m;
}
/** Piece anywhere: model forward (+Y in Blender) looks along heading / pitch, roll about it, degrees. */
export function free(x: number, y: number, z: number, heading = 0, pitch = 0, roll = 0, scale = 1) {
  const e = new THREE.Euler((pitch * Math.PI) / 180, (-heading * Math.PI) / 180, (-roll * Math.PI) / 180, 'YXZ'); const m = new THREE.Matrix4().makeRotationFromEuler(e).setPosition(x, y, z); if (scale !== 1) m.multiply(Q.makeScale(scale, scale, scale)); return m;
}
/** Forward along a → b, model up towards `u`. */
export function along(a: THREE.Vector3, b: THREE.Vector3, u = up, scale = 1) {
  Z.subVectors(a, b).normalize(); X.crossVectors(u, Z).normalize(); if (X.lengthSq() < 0.5) X.set(1, 0, 0); Y.crossVectors(Z, X); const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(a); if (scale !== 1) m.multiply(Q.makeScale(scale, scale, scale)); return m;
}
