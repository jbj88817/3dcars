/**
 * The car. Integrates in track space (s, x, h) so loops, walls and tubes are just road.
 *
 * Model: `V` is the speed along the velocity direction, `yaw` the heading against the road tangent, `beta` the angle between
 * nose and velocity (nose minus velocity). Gripping, the velocity chases the nose; drifting, the steering bends the
 * velocity directly and the nose hangs at a slide angle inside the corner.
 */
import * as THREE from 'three';
import { TrackFlag, type BoostKind, type CarSpec, type Difficulty, type EventBus, type RacerInfo, type Threats, type TrackFrame, type VehicleState } from '../core/types';
import { clamp, clamp01, damp, lerp, primeNumbers } from '../core/math';
import type { TrackRuntimeEx } from './track';
import { ACCEL_REF, BRAKE_REF, CLASS_TOP, FEEL, GRAVITY, gripScale, latScale, STEP, TOP_REF } from './tuning';

export interface CarParams { /** class speed */ cls: number; /** walls brake a slow class harder, or leaning on them would hardly cost anything there */ wall: number; top: number; accel: number; lat: number; response: number; charge: number; drift: number; mass: number; halfW: number; halfL: number; brake: number; /** grip and boost scale of the class */ ls: number; kIn: number; kOut: number; kYaw: number; kBeta: number }

export function carParams(spec: CarSpec, difficulty: Difficulty): CarParams {
  const st = spec.stats, cls = CLASS_TOP[difficulty], q = (v: number, a: number, b: number) => lerp(a, b, clamp(v, 0, 10) / 10);
  const ls = latScale(cls);
  const response = q(st.handling, 0.88, 1.14);
  return {
    cls, wall: Math.max(1, (TOP_REF / cls) ** 2), ls, kIn: damp(FEEL.steerIn * response, STEP), kOut: damp(FEEL.steerOut * response, STEP), kYaw: damp(FEEL.yawRate * response, STEP), kBeta: damp(9 * response, STEP), top: cls * q(st.speed, 0.972, 1.022), accel: ACCEL_REF * ls * q(st.accel, 0.8, 1.22), lat: 60 * ls * q(st.handling, 0.93, 1.08),
    response, charge: q(st.drift, 0.86, 1.16) * Math.max(1, (cls / TOP_REF) ** FEEL.classCharge), /* a faster class is through the same bend sooner */ drift: q(st.drift, 0.95, 1.05), mass: q(st.weight, 0.72, 1.35),
    halfW: spec.size[0] / 2, halfL: spec.size[2] / 2, brake: BRAKE_REF * ls,
  };
}

/** Live car: the public state plus what only the sim needs. */
export interface Car extends VehicleState {
  readonly p: CarParams;
  readonly spec: CarSpec;
  V: number; beta: number; omega: number; vh: number;
  steerS: number;
  /** Cosmetic nose offset, rad. */
  lead: number;
  boostMul: number;
  /** Extra top speed share: rubber band for AI. */
  band: number;
  /** Race time of the last weapon hit. */
  hitAt: number;
  driftHeld: boolean; hopT: number; /** last clear steer direction since the hop */ hopDir: number; driftArmed: boolean; driftTime: number; exitT: number;
  wallT: number; wallSide: number; scrapeEvt: number;
  invuln: number; spin: number; spinV: number;
  slipReady: number;
  trickT: number; trickDone: boolean; trickAngle: number;
  safeS: number; safeX: number; fallT: number; respawnStage: 0 | 1 | 2;
  rollV: number; pitchV: number; heaveV: number;
  airPitch: number; surfPitch: number; latG: number; longG: number;
  startRev: number; stall: number; grind: number; overheat: number; immune: number; falling: boolean; canTrick: boolean; threats: Threats;
  /** Charge kept for a linked drift and how long it keeps. */
  linkQ: number; linkT: number;
  /** Seconds a full charge has been held. */
  overT: number;
  /** Seconds since the last drift boost. */
  spool: number;
  maxLap: number; lapStart: number;
  /** previous sim state for interpolation */
  prev: Float64Array; cur: Float64Array;
  /** Interpolated track-space pose for the camera, written with pos and quat. `phi` = velocity direction. */
  view: { s: number; x: number; h: number; yaw: number; phi: number; V: number };
  autopilot: boolean;
  wrongT: number;
  stat: { wall: number; fall: number; hits: number; air: number; drift: number; tiers: [number, number, number]; pads: number; items: number; overtakes: number; scrape: number };
}

