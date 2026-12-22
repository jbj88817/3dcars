/** One loaded track with its scenery, and whatever race is running on it. */
import * as THREE from 'three';
import type { CarLibrary, CarVisual, EnvContext, FrameFx, Look, Quality, RenderEngine, RoadView, TrackDef, TrackEnvironment, TrackModule, VfxSystem } from '../core/types';
import type { Bus } from '../core/bus';
import { trackMovers } from './garage';
import type { Modules } from './modules';
import { createRace, type Race, type RaceOptions } from '../sim/race';
import { createTrack, type TrackRuntimeEx } from '../sim/track';
import { CameraRig } from './camera';
import { fallbackEnvironment, fallbackRoad, nullVfx } from './fallback';
import { loadModel } from './loader';

/** Visual modules must never stop the race: a part that keeps throwing is switched off after a few tries. */
const strikes = new Map<string, number>();
export function guard(name: string, fn: () => void) {
  const n = strikes.get(name) ?? 0; if (n > 4) return;
  try { fn(); } catch (e) { strikes.set(name, n + 1); if (n === 0 || n === 4) console.error(`${name}${n === 4 ? ' switched off' : ''}:`, e); }
}

export class TrackStage {
  readonly group = new THREE.Group();
  readonly track: TrackRuntimeEx;
  env!: TrackEnvironment; road!: RoadView;
  race: Race | null = null; visuals: CarVisual[] = []; vfx: VfxSystem | null = null; rig!: CameraRig; ghostVisual: CarVisual | null = null;
  private lookBuf: Look | null = null; private frame = 0;

  constructor(readonly def: TrackDef, private engine: RenderEngine, private cars: CarLibrary, private quality: Quality, private render: Modules['render']) { this.track = createTrack(def); }

  async load(module: (() => Promise<TrackModule>) | undefined, progress: (v: number) => void) {
    const ctx: EnvContext = { renderer: this.engine.renderer, scene: this.engine.scene, track: this.track, quality: this.quality, shared: this.engine.shared, loadModel, progress };
    if (module) try { this.env = await (await module()).build(ctx); } catch (e) { console.warn(`environment of ${this.def.id} failed, using the plain one:`, e); }
    this.env ??= await fallbackEnvironment(ctx);
    try { this.road = this.render.createRoad(this.track, this.env.road, this.engine); } catch (e) { console.warn('road view:', (e as Error).message); this.road = fallbackRoad(this.track, this.env.road); }
    this.group.add(this.env.group, this.road.group);
    this.lookBuf = this.env.lookAt ? structuredClone(this.env.look) : null;
  }

  startRace(o: Omit<RaceOptions, 'track' | 'bus'>, bus: Bus, ghostLivery?: string): Race {
    this.clearRace();
    const race = this.race = createRace({ ...o, track: this.track, bus });
    this.visuals = race.cars.map((c) => { const v = this.cars.create(c.spec.id, c.info.livery, this.quality); v.setLod(c.info.isPlayer ? 0 : 1); this.group.add(v.group); return v; });
    if (race.ghost) { const liv = this.cars.liveries.find((l) => l.id === ghostLivery) ?? this.cars.liveries[0]; this.ghostVisual = this.cars.create(race.ghost.carId, liv, this.quality); this.ghostVisual.setLod(1); makeGhost(this.ghostVisual.group); this.group.add(this.ghostVisual.group); }
    try { this.vfx = this.render.createVfx(this.engine); this.vfx.bind(race, this.visuals, bus); } catch (e) { console.warn('vfx:', (e as Error).message); this.vfx = nullVfx(); }
    this.group.add(this.vfx.group); this.trackCars();
    this.rig = new CameraRig(this.track, o.seed);
    this.rig.state.camera.aspect = innerWidth / innerHeight; // a resize event may never come
    return race;
  }
  /** Slot 0 is the car the camera follows: it stays sharp. */
  trackCars(focus = this.race?.playerIndex ?? 0) {
    const r = this.race; if (!r) return; const o = r.cars.map((_, i) => i).sort((a, b) => (a === focus ? -1 : b === focus ? 1 : a - b));
    trackMovers(this.engine, o.map((i) => ({ object: this.visuals[i].group, size: r.cars[i].spec.size })));
  }
  clearRace() {
    for (const v of this.visuals) { this.group.remove(v.group); v.dispose(); }
    if (this.ghostVisual) { this.group.remove(this.ghostVisual.group); this.ghostVisual.dispose(); this.ghostVisual = null; }
    if (this.vfx) { this.group.remove(this.vfx.group); this.vfx.dispose(); this.vfx = null; }
    this.visuals = []; this.race = null;
  }

