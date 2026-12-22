/** Keeps the player's car readable in a pack: rivals between the camera and the player, or right in front of the lens, dissolve. */
import * as THREE from 'three';
import type { CarVisual } from '../core/types';
import { damp, smoothstep } from '../core/math';
import type { Car } from '../sim/vehicle';
import type { CamMode } from './camera';

const cam = new THREE.Vector3(), line = new THREE.Vector3(), rel = new THREE.Vector3();

export class ClearView {
  private fade = new Float32Array(16).fill(1);
  /** Forget the history (new race, camera cut). */
  reset() { this.fade.fill(1); }

  /** Before the visuals update. */
  update(dt: number, cars: Car[], visuals: CarVisual[], focus: number, camera: THREE.Camera, mode: CamMode) {
    const chase = mode === 'chase' || mode === 'far'; cam.copy(camera.position);
    line.copy(cars[focus].pos).sub(cam); const len = line.length() || 1; line.multiplyScalar(1 / len);
    for (let i = 0; i < visuals.length; i++) {
      let want = 1;
      if (i !== focus) {
        rel.copy(cars[i].pos).sub(cam); const d = rel.length(), along = rel.dot(line), off = Math.sqrt(Math.max(0, d * d - along * along));
        // close to the lens a car is only a wall of paint; in the line of sight it hides the hero
        want = chase ? smoothstep(4, 7.3, d) : smoothstep(2.2, 3.4, d);
        if (chase && along > 0 && along < len - 1.2) want = Math.min(want, 0.1 + 0.9 * smoothstep(1.1, 2.7, off));
      }
      const f = this.fade[i] += (want - this.fade[i]) * damp(want < this.fade[i] ? 16 : 7, dt);
      visuals[i].setFade?.(f > 0.97 ? 1 : f);
    }
  }
  /** After the visuals update: what is all but gone is not drawn at all. */
  hide(visuals: CarVisual[]) { for (let i = 0; i < visuals.length; i++) if (this.fade[i] < 0.04) visuals[i].group.visible = false; }
}