const CAR_INTS = ['drift', 'wallSide', 'respawnStage', 'trick', 'itemCount', 'photons', 'lap', 'rank', 'maxLap'];
export function createCar(info: RacerInfo, spec: CarSpec, difficulty: Difficulty): Car {
  const c: Car = {
    info, spec, p: carParams(spec, difficulty),
    s: 0, x: 0, h: 0, yaw: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(),
    speed: 0, slip: 0, topSpeed: 0,
    input: { throttle: 0, brake: 0, steer: 0, drift: false, item: false, lookBack: false, respawn: false },
    steerVis: 0, roll: 0, pitch: 0, heave: 0, wheelSpin: 0, grounded: true, airTime: 0, gravLock: 0,
    drift: 0, driftCharge: 0, boostTime: 0, boostKind: null, boostVis: 0, slipstream: 0, trick: 0,
    shieldTime: 0, stunTime: 0, empTime: 0, cometTime: 0, respawnTime: 0, item: null, itemCount: 0, itemRoll: 0, photons: 0,
    lap: 0, progress: 0, rank: 1, lapTimes: [], finished: false, finishTime: 0, wrongWay: false, threat: 0,
    V: 0, beta: 0, omega: 0, vh: 0, steerS: 0, lead: 0, boostMul: 1, band: 1, hitAt: -99,
    driftHeld: false, hopT: 0, hopDir: 0, driftArmed: false, driftTime: 0, exitT: 0, wallT: 9, wallSide: 0, scrapeEvt: 0,
    invuln: 0, spin: 0, spinV: 0, slipReady: 0, trickT: 0, trickDone: false, trickAngle: 0,
    safeS: 0, safeX: 0, fallT: 0, respawnStage: 0, rollV: 0, pitchV: 0, heaveV: 0, airPitch: 0, surfPitch: 0, latG: 0, longG: 0,
    startRev: 0, overheat: 0, stall: 0, grind: 0, immune: 0, falling: false, canTrick: false, linkQ: 0, linkT: 0, overT: 0, spool: 99, threats: { missile: 0, emp: 0, comet: 0, mine: 0, missileX: 0, cometX: 0, mineX: 0 }, maxLap: 0, lapStart: 0,
    prev: new Float64Array(POSE), cur: new Float64Array(POSE), view: { s: 0, x: 0, h: 0, yaw: 0, phi: 0, V: 0 }, autopilot: !info.isPlayer, wrongT: 0,
    stat: { wall: 0, fall: 0, hits: 0, air: 0, drift: 0, tiers: [0, 0, 0], pads: 0, items: 0, overtakes: 0, scrape: 0 },
  };
  primeNumbers(c.input); primeNumbers(c.threats); primeNumbers(c.view); primeNumbers(c.stat, ['wall', 'fall', 'hits', 'pads', 'items', 'overtakes']); c.boostKind = 'pad'; c.boostKind = null; c.item = 'surge'; c.item = null;
  return primeNumbers(c, CAR_INTS);
}

/** What a car needs to know about the world it is in. */
export interface World { track: TrackRuntimeEx; bus: EventBus; time: number; /** true once the lights are green */ live: boolean }

const F: TrackFrame = { s: 0, pos: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), width: 0, curl: 0, kappa: 0, pitch: 0, flags: 0 };
const co: [number, number] = [0, 0];
const n3 = new THREE.Vector3(), p3 = new THREE.Vector3(), r3 = new THREE.Vector3();

/** Speed a boost pulls towards; flattens out near the cap everybody shares. */
const boostTarget = (c: Car, top: number) => { const v = top * c.boostMul, knee = c.p.cls * FEEL.vCap * 0.96; return v > knee ? knee + (v - knee) * 0.3 : v; };

export function giveBoost(w: World, c: Car, kind: BoostKind, scale = 1) {
  const B = FEEL.boost[kind], t = B[0] * scale, mul = B[1];
  if (c.empTime > 0 && kind !== 'comet') return;
  // boosts add up in time, not in speed: the stronger one sets the pace, the shorter one makes it last
  const left = c.boostTime;
  c.boostTime = left > 0 ? Math.max(left, Math.min(FEEL.boostMax, Math.max(left, t) + Math.min(left, t) * FEEL.boostStack)) : Math.min(FEEL.boostMax, t);
  c.boostMul = left > 0 ? Math.max(c.boostMul, mul) : mul;
  c.boostKind = kind;
  const target = boostTarget(c, c.topSpeed || c.p.top);
  if (c.V < target) c.V = Math.min(target, c.V + B[2] * Math.min(1, scale));
  w.bus.emit('boost', { car: c.info.id, kind });
}

export function endDrift(w: World, c: Car, reward: boolean) {
  if (!c.drift) return;
  const tier = (reward ? Math.min(3, Math.floor(c.driftCharge)) : 0) as 0 | 1 | 2 | 3;
  if (reward) { c.linkT = FEEL.linkTime; c.linkQ = Math.min(FEEL.linkMax, c.driftCharge * FEEL.link); } else c.linkT = 0;
  const over = c.overT; c.drift = 0; c.driftCharge = 0; c.overT = 0; c.driftArmed = false; c.exitT = 0.3; c.driftTime = 0;
  w.bus.emit('driftEnd', { car: c.info.id, tier });
  if (tier > 0) {
    c.stat.tiers[tier - 1]++; giveBoost(w, c, (['drift1', 'drift2', 'drift3'] as const)[tier - 1], (tier === 3 ? 1 + Math.min(FEEL.overMax, over * FEEL.over) : 1) * clamp01(c.spool / FEEL.spool) ** FEEL.spoolPow);
    c.spool *= 1 - FEEL.spoolUse[tier - 1];
  }
}

/** Knock a car out. Returns false when it was immune. */
export function spinOut(w: World, c: Car, time: number, keep: number): boolean {
  if (c.invuln > 0 || c.cometTime > 0 || c.respawnTime > 0) return false;
  endDrift(w, c, false);
  c.stunTime = time; c.invuln = time + FEEL.hitSafe; c.V *= keep; c.boostTime = 0; c.boostKind = null; c.boostMul = 1; c.slipstream = 0;
  c.spin = 0; c.spinV = (Math.PI * 4) / time; c.photons = Math.max(0, c.photons - 3); c.stat.hits++;
  if (c.grounded) { c.vh = 4.5; }
  return true;
}

