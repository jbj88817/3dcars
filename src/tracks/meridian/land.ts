/** Land and sea-bed meshes cut from the site height field, tile by tile. Shadows and reflections use a coarser copy. */
import * as THREE from 'three';
import type { EnvContext } from '../../core/types';
import { LAND_FRAG, LAND_VERT } from './glsl';
import { CELL, NX, NZ, X0, Z0, type Site } from './site';

function tiles(site: Site, keep: (k: number) => boolean, name: string, mat: THREE.Material, st = 1, drop = 0) {
  const TS = 40, geos: THREE.BufferGeometry[] = []; let v = 0, ix = 0; const { h, dRoad, city, land, cut } = site;
  for (let tz = 0; tz < NZ - 1; tz += TS) for (let tx = 0; tx < NX - 1; tx += TS) {
    const map = new Int32Array((TS + 1) * (TS + 1)).fill(-1), pos: number[] = [], nor: number[] = [], dat: number[] = [], idx: number[] = [];
    const vert = (i: number, j: number) => {
      const q = (j - tz) * (TS + 1) + (i - tx); if (map[q] >= 0) return map[q]; const k = j * NX + i, l = i > 0 ? h[k - 1] : h[k], r = i < NX - 1 ? h[k + 1] : h[k], u = j > 0 ? h[k - NX] : h[k], d = j < NZ - 1 ? h[k + NX] : h[k];
      const nx = l - r, ny = 2 * CELL, nz = u - d, n = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz); pos.push(X0 + i * CELL, h[k] - drop, Z0 + j * CELL); nor.push(nx * n, ny * n, nz * n, 0); dat.push(Math.min(1, Math.max(0, dRoad[k] / 60)) * 255, city[k] * 255, Math.min(1, Math.max(0, land[k] / 60)) * 255, cut[k] < 0 ? 255 : 0); return (map[q] = pos.length / 3 - 1);
    };
    const down = st * NX; for (let j = tz; j < Math.min(tz + TS, NZ - st); j += st) for (let i = tx; i < Math.min(tx + TS, NX - st); i += st) { const k = j * NX + i; if (!keep(k) && !keep(k + st) && !keep(k + down) && !keep(k + down + st)) continue; const a = vert(i, j), b = vert(i + st, j), c = vert(i, j + st), d = vert(i + st, j + st); if (Math.abs(h[k] - h[k + down + st]) < Math.abs(h[k + st] - h[k + down])) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d); }
    if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true)); g.setAttribute('aLand', new THREE.BufferAttribute(new Uint8Array(dat), 4, true)); g.setIndex(idx); g.name = `${tx},${tz}`; geos.push(g); v += pos.length / 3; ix += idx.length;
  }
  return { geos, v, ix, mat, name };
}
type Tiles = ReturnType<typeof tiles>;
function batch(t: Tiles, far?: Tiles) {
  const b = new THREE.BatchedMesh(t.geos.length, t.v + (far?.v ?? 0), t.ix + (far?.ix ?? 0), t.mat); b.name = t.name; b.frustumCulled = false; b.sortObjects = false; const lods: { id: number; x: number; z: number; a: number; b: number; on: number }[] = [];
  for (const g of t.geos) { const f = far?.geos.find((q) => q.name === g.name), a = b.addGeometry(g), id = b.addInstance(a); g.computeBoundingSphere(); const c = g.boundingSphere!.center; if (f) lods.push({ id, x: c.x, z: c.z, a, b: b.addGeometry(f), on: 0 }); g.dispose(); }
  far?.geos.forEach((g) => g.dispose());
  return Object.assign(b, { lod(cam: THREE.Vector3) { for (const l of lods) { const far1 = Math.hypot(l.x - cam.x, l.z - cam.z) > 520 + (l.on ? -20 : 20) ? 1 : 0; if (far1 !== l.on) { b.setGeometryIdAt(l.id, far1 ? l.b : l.a); l.on = far1; } } } });
}

export function buildLand(ctx: EnvContext, site: Site) {
  const S = ctx.shared, U = { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod, agNoiseTex: S.agNoiseTex };
  const above = new THREE.ShaderMaterial({ name: 'mbLand', vertexShader: LAND_VERT, fragmentShader: LAND_FRAG, uniforms: { ...U, uUnder: { value: 0 } }, side: THREE.DoubleSide }), below = new THREE.ShaderMaterial({ name: 'mbSeabed', vertexShader: LAND_VERT, fragmentShader: LAND_FRAG, uniforms: { ...U, uUnder: { value: 1 } }, side: THREE.DoubleSide });
  const dry = (k: number) => site.h[k] > -3.2, land = batch(tiles(site, dry, 'mb.land', above), tiles(site, dry, 'mb.land', above, 2)), twin = batch(tiles(site, dry, 'mb.land.twin', above, 2, 0.35)); land.layers.set(1); twin.castShadow = true; twin.layers.set(2); twin.layers.enable(3);
  const x0 = Math.floor((1140 - X0) / CELL), x1 = Math.floor((1960 - X0) / CELL), z0 = Math.floor((-60 - Z0) / CELL), z1 = Math.floor((520 - Z0) / CELL);
  const bed = batch(tiles(site, (k) => { const i = k % NX, j = (k / NX) | 0; return i > x0 && i < x1 && j > z0 && j < z1 && site.h[k] < 0; }, 'mb.seabed', below));
  return { land, twin, bed, update: land.lod, dispose() { land.dispose(); twin.dispose(); bed.dispose(); above.dispose(); below.dispose(); } };
}
