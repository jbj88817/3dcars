/** Photo studio for the garage turntable and the podium. */
import * as THREE from 'three';
import type { CarLibrary, CarVisual, Livery, Look, Quality, RenderEngine } from '../core/types';
import { clamp01, damp, lerp } from '../core/math';
import { FALLBACK_SPECS } from '../sim/fallbackSpecs';
import { createCar, type Car } from '../sim/vehicle';
import { DEFAULT_LOOK } from './fallback';

const STUDIO: Look = {
  ...structuredClone(DEFAULT_LOOK), sunDir: [-0.45, 0.8, 0.55], sunColor: '#fff1de', sunIntensity: 3.4, hemiSky: '#aeb9cc', hemiGround: '#3a332e', hemiIntensity: 0.7, envIntensity: 1.5, exposure: 1.1,
  fog: { color: '#1b1e25', density: 0.0001, heightFalloff: 0.0, baseY: 0, sunScatter: '#000000', sunScatterPower: 8, sunScatterStrength: 0, maxOpacity: 0.2 },
  bloom: { threshold: 1.2, knee: 0.5, strength: 0.25, radius: 0.7 }, ssr: { strength: 0.9, maxRoughness: 0.5 }, ao: { strength: 0.9, radius: 1.2 }, godrays: 0, flare: 0, vignette: 0.22,
};
/** Seamless studio backdrop: dark room, a pool of light on the wall behind the car. */
function backdrop() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, name: 'studio-backdrop', uniforms: { uTint: { value: new THREE.Color('#ff8a4a') } },
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTint; varying vec3 v;
      float box(vec2 p, vec2 b, float s){ vec2 d = smoothstep(b + s, b - s, abs(p)); return d.x * d.y; }
      void main(){ vec3 n = normalize(v); float h = n.y;
        vec3 c = mix(vec3(0.030, 0.034, 0.042), vec3(0.006, 0.007, 0.010), smoothstep(-0.05, 0.6, h));
        float pool = exp(-(n.x * n.x * 5.0 + (h - 0.06) * (h - 0.06) * 16.0)) * step(n.z, 0.0);
        c += pool * (vec3(0.17, 0.18, 0.205) + uTint * 0.05);
        // tall soft lights left and right of the camera, seen only in the paint
        if (n.z > -0.2) c += vec3(1.0, 0.96, 0.9) * 2.4 * (box(vec2(abs(n.x) - 0.82, h - 0.34), vec2(0.035, 0.22), 0.02));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), m); mesh.frustumCulled = false; return mesh;
}
/** The real engine keeps a list of moving bodies; the stand-in does not have it. */
export function trackMovers(engine: RenderEngine, list: { object: THREE.Object3D; size: [number, number, number] }[]) { (engine as unknown as { setMovers?: (l: typeof list) => void }).setMovers?.(list); }
interface Item { visual: CarVisual; state: Car; carId: string; livery: Livery; pop: number }

export class GarageStage {
  readonly group = new THREE.Group();
  readonly look = STUDIO;
  readonly sky = backdrop();
  readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
  readonly focus = new THREE.Vector3(0, 0.6, 0);
  mode: 'turntable' | 'podium' = 'turntable';
  private items: Item[] = []; private angle = 0.6; private t = 0; private plinths = new THREE.Group(); private turn = new THREE.Group(); private ring: THREE.MeshStandardMaterial;