export function startRespawn(w: World, c: Car) {
  if (c.respawnTime > 0) return;
  endDrift(w, c, false);
  c.respawnTime = c.h < -0.4 ? RESPAWN : DRONE + 0.02; c.respawnStage = 1; // called for help on the road: no fall to watch
  c.stat.fall++; c.boostTime = 0; c.boostKind = null; c.boostMul = 1; c.stunTime = 0; c.spin = 0; c.trick = 0; c.trickAngle = 0; c.lead = 0;
  c.photons = Math.max(0, c.photons - 2);
  w.bus.emit('respawn', { car: c.info.id });
}
const RESPAWN = 1.9;
/** The part of it in which the drone sets the car down. */
export const DRONE = 1.25;
/** Roads bent more than this across (1/m) count as pipes. */
const PIPE = 0.008;
/** Fades the speed from `hitKeep` to `hitEnd` over the spin. */
const STUN_DRAG = Math.log(FEEL.hitKeep / FEEL.hitEnd) / FEEL.hitTime;

/** Grip multiplier from speed above the class. */
const aero = (c: Car) => { const q = c.V / c.p.cls; return q > 1 ? 1 + FEEL.aero * Math.min(0.7, q * q - 1) : 1; };

/** Lateral demand the steering can produce right now, m/s². Shared with the AI so it drives with the real limits. */
export function lateralLimit(track: TrackRuntimeEx, c: Car): number {
  track.frameAt(c.s, F);
  const grav = F.flags & TrackFlag.Grav, a = F.curl * c.x, px = F.pitch * Math.cos(a) - F.kappa * Math.sin(a);
  const ny = F.u.y * Math.cos(a) - F.r.y * Math.sin(a);
  const load = (grav ? GRAVITY * 1.4 : GRAVITY * ny) + c.V * c.V * Math.max(grav ? 0 : -9, px);
  return c.p.lat * aero(c) * gripScale(!grav && Math.abs(F.curl) > PIPE ? Math.max(load, FEEL.pipeHold) : load);
}

/** Path bend of a drift for a steer value measured into the corner (-1 wide .. 1 tight), × lateral limit. */
export const driftBend = (into: number) => (into < 0 ? lerp(FEEL.driftMid, FEEL.driftWide, -into) : lerp(FEEL.driftMid, FEEL.driftTight, into));

const dec = (v: number, dt: number) => (v > dt ? v - dt : 0);
/** Approach factors for one step, so the sim never calls exp(). */
const K = { nose: damp(2.2, STEP), spin: damp(3, STEP), wall: damp(11, STEP), surf: damp(26, STEP), surfAir: damp(4, STEP), air: damp(3.2, STEP), airOff: damp(14, STEP), wheel: damp(34, STEP), lead: damp(FEEL.leadRate, STEP), glow: damp(12, STEP), glowOff: damp(4, STEP) };

