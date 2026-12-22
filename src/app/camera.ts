/** All in-race cameras. The chase camera lives in track space, so it follows loops, walls and tubes without ever clipping the road. */
import * as THREE from 'three';
import { TrackFlag, type CameraRigState, type TrackFrame } from '../core/types';
import { clamp, clamp01, createRng, damp, lerp, smoothstep, wrapPi } from '../core/math';
import type { Race } from '../sim/race';
import type { TrackRuntimeEx } from '../sim/track';
import type { Car } from '../sim/vehicle';
import type { FreeCam } from './input';

export type CamMode = 'chase' | 'far' | 'hood' | 'cine' | 'top' | 'free' | 'intro' | 'finish';
export interface RigSettings { fov: number; shake: number; lookBack: boolean }

const UP = new THREE.Vector3(0, 1, 0);
const co: [number, number] = [0, 0];
const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), r = new THREE.Vector3(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), e = new THREE.Euler();

interface Shot { kind: 'side' | 'crane' | 'drone' | 'front' | 'orbit' | 'low'; s: number; x: number; h: number; t: number; dur: number; sd: number; /** seconds without a clear view of the car */ blind: number }

export class CameraRig {
  readonly state: CameraRigState = { camera: new THREE.PerspectiveCamera(62, 16 / 9, 0.12, 9000), speedFx: 0, focus: new THREE.Vector3() };
  mode: CamMode = 'chase';
  /** Free camera pose; kept in the camera itself. */
  freeRoll = 0; baseRoll = 0; freeFov = 45;
  introT = 0; introDur = 6.4;
  private f: TrackFrame; private yaw = 0; private x = 0; private hh = 0; private dist = 8; private fov = 62; private up = new THREE.Vector3(0, 1, 0);
  private trauma = 0; private dip = 0; private dipV = 0; private t = 0; private fresh = true; private lastS = 0; private lastX = 0; private back = 0;
  private shot: Shot | null = null; private rng = createRng(7); private look = new THREE.Vector3(); private probe = new THREE.Vector3(); private finishT = 0; private boostPull = 0; private fyaw = 0; private fpitch = 0; private heroes: number[] = [];
  private latSm = 0; private punchX = 0; private punchV = 0; private fallT = 0; private fallSide = 1;

  constructor(private track: TrackRuntimeEx, seed = 7) {
    this.f = track.makeFrame(); this.rng = createRng(seed);
    const z = track.features.zones;
    this.heroes = z.filter((k) => k.kind === 'custom' && k.tag === 'hero').map((k) => (k.s0 + k.s1) / 2);
    if (this.heroes.length < 2) for (const kind of ['gap', 'grav', 'glass', 'tunnel'] as const) { const k = z.find((w) => w.kind === kind); if (k) this.heroes.push(k.s0 - 30); }
    while (this.heroes.length < 2) this.heroes.push(track.startS + track.length * (0.3 + 0.3 * this.heroes.length));
  }

  /** Forget all lag: next update starts settled. */
  snap() { this.fresh = true; this.shot = null; }
  setMode(mode: CamMode) { if (mode === this.mode) return; this.mode = mode; this.finishT = 0; this.fresh = true; this.shot = null; if (mode === 'free') this.grabFree(); }
  /** Boost: the car leaps away from the lens, then the lens catches up with a little overshoot. */
  punch(v: number) { this.punchV += v * 13; }
  /** 0..1 impact. */
  kick(v: number) { this.trauma = Math.min(1, this.trauma + v); }
  land(force: number) { this.dipV -= Math.min(3.4, force * 0.14); this.kick(clamp01((force - 10) / 50) * 0.5); }

