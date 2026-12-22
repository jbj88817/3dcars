/**
 * Effects. Everything is pooled and instanced: particles are stateless on the GPU, ribbons share one ring buffer, props and
 * shells are small instance lists. Reads RaceState every frame, reacts to events, owns the car slots of the frame block and
 * the dynamic light pool.
 */
import * as THREE from 'three';
import { TrackFlag, type BoostKind, type CarVisual, type EventBus, type GameEvents, type RaceState, type TrackFrame, type VehicleState, type VfxSystem } from '../../core/types';
import type { Engine } from '../engine';
import { F } from '../frame';
import { AG_CARS } from '../glsl/common';
import { hex } from '../look';
import * as G from './glsl';
import { droneGeometry, gridGeometry, mineGeometry, missileGeometry, shellGeometry, stripGeometry } from './meshes';
import { Dyn, Pool, PREMULT, Props, quad, Ribbons } from './pools';

type RGB = readonly [number, number, number];
/** Drift tiers: ember, ice-white, amber, magenta-hot. */
export const TIER: readonly RGB[] = [[0.9, 0.34, 0.10], [0.55, 0.80, 1.0], [1.0, 0.44, 0.05], [1.0, 0.045, 0.30]];
const FIRE: RGB = [1.0, 0.42, 0.10], ELEC: RGB = [0.28, 0.55, 1.0], AMBER: RGB = [1.0, 0.52, 0.10], HOT: RGB = [1.0, 0.36, 0.06], MISSILE: RGB = [1.0, 0.20, 0.06], ALARM: RGB = [1.0, 0.10, 0.05];
const TAU = Math.PI * 2, clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x), rnd = Math.random, rs = () => Math.random() * 2 - 1;

class CarFx {
  readonly fwd = new THREE.Vector3(); readonly up = new THREE.Vector3(); readonly right = new THREE.Vector3(); readonly road = new THREE.Vector3(); readonly nrm = new THREE.Vector3();
  readonly glow = new THREE.Color(1, 1, 1); readonly base = new THREE.Color(1, 1, 1); glowId = ''; dist = 0; high = 0; near = 0; trail = 0;
  smoke = 0; spark = 0; spray = 0; fire = 0; haze = 0; shield = 0; shieldOn = false; hitAge = 9; readonly hitDir = new THREE.Vector3(0, 0, -1); burst = 0; comet = 0; beam = 0;
  scrape = 0; scrapeK = 0; wall = 0; tierFlash = 0; boostFlash = 0; readonly boostCol = [1, 1, 1]; wasRespawn = 0;
}
interface Flash { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; g: number; b: number; k: number; rad: number; t: number; life: number }