export function stepCar(w: World, c: Car, dt: number) {
  const { track, bus } = w, p = c.p, id = c.info.id, inp = c.input;
  track.frameAt(c.s, F);
  const flags = F.flags, grav = (flags & TrackFlag.Grav) !== 0;

  // ── timers ──
  c.invuln = dec(c.invuln, dt); c.empTime = dec(c.empTime, dt); c.shieldTime = dec(c.shieldTime, dt); c.exitT = dec(c.exitT, dt); c.stall = dec(c.stall, dt);
  c.wallT += dt; c.scrapeEvt += dt; c.linkT = dec(c.linkT, dt); c.spool += dt; c.immune = c.stunTime > 0 || c.empTime > 0 ? 0 : c.invuln;
  if (c.wallT > 0.3) c.grind = Math.max(0, c.grind - FEEL.grindFade * dt);
  if (c.stunTime > 0) { c.stunTime = dec(c.stunTime, dt); c.spin += c.spinV * dt; if (c.stunTime === 0) { c.spin = 0; c.spinV = 0; } }
  if (c.boostTime > 0) { c.boostTime = dec(c.boostTime, dt); if (c.boostTime === 0) { c.boostKind = null; c.boostMul = 1; } }

  if (c.respawnTime > 0) { stepRespawn(w, c, dt); return; }
  if (inp.respawn && w.live && !c.finished) { startRespawn(w, c); return; }

  const stunned = c.stunTime > 0;
  const throttle = stunned || !w.live ? 0 : clamp01(inp.throttle), brake = !w.live ? 1 : stunned ? 0 : clamp01(inp.brake);
  const steer = stunned ? 0 : clamp(inp.steer, -1, 1);
  const growing = Math.abs(steer) > Math.abs(c.steerS) || steer * c.steerS < 0;
  c.steerS += (steer - c.steerS) * (growing ? p.kIn : p.kOut);

  // ── local geometry at the car's lateral position ──
  const a = F.curl * c.x, ca = Math.cos(a), sa = Math.sin(a);
  const ox = Math.abs(a) < 1e-4 ? c.x : sa / F.curl, oy = Math.abs(a) < 1e-4 ? 0 : (1 - ca) / F.curl;
  const kx = F.kappa * ca + F.pitch * sa, px = F.pitch * ca - F.kappa * sa;
  const metric = Math.max(0.3, 1 - F.kappa * (ox - sa * c.h) - F.pitch * (oy + ca * c.h));
  const rY = F.r.y * ca + F.u.y * sa, nY = F.u.y * ca - F.r.y * sa;
  const gR = grav ? 0 : -GRAVITY * rY, gN = grav ? GRAVITY * 1.4 : GRAVITY * nY, gT = grav ? 0 : -GRAVITY * F.t.y * FEEL.slope;

  const V = c.V, aV = Math.abs(V);
  let phi = c.yaw - c.beta;                       // velocity direction against the tangent
  const sDot = (V * Math.cos(phi)) / metric;
  const pipe = !grav && Math.abs(F.curl) > PIPE && !(flags & TrackFlag.Gap);
  let load = gN + V * V * (grav ? Math.max(0, px) : px) / metric; if (pipe) load = Math.max(load, FEEL.pipeHold);
  const grip = gripScale(load);
  const latMax = p.lat * grip * aero(c);
  const onGround = c.grounded || c.hopT > 0;

  // ── top speed ──
  let top = p.top * (1 + 0.006 * c.photons + 0.035 * c.slipstream) * c.band;
  if (c.empTime > 0) top *= 0.6;
  if (c.finished) top *= 0.8;
  c.topSpeed = top;

  // ── hop and drift state ──
  const press = inp.drift && !c.driftHeld && !stunned; c.driftHeld = inp.drift;
  c.hopT = dec(c.hopT, dt);
  if (press && c.grounded && aV > 4 && w.live) {
    c.hopT = (2 * FEEL.hopV) / FEEL.hopG + 0.01; c.vh = Math.max(c.vh, 0) + FEEL.hopV; c.grounded = false; c.airTime = 0; c.driftArmed = true; c.hopDir = 0; c.heaveV += 0.9;
    bus.emit('hop', { car: id });
  } else if (press && !c.grounded && c.hopT === 0 && c.airTime > 0.06 && c.trick === 0) startTrick(w, c, inp.steer, inp.brake);
  if (!inp.drift) c.driftArmed = false;
  if (c.driftArmed && Math.abs(inp.steer) > 0.18) c.hopDir = Math.sign(inp.steer);
  if (!c.drift && c.driftArmed && c.grounded && c.hopDir !== 0 && V > FEEL.driftMinV && c.empTime === 0) {
    c.drift = c.hopDir > 0 ? 1 : -1; c.driftCharge = c.linkT > 0 ? c.linkQ : 0; c.linkT = 0; c.overT = 0; c.driftTime = 0; bus.emit('driftStart', { car: id, dir: c.drift });
  }
  if (c.drift) {
    if (!inp.drift) endDrift(w, c, true);
    else if (V < FEEL.driftMinV * 0.8 || stunned) endDrift(w, c, false);
  }

  // ── direction ──
  const invV = 1 / Math.max(aV, 6);
  let latA: number;                                // lateral acceleration actually used, for the body lean
  if (c.drift && onGround) {
    const into = c.steerS * c.drift;
    c.driftTime += dt; c.stat.drift += dt;
    const build = clamp01(c.driftTime / 0.22);
    latA = c.drift * latMax * FEEL.driftLat * p.drift * driftBend(into) * lerp(0.75, 1, build);
    const wPath = latA * invV + FEEL.bankPull * gR * invV;
    const flick = 1 + 0.28 * Math.exp(-c.driftTime * 4.5);  // the tail steps out first, then settles
    const want = c.drift * (FEEL.driftAngle + FEEL.driftAngleSteer * into) * lerp(0.35, 1, build) * flick;
    c.beta += (want - c.beta) * p.kBeta;
    phi += (wPath - kx * sDot) * dt;
    c.omega = wPath;
    c.yaw = phi + c.beta;
    // charging: tighter and wider-angled slides fill faster
    if (c.grounded) {
      const q = clamp01((Math.abs(c.beta) - 0.12) / 0.36), rate = (0.62 + 0.62 * q) * p.charge * clamp01((V - 12) / 25);
      const before = Math.floor(c.driftCharge), t = FEEL.tier, seg = before === 0 ? t[0] : before === 1 ? t[1] - t[0] : t[2] - t[1];
      if (before < 3) c.driftCharge = Math.min(3, c.driftCharge + (rate * dt) / seg); else c.overT += rate * dt;
      const now = Math.floor(c.driftCharge + 1e-9);
      if (now > before) { c.driftCharge = now; bus.emit('driftTier', { car: id, tier: now as 1 | 2 | 3 }); }
    }
  } else if (onGround) {
    const low = clamp01(aV / 9), dirSign = V < 0 ? -1 : 1;
    const turn = 1 + FEEL.brakeTurn * brake * clamp01((aV - 15) / 20) + FEEL.liftTurn * (1 - throttle) + (c.hopT > 0 ? 0.3 : 0);
    const maxW = Math.min(latMax * invV, FEEL.maxOmega * p.response) * low;
    const target = c.steerS * maxW * turn * dirSign;
    c.omega += (target - c.omega) * p.kYaw;
    let wv = clamp(c.beta * (FEEL.grip + 60 / (aV + 4)), -latMax * FEEL.gripCap * invV - 0.02, latMax * FEEL.gripCap * invV + 0.02);
    const bank = FEEL.bankPull * gR * invV * low;
    let dYaw = c.omega;
    if (c.exitT > 0) { dYaw -= c.beta * 6; }
    c.beta += (dYaw - wv) * dt;
    c.beta = clamp(c.beta, -0.9, 0.9);
    phi += (wv + bank - kx * sDot) * dt;
    // hands-off alignment
    if (Math.abs(steer) < 0.06) phi -= phi * FEEL.align * dt * low * (Math.abs(phi) < 0.25 ? 1 : 0);
    // spinning after a hit: the car keeps to the road, the wall is not part of the penalty
    if (stunned) { phi += (kx * sDot * 0.9 - phi * 2.2) * dt; }
    c.yaw = phi + c.beta;
    latA = wv * aV;
  } else {
    // air: road bend followed in part, steering nudges
    const guide = FEEL.airGuide * kx * sDot, ctl = c.steerS * FEEL.airLat * invV;
    phi += (ctl + guide - kx * sDot) * dt;
    c.beta += (c.steerS * 0.16 - c.beta) * K.nose;
    c.omega += (0 - c.omega) * K.spin;
    c.yaw = phi + c.beta; latA = ctl * aV;
    c.driftTime = Math.max(0, c.driftTime - dt);
  }

  // ── speed ──
  let acc = 0;
  const boosting = c.boostTime > 0, target = boosting ? boostTarget(c, top) : top, cap = p.cls * FEEL.vCap;
  if (boosting && V < target) acc += FEEL.boostAccel * p.ls * (1 - Math.pow(Math.max(0, V) / target, 5)) * (onGround ? 1 : 0.6) * (1 - brake);
  if (onGround || boosting) {
    const lim = boosting ? target : top;
    if (V >= lim) acc -= (V - lim) * FEEL.overspeedDecay + 0.6;
    else if (!boosting) acc += throttle * p.accel * (1 + FEEL.launch * clamp01(1 - V / FEEL.launchTo)) * (c.stall > 0 ? 0.35 : 1) * (1 - Math.pow(Math.max(0, V) / top, 2.2)) * (V < 0 ? 2 : 1);
    if (throttle < 0.05 && !boosting) acc -= Math.sign(V) * Math.min(aV * 3, 3 + 0.16 * aV);
    if (brake > 0) { if (V > 0.6) acc -= p.brake * brake; else if (w.live && !stunned) { if (V > -12) acc -= 16 * brake; } }
    if (!w.live && aV < 1) { c.V = 0; acc = 0; }
    acc += clamp(gT, -5, 5);
  } else acc -= 0.012 * V;
  if (V > cap) acc -= (V - cap) * 3;
  if (c.drift && onGround) { const into = Math.max(0, c.steerS * c.drift - 0.45) / 0.55; acc -= V * (FEEL.driftDrag * (Math.abs(c.beta) / 0.5) * (boosting ? 0.4 : 1) + FEEL.driftBrake * into * into); }
  else if (onGround) acc -= V * FEEL.scrub * Math.min(1, Math.abs(Math.sin(c.beta))) ;
  if (stunned) acc -= V * STUN_DRAG;
  // leaning on the barrier
  if (c.wallT < 0.12 && c.grind > FEEL.grindFree) { const g = (c.grind - FEEL.grindFree) / (1 - FEEL.grindFree); acc -= V * FEEL.grindDrag * p.wall * g * g; }
  c.V += acc * dt;
  if (Math.abs(c.V) > 260) c.V = 260;

  // ── unrailed edge: a slow slide is caught, a fast one goes over ──
  if (c.grounded && flags & TrackFlag.NoRail && !(flags & TrackFlag.Gap)) {
    const fast = Math.max(1, aV / TOP_REF), out = Math.abs(c.x) - (F.width * 0.5 - FEEL.edgeReach * fast); if (out > 0) { const sd = Math.sign(c.x), vOut = V * Math.sin(phi) * sd; if (vOut > -1) { const dv = Math.min(vOut + 1, FEEL.edgePull * fast * fast * Math.min(1, out / 1.6) * dt), dp = (dv * sd) / Math.max(20, aV); phi -= dp; c.yaw -= dp; } }
  }

  // ── move ──
  const cp = Math.cos(phi), sp = Math.sin(phi);
  const ds = ((c.V * cp) / metric) * dt;
  c.s = track.wrap(c.s + ds);
  c.x += c.V * sp * dt;
  c.progress += ds;

  // ── vertical ──
  const w2 = track.widthAt(c.s) * 0.5, fl2 = track.flagsAt(c.s), tube = track.isTube(c.s);
  if (tube) { const W = w2 * 2; if (c.x > w2) c.x -= W; else if (c.x < -w2) c.x += W; }
  const railed = !(fl2 & (TrackFlag.NoRail | TrackFlag.Gap));
  const solid = !(fl2 & TrackFlag.Gap) && Math.abs(c.x) < w2 + (railed ? 3 : 0.35) && c.h > -1.7;
  const surf = solid ? track.rampHeight(c.s, c.x) : -1e9;
  const slope = solid ? track.rampSlope(c.s, c.x) : 0, vs = slope * c.V * cp;
  let an = -gN - (V * V * cp * cp * px) / metric;
  if (grav) an = -GRAVITY * 1.4 - V * V * Math.abs(px);
  else if (c.grounded && c.hopT === 0) an -= FEEL.stick;
  if (pipe) an = Math.min(an, -FEEL.pipeHold);
  if (c.hopT > 0) an = -FEEL.hopG;
  c.vh += an * dt; c.h += c.vh * dt;
  const wasGrounded = c.grounded;
  if (c.h <= surf) {
    const rel = vs - c.vh;
    c.h = surf; c.vh = vs;
    if (!wasGrounded) {
      const hop = c.airTime < 0.3 && rel < 7;
      c.heaveV -= Math.min(6, rel * (hop ? 0.26 : 0.24));
      c.grounded = true;
      if (!hop) {
        c.V *= 1 - clamp((rel - 20) / 130, 0, 0.1);
        bus.emit('land', { car: id, force: rel });
        if (c.trick) { if (c.trickDone) giveBoost(w, c, 'trick'); else c.V *= 0.96; c.trick = 0; c.trickAngle = 0; c.trickDone = false; }
      }
    }
    c.grounded = true; c.airTime = 0; c.fallT = 0;
  } else if (c.h > surf + 0.04 || c.vh > vs + 1.5) {
    if (wasGrounded && c.hopT === 0) { c.airTime = 0; }
    const before = c.airTime;
    c.grounded = false; c.airTime += dt; c.stat.air += dt;
    if (before < 0.12 && c.airTime >= 0.12 && c.hopT === 0) bus.emit('jump', { car: id });
  }
  if (c.trick) stepTrick(c, dt);

  // fell off
  if (!solid && c.h < -0.4) { c.fallT += dt; if (c.h < -9 || c.fallT > 0.75) { startRespawn(w, c); return; } }

  // ── walls and islands ──
  if (!tube && !(fl2 & TrackFlag.Gap) && solid) {
    const ext = p.halfW * Math.abs(Math.cos(c.yaw)) + p.halfL * 0.55 * Math.abs(Math.sin(c.yaw));
    track.corridor(c.s, c.x - Math.sign(sp) * 0.01, co);
    const lWall = co[0] > -w2 + 0.01 || railed, rWall = co[1] < w2 - 0.01 || railed;
    if (rWall && c.x > co[1] - ext) hitWall(w, c, 1, co[1] - ext, phi, dt);
    else if (lWall && c.x < co[0] + ext) hitWall(w, c, -1, co[0] + ext, phi, dt);
  }
  // after a scrape the nose is turned along the wall
  if (c.wallT < 0.22) { const into = c.yaw * c.wallSide; if (into > -0.03) { const d = (into + 0.03) * K.wall * c.wallSide; c.yaw -= d; c.beta -= d * 0.5; } }

  // safe point for respawns
  if (c.grounded && !(fl2 & TrackFlag.Gap) && Math.abs(c.x) < w2 - 1 && track.rampHeight(c.s, 0) === 0) { c.safeS = c.s; c.safeX = c.x; }

  // ── derived ──
  c.speed = c.V * Math.cos(c.beta); c.slip = -c.V * Math.sin(c.beta);
  c.latG = latA; c.longG = acc;
  bodyMotion(c, dt, F, slope, cp);
  c.falling = !solid && c.h < -0.4;
  // a trick needs 0.45 s: is there that much air left?
  let left = 0; if (!c.grounded && c.hopT === 0 && c.airTime > 0.2 && c.trick === 0 && !stunned && !c.falling && Math.abs(c.x) < w2 - 0.5) {
    if (solid) left = (c.vh + Math.sqrt(Math.max(0, c.vh * c.vh + 2 * GRAVITY * (c.h - surf)))) / GRAVITY;
    else { const zs = track.features.zones; for (let i = 0; i < zs.length; i++) if (zs[i].kind === 'gap') { const g = track.delta(c.s, zs[i].s1); if (g > 0 && g < 400) left = g / Math.max(20, c.V); } }
  }
  c.canTrick = left > 0.6;
  const ahead = track.flagsAt(c.s + c.V * 0.28) & TrackFlag.Grav;
  c.gravLock = clamp01(c.gravLock + (ahead || grav ? dt : -dt) / 0.32);
  c.wrongT = Math.cos(c.yaw) < -0.2 && aV > 3 ? c.wrongT + dt : 0;
  const ww = c.wrongT > 0.7;
  if (ww !== c.wrongWay) { c.wrongWay = ww; if (c.info.isPlayer) bus.emit('wrongWay', { on: ww }); }
}

