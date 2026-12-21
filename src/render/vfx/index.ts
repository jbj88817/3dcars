import * as THREE from 'three';
import type { CarVisual, EventBus, RaceState, VfxSystem } from '../../core/types';
import type { Engine } from '../engine';
export class Vfx implements VfxSystem {
  readonly group = new THREE.Group();
  constructor(private engine: Engine) {}
  bind(_race: RaceState, _cars: CarVisual[], _bus: EventBus) { void this.engine; }
  update(_dt: number, _time: number, _camera: THREE.PerspectiveCamera) {}
  dispose() {}
}
