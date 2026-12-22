/** Land and sea-bed meshes cut from the site height field, tile by tile. */
import * as THREE from 'three';
import type { EnvContext } from '../../core/types';
import { LAND_FRAG, LAND_VERT } from './glsl';
import { CELL, NX, NZ, X0, Z0, type Site } from './site';

function tiles(site: Site, keep: (k: number) => boolean, name: string, mat: THREE.Material) {
  const TS = 40, geos: THREE.BufferGeometry[] = []; let v = 0, ix = 0; const { h, dRoad, city, land, cut } = site;
  for (let tz = 0; tz < NZ - 1; tz += TS) for (let tx = 0; tx < NX - 1; tx += TS) {
    const map = new Int32Array((TS + 1) * (TS + 1)).fill(-1), pos: number[] = [], nor: number[] = [], dat: number[] = [], idx: number[] = [];
    const vert = (i: number, j: number) => {
      const q = (j - tz) * (TS + 1) + (i - tx); if (map[q] >= 0) return map[q]; const k = j * NX + i, l = i > 0 ? h[k - 1] : h[k], r = i < NX - 1 ? h[k + 1] : h[k], u = j > 0 ? h[k - NX] : h[k], d = j < NZ - 1 ? h[k + NX] : h[k];
      const nx = l - r, ny = 2 * CELL, nz = u - d, n = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz); pos.push(X0 + i * CELL, h[k], Z0 + j * CELL); nor.push(nx * n, ny * n, nz * n, 0); dat.push(Math.min(1, Math.max(0, dRoad[k] / 60)) * 255, city[k] * 255, Math.min(1, Math.max(0, land[k] / 60)) * 255, cut[k] < 0 ? 255 : 0); return (map[q] = pos.length / 3 - 1);
    };
    for (let j = tz; j < Math.min(tz + TS, NZ - 1); j++) for (let i = tx; i < Math.min(tx + TS, NX - 1); i++) { const k = j * NX + i; if (!keep(k) && !keep(k + 1) && !keep(k + NX) && !keep(k + NX + 1)) continue; const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1); if (Math.abs(h[k] - h[k + NX + 1]) < Math.abs(h[k + 1] - h[k + NX])) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d); }
    if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true)); g.setAttribute('aLand', new THREE.BufferAttribute(new Uint8Array(dat), 4, true)); g.setIndex(idx); geos.push(g); v += pos.length / 3; ix += idx.length;
  }
  const b = new THREE.BatchedMesh(geos.length, v, ix, mat); b.name = name; b.frustumCulled = false; b.sortObjects = false; for (const g of geos) { b.addInstance(b.addGeometry(g)); g.dispose(); } return b;
}

export function buildLand(ctx: EnvContext, site: Site) {
  const S = ctx.shared, U = { agShadow0: S.agShadow0, agShadow1: S.agShadow1, agShadow2: S.agShadow2, agEnv: S.agEnv, agEnvLod: S.agEnvLod, agNoiseTex: S.agNoiseTex };
  const above = new THREE.ShaderMaterial({ name: 'mbLand', vertexShader: LAND_VERT, fragmentShader: LAND_FRAG, uniforms: { ...U, uUnder: { value: 0 } }, side: THREE.DoubleSide }), below = new THREE.ShaderMaterial({ name: 'mbSeabed', vertexShader: LAND_VERT, fragmentShader: LAND_FRAG, uniforms: { ...U, uUnder: { value: 1 } }, side: THREE.DoubleSide });
  const land = tiles(site, (k) => site.h[k] > -3.2, 'mb.land', above); land.castShadow = true;
  const x0 = Math.floor((1140 - X0) / CELL), x1 = Math.floor((1960 - X0) / CELL), z0 = Math.floor((-60 - Z0) / CELL), z1 = Math.floor((520 - Z0) / CELL);
  const bed = tiles(site, (k) => { const i = k % NX, j = (k / NX) | 0; return i > x0 && i < x1 && j > z0 && j < z1 && site.h[k] < 0; }, 'mb.seabed', below);
  return { land, bed, dispose() { land.dispose(); bed.dispose(); above.dispose(); below.dispose(); } };
}