/** Event payload vectors: listeners copy what they keep. */
const evPos = new THREE.Vector3(), evN = new THREE.Vector3(), evR = new THREE.Vector3();
function hitWall(w: World, c: Car, side: 1 | -1, limit: number, phi: number, dt: number) {
  const vn = c.V * Math.sin(phi) * side;                 // speed into the wall
  c.x = limit;
  if (vn <= 0.05) return;
  const sinA = clamp01(vn / Math.max(8, Math.abs(c.V))), fresh = c.wallT > 0.25 || c.wallSide !== side;
  if (fresh) {
    const hard = clamp01((sinA - FEEL.wallHard[0]) / (FEEL.wallHard[1] - FEEL.wallHard[0]));
    c.V *= 1 - Math.min(FEEL.wallMax, (FEEL.wallTouch + FEEL.wallLoss * sinA ** FEEL.wallPow) * (1 + FEEL.grindHitLoss * c.grind));
    if (hard > 0) { c.stall = Math.max(c.stall, FEEL.wallGasp * hard); if (c.boostTime > 0) c.boostTime = Math.max(0.05, c.boostTime - FEEL.wallBoost * hard); }
    c.grind = Math.min(1, c.grind + FEEL.grindHit + FEEL.grindAngle * sinA);
    c.stat.wall++;
    if (sinA > FEEL.wallWipe) { c.driftCharge = 0; endDrift(w, c, false); }
    else if (c.drift) c.driftCharge = Math.max(Math.floor(c.driftCharge), c.driftCharge - 0.2);
  } else { c.V -= Math.sign(c.V) * Math.min(Math.abs(c.V), (FEEL.wallScrape + 0.06 * Math.abs(c.V)) * dt); c.stat.scrape += dt; c.grind = Math.min(1, c.grind + (FEEL.grindTime + 3 * sinA) * dt); }
  c.wallT = 0; c.wallSide = side;
  // velocity leaves the wall at a shallow angle, the nose follows over the next tenths of a second
  const out = Math.min(0.12, FEEL.wallBounce * sinA + 1.1 / Math.max(10, Math.abs(c.V)));
  const nphi = -side * out * (fresh ? 1 : 0.35);
  c.beta = clamp(c.yaw - nphi, -0.6, 0.6); c.yaw = nphi + c.beta;
  if (fresh) { c.omega *= 0.4; c.rollV += side * sinA * 5; }
  if (fresh ? vn > 0.8 : c.scrapeEvt > 0.075) {
    c.scrapeEvt = 0;
    const pos = evPos, nrm = evN, right = evR;
    w.track.toWorld(c.s, limit + side * c.p.halfW, c.h + 0.35, pos, nrm, right);
    w.bus.emit('wall', { car: c.info.id, force: fresh ? vn : Math.min(3, 0.6 + vn) + 5 * c.grind, pos, normal: right.multiplyScalar(-side) });
  }
}