  constructor(private engine: RenderEngine, private cars: CarLibrary, private quality: Quality) {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#1d2026', roughness: 0.3, metalness: 0 });
    const floor = new THREE.Group(), core = new THREE.Mesh(new THREE.CircleGeometry(13, 96).rotateX(-Math.PI / 2), floorMat); core.receiveShadow = true;
    // the outer floor melts into the backdrop: no horizon line
    const rim = new THREE.RingGeometry(13, 46, 96, 12).rotateX(-Math.PI / 2), rp = rim.attributes.position, rc = new Float32Array(rp.count * 4);
    for (let i = 0; i < rp.count; i++) { const k = clamp01((Math.hypot(rp.getX(i), rp.getZ(i)) - 13) / 31), a = 1 - k * k * (3 - 2 * k); rc.set([1, 1, 1, a], i * 4); }
    rim.setAttribute('color', new THREE.BufferAttribute(rc, 4));
    const edgeMat = floorMat.clone(); edgeMat.transparent = true; edgeMat.vertexColors = true; edgeMat.depthWrite = false;
    floor.add(core, new THREE.Mesh(rim, edgeMat));
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.66, 0.08, 128), new THREE.MeshStandardMaterial({ color: '#24272d', roughness: 0.22, metalness: 0.35 })); disc.position.y = 0.04; disc.receiveShadow = true;
    this.ring = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffd9a8', emissiveIntensity: 1.6 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.022, 10, 160).rotateX(Math.PI / 2), this.ring); ring.position.y = 0.05;
    this.turn.add(disc, ring);
    // softboxes: long strips that draw clean highlights along the body
    const box = (w: number, d: number, x: number, y: number, z: number, i: number, tilt: number) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4e6').multiplyScalar(i), side: THREE.DoubleSide })); q.position.set(x, y, z); q.rotation.set(Math.PI / 2, tilt, 0); this.group.add(q); };
    box(1.3, 12, -4.2, 6.6, 0, 9, -0.45); box(1.3, 12, 4.2, 6.6, 0, 9, 0.45); box(2.2, 10, 0, 7.8, 0, 5, 0);
    const pm = new THREE.MeshStandardMaterial({ color: '#2c3038', roughness: 0.3, metalness: 0.2 });
    [[0, 0.9], [-5.2, 0.55], [5.2, 0.3]].forEach(([x, h]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(3.6, h, 6), pm); p.position.set(x, h / 2, 0); p.castShadow = p.receiveShadow = true; this.plinths.add(p); });
    this.group.add(floor, this.turn, this.plinths); this.plinths.visible = false;
  }

  private spawn(carId: string, livery: Livery): Item {
    const spec = this.cars.specs.find((s) => s.id === carId) ?? this.cars.specs[0] ?? FALLBACK_SPECS[0];
    const visual = this.cars.create(spec.id, livery, this.quality), state = createCar({ id: 0, name: '', code: '', isPlayer: true, carId: spec.id, livery }, spec, 'pro');
    visual.setLod(0); this.group.add(visual.group); queueMicrotask(() => this.track()); return { visual, state, carId, livery, pop: 1 };
  }
  /** Tell the engine which objects move: contact shadows and motion vectors. */
  private track() { trackMovers(this.engine, this.items.map((i) => ({ object: i.visual.group, size: i.state.spec.size }))); }
  private clear() { for (const i of this.items) { this.group.remove(i.visual.group); i.visual.dispose(); } this.items = []; }

  /** Turntable car. Changing only the paint keeps the model. */
  show(carId: string, livery: Livery) {
    this.mode = 'turntable'; this.plinths.visible = false; this.turn.visible = true;
    const cur = this.items.length === 1 ? this.items[0] : null;
    if (cur && cur.carId === carId) { if (cur.livery.id !== livery.id) { cur.livery = livery; cur.visual.setLivery(livery); } }
    else { this.clear(); this.items = [this.spawn(carId, livery)]; }
    this.ring.emissive.set(livery.glow); (this.sky.material as THREE.ShaderMaterial).uniforms.uTint.value.set(livery.glow);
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
    else { this.focus.y += (0.62 - this.focus.y) * damp(4, dt); this.focus.x = 0; cam.position.set(Math.sin(this.t * 0.06) * 1.2, 1.5, 9.8); cam.fov = 31; cam.lookAt(0, 0.08, 0);; /* car sits above the panels */ }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  /** Call when the garage comes back on screen. */
  resume() { this.track(); }
  dispose() { this.clear(); }
}
