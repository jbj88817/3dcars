/** GLB loading with a cache. Each call gets its own clone of the hierarchy; geometry and materials are shared. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetBytes } from '../core/assets';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();

export function loadModel(path: string): Promise<THREE.Group> {
  let p = cache.get(path);
  if (!p) {
    p = assetBytes(path).then((b) => loader.parseAsync(b, '')).then((g) => g.scene as THREE.Group);
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p.then((g) => g.clone(true));
}