  update(dt: number, race: Race, index: number, set: RigSettings) {
    const c = race.cars[index], cam = this.state.camera, v = c.view, top = c.p.top;
    this.t += dt;
    if (Math.abs(this.track.delta(this.lastS, v.s)) > 60 + Math.abs(v.V) * dt * 2) this.fresh = true;
    this.lastS = v.s;
    const drop = c.falling && c.respawnStage !== 2 && (this.mode === 'chase' || this.mode === 'far' || this.mode === 'hood');
    if (!drop && this.fallT > 0) { this.fallT = 0; this.fresh = true; } // the rescue drone has the car: cut, do not fly there
    const k = clamp01(v.V / top);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    this.dipV += (-this.dip * 150 - this.dipV * 15) * dt; this.dip += this.dipV * dt;
    this.punchV += (-this.punchX * 85 - this.punchV * 12) * dt; this.punchX = clamp(this.punchX + this.punchV * dt, -0.6, 1.4);
    this.state.focus.copy(c.pos).addScaledVector(n.set(0, 1, 0).applyQuaternion(c.quat), 0.5);
    let fx = smoothstep(0.55, 1.1, v.V / top) * 0.75 + c.boostVis * 0.35 + c.slipstream * 0.12;
    if (drop) { this.fall(dt, c); fx = 0; } else switch (this.mode) {
      case 'chase': case 'far': this.chase(dt, c, k, set); break;
      case 'hood': this.hood(dt, c, k, set); break;
      case 'cine': this.cine(dt, race, c); fx *= 0.45; break;
      case 'intro': this.intro(dt, race, c, set); fx = 0; break;
      case 'finish': this.finish(dt, c); fx *= 0.35; break;
      case 'top': this.track.frameAt(v.s, this.f); cam.position.copy(c.pos).addScaledVector(UP, 150); cam.up.copy(this.f.t).setY(0).normalize(); cam.lookAt(c.pos); cam.fov = 45; fx = 0; break;
      case 'free': fx = 0; break;
    }
    this.state.speedFx = clamp01(fx);
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.fresh = false;
  }

  /** Smooth pseudo-random in -1..1 for shake. */
  private noise(i: number, f: number) { const t = this.t * f; return Math.sin(t * 1.0 + i * 12.9) * 0.5 + Math.sin(t * 1.73 + i * 78.2) * 0.3 + Math.sin(t * 2.91 + i * 37.7) * 0.2; }

  private chase(dt: number, c: Car, k: number, set: RigSettings) {
    const { track, f } = this, cam = this.state.camera, v = c.view, far = this.mode === 'far', fresh = this.fresh;
    const w = track.widthAt(v.s), tube = track.isTube(v.s);
    // x wraps in tubes: keep the lagged value on the same turn
    if (tube && Math.abs(v.x - this.lastX) > w * 0.6) this.x += Math.sign(v.x - this.lastX) * w;
    this.lastX = v.x;
    const beta = wrapPi(v.yaw - v.phi), stun = c.stunTime > 0 || c.respawnTime > 0;
    const yawT = stun ? 0 : v.phi * 0.8 + beta * (c.drift ? 0.08 : 0.3); // in a slide it keeps to the direction of travel, so the nose angle shows
    this.yaw = fresh ? yawT : this.yaw + wrapPi(yawT - this.yaw) * damp(6.5, dt);
    this.x = fresh ? v.x : this.x + (v.x - this.x) * damp(11, dt);
    this.hh = fresh ? v.h : this.hh + (v.h - this.hh) * damp(v.h > this.hh ? 7 : 10, dt);
    this.boostPull = fresh ? 0 : this.boostPull + (c.boostVis - this.boostPull) * damp(c.boostTime > 0 ? 5 : 2.2, dt);
    // cruising: back and high enough to read the road. Flat out: lower and closer, while the wider lens keeps the whole car in the picture
    const size = c.spec.size, kk = k * k, tall = size[1] - 1.13, long = (size[2] - 4.9) * 0.5;
    const D = (far ? 10.4 : 7.4) + long + tall * 0.6 - (far ? 0.4 : 0.95) * kk + this.boostPull * (far ? 1.2 : 0.8) + this.punchX * 1.3 + (c.longG < -20 ? -0.35 : 0);
    this.dist = fresh ? D : this.dist + (D - this.dist) * damp(this.punchX > 0.05 ? 12 : 4, dt);
    const H = (far ? 4.0 : 2.85) + tall * 0.8 - (far ? 0.4 : 0.62) * kk + this.dip;
    this.back = set.lookBack ? 1 : 0;
    const flip = this.back ? -1 : 1, dist = this.dist * (this.back ? 0.95 : 1);
    track.frameAt(v.s, f);
    const pitch = f.pitch, kap = f.kappa;
    const sc = v.s - flip * dist * Math.cos(this.yaw) / Math.max(0.4, 1 - kap * v.x), xc = this.x - flip * dist * Math.sin(this.yaw) * 0.85;
    let xcl = xc; if (!tube) { track.corridor(sc, v.x, co); xcl = clamp(xc, co[0] + 0.7, co[1] - 0.7); }
    track.toWorld(sc, xcl, Math.max(0.9, H + Math.max(-1, this.hh * 0.9)), a, n);
    // up: full roll in grav-lock, a bit calmer than the road on normal banking
    const grav = (f.flags & TrackFlag.Grav) !== 0 || n.y < 0.6;
    b.copy(n); if (!grav) b.lerp(UP, 0.22).normalize();
    if (fresh) this.up.copy(b); else this.up.lerp(b, damp(11, dt)).normalize();
    // look ahead along the road; tighter where the road bends vertically so the car stays in frame
    const A0 = far ? 24 : 17 + 0.11 * Math.abs(v.V), A = A0 / (1 + A0 * Math.abs(pitch) * 2.4 + A0 * Math.abs(kap) * 0.55);
    const lat = clamp(this.yaw, -0.6, 0.6) * A * 0.85;
    track.toWorld(v.s + flip * A, v.x * 0.55 + this.x * 0.45 + flip * lat, (far ? 0.8 : 1.15) + this.hh * 0.8, b);
    cam.position.copy(a); cam.up.copy(this.up); cam.lookAt(b);
    // lean into corners a touch
    this.latSm += ((c.latG / c.p.lat) - this.latSm) * damp(4, dt);
    cam.rotateZ(-this.latSm * 0.022 * flip);
    const narrow = clamp((1.5 - cam.aspect) / 0.6, 0, 1); // half a split screen, a phone held upright: a wider lens and the car nearer the middle
    const fovT = set.fov + 10 * k * k * k + this.boostPull * 9 + (far ? -3 : 0) - c.slipstream * 2.5 + narrow * 6;
    this.fov = fresh ? fovT : this.fov + (fovT - this.fov) * damp(5, dt); cam.fov = this.fov + this.punchX * 5;
    this.frame(c, far ? -0.2 : -0.24, far ? -0.42 : -0.46, 0.3 - narrow * 0.14, 0.47 + narrow * 0.3);
    this.shake(c, k, set.shake, 1);
  }

