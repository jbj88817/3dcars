/** Photo studio for the garage turntable and the podium. */
import * as THREE from 'three';
import type { CarLibrary, CarVisual, Livery, Look, Quality, RenderEngine } from '../core/types';
import { clamp01, damp, lerp } from '../core/math';
import { FALLBACK_SPECS } from '../sim/fallbackSpecs';
import { createCar, type Car } from '../sim/vehicle';
import { DEFAULT_LOOK, skyDome } from './fallback';

const STUDIO: Look = {
  ...structuredClone(DEFAULT_LOOK), sunDir: [0.35, 0.9, 0.4], sunColor: '#fff3e2', sunIntensity: 2.2, hemiSky: '#8f9bb0', hemiGround: '#1c1a19', hemiIntensity: 0.55, envIntensity: 1.15, exposure: 1,
  fog: { color: '#14161b', density: 0.004, heightFalloff: 0.0, baseY: 0, sunScatter: '#000000', sunScatterPower: 8, sunScatterStrength: 0, maxOpacity: 0.9 },
  bloom: { threshold: 1.2, knee: 0.5, strength: 0.3, radius: 0.7 }, ssr: { strength: 0.7, maxRoughness: 0.45 }, ao: { strength: 0.9, radius: 1.2 }, godrays: 0, flare: 0.05, vignette: 0.32,
};
interface Item { visual: CarVisual; state: Car; carId: string; livery: Livery; pop: number }

export class GarageStage {
  readonly group = new THREE.Group();
  readonly look = STUDIO;
  readonly sky = skyDome('#0c0e13', '#242830', '#0a0b0d', [0.3, 0.9, 0.3], '#000000');
  readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
  readonly focus = new THREE.Vector3(0, 0.6, 0);
  mode: 'turntable' | 'podium' = 'turntable';
  private items: Item[] = []; private angle = 0.6; private t = 0; private plinths = new THREE.Group(); private turn = new THREE.Group(); private ring: THREE.MeshStandardMaterial;

  constructor(private engine: RenderEngine, private cars: CarLibrary, private quality: Quality) {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#17191d', roughness: 0.32, metalness: 0 })); floor.receiveShadow = true;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.66, 0.08, 128), new THREE.MeshStandardMaterial({ color: '#24272d', roughness: 0.22, metalness: 0.35 })); disc.position.y = 0.04; disc.receiveShadow = true;
    this.ring = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffd9a8', emissiveIntensity: 1.6 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.022, 10, 160).rotateX(Math.PI / 2), this.ring); ring.position.y = 0.05;
    this.turn.add(disc, ring);
    // softboxes: long strips that draw clean highlights along the body
    const box = (w: number, d: number, x: number, y: number, z: number, i: number, tilt: number) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4e6').multiplyScalar(i), side: THREE.DoubleSide })); q.position.set(x, y, z); q.rotation.set(Math.PI / 2, tilt, 0); this.group.add(q); };
    box(1.5, 11, -4.4, 7.2, 0, 3.2, -0.4); box(1.5, 11, 4.4, 7.2, 0, 3.2, 0.4); box(2.4, 9, 0, 8.4, 0, 2.2, 0);
    // backdrop ribs
    const rib = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 11, 0.9), new THREE.MeshStandardMaterial({ color: '#2b2f37', roughness: 0.6 }), 56), m = new THREE.Matrix4(), e = new THREE.Euler();
    for (let i = 0; i < 56; i++) { const a = (i / 56) * Math.PI * 2; m.makeRotationFromEuler(e.set(0, -a, 0)).setPosition(Math.cos(a) * 21, 5.5, Math.sin(a) * 21); rib.setMatrixAt(i, m); }
    const glow = new THREE.Mesh(new THREE.TorusGeometry(20.2, 0.05, 8, 160).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff8a4a', emissiveIntensity: 1.4 })); glow.position.y = 0.25;
    const pm = new THREE.MeshStandardMaterial({ color: '#2c3038', roughness: 0.3, metalness: 0.2 });
    [[0, 0.9], [-5.2, 0.55], [5.2, 0.3]].forEach(([x, h]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(3.6, h, 6), pm); p.position.set(x, h / 2, 0); p.castShadow = p.receiveShadow = true; this.plinths.add(p); });
    this.group.add(floor, this.turn, rib, glow, this.plinths); this.plinths.visible = false;
  }

  private spawn(carId: string, livery: Livery): Item {
    const spec = this.cars.specs.find((s) => s.id === carId) ?? this.cars.specs[0] ?? FALLBACK_SPECS[0];
    const visual = this.cars.create(spec.id, livery, this.quality), state = createCar({ id: 0, name: '', code: '', isPlayer: true, carId: spec.id, livery }, spec, 'pro');
    visual.setLod(0); this.group.add(visual.group); return { visual, state, carId, livery, pop: 1 };
  }
  private clear() { for (const i of this.items) { this.group.remove(i.visual.group); i.visual.dispose(); } this.items = []; }

  /** Turntable car. Changing only the paint keeps the model. */
  show(carId: string, livery: Livery) {
    this.mode = 'turntable'; this.plinths.visible = false; this.turn.visible = true;
    const cur = this.items.length === 1 ? this.items[0] : null;
    if (cur && cur.carId === carId) { if (cur.livery.id !== livery.id) { cur.livery = livery; cur.visual.setLivery(livery); } }
    else { this.clear(); this.items = [this.spawn(carId, livery)]; }
    this.ring.emissive.set(livery.glow);
  }
  podium(top3: { carId: string; livery: Livery }[]) {
    this.clear(); this.mode = 'podium'; this.t = 0; this.plinths.visible = true; this.turn.visible = false;
    this.items = top3.slice(0, 3).map((c) => this.spawn(c.carId, c.livery));
  }

  update(dt: number, time: number) {
    this.t += dt; const cam = this.camera, up = THREE.Object3D.DEFAULT_UP;
    const env = this.engine.updateReflections(this.focus);
    this.items.forEach((it, i) => {
      it.pop *= Math.exp(-dt * 7);
      const pod = this.mode === 'podium', x = pod ? [0, -5.2, 5.2][i] : 0, y = pod ? [0.9, 0.55, 0.3][i] : 0.08;
      if (!pod) this.angle += dt * 0.16;
      it.state.pos.set(x, y, 0); it.state.quat.setFromAxisAngle(up, pod ? Math.PI + [0.35, 0.6, 0.1][i] : this.angle + it.pop * 0.5); it.state.steerVis = pod ? 0.3 : 0.35; it.state.heave = -it.pop * 0.05;
      it.visual.setEnvMap(env, STUDIO.envIntensity); it.visual.update(it.state, dt, time);
    });
    if (this.mode === 'podium') { const k = clamp01(this.t / 7), a = lerp(-0.5, 0.22, 1 - (1 - k) ** 3) + Math.sin(this.t * 0.15) * 0.06; cam.position.set(Math.sin(a) * 15, lerp(1.3, 2.5, k), Math.cos(a) * 15); this.focus.set(0, 1.35, 0); cam.fov = 34; cam.lookAt(this.focus); }
    else { this.focus.y += (0.62 - this.focus.y) * damp(4, dt); this.focus.x = 0; cam.position.set(Math.sin(this.t * 0.06) * 1.2, 1.55, 9.4); cam.fov = 31; cam.lookAt(0, 0.7, 0); }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  dispose() { this.clear(); }
}
