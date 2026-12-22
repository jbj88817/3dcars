/**
 * The atelier. One car on the turntable under a ribbed shell of light, its neighbours waiting in the workshop bays left and right, the city behind.
 * Changing the car moves everybody one place on: the chosen one glides in on its rotors, drops its wheels and lands while light runs down the blades.
 */
import * as THREE from 'three';
import type { CarLibrary, FrameFx, Livery, Look, Quality, RenderEngine } from '../../core/types';
import { clamp01, damp, lerp, smoothstep, wrapPi } from '../../core/math';
import { DEFAULT_LOOK } from '../fallback';
import { loadModel } from '../loader';
import { cityMesh, nightSky, traffic } from './city';
import { col, ease, fxLights, isRealEngine, PREMULT, setLens, spawnCar, spring, trackMovers, type ShowCar, type StageSet } from './common';
import { floorMaterial, lightCard, setMaterial, setUniforms, type SetUniforms } from './material';
import { FloorMirror } from './mirror';

export const ATELIER: Look = {
  ...structuredClone(DEFAULT_LOOK), sunDir: [0.42, 0.70, -0.58], sunColor: '#eef4ff', sunIntensity: 1.5, hemiSky: '#c9d4e4', hemiGround: '#2a2624', hemiIntensity: 0.08, envIntensity: 1, carLight: 0, exposure: 1,
  fog: { color: '#2a3444', density: 0.006, heightFalloff: 0.02, baseY: 0, sunScatter: '#000000', sunScatterPower: 8, sunScatterStrength: 0, maxOpacity: 0.16 },
  bloom: { threshold: 1.1, knee: 0.6, strength: 0.22, radius: 0.72 },
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.04, contrast: 1.06, shadowTint: '#6f7f98', highlightTint: '#8c8378', tintStrength: 0.10 },
  ssr: { strength: 0, maxRoughness: 0.5 }, ao: { strength: 0.9, radius: 0.9 }, godrays: 0, flare: 0, vignette: 0.26, grain: 0.016,
};

const FLOOR = /* glsl */`
// in front of the car the lamps of the ceiling fade out of the floor: the car's own reflection stays, the interface gets a calm ground
float farFade(vec3 p, float d) { return mix(1.0, 0.30, smoothstep(1.5, 5.0, d) * smoothstep(1.0, 3.2, p.z)); }
uniform vec3 uRing; uniform vec4 uTable; // table angle, landing pulse radius, pulse strength, -
void floorDetail(vec3 p, inout vec3 alb, inout vec3 emi, inout float spread, inout float shine, inout vec2 bend) {
  float r = length(p.xz), fr = fwidth(r); vec2 q = p.xz / vec2(3.05, 4.0) + vec2(0.0, 0.32), fq = fwidth(q);
  float n = agFbm(p.xz * 0.9), n2 = agNoise(p.xz * 7.0);
  shine *= mix(1.0, 0.22, smoothstep(3.0, 5.8, p.z)); alb *= 0.75 + 0.5 * n; spread = mix(0.035, 0.075, smoothstep(0.35, 0.75, n)) + 0.01 * n2; bend = (vec2(agNoise(p.xz * 1.3 + 7.0), agNoise(p.xz * 1.3 + 31.0)) - 0.5) * 0.0005;
  float seam = max(agLine(abs(fract(q.x) - 0.5) - 0.5, 0.0012, fq.x), agLine(abs(fract(q.y) - 0.5) - 0.5, 0.0009, fq.y)) * step(3.52, r);
  shine *= 1.0 - 0.75 * seam; alb *= 1.0 - 0.6 * seam;
  // turntable: brushed ring with a scale like a watch bezel, hairline of light at its edge
  float on = 1.0 - smoothstep(3.44, 3.44 + fr, r); if (r < 3.7) {
    float a = atan(p.z, p.x) + uTable.x, u = a / 6.2831853 + 1.0; float k60 = u * 60.0, k300 = u * 300.0, w = fwidth(p.x) + fwidth(p.z); float aw = w / max(r, 0.5) / 6.2831853;
    float major = agLine(fract(k60 + 0.5) - 0.5, 0.045, aw * 60.0) * step(3.13, r) * step(r, 3.33), minor = agLine(fract(k300 + 0.5) - 0.5, 0.13, aw * 300.0) * step(3.24, r) * step(r, 3.33) * (1.0 - smoothstep(0.4, 1.0, aw * 300.0));
    float five = agLine(fract(u * 12.0 + 0.5) - 0.5, 0.016, aw * 12.0) * step(3.05, r) * step(r, 3.33);
    float band = smoothstep(2.98, 2.98 + fr, r) * on; alb = mix(alb, vec3(0.030), on * 0.8); spread = mix(spread, 0.05, on); spread = mix(spread, 0.15, band); shine *= 1.0 - 0.12 * band;
    float ink = max(max(major, minor * 0.6), five) * on; alb = mix(alb, vec3(0.50), ink * 0.8); emi += uRing * five * on * 0.35;
    emi += uRing * agLine(r - 3.475, 0.009, fr) * 0.9; alb *= 1.0 - 0.7 * agLine(r - 3.475, 0.035, fr);
  }
  emi += uRing * uTable.z * exp(-agSq((r - uTable.y) * 2.2)) * 0.5;
}
`;