function startTrick(w: World, c: Car, steer: number, brake: number) {
  c.trick = steer < -0.3 ? 1 : steer > 0.3 ? 2 : brake > 0.3 ? 4 : 3;
  c.trickT = 0; c.trickDone = false;
  w.bus.emit('trick', { car: c.info.id, id: c.trick });
}
const TRICK_TIME = 0.62;
function stepTrick(c: Car, dt: number) {
  c.trickT += dt;
  const u = clamp01(c.trickT / TRICK_TIME), e = u * u * (3 - 2 * u);
  c.trickAngle = e * Math.PI * 2 * (c.trick <= 2 ? 1 : 1);
  if (u >= 0.72) c.trickDone = true;
  if (u >= 1) c.trickAngle = 0;
}

function stepRespawn(w: World, c: Car, dt: number) {
  const { track } = w; c.falling = true; c.canTrick = false; c.grind = 0;
  c.respawnTime = Math.max(0, c.respawnTime - dt);
  const t = c.respawnTime;
  if (c.respawnStage === 1) {
    c.vh -= GRAVITY * dt; c.h += c.vh * dt; c.V *= 1 - 1.2 * dt;
    const d = ((c.V * Math.cos(c.yaw)) / 1) * dt; c.s = track.wrap(c.s + d); c.progress += d;
    if (t < DRONE) {
      // the drone drops the car on solid road; a missed jump continues behind the gap
      c.respawnStage = 2;
      let s = c.safeS;
      const zs = track.features.zones; for (let i = 0; i < zs.length; i++) if (zs[i].kind === 'gap') { const z = zs[i], d2 = track.delta(c.safeS, z.s1); if (d2 > 0 && d2 < z.s1 - z.s0 + 90 && track.delta(c.safeS, c.s) > track.delta(c.safeS, z.s0) - 4) s = track.wrap(z.s1 + 14); }
      const dd = track.delta(c.s, s); c.s = s; c.progress += dd;
      const x0 = track.line(s, c.p.top).x; track.corridor(s, x0, co);
      c.x = clamp(x0, co[0] + 2.5, co[1] - 2.5); c.yaw = 0; c.beta = 0; c.omega = 0; c.V = 0; c.vh = 0; c.h = 5; c.airTime = 0; c.fallT = 0;
      snap(c);
    }
  } else {
    const u = clamp01(t / DRONE);
    c.h = track.rampHeight(c.s, c.x) + 0.9 * clamp01(u * 5) + 3.6 * u * u; c.grounded = false; c.heave = 0; c.pitch = 0; c.roll = 0;
    c.airPitch = 0; c.surfPitch = 0;
    c.gravLock = 1;
    if (t === 0) { c.respawnStage = 0; c.V = c.input.throttle > 0.1 || c.autopilot ? c.p.top * 0.34 : 0; c.invuln = 1.6; c.vh = -2; c.airTime = 0; if (c.input.throttle > 0.1) c.V += 4; }
  }
  c.speed = c.V; c.slip = 0; c.boostVis *= 1 - 4 * dt; c.drift = 0;
}