export class Vfx implements VfxSystem {
  readonly group = new THREE.Group();
  private race: RaceState | null = null; private cars: CarVisual[] = []; private off: (() => void)[] = []; private fx: CarFx[] = []; private L = 0;
  private sparks: Pool; private smoke: Pool; private glow: Pool; private debris: Pool; private distort: Pool;
  private trails: Ribbons; private tails: Ribbons; private arcs: Dyn; private shells: Dyn; private beams: Dyn; private missiles: Props; private mines: Props; private drones: Props;
  private emp: { mesh: THREE.Mesh; pos: Float32Array; uv: Float32Array; geo: THREE.BufferGeometry }; private slip: THREE.Mesh; private slipK = 0;
  private weather: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; mat: THREE.ShaderMaterial; off: THREE.Vector3; max: number }; private wind: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; mat: THREE.ShaderMaterial };
  private uCamVel = { value: new THREE.Vector3() }; private camPrev = new THREE.Vector3(1e9, 0, 0); private camFwd = new THREE.Vector3(0, 0, -1);
  private flashes: Flash[] = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, g: 0, b: 0, k: 0, rad: 1, t: 1, life: 0 })); private flashI = 0;
  private cand = { n: 0, d: new Float32Array(48 * 9), used: new Uint8Array(48) };
  private t = 0; private dt = 0; private frame: TrackFrame | null = null; private lampStage = 0; private lampT = 0; private party = 0; private partyAcc = 0; private splashAcc = 0; private mats: THREE.Material[] = []; private started = false;
  private missileOn = new Uint8Array(32); private missileAcc = new Float32Array(32);

  constructor(private engine: Engine) {
    const S = engine.shared, q = engine.quality, k = q === 'low' ? 0.35 : q === 'medium' ? 0.65 : 1;
    const mat = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}) => { const m = new THREE.ShaderMaterial({ ...PREMULT, vertexShader, fragmentShader, uniforms, ...extra }); this.mats.push(m); return m; };
    const soft = { agSceneDepth: S.agSceneDepth, agProjZ: S.agProjZ }, env = { agEnv: S.agEnv, agEnvLod: S.agEnvLod }, cv = { uCamVel: this.uCamVel };
    const strip = quad(0), board = quad(-1);
    this.sparks = new Pool(Math.round(3600 * k), strip, mat(G.SPARK_VERT, G.SPARK_FRAG, cv), 40, 'fx-sparks');
    this.smoke = new Pool(Math.round(720 * k), board, mat(G.SMOKE_VERT, G.SMOKE_FRAG, { ...cv, ...soft, agNoiseTex: S.agNoiseTex, agShadow1: S.agShadow1 }), 30, 'fx-smoke');
    this.glow = new Pool(420, board, mat(G.GLOW_VERT, G.GLOW_FRAG, { ...cv, ...soft }), 36, 'fx-glow');
    this.debris = new Pool(Math.round(640 * k), new THREE.BoxGeometry(1, 1, 1), mat(G.DEBRIS_VERT, G.DEBRIS_FRAG, { ...cv, ...env }, { transparent: false, blending: THREE.NoBlending, depthWrite: true }), 0, 'fx-debris');
    this.distort = new Pool(48, board, mat(G.DISTORT_VERT, G.DISTORT_FRAG, { ...cv, ...soft }, { blending: THREE.CustomBlending, blendDst: THREE.OneFactor, depthTest: false }), 0, 'fx-distort');
    this.trails = new Ribbons(24, q === 'low' ? 120 : 250, q === 'low' ? 1.8 : 3.8, mat(G.RIBBON_VERT, G.TRAIL_FRAG, { uLife: { value: 1 }, uGain: { value: 1 }, agNoiseTex: S.agNoiseTex }, { defines: { FACING: 0, HALO: '7.0' } }), 12, 'fx-trails');
    this.tails = new Ribbons(28, 30, 0.34, mat(G.RIBBON_VERT, G.TAIL_FRAG, { uLife: { value: 1 } }, { defines: { FACING: 1, HALO: '1.0' } }), 34, 'fx-tails');
    this.arcs = new Dyn(96, ['a0', 'a1', 'a2'], stripGeometry(14), mat(G.ARC_VERT, G.ARC_FRAG), 38, 'fx-arcs');
    this.shells = new Dyn(16, ['iP', 'iF', 'iU', 'iC', 'iK', 'iH'], shellGeometry(q === 'low' ? 4 : 6), mat(G.SHELL_VERT, G.SHELL_FRAG, { ...soft, ...env }), 44, 'fx-shells');
    this.beams = new Dyn(40, ['a0', 'a1', 'a2'], stripGeometry(8), mat(G.BEAM_VERT, G.BEAM_FRAG, soft), 32, 'fx-beams');
    const prop = () => mat(G.PROP_VERT, G.PROP_FRAG, env, { transparent: false, blending: THREE.NoBlending, depthWrite: true, side: THREE.FrontSide });
    this.missiles = new Props(12, missileGeometry(), prop(), 'fx-missiles'); this.mines = new Props(16, mineGeometry(), prop(), 'fx-mines'); this.drones = new Props(8, droneGeometry(), prop(), 'fx-drones');
    for (const p of [this.missiles, this.mines, this.drones]) p.mesh.castShadow = true;
    // EMP curtains: 4 strips of 40 columns
    const NC = 41, n = 4 * NC * 2, pos = new Float32Array(n * 3), uv = new Float32Array(n * 4), ix: number[] = []; for (let e = 0; e < 4; e++) for (let i = 0; i < NC - 1; i++) { const a = (e * NC + i) * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); eg.setAttribute('aUv', new THREE.BufferAttribute(uv, 4).setUsage(THREE.DynamicDrawUsage)); eg.setIndex(ix);
    const em = new THREE.Mesh(eg, mat(G.EMP_VERT, G.EMP_FRAG)); em.frustumCulled = false; em.visible = false; em.renderOrder = 42; em.name = 'fx-emp'; this.emp = { mesh: em, pos, uv, geo: eg };
    this.slip = new THREE.Mesh(gridGeometry(48, 10), mat(G.SLIP_VERT, G.SLIP_FRAG, { uM: { value: new THREE.Matrix4() }, uS: { value: new THREE.Vector4() }, ...soft })); this.slip.frustumCulled = false; this.slip.visible = false; this.slip.renderOrder = 41; this.slip.name = 'fx-slip';
    // weather boxes
    const box = (cnt: number, name: string, order: number) => {
      const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(cnt * 4); g.index = strip.index; g.setAttribute('position', strip.attributes.position); for (let i = 0; i < cnt; i++) { a[i * 4] = rnd(); a[i * 4 + 1] = rnd(); a[i * 4 + 2] = rnd(); a[i * 4 + 3] = (i + rnd()) / cnt; }
      g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = cnt;
      const m = mat(G.WEATHER_VERT, G.WEATHER_FRAG, { ...cv, ...env, uVel: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector4(0, 60, 0, 0.018) }, uFwd: { value: new THREE.Vector3(0, 0, -1) } }), o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; o.name = name; return { mesh: o, geo: g, mat: m };
    };
    const max = Math.round(9000 * k); this.weather = { ...box(max, 'fx-weather', 46), off: new THREE.Vector3(), max }; this.wind = box(Math.round(520 * k), 'fx-wind', 45);
    this.group.name = 'vfx'; this.group.matrixAutoUpdate = false;
    for (const m of this.meshes()) this.group.add(m);
    engine.distort.add(this.distort.mesh); engine.noReflect.add(this.group); engine.warmers.push(this.warm);
    for (const m of [this.weather.mesh, this.wind.mesh, this.slip]) m.layers.set(1);
  }
  private warm = (on: boolean) => { this.distort.mesh.visible = on; };
  private meshes(): THREE.Mesh[] { return [this.debris.mesh, this.trails.mesh, this.smoke.mesh, this.beams.mesh, this.tails.mesh, this.glow.mesh, this.arcs.mesh, this.sparks.mesh, this.shells.mesh, this.missiles.mesh, this.mines.mesh, this.drones.mesh, this.emp.mesh, this.slip, this.weather.mesh, this.wind.mesh]; }

  bind(race: RaceState, cars: CarVisual[], bus: EventBus) {
    this.off.forEach((f) => f()); this.off.length = 0; this.race = race; this.cars = cars; this.L = race.track.length; this.frame = race.track.makeFrame(); this.fx = race.cars.map(() => new CarFx()); this.lampStage = 0; this.party = 0;
    if (!this.engine.movers.length) this.engine.setMovers(cars.map((c, i) => ({ object: c.group, size: (race.cars[i] as unknown as { spec?: { size: [number, number, number] } }).spec?.size ?? [2, 1.2, 4.5] })));
    const on = <K extends keyof GameEvents>(k: K, f: (e: GameEvents[K]) => void) => { this.off.push(bus.on(k, f)); };
    on('driftStart', (e) => this.onDriftStart(e.car)); on('driftTier', (e) => this.onTier(e.car, e.tier)); on('boost', (e) => this.onBoost(e.car, e.kind)); on('land', (e) => this.onLand(e.car, e.force)); on('wall', (e) => this.onWall(e));
    on('bump', (e) => { this.sparkBurst(e.pos, race.cars[e.a].vel, 0.8, Math.min(26, 6 + e.force * 2), 7, FIRE, 1, 0.5, this.fx[e.a].nrm); if (e.force > 4) this.flash(e.pos, race.cars[e.a].vel, FIRE, 5, 7, 0.12); });
    on('hit', (e) => this.onHit(e)); on('explode', (e) => this.explode(e.pos, e.up, e.item === 'mine')); on('itemBox', (e) => this.onBox(e)); on('photon', (e) => this.onPhoton(e));
    on('trick', (e) => this.onTrick(e.car)); on('jump', (e) => { const f = this.fx[e.car]; if (f.dist < 150 && !(race.track.flagsAt(race.cars[e.car].s) & TrackFlag.Gap)) this.ground(f.road, f.nrm, 2, f.glow, 1.2, 0.8, 4.5, 0.4); });
    on('countdown', (e) => { this.lampStage = 4 - e.n; this.lampT = 0; }); on('go', () => { this.lampStage = 4; this.lampT = 0; }); on('finish', (e) => this.onFinish(e.car));
    on('itemUse', (e) => { const f = this.fx[e.car], c = race.cars[e.car]; if (e.item === 'emp') { this.ring(f, c, ELEC, 5, 1.0, 9, 0.5); this.flash(c.pos, c.vel, ELEC, 30, 26, 0.35); } else if (e.item === 'missile') this.glow.put(c.pos.x + f.up.x, c.pos.y + f.up.y, c.pos.z + f.up.z, this.t, c.vel.x, c.vel.y, c.vel.z, 0.18, 6, 2.5, 0.8, 0.5, 1.6, 1.5, 0.01, 0, 0, 1, 0, 0); });
  }

  // ───────── helpers ─────────
  private flash(p: THREE.Vector3, v: THREE.Vector3 | null, c: RGB | THREE.Color, k: number, rad: number, life: number) {
    const f = this.flashes[this.flashI = (this.flashI + 1) % this.flashes.length], a = c as RGB, o = c as THREE.Color, isC = o.isColor; f.x = p.x; f.y = p.y; f.z = p.z; f.vx = v ? v.x : 0; f.vy = v ? v.y : 0; f.vz = v ? v.z : 0; f.r = isC ? o.r : a[0]; f.g = isC ? o.g : a[1]; f.b = isC ? o.b : a[2]; f.k = k; f.rad = rad; f.t = 0; f.life = life;
  }
  /** Sparks thrown from a point. `inherit` = share of the base velocity they keep. */
  private sparkBurst(p: THREE.Vector3, base: THREE.Vector3 | null, inherit: number, n: number, speed: number, c: RGB | THREE.Color, heat: number, life: number, up: THREE.Vector3, size = 0.014) {
    const isC = (c as THREE.Color).isColor, r = isC ? (c as THREE.Color).r : (c as RGB)[0], g = isC ? (c as THREE.Color).g : (c as RGB)[1], b = isC ? (c as THREE.Color).b : (c as RGB)[2], t = this.t;
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, z = rnd(), q = Math.sqrt(1 - z * z), s = speed * (0.25 + rnd() * rnd() * 1.1), k = inherit * (0.75 + 0.35 * rnd()); let x = Math.cos(a) * q, y = z, w = Math.sin(a) * q; const d = x * up.x + y * up.y + w * up.z; if (d < 0) { x -= 2 * d * up.x; y -= 2 * d * up.y; w -= 2 * d * up.z; } const I = 9 * (0.4 + rnd());
      this.sparks.put(p.x, p.y, p.z, t, x * s + (base ? base.x * k : 0), y * s + (base ? base.y * k : 0), w * s + (base ? base.z * k : 0), life * (0.4 + 0.9 * rnd()), r * I, g * I, b * I, size * (0.6 + 0.8 * rnd()), 1, heat, 0.8, 11, up.x, up.y, up.z, 0.35);
    }
  }
  private ground(p: THREE.Vector3, n: THREE.Vector3, kind: number, c: RGB | THREE.Color, I: number, s0: number, grow: number, life: number, fade = 1.5) { const isC = (c as THREE.Color).isColor, o = c as THREE.Color, a = c as RGB; this.glow.put(p.x, p.y, p.z, this.t, 0, 0, 0, life, (isC ? o.r : a[0]) * I, (isC ? o.g : a[1]) * I, (isC ? o.b : a[2]) * I, s0, grow, fade, 0.01, 0, n.x, n.y, n.z, kind); }
  private ring(f: CarFx, c: VehicleState, col: RGB, I: number, s0: number, grow: number, life: number) { this.ground(f.road, f.nrm, 2, col, I, s0, grow, life); void c; }
  private puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, g: number, b: number, s0: number, grow: number, heat: number, drag: number, grav: number, up: THREE.Vector3, op: number) { this.smoke.put(x, y, z, this.t, vx, vy, vz, life, r, g, b, s0, grow, heat, drag, grav, up.x, up.y, up.z, op); }
  private rear(i: number, k: 2 | 3) { return this.cars[i].anchors.wheels[k]; }

  // ───────── events ─────────
  private onDriftStart(i: number) { const f = this.fx[i], c = this.race!.cars[i]; if (f.dist > 160) return; for (const k of [2, 3] as const) this.sparkBurst(this.rear(i, k), c.vel, 0.7, 5, 4, FIRE, 1, 0.35, f.nrm); }
  private onTier(i: number, tier: 1 | 2 | 3) {
    const f = this.fx[i], c = this.race!.cars[i], col = TIER[tier]; f.tierFlash = 1; if (f.dist > 220) return; const n = c.info.isPlayer ? 26 + tier * 10 : 12;
    for (const k of [2, 3] as const) { const w = this.rear(i, k); this.sparkBurst(w, c.vel, 0.82, n, 6 + tier * 2, col, 0, 0.55, f.nrm, 0.016); this.glow.put(w.x + f.nrm.x * 0.2, w.y + f.nrm.y * 0.2, w.z + f.nrm.z * 0.2, this.t, c.vel.x, c.vel.y, c.vel.z, 0.20, col[0] * 5, col[1] * 5, col[2] * 5, 0.30, 0.7 + tier * 0.2, 1.6, 0.01, 0, 0, 1, 0, 4); this.glow.put(w.x, w.y, w.z, this.t, c.vel.x, c.vel.y, c.vel.z, 0.34, col[0] * 2.4, col[1] * 2.4, col[2] * 2.4, 0.3, 1.5 + tier * 0.4, 1.4, 0.01, 0, f.nrm.x, f.nrm.y, f.nrm.z, 2); }
    this.flash(f.road, c.vel, col, 5 + 2 * tier, 8, 0.26);
  }
  private onBoost(i: number, kind: BoostKind) {
    const f = this.fx[i], c = this.race!.cars[i], col: RGB = kind === 'drift1' ? TIER[1] : kind === 'drift2' ? TIER[2] : kind === 'drift3' ? TIER[3] : kind === 'pad' ? AMBER : kind === 'comet' ? FIRE : kind === 'slip' || kind === 'trick' ? [0.62, 0.85, 1.0] : [f.glow.r, f.glow.g, f.glow.b];
    f.boostFlash = 1; f.boostCol[0] = col[0]; f.boostCol[1] = col[1]; f.boostCol[2] = col[2]; if (f.dist > 260) return;
    const big = kind === 'surge' || kind === 'drift3' || kind === 'start' || kind === 'comet' ? 1.35 : kind === 'drift1' || kind === 'pad' ? 0.8 : 1, ex = this.cars[i].anchors.exhausts, v = c.vel;
    for (const e of ex) { this.glow.put(e.x, e.y, e.z, this.t, v.x, v.y, v.z, 0.16, col[0] * 2.6 * big, col[1] * 2.6 * big, col[2] * 2.6 * big, 0.25, 0.8 * big, 1.8, 0.01, 0, 0, 1, 0, 0); this.sparkBurst(e, v, 0.55, Math.round(12 * big), 9, col, 0.25, 0.45, f.nrm); }
    const p = ex[0] ?? c.pos, q = ex[ex.length - 1] ?? c.pos; _a.copy(p).add(q).multiplyScalar(0.5);
    // a tight ring round the exhausts, lower than the wing: the road ahead stays clear. The air does the rest.
    this.glow.put(_a.x, _a.y, _a.z, this.t, v.x * 0.94, v.y * 0.94, v.z * 0.94, 0.20, col[0] * 1.1 * big, col[1] * 1.1 * big, col[2] * 1.1 * big, 0.25, 0.75 * big, 1.6, 0.01, 0, 0, 1, 0, 1);
    this.glow.put(f.road.x, f.road.y, f.road.z, this.t, v.x * 0.9, v.y * 0.9, v.z * 0.9, 0.30, col[0] * 0.55 * big, col[1] * 0.55 * big, col[2] * 0.55 * big, 0.9, 1.9 * big, 1.8, 0.01, 0, f.nrm.x, f.nrm.y, f.nrm.z, 2);
    this.distort.put(_a.x, _a.y, _a.z, this.t, v.x * 0.92, v.y * 0.92, v.z * 0.92, 0.34, 0.8 * big, 0, 0, 0.4, 2.4 * big, 0, 0.01, 0, 0, 1, 0, 0);
    this.flash(_a, v, col, 5 * big, 10, 0.30);
  }
  private onLand(i: number, force: number) {
    const f = this.fx[i], c = this.race!.cars[i], k = clamp01((force - 2) / 14); if (k <= 0 || f.dist > 180) return; const n = Math.round(8 + 8 * k), wet = this.engine.roadWet, a0 = wet > 0.3 ? 0.50 : 0.55;
    for (let j = 0; j < n; j++) { const a = (j + rnd() * 0.6) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), s = (3.5 + 4 * rnd()) * (0.5 + k), x = f.right.x * ca + f.fwd.x * sa, y = f.right.y * ca + f.fwd.y * sa, z = f.right.z * ca + f.fwd.z * sa; this.puff(f.road.x + x * 1.1 + f.nrm.x * 0.15, f.road.y + y * 1.1 + f.nrm.y * 0.15, f.road.z + z * 1.1 + f.nrm.z * 0.15, x * s + c.vel.x * 0.5, y * s + c.vel.y * 0.5, z * s + c.vel.z * 0.5, 0.45 + 0.35 * rnd(), a0, a0, a0, 0.30, 1.2 + 0.7 * k, 0, 3.0, -0.6, f.nrm, 0.14 + 0.14 * k); }
    this.ground(f.road, f.nrm, 2, [0.9, 0.85, 0.8], 0.5 * k, 0.8, 5 * k + 1.5, 0.35); if (k > 0.35) for (const w of this.cars[i].anchors.wheels) this.sparkBurst(w, c.vel, 0.85, Math.round(14 * k), 6, FIRE, 1, 0.5, f.nrm);
    if (k > 0.5) this.distort.put(f.road.x, f.road.y, f.road.z, this.t, c.vel.x * 0.9, c.vel.y * 0.9, c.vel.z * 0.9, 0.35, 0.6 * k, 0, 0, 0.6, 3.5, 0, 0.01, 0, 0, 1, 0, 0);
  }
  private onWall(e: GameEvents['wall']) {
    const f = this.fx[e.car], c = this.race!.cars[e.car]; if (f.dist > 200) return; const k = clamp01(e.force / 22), hit = e.force >= 3.2, v = c.vel, t = this.t, w = e.normal, n = f.nrm, me = c.info.isPlayer, q = me ? 1 : 0.45;
    f.scrape = 0.14; f.wall = w.dot(f.right) < 0 ? 1 : -1; f.scrapeK = Math.max(f.scrapeK, hit ? 0.6 + 0.4 * k : 0.55); if (!hit) return;
    // the blow: a fan of long streaks off the wall, thrown forward and in
    for (let i = Math.round((34 + 110 * k) * q); i > 0; i--) { const s = (1.5 + 10 * rnd() * rnd()) * (0.5 + k), u = 0.5 + 6 * rnd() * rnd() * (0.5 + k), h = 0.40 + 0.65 * rnd(), I = 8 + 10 * rnd(), j = rs() * 0.25;
      this.sparks.put(e.pos.x + n.x * j, e.pos.y + n.y * j, e.pos.z + n.z * j, t, v.x * h + w.x * s + n.x * u, v.y * h + w.y * s + n.y * u, v.z * h + w.z * s + n.z * u, 0.35 + 0.9 * rnd(), I, I * 0.6, I * 0.3, 0.007 + 0.009 * rnd(), 4, 1, 0.6, 12, n.x, n.y, n.z, 0.5); }
    this.glow.put(e.pos.x, e.pos.y, e.pos.z, t, v.x * 0.95, v.y * 0.95, v.z * 0.95, 0.10, 8, 4.6, 2, 0.2, 0.7 * (0.5 + k), 1.5, 0.01, 0, 0, 1, 0, 4); this.flash(e.pos, v, FIRE, 6 + 14 * k, 9, 0.18);
    // chips of paint and carbon that tumble back past the camera
    for (let i = Math.round((5 + 16 * k) * q); i > 0; i--) { const h = 0.45 + 0.4 * rnd(), s = 1 + 5 * rnd(), u = 1 + 4.5 * rnd(), p = rnd() < 0.45, z = 0.03 + 0.09 * rnd() * rnd() + 0.05 * k; this.debris.put(e.pos.x, e.pos.y, e.pos.z, t, v.x * h + w.x * s + n.x * u, v.y * h + w.y * s + n.y * u, v.z * h + w.z * s + n.z * u, 0.9 + 0.7 * rnd(), p ? f.base.r : 0.08, p ? f.base.g : 0.08, p ? f.base.b : 0.09, z, p ? 1 : 0, 0, 0.6, 12, n.x, n.y, n.z, 0.5); }
    for (let i = Math.round((2 + 5 * k) * q); i > 0; i--) { const h = 0.55 + 0.3 * rnd(); this.puff(e.pos.x, e.pos.y, e.pos.z, v.x * h + w.x * 2 + n.x, v.y * h + w.y * 2 + n.y, v.z * h + w.z * 2 + n.z, 0.35 + 0.4 * rnd(), 0.30, 0.28, 0.26, 0.15, 0.9 + 0.6 * k, 0, 2, -0.6, n, 0.30); }
  }
  /** As long as the flank rubs along: a steady shower from the contact line and a groove that stays hot on the rail. */
  private grind(i: number, c: VehicleState, f: CarFx, x: number) {
    const T = this.race!.track, dt = this.dt, t = this.t, me = c.info.isPlayer, v = c.vel, sp = clamp01((Math.abs(c.speed) - 8) / 50), k = f.scrapeK * sp, n = f.nrm, side = f.wall; if (k <= 0.02) return;
    for (let m = dt * (me ? 420 : 110) * k + rnd(); m >= 1; m--) {
      T.toWorld(c.s + rs() * 1.9, x - side * 0.10, 0.22 + 0.35 * rnd(), _a); const h = 0.50 + 0.48 * Math.sqrt(rnd()), s = -side * (0.3 + 4.2 * rnd() * rnd()), u = 0.4 + 4.6 * rnd() * rnd(), I = 6 + 10 * rnd(), j = rnd() * dt;
      this.sparks.put(_a.x, _a.y, _a.z, t - j, v.x * h + _r.x * s + n.x * u, v.y * h + _r.y * s + n.y * u, v.z * h + _r.z * s + n.z * u, 0.25 + 0.75 * rnd(), I, I * 0.6, I * 0.3, 0.006 + 0.007 * rnd(), 5, 1, 0.6, 12, n.x, n.y, n.z, 0.4);
    }
    if (rnd() < dt * 16 * k) this.puff(_a.x, _a.y, _a.z, v.x * 0.75 - _r.x * side * 1.5, v.y * 0.75 + 0.6, v.z * 0.75 - _r.z * side * 1.5, 0.4 + 0.3 * rnd(), 0.30, 0.28, 0.26, 0.12, 0.8, 0, 2, -0.8, n, 0.22);
    T.toWorld(c.s + 0.6, x - side * 0.25, 0.45, _a); this.light(_a, null, 0, FIRE[0], FIRE[1], FIRE[2], 7 * k * (0.55 + 0.9 * rnd()), 7);
  }
  private onHit(e: GameEvents['hit']) {
    const f = this.fx[e.car], c = this.race!.cars[e.car]; f.hitAge = 0; const o = this.race!.cars[e.by]; if (o && o !== c) f.hitDir.copy(o.pos).sub(c.pos).normalize(); else f.hitDir.set(rs(), 0.4, rs()).normalize(); _q.copy(c.quat).invert(); f.hitDir.applyQuaternion(_q);
    if (e.blocked) { f.burst = 0.001; this.flash(c.pos, c.vel, ELEC, 26, 14, 0.4); this.sparkBurst(e.pos, c.vel, 0.9, 34, 9, [0.5, 0.8, 1.0], 0, 0.6, f.nrm); this.distort.put(e.pos.x, e.pos.y, e.pos.z, this.t, c.vel.x, c.vel.y, c.vel.z, 0.4, 1.2, 0, 0, 0.8, 4.5, 0, 0.01, 0, 0, 1, 0, 0); return; }
    if (e.item === 'emp') { this.flash(c.pos, c.vel, ELEC, 20, 12, 0.35); this.sparkBurst(e.pos, c.vel, 0.9, 26, 7, ELEC, 0, 0.5, f.nrm); return; }
    for (let i = 0; i < 16; i++) this.debris.put(e.pos.x, e.pos.y, e.pos.z, this.t, c.vel.x * 0.75 + rs() * 6, c.vel.y * 0.75 + 2 + rnd() * 6, c.vel.z * 0.75 + rs() * 6, 1.2 + rnd() * 0.8, f.base.r, f.base.g, f.base.b, 0.07 + 0.16 * rnd(), rnd() < 0.5 ? 1 : 0, 0, 0.5, 11, f.nrm.x, f.nrm.y, f.nrm.z, 0.6);
    this.sparkBurst(e.pos, c.vel, 0.8, 40, 11, FIRE, 1, 0.8, f.nrm);
  }
  explode(p: THREE.Vector3, up: THREE.Vector3, electric = false) {
    const t = this.t, d = p.distanceTo(this.camPrev), n = d < 120 ? 1 : 0.5, C = electric ? ELEC : FIRE; _b.copy(p).addScaledVector(up, 0.5);
    // `E`: a blast next to the camera is a smaller one, it already fills enough of the picture; at night its light goes a long way
    const E = 0.42 + 0.58 * clamp01((d - 6) / 26), L = E * E * (1 - 0.45 * this.engine.darkness);
    this.glow.put(_b.x, _b.y, _b.z, t, 0, 0, 0, 0.16, 30 * L, 22 * L, 14 * L, 2.0 * E, 5.5 * E, 1.2, 0.01, 0, up.x, up.y, up.z, 0); this.glow.put(_b.x, _b.y, _b.z, t, 0, 0, 0, 0.22, 22 * L * (electric ? 0.5 : 1), 16 * L, (electric ? 26 : 9) * L, 3.5 * E, 6 * E, 1.6, 0.01, 0, up.x, up.y, up.z, 4);
    this.ground(p, up, 2, electric ? ELEC : [1.0, 0.55, 0.22], 3.6 * E, 1.0, 11 * E, 0.5); this.ground(p, up, 3, C, 6 * E, 3.5, 3, 0.7, 2); this.distort.put(_b.x, _b.y, _b.z, t, 0, 0, 0, 0.6, 1.6, 0, 0, 0.8, 12, 0, 0.01, 0, 0, 1, 0, 0);
    // fireball: hot puffs that expand fast, stall and turn to smoke
    for (let i = 0; i < 20 * n; i++) { const a = rnd() * TAU, z = rnd(), q = Math.sqrt(1 - z * z), s = (5 + 10 * rnd()) * E;  _c.set(Math.cos(a) * q, 0, Math.sin(a) * q).addScaledVector(up, 0.2 + z); this.puff(_b.x + _c.x * 0.4, _b.y + _c.y * 0.4, _b.z + _c.z * 0.4, _c.x * s, _c.y * s, _c.z * s, 0.55 + 0.75 * rnd(), 0.10, 0.095, 0.09, 0.7 * E, (2.2 + 1.4 * rnd()) * E, 0.75 + 0.45 * rnd(), 4.2, -2.2, up, 0.92); }
    for (let i = 0; i < 9 * n; i++) { const a = rnd() * TAU; this.puff(_b.x + Math.cos(a) * 0.8, _b.y + 0.4, _b.z + Math.sin(a) * 0.8, Math.cos(a) * 4 + up.x * 3, 2.5 + 3 * rnd(), Math.sin(a) * 4 + up.z * 3, 1.6 + 1.0 * rnd(), 0.13, 0.125, 0.12, E, 3.6 * E, 0.0, 2.4, -1.6, up, 0.55 * E); }
    this.sparkBurst(_b, null, 0, Math.round(90 * n), 26, electric ? ELEC : FIRE, electric ? 0 : 1, 1.1, up, 0.026); this.sparkBurst(_b, null, 0, Math.round(40 * n), 13, electric ? ELEC : FIRE, electric ? 0.1 : 1, 1.5, up, 0.018);
    for (let i = 0; i < 20 * n; i++) { const a = rnd() * TAU, s = 5 + 13 * rnd(); this.debris.put(_b.x, _b.y, _b.z, t, Math.cos(a) * s + up.x * 6, up.y * (4 + 9 * rnd()) + rs(), Math.sin(a) * s + up.z * 6, 1.3 + rnd(), 0.05, 0.05, 0.05, 0.10 + 0.22 * rnd() * rnd(), 0, 0.9, 0.7, 11, up.x, up.y, up.z, 0.5); }
    this.flash(_b, null, electric ? [0.45, 0.65, 1.0] : [1.0, 0.62, 0.30], 120 * L, 38, 0.18); this.flash(_b, null, C, 46 * L, 26, 0.75);
  }
  private onBox(e: GameEvents['itemBox']) {
    const b = this.race!.boxes[e.index], c = this.race!.cars[e.car], f = this.fx[e.car]; if (!b || f.dist > 200) return; const p = b.pos, v = c.vel, k = 0.55, tint: RGB[] = [[1.0, 0.62, 0.22], [0.35, 0.80, 1.0], [1.0, 0.35, 0.45], [0.95, 0.95, 1.0], [0.40, 1.0, 0.70]];
    for (let i = 0; i < 30; i++) { const q = tint[i % 5]; this.debris.put(p.x + rs() * 0.5, p.y + rs() * 0.5, p.z + rs() * 0.5, this.t, v.x * k * (0.5 + rnd()) + rs() * 6, v.y * k + (rnd() * 5 - 0.5), v.z * k * (0.5 + rnd()) + rs() * 6, 0.7 + rnd() * 0.7, q[0], q[1], q[2], 0.10 + 0.20 * rnd(), 1, 2.6, 0.9, 9, b.up.x, b.up.y, b.up.z, 1.0); }
    this.sparkBurst(p, v, 0.7, 26, 8, [1.0, 0.85, 0.6], 0, 0.5, b.up); this.glow.put(p.x, p.y, p.z, this.t, v.x * 0.9, v.y * 0.9, v.z * 0.9, 0.2, 5, 4.2, 3.2, 0.5, 2.2, 1.6, 0.01, 0, 0, 1, 0, 4); this.glow.put(p.x, p.y, p.z, this.t, v.x * 0.8, v.y * 0.8, v.z * 0.8, 0.22, 0.8, 0.68, 0.5, 0.6, 1.6, 1.8, 0.01, 0, 0, 1, 0, 1); this.flash(p, v, [1.0, 0.8, 0.55], 8, 9, 0.2);
  }
  private onPhoton(e: GameEvents['photon']) { const b = this.race!.photons[e.index], c = this.race!.cars[e.car], f = this.fx[e.car]; if (!b || f.dist > 90) return; const v = c.vel; this.glow.put(b.pos.x, b.pos.y, b.pos.z, this.t, v.x * 0.92, v.y * 0.92, v.z * 0.92, 0.18, 6, 4.6, 2.2, 0.25, 0.9, 1.6, 0.01, 0, 0, 1, 0, 4); this.sparkBurst(b.pos, v, 0.8, 9, 4, [1.0, 0.75, 0.35], 0, 0.35, b.up, 0.011); }
  private onTrick(i: number) { const f = this.fx[i], c = this.race!.cars[i], v = c.vel; if (f.dist > 160) return; this.glow.put(c.pos.x, c.pos.y, c.pos.z, this.t, v.x * 0.95, v.y * 0.95, v.z * 0.95, 0.45, f.glow.r * 3, f.glow.g * 3, f.glow.b * 3, 1.0, 3.2, 1.5, 0.01, 0, 0, 1, 0, 1); for (const w of this.cars[i].anchors.wheels) this.sparkBurst(w, v, 0.93, 9, 5, f.glow, 0, 0.5, f.up); }
  private onFinish(i: number) { if (i === this.race!.playerIndex) { this.party = 7; this.partyAcc = 1; this.confetti(60, 200); this.confetti(14, 160); } }
  private confetti(ahead: number, n: number) {
    const T = this.race!.track, c = this.race!.cars[this.race!.playerIndex], pal: RGB[] = [[1.0, 0.70, 0.18], [0.95, 0.95, 0.92], [1.0, 0.16, 0.10], [0.05, 0.62, 0.62], [this.fx[c.info.id]?.glow.r ?? 1, this.fx[c.info.id]?.glow.g ?? 1, this.fx[c.info.id]?.glow.b ?? 1]];
    for (let i = 0; i < n; i++) { const s = T.wrap(c.s + ahead * (0.4 + 1.6 * rnd())), side = rs(), f = this.frame!; T.frameAt(s, f); T.toWorld(s, side * f.width * 0.55, 2 + 11 * rnd(), _a, _b); const q = pal[i % 5]; this.debris.put(_a.x, _a.y, _a.z, this.t, rs() * 2 - f.r.x * side * 3 + c.vel.x * 0.25, 1 + rnd() * 3, rs() * 2 - f.r.z * side * 3 + c.vel.z * 0.25, 2.5 + 3 * rnd(), q[0], q[1], q[2], 0.13 + 0.10 * rnd(), 2, 0.15, 1.6, 4.2, 0, 1, 0, -1); }
  }

  // ───────── frame ─────────
  update(dt: number, time: number, camera: THREE.PerspectiveCamera) {
    const race = this.race; if (!race) return; if (!this.started) { this.started = true; this.camPrev.setFromMatrixPosition(camera.matrixWorld); }
    this.dt = dt; this.t = time; const cp = _cam.setFromMatrixPosition(camera.matrixWorld);
    if (dt > 0) { _a.copy(cp).sub(this.camPrev).multiplyScalar(1 / Math.max(dt, 1e-3)); if (_a.lengthSq() < 260 * 260) this.uCamVel.value.lerp(_a, 1 - Math.exp(-dt / 0.05)); else this.uCamVel.value.set(0, 0, 0); this.camPrev.copy(cp); }
    this.camFwd.set(0, 0, -1).transformDirection(camera.matrixWorld); this.cand.n = 0;
    // night exposure and bloom carry far less light further, so the burn is turned down to keep its hue
    (this.trails.mesh.material as THREE.ShaderMaterial).uniforms.uGain.value = 1 - 0.45 * this.engine.darkness;
    this.trails.begin(time); this.tails.begin(time); this.arcs.begin(); this.shells.begin(); this.beams.begin(); this.missiles.begin(); this.mines.begin(); this.drones.begin();
    for (let i = 0; i < race.cars.length; i++) this.car(i, race.cars[i], cp);
    this.weapons(race, cp); this.stage(race, cp); this.air(race, cp); this.lights(cp);
    this.trails.end(time); this.tails.end(time); this.arcs.end(); this.shells.end(); this.beams.end(); this.missiles.end(); this.mines.end(); this.drones.end();
    this.sparks.flush(time); this.smoke.flush(time); this.glow.flush(time); this.debris.flush(time); this.distort.flush(time); this.engine.distortActive = this.distort.mesh.visible;
  }

  private car(i: number, c: VehicleState, cam: THREE.Vector3) {
    const f = this.fx[i], T = this.race!.track, v = this.cars[i], dt = this.dt, t = this.t, eng = this.engine, night = eng.darkness, vis = v.group.visible;
    if (f.glowId !== c.info.livery.glow) { f.glowId = c.info.livery.glow; f.glow.copy(hex(f.glowId)); f.base.copy(hex(c.info.livery.base)); }
    f.fwd.set(0, 0, -1).applyQuaternion(c.quat); f.up.set(0, 1, 0).applyQuaternion(c.quat); f.right.crossVectors(f.fwd, f.up);
    const rh = T.rampHeight(c.s, c.x); T.toWorld(c.s, c.x, rh, f.road, f.nrm); f.high = Math.max(0, c.h - rh); f.dist = c.pos.distanceTo(cam); f.near = clamp01(1 - (f.dist - 25) / 130);
    const over = !(T.flagsAt(c.s) & TrackFlag.Gap) && c.respawnTime <= 0;
    f.tierFlash *= Math.exp(-dt * 5); f.boostFlash *= Math.exp(-dt * 4);
    const tier = c.drift ? Math.min(3, Math.floor(c.driftCharge + 1e-3)) : 0, tc = TIER[tier], drifting = c.drift !== 0 && c.grounded, boost = c.boostVis, G_ = f.glow, bc = f.boostCol;
    // ── car slot of the frame block: contact shadow, underglow, head lights ──
    if (i < AG_CARS) {
      const b = eng.block, o = i * 4; if (!over && f.high > 6 || !vis) b.set(F.carPos + o, 0, 0, 0, 100); else b.set(F.carPos + o, f.road.x, f.road.y, f.road.z, Math.min(f.high, 30));
      _a.copy(f.fwd).addScaledVector(f.nrm, -f.fwd.dot(f.nrm)).normalize(); const sz = (c as unknown as { spec?: { size: number[] } }).spec?.size; b.set(F.carFwd + o, _a.x, _a.y, _a.z, (sz ? sz[2] : 4.5) * 0.5); b.set(F.carUp + o, f.nrm.x, f.nrm.y, f.nrm.z, (sz ? sz[0] : 2) * 0.5);
      const k = (0.02 + 0.32 * night) * (c.empTime > 0 ? 0.15 : 1), bk = boost * 1.1, dk = drifting && tier > 0 ? 0.7 + 1.3 * f.tierFlash : 0; b.set(F.carGlow + o, G_.r * k + bc[0] * bk + tc[0] * dk, G_.g * k + bc[1] * bk + tc[1] * dk, G_.b * k + bc[2] * bk + tc[2] * dk, night * 4.5 * (c.empTime > 0 ? 0.1 : 1));
    }
    const wl = v.anchors.wheels, ghost = !vis;
    // ── light burned into the road ──
    const want = ghost || !over ? 0 : drifting ? (tier === 0 ? 0.08 + 0.20 * clamp01(c.driftCharge) : 0.72 + 0.14 * tier) : c.grounded && Math.abs(c.slip) > 7 ? 0.10 : 0; f.trail += (want - f.trail) * (1 - Math.exp(-dt / (want > f.trail ? 0.03 : 0.06))); if (f.trail < 0.01) f.trail = 0;
    _a.copy(c.vel); _a.addScaledVector(f.nrm, -_a.dot(f.nrm)); if (_a.lengthSq() < 4) _a.copy(f.fwd); _a.normalize(); _b.crossVectors(_a, f.nrm); const tw = 0.115 + 0.012 * tier;
    // project each wheel onto the surface itself: banked, curved and ramped roads would swallow a flat ribbon
    if (f.trail > 0) { const fr = this.frame!; T.frameAt(c.s, fr); T.toWorld(c.s, c.x, rh, _c, undefined, _r); for (let k = 0; k < 2; k++) { const w = wl[2 + k]; _v.copy(w).sub(f.road); const s1 = c.s + _v.dot(fr.t), x1 = c.x + _v.dot(_r); T.toWorld(s1, x1, T.rampHeight(s1, x1) + 0.015, _c); this.trails.set(i * 2 + k, t, _c, _b, tw, tc, c.grounded ? f.trail : 0); } }
    else for (let k = 0; k < 2; k++) { const w = wl[2 + k]; this.trails.set(i * 2 + k, t, w, _b, tw, tc, 0); }
    // ── flank on the wall ──
    f.scrape = Math.max(0, f.scrape - dt); f.scrapeK *= Math.exp(-dt * (f.scrape > 0 ? 0.6 : 14));
    if (f.scrape > 0 && over && !ghost) {
      const fr = this.frame!, hw = 0.5 * (c as unknown as { spec?: { size: number[] } }).spec?.size[0]! || 1; T.frameAt(c.s, fr); const e = fr.width * 0.5, x = e - c.x * f.wall < hw + 1.6 ? f.wall * (e + this.engine.railAt) : c.x + f.wall * (hw + 0.05);
      T.toWorld(c.s + 0.4, x, 0.46, _c, _v, _r); this.trails.set(16 + i, t, _c, _v, 0.045, HOT, clamp01(0.5 + f.scrapeK * 0.5)); if (dt > 0 && f.dist < 170) this.grind(i, c, f, x);
    } else this.trails.set(16 + i, t, c.pos, f.nrm, 0.045, HOT, 0);
    // ── tail-light ribbons ──
    const sp = c.speed, tk = ghost || c.empTime > 0 ? 0 : clamp01((sp - 40) / 45) * 0.24 * night + boost * (0.45 + 0.35 * night), tg = v.anchors.tail; _tail[0] = G_.r + (bc[0] - G_.r) * boost * 0.7; _tail[1] = G_.g + (bc[1] - G_.g) * boost * 0.7; _tail[2] = G_.b + (bc[2] - G_.b) * boost * 0.7;
    for (let k = 0; k < 2; k++) this.tails.set(i * 2 + k, t, tg[k], X, 0.013 + 0.016 * boost, _tail, tk * 2.4);
    if (dt > 0 && !ghost && f.dist < 170) this.emit(i, c, f, tier, drifting, over);
    // ── shield, comet ──
    const on = c.shieldTime > 0; if (on) { if (!f.shieldOn) { f.shieldOn = true; f.shield = 0; f.burst = 0; } f.shield = Math.min(1, f.shield + dt * 2.2); } else if (f.shieldOn) { f.shieldOn = false; if (f.burst === 0) f.burst = 0.001; }
    if (f.burst > 0) { f.burst += dt * 3.2; if (f.burst >= 1) { f.burst = 0; f.shield = 0; } } f.hitAge += dt * 1.4;
    if (on || f.burst > 0) { const blink = on && c.shieldTime < 1.4 ? 0.55 + 0.45 * Math.sin(t * 26) : 1; this.shell(f, c, 0, 0.42 * blink, 0.80 * blink, 1.0 * blink, f.shield, f.burst, 1.42, 0.98, 2.85, 0.5); if (on) this.light(c.pos, f.up, 0.8, 0.35, 0.7, 1.0, 5, 8); }
    f.comet += ((c.cometTime > 0.15 ? 1 : 0) - f.comet) * (1 - Math.exp(-dt / 0.12)); if (f.comet > 0.02) { this.shell(f, c, 1, 1, 0.5, 0.15, f.comet, 0, 1.45, 1.05, 2.9, 0.45); this.light(c.pos, f.up, 1.2, 1.0, 0.45, 0.12, 11 * f.comet, 16); }
    // ── persistent lights ──
    if (!ghost && f.near > 0) {
      const e = v.anchors.exhausts[0] ?? c.pos; if (boost > 0.05) this.light(e, f.up, 0.25, bc[0], bc[1], bc[2], 5.5 * boost * (0.85 + 0.3 * rnd()), 10);
      if (drifting && tier > 0) this.light(_c.copy(wl[2]).add(wl[3]).multiplyScalar(0.5), f.up, 0.35, tc[0], tc[1], tc[2], 2 + 1.6 * tier + 6 * f.tierFlash, 7);
    }
    // ── EMP: arcs crawl over the body ──
    if (c.empTime > 0 && f.near > 0) { for (let k = 0; k < 5; k++) { const a = Math.floor(t * 18 + k * 3.3), r = (n: number) => { const x = Math.sin((a + n * 7.7 + i * 3.1) * 127.1) * 43758.5; return (x - Math.floor(x)) * 2 - 1; }; this.local(c, r(1) * 0.95, 0.35 + 0.6 * Math.abs(r(2)), r(3) * 2.1, _a); this.local(c, r(4) * 0.95, 0.3 + 0.75 * Math.abs(r(5)), r(6) * 2.1, _b); this.arc(_a, _b, 0.012, ELEC, 9, k + a); } this.light(c.pos, f.up, 0.9, 0.3, 0.55, 1.0, 9 * rnd(), 7); }
    // ── recovery drone ──
    const rec = c.respawnTime > 0 && (c as unknown as { respawnStage?: number }).respawnStage !== 1; f.beam += ((rec ? 1 : 0) - f.beam) * (1 - Math.exp(-dt / (rec ? 0.08 : 0.35)));
    if (f.beam > 0.03) { const h = 3.4 + (1 - f.beam) * 9; _c.copy(c.pos).addScaledVector(f.up, h); _m.compose(_c, c.quat, _one); this.drones.add(_m, G_.r * 4 + 1.5, G_.g * 4 + 1.5, G_.b * 4 + 1.5); this.beam(_c.x - f.up.x * 0.2, _c.y - f.up.y * 0.2, _c.z - f.up.z * 0.2, -f.up.x * (h + 0.3), -f.up.y * (h + 0.3), -f.up.z * (h + 0.3), 0.18, 2.1, 0.55 * f.beam, 0.78 * f.beam, 0.95 * f.beam, 0.4); this.light(c.pos, f.up, 2.4, 0.7, 0.88, 1.0, 12 * f.beam, 8); }
    if (f.wasRespawn > 0 && c.respawnTime <= 0) { this.ground(f.road, f.nrm, 2, [0.6, 0.85, 1.0], 2.5, 0.6, 5, 0.5); }
    f.wasRespawn = c.respawnTime;
  }
  private local(c: VehicleState, x: number, y: number, z: number, out: THREE.Vector3) { return out.set(x, y, z).applyQuaternion(c.quat).add(c.pos); }
  private shell(f: CarFx, c: VehicleState, kind: number, r: number, g: number, b: number, k: number, burst: number, hw: number, hh: number, hl: number, y: number) {
    const o = this.shells.next(); if (o < 0) return; const d = this.shells.d; let q = o; const p = c.pos, u = f.up, w = f.fwd;
    d[q++] = p.x + u.x * y; d[q++] = p.y + u.y * y; d[q++] = p.z + u.z * y; d[q++] = kind; d[q++] = w.x; d[q++] = w.y; d[q++] = w.z; d[q++] = hl; d[q++] = u.x; d[q++] = u.y; d[q++] = u.z; d[q++] = hh; d[q++] = r; d[q++] = g; d[q++] = b; d[q++] = hw; d[q++] = k; d[q++] = 0; d[q++] = 0; d[q++] = burst; d[q++] = f.hitDir.x; d[q++] = f.hitDir.y; d[q++] = f.hitDir.z; d[q] = Math.min(1, f.hitAge);
  }
  private arc(a: THREE.Vector3, b: THREE.Vector3, w: number, c: RGB, I: number, seed: number) { const o = this.arcs.next(); if (o < 0) return; const d = this.arcs.d; d[o] = a.x; d[o + 1] = a.y; d[o + 2] = a.z; d[o + 3] = w; d[o + 4] = b.x; d[o + 5] = b.y; d[o + 6] = b.z; d[o + 7] = seed; d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2]; d[o + 11] = I; }
  private beam(x: number, y: number, z: number, ax: number, ay: number, az: number, r0: number, r1: number, r: number, g: number, b: number, soft: number) { const o = this.beams.next(); if (o < 0) return; const d = this.beams.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r0; d[o + 4] = ax; d[o + 5] = ay; d[o + 6] = az; d[o + 7] = r1; d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = soft; }
  /** Offer a light for this frame; the pool keeps the most visible ones. */
  private light(p: THREE.Vector3, up: THREE.Vector3 | null, h: number, r: number, g: number, b: number, k: number, rad: number) { const c = this.cand; if (c.n >= 48 || k <= 0.05) return; const o = c.n++ * 9, d = c.d; d[o] = p.x + (up ? up.x * h : 0); d[o + 1] = p.y + (up ? up.y * h : 0); d[o + 2] = p.z + (up ? up.z * h : 0); d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = k; d[o + 7] = rad; }

  private emit(i: number, c: VehicleState, f: CarFx, tier: number, drifting: boolean, over: boolean) {
    const dt = this.dt, t = this.t, me = c.info.isPlayer, q = me ? 1 : 0.55 * f.near, v = c.vel, wl = this.cars[i].anchors.wheels, n = f.nrm, sp = Math.abs(c.speed), wet = clamp01(Math.max(this.engine.roadWet, this.race!.track.flagsAt(c.s) & TrackFlag.Wet ? 0.85 : 0));
    const side = Math.sign(c.slip) || c.drift || 1;
    if (drifting && over) {
      const tc = TIER[tier];
      // sparks fan out behind the loaded wheels, tinted by tier
      f.spark += dt * q * (28 + 55 * tier + 90 * f.tierFlash); while (f.spark > 1) { f.spark--; const w = wl[rnd() < 0.5 ? 2 : 3], k = 0.45 + 0.4 * rnd(), out = side * (1 + 5 * rnd()), u = 0.8 + 3.6 * rnd() * rnd(), I = tier ? 11 : 6; this.sparks.put(w.x, w.y, w.z, t - rnd() * dt, v.x * k + f.right.x * out + n.x * u, v.y * k + f.right.y * out + n.y * u, v.z * k + f.right.z * out + n.z * u, 0.18 + 0.42 * rnd(), tc[0] * I, tc[1] * I, tc[2] * I, 0.009 + 0.010 * rnd(), 1, tier ? 0.05 : 0.9, 0.9, 10, n.x, n.y, n.z, 0.05); }
      f.smoke += dt * q * (wet > 0.3 ? 10 : 34) * clamp01(sp / 40); while (f.smoke > 1) { f.smoke--; const w = wl[rnd() < 0.5 ? 2 : 3], k = 0.30 + 0.3 * rnd(), out = side * 2.4 * rnd(), j = rnd() * dt; this.puff(w.x - v.x * j + n.x * 0.12, w.y - v.y * j + n.y * 0.12, w.z - v.z * j + n.z * 0.12, v.x * k + f.right.x * out + n.x * 0.9, v.y * k + f.right.y * out + n.y * 0.9, v.z * k + f.right.z * out + n.z * 0.9, 0.55 + 0.6 * rnd(), 0.72, 0.72, 0.74, 0.22, 1.5 + rnd(), 0, 1.8, -0.7, n, 0.26); }
    }
    // rooster tails: a fine sheet close to the tyre plus bright droplets
    if (wet > 0.08 && c.grounded && over && sp > 22) {
      const k = wet * clamp01((sp - 22) / 50); f.spray += dt * q * 62 * k;
      while (f.spray > 1) { f.spray--; const w = wl[rnd() < 0.5 ? 2 : 3], a = 0.42 + 0.30 * rnd(), j = rnd() * dt, l = rs() * 1.4, u = 1.6 + 2.6 * rnd(); this.puff(w.x - v.x * j + n.x * 0.1, w.y - v.y * j + n.y * 0.1, w.z - v.z * j + n.z * 0.1, v.x * a + f.right.x * l + n.x * u, v.y * a + f.right.y * l + n.y * u, v.z * a + f.right.z * l + n.z * u, 0.45 + 0.45 * rnd(), 0.78, 0.82, 0.88, 0.18, 1.7 + 0.9 * rnd(), 0, 1.6, 3.0, n, (me ? 0.15 : 0.24) * (0.5 + 0.5 * k)); }
      const m = q * 80 * k * dt; for (let z = Math.floor(m + rnd()); z > 0; z--) { const w = wl[2 + (z & 1)], a = 0.55 + 0.3 * rnd(), l = rs() * 1.8, u = 1.5 + 3.5 * rnd(), g = 0.35 + 0.5 * rnd(); this.sparks.put(w.x, w.y, w.z, t - rnd() * dt, v.x * a + f.right.x * l + n.x * u, v.y * a + f.right.y * l + n.y * u, v.z * a + f.right.z * l + n.z * u, 0.25 + 0.3 * rnd(), g * (0.4 + f.glow.r), g * (0.4 + f.glow.g), g * (0.45 + f.glow.b), 0.006 + 0.005 * rnd(), 1, 0, 0.8, 11, n.x, n.y, n.z, 0.05); }
    }
    if (c.boostVis > 0.25) { f.haze += dt * 26 * q; while (f.haze > 1) { f.haze--; const e = this.cars[i].anchors.exhausts, p = e[Math.floor(rnd() * e.length)] ?? c.pos; this.distort.put(p.x + f.fwd.x * -0.6, p.y + f.fwd.y * -0.6 + 0.1, p.z + f.fwd.z * -0.6, t, v.x * 0.85, v.y * 0.85, v.z * 0.85, 0.32, c.boostVis, 0, 0, 0.5, 1.0, 0, 0.01, 0, 0, 1, 0, 1); }
      f.spark += dt * q * 26 * c.boostVis; if (!drifting) while (f.spark > 1) { f.spark--; const e = this.cars[i].anchors.exhausts, p = e[Math.floor(rnd() * e.length)] ?? c.pos, k = 0.55 + 0.25 * rnd(), I = 7, B = f.boostCol; this.sparks.put(p.x, p.y, p.z, t - rnd() * dt, v.x * k + rs() * 1.6, v.y * k + rs() * 1.6, v.z * k + rs() * 1.6, 0.15 + 0.3 * rnd(), B[0] * I, B[1] * I, B[2] * I, 0.008 + 0.008 * rnd(), 1, 0.15, 0.8, 3, n.x, n.y, n.z, 0.4); } }
    if (f.comet > 0.3) { f.fire += dt * 70 * Math.max(0.6, q); while (f.fire > 1) { f.fire--; this.local(c, rs() * 0.9, 0.3 + rnd() * 0.7, 1.7 + rnd() * 1.0, _a); const k = 0.62 + 0.2 * rnd(); this.puff(_a.x, _a.y, _a.z, v.x * k + rs(), v.y * k + rs() + 0.6, v.z * k + rs(), 0.30 + 0.40 * rnd(), 0.07, 0.06, 0.055, 0.28, 1.0, 0.42 + 0.30 * rnd(), 1.2, -2.5, f.up, 0.6); if (rnd() < 0.8) this.sparks.put(_a.x, _a.y, _a.z, t, v.x * k + rs() * 5, v.y * k + rs() * 4 + 2, v.z * k + rs() * 5, 0.5 + 0.6 * rnd(), 9, 4, 1.2, 0.016, 1, 1, 0.7, 6, n.x, n.y, n.z, 0.6); } }
    // hard compressions make the floor touch down
    if (c.grounded && over && sp > 60 && c.heave < -0.045 && rnd() < dt * 30 * q) { this.local(c, rs() * 0.7, 0.03, 1.6, _a); this.sparkBurst(_a, v, 0.85, 6, 3.2, FIRE, 1, 0.45, n, 0.010); }
  }

  private weapons(race: RaceState, cam: THREE.Vector3) {
    const t = this.t, dt = this.dt;
    for (let i = 0; i < race.missiles.length; i++) {
      const m = race.missiles[i], a = m.alive, slot = 16 + (i % 6) * 2; if (!a) { if (i < 6 || this.missileOn[i]) { this.missileOn[i] = 0; } continue; }
      this.missileOn[i] = 1; _f.set(0, 0, -1).applyQuaternion(m.quat); _u.set(0, 1, 0).applyQuaternion(m.quat); _r.crossVectors(_f, _u); _q.setFromAxisAngle(_f, t * 7); _q2.copy(_q).multiply(m.quat); _m.compose(m.pos, _q2, _big); this.missiles.add(_m, 9, 1.6, 0.5);
      _a.copy(m.pos).addScaledVector(_f, -0.85); for (let k = 0; k < 2; k++) { const an = t * 26 + k * Math.PI; _c.set(_a.x + (_r.x * Math.cos(an) + _u.x * Math.sin(an)) * 0.16, _a.y + (_r.y * Math.cos(an) + _u.y * Math.sin(an)) * 0.16, _a.z + (_r.z * Math.cos(an) + _u.z * Math.sin(an)) * 0.16); this.tails.set(slot + k, t, _c, X, 0.045, MISSILE, 5.5); }
      this.light(m.pos, _u, 0.1, 1.0, 0.30, 0.08, 17, 13); const d = m.pos.distanceTo(cam); if (dt > 0 && d < 200) {
        const V = (m as unknown as { V?: number }).V ?? 110; this.glow.put(_a.x, _a.y, _a.z, t, _f.x * V, _f.y * V, _f.z * V, 0.05, 10, 3.6, 0.9, 0.30, 0.25, 0.8, 0.01, 0, 0, 1, 0, 0);
        this.missileAcc[i] += dt * 90; while (this.missileAcc[i] > 1) { this.missileAcc[i]--; const j = rnd() * dt * V; this.puff(_a.x - _f.x * j, _a.y - _f.y * j, _a.z - _f.z * j, _f.x * V * 0.25 + rs() * 0.5, _f.y * V * 0.25 + rs() * 0.5, _f.z * V * 0.25 + rs() * 0.5, 0.7 + 0.5 * rnd(), 0.42, 0.40, 0.40, 0.12, 0.75, rnd() < 0.5 ? 0.55 : 0, 3, -0.4, _u, 0.42); if (rnd() < 0.5) this.sparks.put(_a.x, _a.y, _a.z, t, _f.x * V * 0.5 + rs() * 3, _f.y * V * 0.5 + rs() * 3, _f.z * V * 0.5 + rs() * 3, 0.25 + 0.3 * rnd(), 9, 4, 1.4, 0.010, 1, 1, 0.8, 8, _u.x, _u.y, _u.z, 0.8); } }
    }
    // ribbons of missiles that are gone keep fading; their slots must still be written
    for (let k = 0; k < 6; k++) { let live = false; for (let i = k; i < race.missiles.length; i += 6) live ||= race.missiles[i].alive; if (!live) { const m = race.missiles[k]?.pos ?? _zero; this.tails.set(16 + k * 2, t, m, X, 0.04, MISSILE, 0); this.tails.set(17 + k * 2, t, m, X, 0.04, MISSILE, 0); } }
    for (const m of race.mines) {
      if (!m.alive) continue; const d = m.pos.distanceToSquared(cam); if (d > 260 * 260) continue; const p = m.armed ? 0.5 + 0.5 * Math.sin(m.age * 9) : 1, grow = Math.min(1, m.age * 4); _q.setFromUnitVectors(_y, m.up); _q2.setFromAxisAngle(_y, m.age * 1.6); _q.multiply(_q2); _v.setScalar(grow * 1.25); _m.compose(m.pos, _q, _v); this.mines.add(_m, m.armed ? 7 * p + 1.0 : 3, m.armed ? 0.5 * p + 0.12 : 3, m.armed ? 0.25 * p + 0.06 : 3.2);
      if (d < 90 * 90) { this.light(m.pos, m.up, 0.6, ALARM[0], ALARM[1], ALARM[2], 6 * p, 6); if (m.armed) for (let k = 0; k < 4; k++) { const a = Math.floor(t * 14 + k * 1.7), h = Math.sin((a + k * 7.7 + m.id * 3.1) * 127.1) * 43758.5, an = (h - Math.floor(h)) * TAU, r = k < 3 ? 1.3 : 0.55; _a.copy(m.pos).addScaledVector(m.up, 0.36); _c.set(Math.cos(an) * r, k < 3 ? 0.03 : 0.6, Math.sin(an) * r).applyQuaternion(_q).add(m.pos); this.arc(_a, _c, 0.013, [1.0, 0.22, 0.16], 8, k + a); } }
    }
    // EMP curtains
    const T = race.track, e = this.emp; let any = false;
    for (let k = 0; k < 4; k++) { const m = race.emps[k], base = k * 82, alive = m && m.alive && m.age < 3; if (!alive) { for (let i = 0; i < 82; i++) e.uv[(base + i) * 4 + 3] = 0; continue; }
      any = true; const fr = this.frame!; T.frameAt(m.s, fr); const w = fr.width, fade = Math.min(1, m.age * 5) * clamp01((3 - m.age) * 2.5), H = 5.2; for (let i = 0; i < 41; i++) { const x = (i / 40 - 0.5) * w, ed = Math.abs(fr.curl) * w > 6 ? 5 : Math.min(i, 40 - i) / 40 * w; for (let j = 0; j < 2; j++) { T.toWorld(m.s, x, j * H * (Math.abs(fr.curl) * w > 2 ? 0.5 : 1), _a); const o = base + i * 2 + j; e.pos[o * 3] = _a.x; e.pos[o * 3 + 1] = _a.y; e.pos[o * 3 + 2] = _a.z; e.uv[o * 4] = x + m.age * 3; e.uv[o * 4 + 1] = j; e.uv[o * 4 + 2] = ed; e.uv[o * 4 + 3] = fade; } }
      T.toWorld(m.s, 0, 1.8, _a); this.light(_a, null, 0, ELEC[0], ELEC[1], ELEC[2], 42 * fade * (0.7 + 0.5 * rnd()), 26); if (dt > 0 && _a.distanceTo(cam) < 160) for (let i = 0; i < 5; i++) { T.toWorld(m.s, rs() * w * 0.5, 0.1, _b, _c); this.sparks.put(_b.x, _b.y, _b.z, t, fr.t.x * 120 + rs() * 8, fr.t.y * 120 + rnd() * 9, fr.t.z * 120 + rs() * 8, 0.3 + 0.3 * rnd(), 2.6, 5, 10, 0.014, 1, 0, 0.8, 8, _c.x, _c.y, _c.z, 0.1); } }
    e.mesh.visible = any; if (any) { e.geo.attributes.position.needsUpdate = true; e.geo.attributes.aUv.needsUpdate = true; }
  }

  /** Start-light beams and the finish celebration. */
  private stage(race: RaceState, cam: THREE.Vector3) {
    const T = race.track, f = this.frame!, dt = this.dt; this.lampT += dt;
    const go = this.lampStage === 4, k = go ? clamp01(1 - this.lampT / 1.8) : 1;
    if (this.lampStage > 0 && k > 0) for (let i = 0; i < 3; i++) { const lit = go || i < this.lampStage, s = T.wrap(race.track.startS + 5 + i * 7); T.frameAt(s, f); const pop = lit ? (go || i === this.lampStage - 1 ? Math.exp(-this.lampT * 6) * 1.6 : 0) + 1 : 0; const c: RGB = go ? [0.10, 1.0, 0.42] : i === 2 ? [1.0, 0.50, 0.06] : [1.0, 0.09, 0.04], I = pop * k * (go ? 1.7 : 1.15); if (I <= 0) continue;
      for (const sd of [-1, 1]) { T.toWorld(s, sd * (f.width * 0.5 + 0.6), 0.5, _a); const lean = go ? this.lampT * 0.9 : 0.10, h = 26; this.beam(_a.x, _a.y, _a.z, (f.u.x + f.r.x * sd * lean) * h, (f.u.y + f.r.y * sd * lean) * h, (f.u.z + f.r.z * sd * lean) * h, 0.22, 2.0, c[0] * I * 1.6, c[1] * I * 1.6, c[2] * I * 1.6, 1); if (i === 1 || go) this.light(_a, f.u, 1.4, c[0], c[1], c[2], 20 * I, 22); } }
    if (this.party > 0) {
      this.party -= dt; const c = race.cars[race.playerIndex], a = clamp01(this.party / 1.5), col: RGB[] = [[1.0, 0.66, 0.24], [0.25, 0.75, 0.95], [1.0, 0.25, 0.22]];
      for (let i = 0; i < 6; i++) { const s = T.wrap(race.track.startS + i * 26 - 10); for (const sd of [-1, 1]) { T.frameAt(s, f); T.toWorld(s, sd * (f.width * 0.5 + 1.5), 0.3, _a); const sw = Math.sin(this.t * 1.7 + i * 1.1) * 0.5, q = col[(i + (sd > 0 ? 1 : 0)) % 3], I = 1.0 * a; this.beam(_a.x, _a.y, _a.z, (f.u.x + f.t.x * sw - f.r.x * sd * 0.25) * 45, (f.u.y + f.t.y * sw) * 45, (f.u.z + f.t.z * sw - f.r.z * sd * 0.25) * 45, 0.25, 3.2, q[0] * I, q[1] * I, q[2] * I, 1); } }
      this.partyAcc += dt; if (this.partyAcc > 0.34 && this.party > 1) { this.partyAcc = 0; const s = T.wrap(c.s + 70 + 130 * rnd()); T.frameAt(s, f); T.toWorld(s, rs() * 34, 22 + 20 * rnd(), _a); const q = col[Math.floor(rnd() * 3)]; this.sparkBurst(_a, null, 0, 90, 24, q, 0, 1.6, _y, 0.05); this.sparkBurst(_a, null, 0, 30, 10, [1, 0.9, 0.7], 0, 1.2, _y, 0.04); this.glow.put(_a.x, _a.y, _a.z, this.t, 0, 0, 0, 0.3, q[0] * 14, q[1] * 14, q[2] * 14, 2, 7, 1.8, 0.01, 0, 0, 1, 0, 0); this.flash(_a, null, q, 60, 60, 0.4); if (rnd() < 0.6) this.confetti(60, 40); }
    }
    void cam;
  }

  /** Weather, wind streaks, slipstream, rain splashes. */
  private air(race: RaceState, cam: THREE.Vector3) {
    const W = this.weather, w = this.engine.weather, dt = this.dt, u = W.mat.uniforms, sf = this.engine.shared.uSpeedFx.value as number, c = race.cars[race.playerIndex];
    const kind = w.rain > 0.01 ? 0 : w.snow > 0.01 ? 1 : w.dust > 0.01 ? 2 : w.embers > 0.01 ? 3 : -1, a = Math.max(w.rain, w.snow, w.dust, w.embers); W.mesh.visible = kind >= 0;
    if (kind >= 0) { const vel = u.uVel.value as THREE.Vector3; if (kind === 0) vel.set(2.2, -21, 1.0); else if (kind === 1) vel.set(1.2, -2.0, 0.6); else if (kind === 2) vel.set(2.6, 0.12, 1.2); else vel.set(1.0, 1.5, 0.5); W.off.addScaledVector(vel, dt); const o = u.uOff.value as THREE.Vector3; o.copy(W.off); const n = Math.round(W.max * (kind === 0 ? 1 : kind === 1 ? 0.75 : 0.35)); (u.uW.value as THREE.Vector4).set(kind, kind === 0 ? 46 : 60, a, kind === 0 ? 0.017 : 0.010); (u.uFwd.value as THREE.Vector3).copy(this.camFwd); W.geo.instanceCount = Math.max(1, Math.round(n * Math.min(1, a + 0.02))); (u.uW.value as THREE.Vector4).z = 1.01; }
    const wu = this.wind.mat.uniforms, amt = clamp01((sf - 0.35) / 0.65) * 0.75 + c.boostVis * 0.45; this.wind.mesh.visible = amt > 0.02; if (amt > 0.02) { (wu.uW.value as THREE.Vector4).set(4, 34, Math.min(1, amt), 0.026); (wu.uFwd.value as THREE.Vector3).copy(this.camFwd); }
    // slipstream tunnel towards the car ahead
    const s = clamp01(c.slipstream * 1.3); this.slipK += (s - this.slipK) * (1 - Math.exp(-dt / 0.15)); this.slip.visible = this.slipK > 0.03; if (this.slip.visible) { let L = 14; for (const o of race.cars) if (o !== c) { const d = race.track.delta(c.s, o.s); if (d > 3 && d < 40) L = Math.min(Math.max(L === 14 ? d : Math.min(L, d), 6), 40); } const m = this.slip.material as THREE.ShaderMaterial; (m.uniforms.uM.value as THREE.Matrix4).compose(c.pos, c.quat, _one); (m.uniforms.uS.value as THREE.Vector4).set(this.slipK, L, 0, 0); }
    if (kind === 0 && dt > 0) { const T = race.track, f = this.frame!; this.splashAcc += dt * 620 * w.rain * (this.engine.quality === 'low' ? 0.3 : 1); if (this.splashAcc > 24) this.splashAcc = 24; const lead = c.speed * 0.12; while (this.splashAcc > 1) { this.splashAcc--; const d = lead + 26 * rnd() * rnd() + 1, q = T.wrap(c.s - 5 + d); T.frameAt(q, f); if (f.flags & (TrackFlag.Gap | TrackFlag.Tunnel)) continue; T.toWorld(q, rs() * f.width * 0.5, 0.01, _a, _b); if (_b.y < 0.3) continue; const I = 0.10 + 0.5 * (this.engine.block.data[F.sky] + 0.02); this.glow.put(_a.x, _a.y, _a.z, this.t, 0, 0, 0, 0.16 + 0.08 * rnd(), I, I * 1.05, I * 1.12, 0.05, 0.08, 0.7, 0.01, 0, _b.x, _b.y, _b.z, 5); } }
    void cam;
  }

  private lights(cam: THREE.Vector3) {
    const c = this.cand, dt = this.dt, slots = this.engine.fxLights;
    for (const f of this.flashes) { if (f.life <= 0 || f.t >= f.life) continue; const a = 1 - f.t / f.life; _a.set(f.x, f.y, f.z); this.light(_a, null, 0, f.r, f.g, f.b, f.k * a * a, f.rad); f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; }
    for (let i = 0; i < c.n; i++) { const o = i * 9, d = c.d, dx = d[o] - cam.x, dy = d[o + 1] - cam.y, dz = d[o + 2] - cam.z; d[o + 8] = d[o + 6] * d[o + 7] / (12 + Math.sqrt(dx * dx + dy * dy + dz * dz)); c.used[i] = 0; }
    for (let s = 0; s < slots.length; s++) { let b = -1, bv = 0; for (let i = 0; i < c.n; i++) if (!c.used[i] && c.d[i * 9 + 8] > bv) { bv = c.d[i * 9 + 8]; b = i; } const l = slots[s]; if (b < 0) { l.intensity = 0; continue; } c.used[b] = 1; const o = b * 9, d = c.d; l.pos.set(d[o], d[o + 1], d[o + 2]); l.color.setRGB(d[o + 3], d[o + 4], d[o + 5]); l.intensity = d[o + 6]; l.radius = d[o + 7]; }
  }

  dispose() {
    this.off.forEach((f) => f()); this.off.length = 0; const e = this.engine; e.noReflect.delete(this.group); e.distort.remove(this.distort.mesh); e.distortActive = false; const wi = e.warmers.indexOf(this.warm); if (wi >= 0) e.warmers.splice(wi, 1);
    for (let i = 0; i < AG_CARS; i++) e.block.data[F.carPos + i * 4 + 3] = 100; for (const l of e.fxLights) l.intensity = 0;
    for (const m of [...this.meshes(), this.distort.mesh]) m.geometry.dispose(); this.missiles.mesh.dispose(); this.mines.mesh.dispose(); this.drones.mesh.dispose(); this.mats.forEach((m) => m.dispose()); this.race = null;
  }
}