/** Where the others stand: places counted from the car on the table. x, z, heading. */
const BAY = { x: 8.3, z: -7.5 }, OUT = 14.5;
const HERO = 2.42;
interface Item extends ShowCar { x: number; z: number; vx: number; vz: number; yaw: number; hover: number; heave: number; heaveV: number; slot: number; glide: number }

export class GarageSet implements StageSet {
  readonly group = new THREE.Group(); readonly look = structuredClone(ATELIER); readonly sky: THREE.Object3D;
  readonly camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 400); readonly focus = new THREE.Vector3(0, 0.6, 0);
  /** Resolves when the room is there. The app keeps the screen dark until then. */
  readonly ready: Promise<void>; loaded = false;
  private items: Item[] = []; private cur = 0; private t = 0; private angle = HERO; private turn = 1; private since = 0; private intro = 0; private lead = 0;
  private u: SetUniforms; private mirror: FloorMirror | null = null; private flat: THREE.Object3D[] = []; private cards: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private own = { uRing: { value: new THREE.Vector3() }, uTable: { value: new THREE.Vector4(0, 0, 0, 0) } }; private glow = new THREE.Vector4(-0.25, 0, -1, 1); private scale = [1, 1, 1, 1];
  private power = 0; private blades = [0, 0, 0]; private sweep = { t: 9, dur: 1.5, gain: 0 }; private pulse = 9; private ringC = new THREE.Color('#ffb27a'); private ringT = new THREE.Color('#ffb27a'); private haze: THREE.ShaderMaterial | null = null; private real: boolean;

  constructor(private engine: RenderEngine, private cars: CarLibrary, private quality: Quality) {
    this.real = isRealEngine(engine); this.u = setUniforms(engine, [new THREE.Vector3(-11.6, 0, -16.4), new THREE.Vector3(11.6, 4.2, 12)]); this.group.name = 'garage-set';
    if (!this.real) { this.sky = new THREE.Group(); this.plain(); this.ready = Promise.resolve(); this.loaded = true; return; }
    this.sky = nightSky(this.glow); this.build(); this.ready = this.load();
  }
  private plain() { const f = new THREE.Mesh(new THREE.CircleGeometry(16, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#24272d', roughness: 0.4 })); this.group.add(f); }

  private build() {
    const g = this.group, city = cityMesh({ seed: 11, altitude: 300, count: this.quality === 'low' ? 220 : 420, rMin: 950, rMax: 7000, sector: 0.50, rise: [70, 330] }, this.glow);
    g.add(city, traffic(44, [{ from: [-260, 12, -420], to: [260, 22, -380], speed: 24 }, { from: [300, 30, -560], to: [-300, 20, -600], speed: 28 }, { from: [-90, -8, -200], to: [160, 34, -900], speed: 34 }, { from: [420, 58, -900], to: [-420, 66, -860], speed: 30 }]));
    const card = (w: number, h: number, c: string, k: number, fall: number, p: [number, number, number], look: [number, number, number]) => { const m = lightCard(w, h, c, k, fall); m.position.set(...p); m.lookAt(...look); this.cards.push(m); m.userData.k = k; g.add(m); return m; };
    // lamps only the paint can see: a long strip overhead, a rim strip behind, a tall graded wall behind the camera, two uprights
    card(10, 0.32, '#fff6ea', 16, 0.0, [0, 3.7, 0.9], [0, 0.6, 0]); card(12, 0.34, '#eaf2ff', 14, 0.0, [0, 3.0, -5.8], [0, 0.6, 0]);
    card(12, 0.62, '#fff0de', 11, 0.7, [0, 2.75, 8.2], [0, 0.7, 0]); card(13, 1.5, '#ffe9d4', 2.0, 1.7, [0, 1.6, 8.8], [0, 0.7, 0]); card(0.35, 3.4, '#ffe9d2', 9, 0.6, [-8.6, 1.9, 3.2], [0, 1, 0]); card(0.35, 3.4, '#dfeaff', 9, 0.6, [8.6, 1.9, 3.2], [0, 1, 0]);
    this.mirror = new FloorMirror(this.engine);
  }
  private async load() {
    let room: THREE.Group;
    try { room = await loadModel('stages/garage.glb'); } catch (e) { console.warn('garage set:', e); this.plain(); this.loaded = true; return; }
    this.scale = (room.userData.lit as number[] | undefined) ?? this.scale;
    const mat = setMaterial(this.u), floor = floorMaterial(this.u, this.mirror!.uniforms, FLOOR, this.own);
    room.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = false; const isFloor = m.name === 'floor'; m.material = isFloor ? floor : mat; m.renderOrder = isFloor ? 5 : 1; if (isFloor) this.flat.push(m); });
    this.group.add(room, this.curtains());
    try { await this.engine.renderer.compileAsync(this.group, this.camera, this.engine.scene); } catch (e) { console.warn('garage compile:', e); }
    this.loaded = true;
  }
  /** Thin air under the blades: light that falls off downwards. */
  private curtains() {
    const Z0 = 0.4, ZB = -15.9, H = (z: number) => { const k = clamp01((z + 16) / 18); return lerp(3.42, 4.45, k * k * (3 - 2 * k)); }, P: number[] = [], U: number[] = [], I: number[] = [];
    [1.15, 2.95, 4.85].forEach((d, b) => { const pts: [number, number][] = []; for (let i = 0; i <= 22; i++) pts.push([d, lerp(ZB, Z0, i / 22)]); for (let i = 1; i < 16; i++) { const a = (i / 16) * Math.PI; pts.push([Math.cos(a) * d, Z0 + Math.sin(a) * d]); } for (let i = 22; i >= 0; i--) pts.push([-d, lerp(ZB, Z0, i / 22)]);
      const o = P.length / 3; pts.forEach(([x, z], i) => { const y = H(z) + 0.1; P.push(x, y, z, x * 1.0, y - 1.7, z); U.push(i / (pts.length - 1), 0, b, i / (pts.length - 1), 1, b); if (i) { const q = o + i * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); } }); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I);
    const m = this.haze = new THREE.ShaderMaterial({ ...PREMULT, name: 'stage-haze', uniforms: { uK: { value: new THREE.Vector3() }, uSweep: this.u.uSweep, agSceneDepth: this.engine.shared.agSceneDepth, agProjZ: this.engine.shared.agProjZ },
      vertexShader: 'attribute vec3 aU; varying vec3 vU; varying vec3 vP; void main(){ vU = aU; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `#include <ag_common>
#include <ag_soft>
varying vec3 vU; varying vec3 vP; uniform vec3 uK; uniform vec4 uSweep;
void main() { float k = vU.z < 0.5 ? uK.x : vU.z < 1.5 ? uK.y : uK.z; float s = (vU.x - uSweep.x) / uSweep.y; k *= uSweep.z + uSweep.w * exp(-s * s) * 1.5; float d = length(cameraPosition - vP);
  float n = 0.55 + 0.9 * agFbm(vec3(vP.xz * 0.5, vP.y * 0.8 - agTime.x * 0.03)); float f = pow(1.0 - vU.y, 2.2) * n * smoothstep(0.0, 0.16, vU.x) * smoothstep(1.0, 0.84, vU.x) * smoothstep(3.0, 9.0, d) * agSoft(0.5);
  gl_FragColor = vec4(vec3(0.93, 0.97, 1.0) * k * f * 0.055, 0.0); }` });
    const mesh = new THREE.Mesh(g, m); mesh.name = 'stage-haze'; mesh.layers.set(1); mesh.renderOrder = 4; return mesh;
  }

  // ── cars ──
  private order(id: string) { return Math.max(0, this.cars.specs.findIndex((s) => s.id === id)); }
  /** Places relative to the car on the table: 0 table, 1 right bay, -1 left bay, 2 away. */
  private place(i: number) { const n = this.cars.specs.length; let d = (((i - this.cur) % n) + n) % n; if (d > n / 2) d -= n; return Math.abs(d) > 1 ? 2 : n === 2 && d === 1 ? 1 : d; }
  private target(slot: number, from: number): [number, number, number] { return slot === 0 ? [0, 0, this.angle] : slot === 2 ? [from < 0 ? -OUT : OUT, BAY.z - 0.5, from < 0 ? -1.1 : 1.1] : [slot * BAY.x, BAY.z, slot * 0.92]; }

  show(carId: string, livery: Livery) {
    const i = this.order(carId), first = !this.items.length;
    if (first) {
      this.items = this.cars.specs.map((s, k) => { const near = k === i, l = near ? livery : this.cars.liveries[(k * 5 + 3) % Math.max(1, this.cars.liveries.length)] ?? livery; const c = spawnCar(this.cars, s.id, l, this.quality, near ? 0 : 1); c.visual.group.userData.pool = true; this.group.add(c.visual.group); return { ...c, x: 0, z: 0, vx: 0, vz: 0, yaw: 0, hover: 0, heave: 0, heaveV: 0, slot: 0, glide: 0 }; });
      this.cur = i; this.items.forEach((c, k) => { c.slot = this.place(k); const [x, z, y] = this.target(c.slot, 1); c.x = x; c.z = z; c.yaw = y; }); this.arrive(true); this.track(); return;
    }
    const c = this.items[i];
    if (i !== this.cur) {
      const from = this.cur; this.cur = i; this.angle = HERO; this.since = 0; this.turn = 0;
      this.items.forEach((q, k) => { const s = this.place(k); if (q.slot === 2 && s !== 2) { q.x = s * OUT; q.z = BAY.z; q.yaw = s * 1.1; q.vx = q.vz = 0; } if (s === 2 || q.slot !== 2) q.glide = 1; q.slot = s; if (k !== i) q.visual.setLod(1); });
      c.visual.setLod(0); if (c.livery.id !== livery.id) { c.livery = livery; c.visual.setLivery(livery); } this.lead = this.place(from) > 0 ? -1 : 1; this.arrive(false); this.track();
    } else if (c.livery.id !== livery.id) { c.livery = livery; c.visual.setLivery(livery); this.sweep = { t: 0, dur: 1.1, gain: 0.9 }; }
    this.ringT.set(livery.glow);
  }
  private arrive(first: boolean) { this.ringT.set(this.items[this.cur].livery.glow); this.sweep = { t: first ? -0.25 : -0.30, dur: first ? 2.4 : 1.7, gain: 1.4 }; this.intro = 1; this.pulse = 9; if (first) { this.ringC.copy(this.ringT); this.power = 0; this.blades.fill(0); this.angle = HERO; this.since = 0; this.turn = 0; const c = this.items[this.cur]; c.hover = 1; c.glide = 0.9; } }
  private track() { const s = this.items; trackMovers(this.engine, [s[this.cur], ...s.filter((_, i) => i !== this.cur)].filter(Boolean).map((i) => ({ object: i.visual.group, size: i.state.spec.size }))); }
  /** Everything at rest, for pictures. */
  settle(yaw = HERO) { this.angle = yaw; this.items.forEach((c) => { const [x, z, y] = this.target(c.slot, c.x); Object.assign(c, { x, z, yaw: y, vx: 0, vz: 0, hover: 0, glide: 0, heave: 0, heaveV: 0 }); }); this.sweep.t = 9; this.pulse = 9; this.intro = 0; this.power = 1; this.blades.fill(1); this.turn = 0; this.since = 0; this.ringC.copy(this.ringT); this.t = 0; }
  /** Call when the garage comes back on screen. */
  resume() { for (const l of fxLights(this.engine)) l.intensity = 0; this.track(); if (this.items.length) this.arrive(true); }

  private move(c: Item, i: number, dt: number, time: number) {
    const main = i === this.cur, [tx, tz, ty] = this.target(c.slot, c.x), far = Math.hypot(tx - c.x, tz - c.z);
    // sideways first out of the bay, then in: x and z use different springs, so the path is a curve
    [c.x, c.vx] = spring(c.x, c.vx, tx, main ? 0.44 : 0.36, dt); [c.z, c.vz] = spring(c.z, c.vz, tz, main ? 0.36 : 0.46, dt);
    const v = Math.hypot(c.vx, c.vz); if (far < 0.30 && c.glide > 0) c.glide = Math.max(0, c.glide - dt * 1.5); if (far > 1) c.glide = 1;
    const was = c.hover; c.hover += (Math.min(1, c.glide * 1.6) - c.hover) * damp(c.glide > 0.5 ? 9 : 5.5, dt); if (main && was >= 0.12 && c.hover < 0.12) { c.heaveV = -0.85; this.pulse = 0; }
    c.heaveV += (-c.heave * 260 - c.heaveV * 14) * dt; c.heave += c.heaveV * dt;
    c.yaw += wrapPi(ty - c.yaw) * damp(main ? 4.2 : 3.2, dt); if (main && far < 0.02) c.yaw = c.yaw + wrapPi(ty - c.yaw) * damp(9, dt);
    const s = c.state, bob = Math.sin(time * 2.1 + i) * 0.012 * c.hover; s.h = c.hover * 0.20 + bob; s.pos.set(c.x, s.h, c.z); s.quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, c.yaw);
    s.gravLock = smoothstep(0.08, 0.72, c.hover); const side = Math.cos(c.yaw) * c.vx - Math.sin(c.yaw) * c.vz; s.roll = THREE.MathUtils.clamp(side * 0.012, -0.10, 0.10) * c.hover; s.pitch = THREE.MathUtils.clamp(v * 0.004, 0, 0.04) * c.hover; s.heave = c.heave; s.grounded = c.hover < 0.05;
    s.steerVis = main ? lerp(0.42, -0.1, c.hover) : 0.2; s.speed = 0; s.input.throttle = c.glide > 0.2 ? 0.8 : 0; s.boostVis = main ? clamp01(v * 0.03) * 0.5 : 0;
    c.visual.group.visible = c.slot !== 2 || Math.abs(c.x) < OUT - 0.6; c.visual.update(s, dt, time);
  }

  // ── frame ──
  update(dt: number, time: number) {
    if (!this.items.length) return; dt = Math.min(dt, 0.05); this.t += dt; this.since += dt;
    // the table turns slowest where the car looks best: front and rear three-quarter views
    this.turn += ((this.since > 1.5 ? 1 : 0) - this.turn) * damp(1.2, dt); const side = Math.abs(Math.sin(this.angle)); this.angle = wrapPi(this.angle - dt * this.turn * lerp(0.28, 0.085, smoothstep(0.40, 0.75, side)));
    this.items.forEach((c, i) => this.move(c, i, dt, time)); const main = this.items[this.cur];
    this.lights(dt);
    // camera: a slow figure of eight, plus a push-in whenever a car arrives
    this.intro *= Math.exp(-dt * 1.35); const q = ease(clamp01(this.intro)), cam = this.camera, a = this.t * 0.11;
    cam.position.set(0.15 + Math.sin(a) * 0.55 + q * this.lead * 0.9, 1.02 + Math.sin(a * 1.7 + 1) * 0.10 + q * 0.20, 9.0 + Math.sin(a * 0.8) * 0.18 + q * 1.0); this.focus.set(0, 0.62, 0);
    cam.up.set(0, 1, 0); cam.lookAt(0.02, cam.position.y - 0.02, 0); setLens(cam, 34, 0.008, 0.158); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (this.mirror && this.loaded) this.mirror.render(cam, this.flat, this.quality);
    const env = this.engine.updateReflections(PROBE); if (this.sweep.t < this.sweep.dur) this.engine.updateReflections(PROBE);
    for (const c of this.items) c.visual.setEnvMap(env, c === main ? this.look.envIntensity : lerp(0.16, 1, smoothstep(5.5, 1.0, Math.hypot(c.x, c.z))));
  }
  private lights(dt: number) {
    const u = this.u, S = this.scale; this.power += (1 - this.power) * damp(1.6, dt); const s = this.sweep; s.t += dt; const k = clamp01(s.t / s.dur);
    // ignition runs from the outer blade inwards; afterwards all burn at full level
    for (let i = 0; i < 3; i++) this.blades[i] += ((this.power > 0.12 + (2 - i) * 0.2 ? 1 : 0) - this.blades[i]) * damp(6, dt);
    const busy = Math.sin(Math.PI * k) ** 0.6 || 0, base = 1 - 0.42 * busy * Math.min(1, s.gain); u.uSweep.value.set(lerp(-0.15, 1.15, ease(k)), 0.075, base, s.t > 0 && k < 1 ? s.gain * 1.3 : 0);
    const lvl = (this.blades[0] + this.blades[1] + this.blades[2]) / 3 * base; for (let i = 0; i < 3; i++) col('#fff5ea', 1.9 * this.blades[i], u.uEmi.value[i + 1]);
    col('#fff3e6', S[0] * 0.42 * lvl, u.uLight.value[0]); col('#ffa45c', S[1] * 0.55 * this.power, u.uLight.value[1]); col('#7ea3d8', S[2] * 0.36 * this.power, u.uLight.value[2]);
    this.ringC.lerp(this.ringT, damp(5, dt)); this.pulse += dt; const pk = Math.exp(-this.pulse * 2.6), rc = this.ringC; u.uLight.value[3].set(rc.r, rc.g, rc.b).multiplyScalar(S[3] * (0.16 + 0.8 * pk) * this.power);
    this.own.uRing.value.set(rc.r, rc.g, rc.b).multiplyScalar(this.power * (1 + 1.5 * pk)); this.own.uTable.value.set(this.angle, 1.5 + this.pulse * 3.2, pk * smoothstep(0, 0.05, this.pulse), 0);
    col('#ffb06a', 3.2 * this.power, u.uEmi.value[4]); col('#8fd0ff', 0.9, u.uEmi.value[5]); col('#a9dcff', 0.9, u.uEmi.value[6]); col('#ffab4a', 2.2, u.uEmi.value[7]); col('#ff9a55', 1.6 * this.power, u.uEmi.value[8]); col('#bcd8ff', 1.0 * this.power, u.uEmi.value[9]); u.uCube.value = 8;
    for (const c of this.cards) c.material.uniforms.uK.value.z = lvl; this.haze?.uniforms.uK.value.set(this.blades[0], this.blades[1], this.blades[2]);
  }
  frameFx(fx: FrameFx) { fx.focus = this.focus; fx.speedFx = 0; fx.boost = 0; fx.dof.enabled = false; }
  dispose() { for (const i of this.items) i.visual.dispose(); this.items = []; this.mirror?.dispose(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); }
}
const PROBE = new THREE.Vector3(0, 0.75, 0);