/** Suspension theatre: springs driven by what the car actually does. */
function bodyMotion(c: Car, dt: number, f: TrackFrame, slope: number, cp: number) {
  const air = !c.grounded && c.hopT === 0;
  const rollT = air ? c.steerS * 0.12 : clamp(-c.latG * 0.0011, -0.09, 0.09) - (c.drift ? c.drift * 0.03 : 0);
  const pitchT = air ? 0 : clamp(c.longG * 0.0011, -0.055, 0.05);
  const comp = air ? 0.05 : clamp(-(c.V * c.V * f.pitch) * 0.00055, -0.07, 0.05);
  c.rollV += ((rollT - c.roll) * 190 - c.rollV * 17) * dt; c.roll += c.rollV * dt;
  c.pitchV += ((pitchT - c.pitch) * 170 - c.pitchV * 15) * dt; c.pitch += c.pitchV * dt;
  c.heaveV += ((comp - c.heave) * 230 - c.heaveV * 14) * dt; c.heave = clamp(c.heave + c.heaveV * dt, -0.16, 0.22);
  c.surfPitch += (Math.atan(slope) * cp - c.surfPitch) * (c.grounded ? K.surf : K.surfAir);
  const ap = air ? clamp(Math.atan2(c.vh, Math.max(20, Math.abs(c.V))) * 0.75, -0.3, 0.3) : 0;
  c.airPitch += (ap - c.airPitch) * (air ? K.air : K.airOff);
  const sv = c.drift ? clamp(-c.drift * 0.55 + c.steerS * 0.45, -1, 1) : c.steerS;
  c.steerVis += (sv - c.steerVis) * K.wheel;
  const leadT = c.stunTime > 0 ? 0 : (c.drift ? c.drift * FEEL.leadDrift + c.input.steer * FEEL.lead * 0.5 : c.input.steer * FEEL.lead) * clamp01((c.V - 2) / 14);
  c.lead += (leadT - c.lead) * K.lead;
  c.wheelSpin += (c.V / 0.35) * dt;
  c.boostVis += ((c.boostTime > 0 ? clamp01(0.55 + (c.boostMul - 1.15) * 3) : 0) - c.boostVis) * (c.boostTime > 0 ? K.glow : K.glowOff);
}