  /** Everything that moves but is not simulated. Call after `race.interpolate`. */
  updateVisuals(dt: number, time: number, focusCar: number, camera: THREE.PerspectiveCamera, fx: FrameFx | null, hideNear = true) {
    const race = this.race; if (!race) return;
    this.frame++;
    const env = fx ? this.engine.updateReflections(race.cars[focusCar].pos) : null, look = this.lookBuf ?? this.env.look;
    for (let i = 0; i < this.visuals.length; i++) {
      const v = this.visuals[i], c = race.cars[i];
      if ((this.frame + i) % 12 === 0) { const d = c.pos.distanceToSquared(camera.position); v.setLod(i === focusCar || d < 100 ? 0 : d < 70 * 70 ? 1 : 2); }
      if (env) v.setEnvMap(env, look.envIntensity);
      // a rival right in front of the lens would fill the screen: hide it
      v.group.visible = !(c.respawnTime > 0 && c.respawnStage === 1 && c.h < -40) && (i === focusCar || !hideNear || c.pos.distanceToSquared(camera.position) > 9.5);
      v.group.userData.curl = this.track.curlAt(c.s); v.update(c, dt, time); // the light pool under the car follows tubes and half-pipes
    }
    if (this.ghostVisual && race.ghost) { const g = race.ghost, d = g.pos.distanceTo(race.cars[race.playerIndex].pos); this.ghostVisual.group.visible = g.visible && d > 1.2; ghostState.pos.copy(g.pos); ghostState.quat.copy(g.quat); this.ghostVisual.update(ghostState as never, dt, time); }
    guard('road', () => this.road.update(dt, time, race)); guard('environment', () => this.env.update(dt, time, camera, race));
    if (this.lookBuf && this.env.lookAt) { const s = this.track.project(camera.position, race.cars[focusCar].s).s; this.engine.setLook(this.env.lookAt(s, this.lookBuf)); }
    guard('vfx', () => this.vfx?.update(dt, time, camera));
  }

  dispose() { this.clearRace(); this.road?.dispose(); this.env?.dispose(); this.group.clear(); }
}

/** Neutral state a ghost car is drawn with. */
const ghostState = {
  info: { id: -1, name: '', code: '', isPlayer: false, carId: '', livery: null }, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), s: 0, x: 0, h: 0, yaw: 0, speed: 60, slip: 0, topSpeed: 80,
  input: { throttle: 1, brake: 0, steer: 0, drift: false, item: false, lookBack: false, respawn: false }, steerVis: 0, roll: 0, pitch: 0, heave: 0, wheelSpin: 0, grounded: true, airTime: 0, gravLock: 0, drift: 0, driftCharge: 0, boostTime: 0, boostKind: null, boostVis: 0,
  slipstream: 0, trick: 0, shieldTime: 0, stunTime: 0, empTime: 0, cometTime: 0, respawnTime: 0, item: null, itemCount: 0, itemRoll: 0, photons: 0, lap: 1, progress: 0, rank: 1, lapTimes: [], finished: false, finishTime: 0, wrongWay: false, threat: 0,
};
function makeGhost(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 5;
    m.material = new THREE.MeshBasicMaterial({ color: '#bfe4ff', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, name: 'ghost' });
  });
}