  /**
   * Composition: whatever the road does, the middle of the car stays between `hi` and `lo` (-1 = bottom edge, 1 = top edge) and within
   * ±`side` of the centre. Inside that window the aim is free to look into corners and up loops; towards the edges it is eased, not clipped.
   * However far the tail hangs out in a drift, the whole body stays within ±`body`: the speedometer and the position number live outside of that.
   */
  private frame(c: Car, hi: number, lo: number, side: number, body: number) {
    const cam = this.state.camera, th = Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5)), tw = th * cam.aspect;
    b.copy(c.pos).addScaledVector(n.set(0, 1, 0).applyQuaternion(c.trick ? cam.quaternion : c.quat), c.spec.size[1] * 0.5).sub(cam.position).applyQuaternion(q.copy(cam.quaternion).invert());
    const z = Math.max(0.5, -b.z), y = b.y / z / th, x = b.x / z / tw, mid = (hi + lo) / 2, half = (hi - lo) / 2;
    const ty = mid + half * Math.tanh((y - mid) / half); let tx = side * Math.tanh(x / side);
    let up1 = Math.atan(y * th) - Math.atan(ty * th);
    // tight loops bring tall cars close: the bottom of the near end keeps clear of the lower edge too
    b.set(0, 0, (this.back ? -0.5 : 0.5) * c.spec.size[2]).applyQuaternion(c.quat).add(c.pos).sub(cam.position).applyQuaternion(q);
    const low = Math.abs(n.set(1, 0, 0).applyQuaternion(c.quat).applyQuaternion(q).y) * c.spec.size[0] * 0.5; // the lower corner when car and camera roll differently
    const e1 = Math.atan(-0.93 * th) - (Math.atan((b.y - low) / Math.max(0.5, -b.z)) - up1); up1 -= 0.5 * (e1 + Math.sqrt(e1 * e1 + 4e-5));
    let l = 0, rr = 0; for (let i = 0; i < 4; i++) { b.set((i & 1 ? 0.5 : -0.5) * c.spec.size[0], 0.3, (i & 2 ? 0.5 : -0.5) * c.spec.size[2]).applyQuaternion(c.quat).add(c.pos).sub(cam.position).applyQuaternion(q); const o = b.x / Math.max(0.5, -b.z) / tw - x; l = Math.max(l, -o); rr = Math.max(rr, o); }
    const over = tx + rr - body, under = -tx + l - body; tx += 0.5 * (under + Math.sqrt(under * under + 4e-4) - over - Math.sqrt(over * over + 4e-4));
    cam.rotateX(up1); cam.rotateY(Math.atan(tx * tw) - Math.atan(x * tw));
  }

  /** Off the road: the camera follows a little way out, stays up at road height and watches the car drop. */
  private fall(dt: number, c: Car) {
    const { track } = this, cam = this.state.camera, v = c.view;
    if (this.fallT === 0) { this.look.copy(cam.position).add(a.set(0, 0, -12).applyQuaternion(cam.quaternion)); this.fallSide = Math.sign(v.x) || 1; }
    this.fallT += dt;
    // behind the car and well above it, higher than the signs along the edge: nothing between the lens and the car
    const w = track.widthAt(v.s) / 2, wide = Math.abs(v.x) > w * 0.7;
    track.toWorld(v.s - 8, wide ? v.x - this.fallSide * 3.5 : this.x * 0.5, 3.2 + 3.2 * smoothstep(0, 0.2, this.fallT) + 0.45 * Math.min(0, v.h), a, n);
    cam.position.lerp(a, damp(9, dt)); if (cam.position.distanceToSquared(a) > 900) cam.position.copy(a);
    this.look.lerp(c.pos, damp(14, dt)); this.up.lerp(UP, damp(4, dt)).normalize(); cam.up.copy(this.up); cam.lookAt(this.look);
    cam.fov += (46 - cam.fov) * damp(4, dt); this.fov = cam.fov;
  }

  private shake(c: Car, k: number, amount: number, scale: number) {
    const cam = this.state.camera, tr = this.trauma * this.trauma;
    const rough = (c.grounded ? smoothstep(0.75, 1.15, c.view.V / c.p.top) * 0.0016 : 0) + this.boostPull * 0.0022 + (c.wallT < 0.12 ? 0.004 + 0.014 * c.grind : 0) + c.slipstream * 0.0016;
    const s = amount * scale; if (s <= 0) return;
    cam.rotateX((this.noise(1, 38) * rough + this.noise(2, 24) * tr * 0.045) * s); cam.rotateY((this.noise(3, 33) * rough + this.noise(4, 21) * tr * 0.045) * s); cam.rotateZ((this.noise(5, 29) * rough * 0.7 + this.noise(6, 19) * tr * 0.06) * s);
    void k;
  }

  private hood(dt: number, c: Car, k: number, set: RigSettings) {
    const { track } = this, cam = this.state.camera, v = c.view, flip = set.lookBack ? -1 : 1;
    const H = Math.min(1.5, c.spec.size[1] * 1.0 + 0.1) + this.dip * 0.35, ahead = c.spec.size[2] * 0.2; // above the front of the cockpit: a strip of bonnet stays in view
    track.toWorld(v.s + ahead * Math.cos(v.yaw), v.x + ahead * Math.sin(v.yaw), v.h + H, a, n, r);
    track.frameAt(v.s, this.f);
    const yaw = v.yaw * 0.85 + v.phi * 0.15; this.yaw = this.fresh ? yaw : this.yaw + wrapPi(yaw - this.yaw) * damp(18, dt);
    // forward on the surface, a little of the bend ahead
    b.copy(this.f.t).multiplyScalar(Math.cos(this.yaw)).addScaledVector(r, Math.sin(this.yaw)).multiplyScalar(flip * 18).add(a);
    if (flip > 0) { track.toWorld(v.s + 18, v.x + Math.sin(this.yaw) * 18, v.h + H * 0.86, this.look); b.lerp(this.look, 0.55); }
    if (this.fresh) this.up.copy(n); else this.up.lerp(n, damp(20, dt)).normalize();
    cam.position.copy(a); cam.up.copy(this.up); cam.lookAt(b); cam.rotateZ(c.roll * 0.5);
    const fovT = set.fov + 8 + 9 * k * k + c.boostVis * 9; this.fov = this.fresh ? fovT : this.fov + (fovT - this.fov) * damp(6, dt); cam.fov = this.fov;
    this.boostPull = c.boostVis; this.shake(c, k, set.shake, 0.8);
  }

  // ── cinematic ──
  private nextShot(c: Car) {
    const { rng, track } = this, v = c.view, closed = track.isTube(v.s + Math.max(20, v.V) * 1.5) || (track.flagsAt(v.s + Math.max(20, v.V) * 1.5) & (TrackFlag.Tunnel | TrackFlag.Grav)) !== 0;
    const last = this.shot?.kind; let kind: Shot['kind'];
    do kind = closed ? rng.pick(['drone', 'front', 'orbit'] as const) : rng.pick(['side', 'side', 'low', 'crane', 'drone', 'front', 'orbit'] as const); while (kind === last && !(closed && rng() < 0.3));
    // trackside cameras stand on the edge of the road: scenery may come right up to the barrier. A few tries for one that sees the car coming.
    let s = 0, x = 0, h = 0, sd: 1 | -1 = 1;
    for (let k = 0; k < 6; k++) {
      sd = rng.sign() as 1 | -1; s = track.wrap(v.s + Math.max(18, v.V) * rng.range(1.0, 1.9)); const w = track.widthAt(s) / 2;
      x = sd * (kind === 'low' ? w - 1.1 : kind === 'crane' ? w - rng.range(0.6, 2.5) : w - rng.range(0.5, 1)); h = kind === 'low' ? 0.5 : kind === 'crane' ? rng.range(5.5, 9) : rng.range(1.5, 3);
      if (kind === 'drone' || kind === 'front' || kind === 'orbit' || this.sees(s, x, h, v.s, v.x)) break;
      if (k === 5) kind = 'drone';
    }
    this.shot = { kind, s, x, h, t: 0, dur: rng.range(3.6, 6), sd, blind: 0 }; this.look.copy(this.state.focus);
  }
  /** Is the road itself (a crest, a bank, a twist) between a camera at s1 and a car at s0? */
  private sees(s1: number, x1: number, h1: number, s0: number, x0: number): boolean {
    const { track } = this; track.toWorld(s1, x1, h1, a); track.toWorld(s0, x0, 1, b); const d = track.delta(s0, s1);
    for (let i = 1; i < 8; i++) {
      const u = i / 8; track.toWorld(s0 + d * u, 0, 0, r, n); this.probe.copy(b).lerp(a, u).sub(r); // height of the line of sight above the road there
      if (this.probe.dot(n) < 0.15) return false;
    }
    return true;
  }
  private cine(dt: number, race: Race, c: Car) {
    void race;
    const { track } = this, cam = this.state.camera, v = c.view;
    if (!this.shot) this.nextShot(c);
    let sh = this.shot!; sh.t += dt;
    const still = (k: Shot) => k.kind === 'side' || k.kind === 'crane' || k.kind === 'low'; let fixed = still(sh); const past = fixed ? track.delta(sh.s, v.s) : 0;
    if (sh.t > sh.dur + (fixed ? 4 : 0) || (fixed && past > (sh.kind === 'crane' ? 90 : 55)) || past < -400) { this.nextShot(c); sh = this.shot!; fixed = still(sh); }
    if (fixed && dt > 0) { sh.blind = this.sees(sh.s, sh.x, sh.h, v.s, v.x) ? 0 : sh.blind + dt; if (sh.blind > 0.35) { this.nextShot(c); sh = this.shot!; fixed = still(sh); } }
    const F = this.state.focus; this.look.lerp(F, damp(22, dt)); if (this.look.distanceToSquared(F) > 400) this.look.copy(F);
    cam.up.copy(UP);
    if (fixed) {
      track.toWorld(sh.s + (sh.kind === 'crane' ? sh.t * 2 : 0), sh.x, sh.h - (sh.kind === 'crane' ? sh.t * 0.6 : 0), cam.position, n); if (n.y < 0.7) cam.up.copy(n);
      const d = cam.position.distanceTo(F); cam.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan((sh.kind === 'crane' ? 7 : 4.6) / d)), 9, 62); cam.lookAt(this.look);
      cam.rotateZ(this.noise(1, 1.1) * 0.012); cam.rotateX(this.noise(2, 1.7) * 0.003);
    } else {
      const u = sh.t / sh.dur; let ang: number, D: number, H: number;
      if (sh.kind === 'drone') { ang = sh.sd * lerp(0.55, 0.15, u); D = lerp(9, 13, u); H = lerp(2.4, 4.6, u); }
      else if (sh.kind === 'front') { ang = Math.PI + sh.sd * lerp(0.5, 0.2, u); D = lerp(7.5, 6, u); H = lerp(0.9, 1.5, u); }
      else { ang = sh.sd * (0.9 + u * 1.5); D = 6.4; H = lerp(1.1, 2, u); }
      const ss = v.s - Math.cos(ang) * D, w = track.widthAt(ss) / 2 - 0.5, tube = track.isTube(v.s); let x = v.x + Math.sin(ang) * D; if (!tube) x = clamp(x, -w, w);
      track.toWorld(ss, x, H + v.h, a, n); cam.position.copy(a);
      this.up.lerp(n, this.fresh || sh.t < dt * 1.5 ? 1 : damp(8, dt)).normalize(); cam.up.copy(this.up);
      // aim beside the car for composition
      b.copy(F); cam.lookAt(b); cam.fov = sh.kind === 'front' ? 48 : 44;
    }
  }

  private intro(dt: number, race: Race, c: Car, set: RigSettings) {
    const { track } = this, cam = this.state.camera; this.introT += dt;
    const T = this.introDur, t = this.introT, d1 = T * 0.36, d2 = T * 0.7; cam.up.copy(UP);
    if (t < d2) {
      const i = t < d1 ? 0 : 1, u = i ? (t - d1) / (d2 - d1) : t / d1, s0 = this.heroes[i], s = s0 + lerp(-55, 60, u);
      const w = track.widthAt(s) / 2, sd = i ? -1 : 1;
      track.toWorld(s, sd * (w * 0.55), lerp(i ? 4.5 : 11, i ? 9 : 5.5, u), a, n); track.toWorld(s + 46, sd * w * -0.1, 3, b);
      cam.position.copy(a); if (n.y < 0.75) cam.up.copy(n); cam.lookAt(b); cam.rotateZ(sd * 0.05); cam.fov = 58;
    } else {
      const u = clamp01((t - d2) / (T - d2)), k = u * u * (3 - 2 * u), g = track.startS;
      track.toWorld(g + lerp(16, -2, k), lerp(-7, 5, k), lerp(1.3, 3.4, k), a, n); track.toWorld(g - lerp(8, 34, k), 0, 0.8, b);
      cam.position.copy(a); cam.lookAt(b); cam.fov = lerp(40, 52, k);
    }
    void race; void c; void set;
  }

  private finish(dt: number, c: Car) {
    const { track } = this, cam = this.state.camera, v = c.view; this.finishT += dt;
    const u = this.finishT, k = smoothstep(0, 2.2, u), ang = lerp(0.1, 2.5, k) + Math.max(0, u - 2.2) * 0.12, D = lerp(7, 7.6, k), H = lerp(2.4, 1.35, k);
    const s = v.s - Math.cos(ang) * D, w = track.widthAt(s) / 2 - 0.5, x = track.isTube(s) ? v.x + Math.sin(ang) * D : clamp(v.x + Math.sin(ang) * D, -w, w);
    track.toWorld(s, x, H + v.h, a, n); if (this.fresh) { cam.position.copy(a); this.up.copy(n); } else cam.position.copy(a);
    this.up.lerp(n, damp(8, dt)).normalize(); cam.up.copy(this.up); track.toWorld(v.s + 1.2, v.x * 0.9, v.h + 0.8, b); cam.lookAt(b);
    cam.fov += (46 - cam.fov) * damp(2, dt);
  }

  // ── free camera ──
  setFree(x: number, y: number, z: number, tx: number, ty: number, tz: number) { this.mode = 'free'; const cam = this.state.camera; cam.up.copy(UP); cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.fov = 50; this.grabFree(); }
  private grabFree() { const cam = this.state.camera; e.setFromQuaternion(cam.quaternion, 'YXZ'); this.fyaw = e.y; this.fpitch = e.x; this.freeRoll = this.baseRoll = e.z; this.freeFov = cam.fov; }
  flyFree(dt: number, k: FreeCam) {
    const cam = this.state.camera, sp = (k.fast ? 60 : 14) * dt;
    this.fyaw += k.yaw; this.fpitch = clamp(this.fpitch + k.pitch, -1.55, 1.55); this.freeFov = clamp(this.freeFov + k.zoom, 8, 110);
    cam.quaternion.setFromEuler(e.set(this.fpitch, this.fyaw, this.freeRoll, 'YXZ'));
    cam.position.add(a.set(k.x, 0, k.z).applyQuaternion(cam.quaternion).multiplyScalar(sp)).addScaledVector(UP, k.y * sp);
    cam.fov = this.freeFov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
void q; void m;
