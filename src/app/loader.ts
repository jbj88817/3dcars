/** GLB loading with a cache. Each call gets its own clone of the hierarchy; geometry and materials are shared. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();
export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}assets/${path.replace(/^\/?(assets\/)?/, '')}`;

export function loadModel(path: string): Promise<THREE.Group> {
  let p = cache.get(path);
  if (!p) {
    p = loader.loadAsync(assetUrl(path)).then((g) => g.scene as THREE.Group);
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p.then((g) => g.clone(true));
}