// ── poses ──
/** Interpolated channels: s x h yaw spin trick pitch(surface+air) V phi vh lead */
export const POSE = 14;
export function record(c: Car) {
  c.prev.set(c.cur);
  const q = c.cur;
  q[0] = c.s; q[1] = c.x; q[2] = c.h; q[3] = c.yaw; q[4] = c.spin; q[5] = c.trickAngle; q[6] = c.surfPitch + c.airPitch; q[7] = c.V; q[8] = c.yaw - c.beta; q[9] = c.vh; q[10] = c.lead;
}
/** Forget the previous state (teleports, spawns). */
export function snap(c: Car) { record(c); c.prev.set(c.cur); }

const m4 = new THREE.Matrix4(), fw = new THREE.Vector3(), rt = new THREE.Vector3(), upv = new THREE.Vector3(), q1 = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);

/** Track-space pose → world transform. Forward follows the surface even where the road twists. */
export function poseAt(track: TrackRuntimeEx, s: number, x: number, h: number, yaw: number, pitch: number, pos: THREE.Vector3, quat: THREE.Quaternion) {
  track.toWorld(s, x, h, pos, n3, r3);
  track.toWorld(s + 0.75, x, h, p3); fw.copy(p3); track.toWorld(s - 0.75, x, h, p3); fw.sub(p3).normalize();
  rt.crossVectors(fw, n3).normalize(); upv.crossVectors(rt, fw);
  m4.makeBasis(rt, upv, fw.negate());
  quat.setFromRotationMatrix(m4);
  if (yaw) quat.multiply(q1.setFromAxisAngle(AY, -yaw));
  if (pitch) quat.multiply(q1.setFromAxisAngle(AX, pitch));
}

/** Write pos, quat, vel for rendering at `t` between the last two steps. */
export function interpolateCar(track: TrackRuntimeEx, c: Car, t: number) {
  const a = c.prev, b = c.cur;
  const s = a[0] + track.delta(a[0], b[0]) * t;
  let dx = b[1] - a[1];
  if (Math.abs(dx) > 10) { const w = track.widthAt(b[0]); dx -= Math.sign(dx) * w; }
  const yaw = lerp(a[3], b[3], t), spin = Math.abs(b[4] - a[4]) < 1 ? lerp(a[4], b[4], t) : b[4], vw = c.view;
  vw.s = track.wrap(s); vw.x = a[1] + dx * t; vw.h = lerp(a[2], b[2], t); vw.yaw = yaw; vw.phi = lerp(a[8], b[8], t); vw.V = lerp(a[7], b[7], t);
  poseAt(track, s, vw.x, vw.h, yaw + spin + lerp(a[10], b[10], t), lerp(a[6], b[6], t), c.pos, c.quat);
  const tr = Math.abs(b[5] - a[5]) < 1 ? lerp(a[5], b[5], t) : b[5];
  if (tr) {
    if (c.trick <= 2 && c.trick > 0) c.quat.multiply(q1.setFromAxisAngle(c.trick === 1 ? AY : AZ, c.trick === 1 ? tr : -tr));
    else c.quat.multiply(q1.setFromAxisAngle(AX, c.trick === 4 ? tr : -tr));
    // rotate about the body centre, not the wheels
    if (c.trick !== 1) { fw.set(0, 0.45, 0).applyQuaternion(c.quat); c.pos.sub(fw).addScaledVector(n3, 0.45); }
  }
  // world velocity
  const V = lerp(a[7], b[7], t), phi = lerp(a[8], b[8], t);
  track.toWorld(s, a[1] + dx * t, 0, p3, n3, r3); track.frameAt(s, F);
  c.vel.copy(F.t).multiplyScalar(V * Math.cos(phi)).addScaledVector(r3, V * Math.sin(phi)).addScaledVector(n3, lerp(a[9], b[9], t));
}