const X = new THREE.Vector3(1, 0, 0), _tail = new Float32Array(3);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _v = new THREE.Vector3(), _cam = new THREE.Vector3(), _zero = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1), _big = new THREE.Vector3(1.25, 1.25, 1.25), _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();

/** Hologram look for ghost cars and projections: rim light, scan lines, a rolling band. Shares time and fog with the pipeline. */
export function createHologramMaterial(color: THREE.ColorRepresentation = '#8fd0ff', amount = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ ...PREMULT, side: THREE.FrontSide, vertexShader: G.HOLO_VERT, fragmentShader: G.HOLO_FRAG, uniforms: { uColor: { value: new THREE.Color(color) }, uAmount: { value: amount } } });
}

/**
 * Turns a whole car into a hologram (ghost car). A depth-only copy of every mesh is drawn first, so exactly one layer of light
 * shows however complex the model is, and motion blur knows where the car is. A blown-up copy of the back faces then leaves an
 * outline round the whole car. Also pass the object to `engine.setMovers`, or it is blurred like the road behind it. Returns the
 * materials to dispose; all share one `uAmount`.
 */
export function makeHologram(root: THREE.Object3D, color: THREE.ColorRepresentation = '#8fd0ff', amount = 1): THREE.Material[] {
  const holo = createHologramMaterial(color, amount), depth = new THREE.ShaderMaterial({ name: 'hologram-depth', transparent: true, colorWrite: false, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, vertexShader: G.HOLO_VERT, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' }) /* same vertex shader: equal depths */, list: THREE.Mesh[] = [];
  const line = new THREE.ShaderMaterial({ ...PREMULT, name: 'hologram-line', side: THREE.BackSide, depthWrite: true, defines: { OUTLINE: 1 }, vertexShader: G.HOLO_VERT, fragmentShader: G.HOLO_FRAG, uniforms: holo.uniforms });
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) list.push(m); });
  for (const m of list) {
    const mat = Array.isArray(m.material) ? m.material[0] : m.material; m.castShadow = m.receiveShadow = false;
    if (mat.blending !== THREE.NormalBlending && mat.transparent) { m.layers.mask = 0; continue; } // flames and light pools: a ghost has none (hidden by layer, cars toggle `visible`)
    const pre = m.clone(false) as THREE.Mesh; pre.material = depth; pre.renderOrder = 4; pre.name = `${m.name}-depth`; m.parent!.add(pre);
    const rim = m.clone(false) as THREE.Mesh; rim.material = line; rim.renderOrder = 4.5; rim.name = `${m.name}-line`; m.parent!.add(rim);
    m.material = holo; m.renderOrder = 5;
  }
  return [holo, depth, line];
}
