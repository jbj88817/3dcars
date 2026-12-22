/** Loads the car GLBs once and turns them into geometries for rigid skinning. Shared by every instance of a car. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

type P3 = [number, number, number];
/** Positions in `wheels`, `tail` are in Blender axes (x right, y forward, z up) as authored; `p3` fields are three.js axes. */
export interface WheelMeta { tag: string; p: P3; r: number; w: number; arm: P3; side: 1 | -1; fold: { x?: number; y?: number; z?: number; out?: number } }
export interface CarMeta {
  size: P3; wheels: WheelMeta[]; nozzles: { p: P3; p3: P3; r: number; bone: string }[]; tail: [P3, P3]; head: [P3, P3];
  wing: { brake: number; boost: number; rise?: number }; flap: { drift: number }; gravLift: number;
  /** Spats over the rear wheels (bones coverL / coverR): degrees they swing up in grav-lock. */
  cover?: { open: number };
}
export interface CarModel { bones: { name: string; p: P3 }[]; meta: CarMeta; /** [lod][paint, tech, glass] */ lods: (THREE.BufferGeometry | null)[][] }

export async function loadModel(id: string, onProgress?: (v: number) => void): Promise<CarModel> {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}assets/cars/${id}.glb`, (e) => { if (e.total) onProgress?.(e.loaded / e.total); });
  const { bones, meta } = gltf.scene.userData as { bones: CarModel['bones']; meta: CarMeta };
  for (const n of meta.nozzles) n.p3 = [n.p[0], n.p[2], -n.p[1]];
  const lods: CarModel['lods'] = [];
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    let p: THREE.Object3D | null = m; while (p && !/^lod\d/.test(p.name)) p = p.parent;
    const lod = Number(p?.name[3] ?? 0), g = m.geometry, n = g.getAttribute('position').count;
    const cls = (g.userData.cls ?? m.userData.cls ?? 0) as number;
    g.setAttribute('aCol', g.getAttribute('_col')); g.setAttribute('aMat', g.getAttribute('_mat')); g.setAttribute('skinIndex', g.getAttribute('_bone'));
    g.deleteAttribute('_col'); g.deleteAttribute('_mat'); g.deleteAttribute('_bone');
    const w = new Uint8Array(n * 4); for (let i = 0; i < w.length; i += 4) w[i] = 255;
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true));
    (lods[lod] ??= [null, null, null])[cls] = g;
  });
  return { bones, meta, lods };
}
