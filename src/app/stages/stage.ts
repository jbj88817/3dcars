/** What the app talks to: owns the garage and the podium and shows one of them. */
import * as THREE from 'three';
import type { CarLibrary, FrameFx, Livery, Quality, RenderEngine } from '../../core/types';
import type { StageSet } from './common';
import { GarageSet } from './garage';
import { PodiumSet } from './podium';

export interface PodiumEntry { carId: string; livery: Livery; name?: string; code?: string }

export class GarageStage {
  readonly group = new THREE.Group();
  mode: 'turntable' | 'podium' = 'turntable';
  private garage: GarageSet; private pod: PodiumSet; private set: StageSet;
  constructor(private engine: RenderEngine, cars: CarLibrary, quality: Quality) { this.garage = new GarageSet(engine, cars, quality); this.pod = new PodiumSet(engine, cars, quality); this.set = this.garage; this.group.add(this.garage.group); this.camera.aspect = innerWidth / innerHeight; /* a resize event may never come */ }
  get look() { return this.set.look; } get sky() { return this.set.sky; } get camera() { return this.set.camera; } get focus() { return this.set.focus; }
  /** The room has been downloaded and its shaders are compiled. Until then the picture should stay dark. */
  get loaded() { return this.set.loaded; }
  /** Fetch the podium ahead of time, e.g. while the last race of a Grand Prix runs. */
  prepare() { return this.pod.load(); }
  private use(s: StageSet) { if (s === this.set) return; const a = this.set.camera.aspect; this.group.remove(this.set.group); this.set = s; this.group.add(s.group); s.camera.aspect = a; this.engine.setSky(s.sky); this.engine.setLook(s.look); s.resume(); }
  show(carId: string, livery: Livery) { this.mode = 'turntable'; this.use(this.garage); this.garage.show(carId, livery); }
  podium(top3: PodiumEntry[]) { this.mode = 'podium'; this.pod.show(top3); this.use(this.pod); }
  update(dt: number, time: number) { if (this.hold) { this.set.update(0, this.clock); return; } this.clock = time; this.set.update(dt, time); }
  // automation (tools/blender/stages/shoot.mjs): stop the clock, step it by hand, jump to the end of all moves
  hold = false; private clock = 0;
  step(dt: number) { this.clock += dt; this.set.update(dt, this.clock); }
  settle(yaw?: number) { this.garage.settle(yaw); }
  frameFx(fx: FrameFx) { this.set.frameFx(fx); }
  resume() { this.set.resume(); }
  dispose() { this.garage.dispose(); this.pod.dispose(); }
}
