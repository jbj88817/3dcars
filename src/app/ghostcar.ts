/** The car of your best time trial, drawn as a hologram. Lives beside the stage: the stage only ever sees the real cars. */
import * as THREE from 'three';
import type { CarLibrary, CarVisual, Livery, Quality, RenderEngine, VehicleState } from '../core/types';
import { smoothstep } from '../core/math';
import type { Race } from '../sim/race';
import { trackMovers } from './garage';
import type { Modules } from './modules';

export class GhostCar {
  private visual: CarVisual; private mats: THREE.Material[] = []; private holo: THREE.IUniform<number> | null = null; private lod = -1;
  private readonly state: VehicleState;

  constructor(private race: Race, private player: CarVisual, parent: THREE.Object3D, private engine: RenderEngine, private cars: CarLibrary, livery: Livery, quality: Quality, render: Modules['render']) {
    const g = race.ghost!, spec = cars.specs.find((s) => s.id === g.carId) ?? cars.specs[0];
    this.visual = cars.create(spec.id, livery, quality); this.setLod(1);
    // a stand-in renderer has no hologram: the ghost is then simply see-through
    try { this.mats = render.makeHologram(this.visual.group, '#8fd0ff'); } catch { this.mats = [plainGhost(this.visual.group)]; }
    for (const m of this.mats) { const u = (m as THREE.ShaderMaterial).uniforms?.uAmount; if (u) this.holo = u as THREE.IUniform<number>; }
    this.state = { ...race.cars[race.playerIndex], pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), input: { throttle: 0, brake: 0, steer: 0, drift: false, item: false, lookBack: false, respawn: false }, item: null, drift: 0, boostVis: 0, boostTime: 0, gravLock: 0, roll: 0, pitch: 0, heave: 0, speed: 60 };
    parent.add(this.visual.group); this.visual.group.visible = false; this.track(spec.size);
  }
  /** The ghost has its own motion vectors; without them motion blur would smear it into the road. The player stays in slot 0. */
  private track(size: [number, number, number]) { trackMovers(this.engine, [{ object: this.player.group, size: this.race.cars[this.race.playerIndex].spec.size }, { object: this.visual.group, size }]); }
  private setLod(l: 0 | 1 | 2) { if (l !== this.lod) { this.lod = l; this.visual.setLod(l); } }

  update(dt: number, time: number, camera: THREE.Camera) {
    const g = this.race.ghost!, me = this.race.cars[this.race.playerIndex], s = this.state, o = this.visual.group;
    const d = g.pos.distanceTo(me.pos), far = camera.position.distanceTo(g.pos);
    // two cars in one place are hard to read: the ghost fades out while it overlaps yours or the lens
    const k = smoothstep(2.2, 8, d) * smoothstep(3, 9, far); o.visible = g.visible && k > 0.02; if (!o.visible) return;
    if (this.holo) this.holo.value = k;
    this.setLod(far < 45 ? 1 : 2);
    s.speed = s.pos.distanceTo(g.pos) / Math.max(dt, 1e-3); if (!(s.speed < 200)) s.speed = 0; s.wheelSpin += (s.speed / 0.35) * dt;
    s.gravLock = me.gravLock; s.pos.copy(g.pos); s.quat.copy(g.quat);
    this.visual.update(s, dt, time);
  }
  dispose() { this.visual.group.removeFromParent(); for (const m of this.mats) m.dispose(); this.visual.dispose(); }
}

function plainGhost(root: THREE.Object3D) {
  const mat = new THREE.MeshBasicMaterial({ color: '#bfe4ff', transparent: true, opacity: 0.18, depthWrite: false });
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = mat; m.castShadow = false; } }); return mat;
}
