/** Static geometry for shells, props and the EMP curtain. */
import * as THREE from 'three';
import { PropBuilder } from './pools';

/** Geodesic sphere whose triangle corners are the centres of hexagonal cells (barycentrics give the cell borders). */
export function shellGeometry(detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = p.count, bary = new Float32Array(n * 3), ids = new Float32Array(n * 3);
  const h = (i: number) => { const v = Math.sin(Math.round(p.getX(i) * 500) * 12.9898 + Math.round(p.getY(i) * 500) * 78.233 + Math.round(p.getZ(i) * 500) * 37.719) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < n; i += 3) { const a = h(i), b = h(i + 1), c = h(i + 2); for (let k = 0; k < 3; k++) { bary[(i + k) * 3 + k] = 1; ids.set([a, b, c], (i + k) * 3); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('aBary', new THREE.BufferAttribute(bary, 3)); o.setAttribute('aIds', new THREE.BufferAttribute(ids, 3)); return o;
}

const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** Dart with a glowing waist, nose along -Z, 1.5 m long. */
export function missileGeometry(): THREE.BufferGeometry {
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 18).rotateX(-Math.PI / 2);
  const b = new PropBuilder().add(lathe([[0.0, 0.80], [0.035, 0.74], [0.085, 0.55], [0.115, 0.30], [0.12, 0.10]]), null, '#e9ebee').add(lathe([[0.12, 0.10], [0.105, 0.07], [0.105, 0.0], [0.12, -0.03]]), null, '#ff3020', 1)
    .add(lathe([[0.12, -0.03], [0.12, -0.45], [0.09, -0.62], [0.07, -0.62]]), null, '#17191d').add(new THREE.CircleGeometry(0.07, 14), M(0, 0, 0.62), '#ffffff', 1);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; b.add(new THREE.BoxGeometry(0.018, 0.24, 0.26), new THREE.Matrix4().makeRotationZ(a).multiply(M(0, 0.2, 0.44, 0.35)), '#2a2d33').add(new THREE.BoxGeometry(0.02, 0.012, 0.24), new THREE.Matrix4().makeRotationZ(a).multiply(M(0, 0.325, 0.485, 0.35)), '#ff3020', 1); }
  return b.build();
}
/** Flat disc with a hot ring and three emitter prongs, sits on y = 0. */
export function mineGeometry(): THREE.BufferGeometry {
  const b = new PropBuilder().add(new THREE.CylinderGeometry(0.44, 0.62, 0.13, 28), M(0, 0.065, 0), '#191b20').add(new THREE.TorusGeometry(0.47, 0.022, 8, 36), M(0, 0.135, 0, Math.PI / 2), '#ffffff', 1).add(new THREE.CylinderGeometry(0.20, 0.27, 0.10, 20), M(0, 0.17, 0), '#30343b').add(new THREE.SphereGeometry(0.115, 18, 12), M(0, 0.27, 0), '#ffffff', 1);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; b.add(new THREE.BoxGeometry(0.06, 0.40, 0.045), new THREE.Matrix4().makeRotationY(a).multiply(M(0.40, 0.27, 0, 0, 0, -0.32)), '#8b9099').add(new THREE.SphereGeometry(0.038, 10, 8), new THREE.Matrix4().makeRotationY(a).multiply(M(0.465, 0.48, 0)), '#ffffff', 1); }
  return b.build();
}
/** Recovery drone: ring wing with a lens below, ~2 m wide. */
export function droneGeometry(): THREE.BufferGeometry {
  const b = new PropBuilder().add(new THREE.TorusGeometry(0.92, 0.07, 10, 44), M(0, 0, 0, Math.PI / 2, 0, 0, 1, 1, 1.5), '#e6e4de').add(new THREE.TorusGeometry(0.80, 0.022, 8, 44), M(0, -0.06, 0, Math.PI / 2), '#ffffff', 1).add(new THREE.SphereGeometry(0.30, 22, 14), M(0, 0.02, 0, 0, 0, 0, 1, 0.55, 1), '#22252b').add(new THREE.CylinderGeometry(0.17, 0.21, 0.05, 20), M(0, -0.16, 0), '#ffffff', 1);
  for (let i = 0; i < 3; i++) b.add(new THREE.BoxGeometry(0.66, 0.045, 0.12), new THREE.Matrix4().makeRotationY(i * Math.PI * 2 / 3).multiply(M(0.58, 0.0, 0)), '#3a3e46');
  return b.build();
}
/** Strip of n segments, x -1..1, y 0..1. */
export function stripGeometry(n: number): THREE.BufferGeometry {
  const p: number[] = [], ix: number[] = []; for (let i = 0; i <= n; i++) { p.push(-1, i / n, 0, 1, i / n, 0); if (i < n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
/** Grid x 0..1 (around), y 0..1 (along). */
export function gridGeometry(nx: number, ny: number): THREE.BufferGeometry {
  const p: number[] = [], ix: number[] = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { p.push(i / nx, j / ny, 0); if (i < nx && j < ny) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + nx + 1, a + 1, a + nx + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
