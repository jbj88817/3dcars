/** AI drivers. They only write DriverInput: same steering, same drift, same items as the player. */
import { TrackFlag, type Difficulty, type RaceState } from '../core/types';
import { clamp, clamp01, createRng, damp, lerp, primeNumbers, type Rng } from '../core/math';
import type { Personality } from './roster';
import { islandHalf, type TrackRuntimeEx } from './track';
import { driftBend, lateralLimit, type Car } from './vehicle';
import { BRAKE_REF, FEEL, latScale, STEP } from './tuning';

export interface Driver {
  rng: Rng; who: Personality; skill: number;
  /** Lateral offset from the racing line: current, wanted, until when. */
  off: number; offT: number; offUntil: number;
  /** Overtake / avoidance offset. */
  dodge: number; dodgeT: number;
  drifting: boolean; driftDir: number; wantDrift: boolean; driftWait: number; driftGoal: number;
  mistake: number; mistakeKind: 0 | 1 | 2; nextMistake: number;
  itemAt: number; startHold: number; stuck: number; tick: number; padX: number;
  /** Set by scripted drivers in tests. */
  cfg: { drift: number; pace: number; reaction: number; wobble: number; items: boolean };
  /** Lateral room left by neighbours. */
  nLo: number; nHi: number;
  /** Speed limit while stuck behind a car. */
  follow: number;
  noise: number; noiseV: number; respawnWait: number; line: { x: number; speed: number };
  /** Set by the race director (`direct` in race.ts): -1 cruising .. 0 as they are .. 1 everything they have. `ease`: cornering speed given away at -1. */
  effort: number; ease: number;
  /** Slipstream: car being followed, patience for it, until when. */
  tow: number; towWait: boolean; towUntil: number;
  /** Overtaking: which car, which side, until when the side is kept. */
  pass: number; passSide: number; passUntil: number;
  /** One defensive move, then a break. */
  guardX: number; guardUntil: number; guardNext: number;
  /** Island ahead and the side chosen for it; `lane` replaces the racing line there (999 = none). */
  isl: number; lane: number;
}

/**
 * `top`: engine tune of the AI cars, so beginners can keep up on Cadet. `defend`: how willing to cover. `mercy`: seconds between two attacks on the person playing. `launch`: share of perfect starts.
 * `room`: extra metres left beside the person playing.
 */
export const SKILL: Record<Difficulty, { pace: number; drift: number; mistakes: number; items: number; top: number; defend: number; mercy: number; room: number; launch: number }> = {
  cadet: { pace: 0.8, drift: 0.22, mistakes: 1.8, items: 0.4, top: 0.965, defend: 0.3, mercy: 24, room: 0.5, launch: 0.2 },
  pro: { pace: 0.93, drift: 0.6, mistakes: 1.1, items: 0.8, top: 0.982, defend: 0.8, mercy: 14, room: 0.2, launch: 0.5 },
  apex: { pace: 0.985, drift: 0.9, mistakes: 0.65, items: 1, top: 0.99, defend: 1, mercy: 9, room: 0, launch: 0.8 },
};

/** Seconds of throttle before GO: perfect, a little early, or simply held. */
function launchHold(rng: Rng, perfect: number) { const r = rng(); return r < perfect ? rng.range(0.45, 0.85) : r < 0.4 + perfect * 0.6 ? rng.range(0.95, 1.35) : rng.range(1.45, 2.1); }

export function createDriver(seed: number, who: Personality, difficulty: Difficulty): Driver {
  const rng = createRng(seed), sk = SKILL[difficulty];
  const d: Driver = {
    rng, who, skill: sk.pace, off: who.side * 2, offT: who.side * 2, offUntil: 0, dodge: 0, dodgeT: 0,
    drifting: false, driftDir: 0, wantDrift: false, driftWait: 0, driftGoal: 1, mistake: 0, mistakeKind: 0, nextMistake: rng.range(8, 40) / (who.mistakes * sk.mistakes),
    itemAt: 0, startHold: launchHold(rng, sk.launch), stuck: 0, tick: rng.int(6) * 2, padX: NaN,
    cfg: { drift: who.drift * sk.drift, pace: sk.pace * lerp(0.965, 1.0, (who.pace - 0.92) / 0.08), reaction: 0.1, wobble: (1 - who.precision) * 0.8 + (1 - sk.pace), items: true },
    nLo: -999, nHi: 999, follow: 999, noise: 0, noiseV: 0, respawnWait: 0, line: { x: 0, speed: 0 },
    effort: 0, ease: 0.16, tow: -1, towWait: false, towUntil: 0, pass: -1, passSide: 1, passUntil: 0, guardX: 0, guardUntil: 0, guardNext: 0, isl: -1, lane: 999,
  };
  primeNumbers(d.cfg); return primeNumbers(d, ['mistakeKind', 'tick', 'tow', 'pass', 'isl']);
}
/** Line speeds are asked for "as fast as grip allows" and scaled to the car. */
const LINE = 1 / Math.sqrt(latScale(999)), K_OFF = damp(0.9, 2 * STEP), K_DODGE = damp(2.6, 2 * STEP);

/** Seconds ahead for the wall guard. */
const GUARD = 0.32;
const co: [number, number] = [0, 0];

/** Called every second step with dt = 2 steps; the controls hold in between. */
export function drive(d: Driver, race: RaceState, track: TrackRuntimeEx, c: Car, cars: Car[], dt: number, live: boolean) {
  const inp = c.input, t = race.time;
  inp.item = false; inp.lookBack = false; inp.respawn = false; inp.brake = 0;
  if (!live) { // rocket start: press the throttle a personal moment before GO
    inp.throttle = t > -d.startHold ? 1 : 0; inp.steer = 0; inp.drift = false; return;
  }
  if (c.respawnTime > 0 || c.stunTime > 0) { inp.throttle = 1; inp.steer = 0; inp.drift = false; d.drifting = false; return; }

  const V = Math.max(8, c.V), scale = Math.sqrt(c.p.lat / 60);
  d.tick += 2;

  // ── slow decisions, 15 Hz, staggered between cars ──
  if (d.tick % 8 === 0) decide(d, race, track, c, cars);
  d.off += (d.offT - d.off) * K_OFF;
  d.dodge += (d.dodgeT - d.dodge) * K_DODGE;
  // small human wander; somebody who gives everything is concentrated: steadier hands, tidier line, fewer mistakes
  const calm = 1 - 0.7 * Math.max(0, d.effort);
  d.noiseV += ((d.rng() - 0.5) * 18.4 * d.cfg.wobble * calm - d.noise * 1.4 - d.noiseV * 1.1) * dt; d.noise += d.noiseV * dt;

  // ── where to be: follow the racing line plus personal offsets ──
  const lead = V * 0.13, sL = c.s + lead, off = d.off + d.dodge + d.noise;
  let tx = track.line(sL, 200).x + off, slope = track.lineSlope(sL);
  if (d.lane < 900) { tx = d.lane + d.dodge + d.noise * 0.6; slope = 0; }
  const airborne = (track.flagsAt(c.s + V * 0.3) & TrackFlag.Gap) !== 0;
  track.corridor(c.s + V * 0.35, tx, co); let lo = co[0], hi = co[1]; track.corridor(sL, c.x, co); lo = Math.max(lo, co[0]); hi = Math.min(hi, co[1]);
  const m = 2.2;
  if (hi - lo > 2 * m) { const q = clamp(tx, lo + m, hi - m); if (q !== tx) slope *= 0.4; tx = q; } else tx = (lo + hi) / 2;
  if (tx > d.nHi || tx < d.nLo) { tx = d.nHi < d.nLo ? (d.nHi + d.nLo) / 2 : clamp(tx, d.nLo, d.nHi); tx = clamp(tx, lo + 1.4, hi - 1.4); slope *= 0.3; }
  const phi = c.yaw - c.beta;
  let ex = tx - (c.x + lead * Math.sin(phi));
  if (track.isTube(c.s) && track.isTube(sL)) { const w = track.widthAt(c.s); if (ex > w / 2) ex -= w; else if (ex < -w / 2) ex += w; }
  if (airborne) { ex *= 0.3; slope *= 0.3; }
  let wantPhi = clamp(Math.atan(slope) + Math.atan(ex / Math.max(12, V * 0.55)), -0.55, 0.55);
  // the closer the wall, the flatter the approach: the velocity needs about a quarter of a second to turn
  if (!airborne && !track.isTube(c.s)) { const q = 1 / Math.max(6, V * GUARD), e = c.drift ? 1.9 : 1.5; wantPhi = clamp(wantPhi, Math.min(0.06, (lo + e - c.x) * q), Math.max(-0.06, (hi - e - c.x) * q)); }
  // turn rate: curvature of the path ahead, plus steering the velocity onto the wanted direction
  const omega = track.lineCurvature(sL) * V + (wantPhi - phi) * 4.6;
  const lat = lateralLimit(track, c), demand = (omega * V) / lat;

  // ── speed ──
  const pace = Math.min(1.1, d.cfg.pace + (d.effort > 0 ? d.effort * Math.max(0, 1.06 - d.cfg.pace) : d.effort * d.ease));
  const sq = scale * pace * (1 + (c.drift ? 0.12 : 0));
  let vt = 999;
  const bd = c.p.brake * 0.8, reach = Math.max(1, (V * V) / 7000);
  // no brakes in the air: metres flown over a gap do not count as braking distance
  let lip = 1e9, fly = 0; const zs = track.features.zones;
  for (let i = 0; i < zs.length; i++) if (zs[i].kind === 'gap') { const g = track.delta(c.s, zs[i].s0); if (g > -4 && g < V * 3) { lip = Math.max(0, g); fly = V * 1.45; } }
  if (!c.grounded && c.airTime > 0.2) { lip = 0; fly = Math.max(0, V * (1.3 - c.airTime)); }
  for (let q = 0; q < 8; q++) {
    const a = q * q * 3.2 * reach + V * 0.04, lim = track.line(c.s + a, 999).speed * LINE * sq, use = a <= lip ? a : a <= lip + fly ? lip : a - fly;
    if (a > lip && a < lip + fly) continue;
    vt = Math.min(vt, Math.sqrt(lim * lim + 2 * bd * use));
  }
  // running wide: the bend at the real position needs less speed than the line did. On the line itself, its own curve counts: through esses it goes nearly straight.
  const kHere = track.kappaAt(c.s + V * 0.1), kx = lerp(Math.abs(track.lineCurvature(c.s + V * 0.1)), Math.abs(kHere) / Math.max(0.5, 1 - kHere * c.x), clamp01((Math.abs(ex) - 1) / 3));
  if (kx > 1 / 260) vt = Math.min(vt, Math.sqrt((lat * (c.drift ? 1.25 : 0.97)) / kx) * lerp(0.96, 1, clamp01(1 - Math.abs(ex) / 5)));
  if (Math.abs(demand) > 1.15 && Math.abs(ex) > 2.5) vt = Math.min(vt, V * 0.97);
  if (d.mistake > 0) { d.mistake -= dt; if (d.mistakeKind === 0) vt *= 1.22; }
  inp.throttle = V > vt * 1.015 ? 0 : 1;
  inp.brake = V > vt * 1.045 ? clamp01((V / vt - 1.03) * 9) : 0;
  // behind somebody: lift first, brake if that is not enough
  const over = V - Math.max(20, d.follow);
  if (over > 0.6) { inp.throttle = 0; if (over > 2) inp.brake = Math.max(inp.brake, clamp01(over * 0.12)); }

  // ── drifting ──
  let steer = clamp(demand / (1 + FEEL.brakeTurn * inp.brake), -1, 1);
  if (d.driftWait > 0) d.driftWait -= dt;
  if (d.drifting) {
    const dir = d.driftDir, need = (demand * dir) / (FEEL.driftLat * c.p.drift);
    if (c.drift === dir) {
      steer = dir * invBend(need);
      const tier = Math.floor(c.driftCharge), ending = Math.abs(cornerAhead(track, c.s + V * 0.35, V, 0.5)) < 0.3 || cornerAhead(track, c.s, V, 0.9) * dir < 0.15;
      if ((need < FEEL.driftWide * 0.9 && c.driftTime > 0.25) || (ending && tier >= 1) || (tier >= 3 && need < 0.75) || (ending && need < 0.3)) { d.drifting = false; d.driftWait = d.rng.range(0.25, 0.7); }
    } else if (c.drift === 0) {
      steer = dir * Math.max(0.35, Math.abs(steer)); d.stuck += dt;
      if (d.stuck > 0.5) { d.drifting = false; d.driftWait = 0.8; }
    } else d.drifting = false;
    inp.drift = d.drifting;
  } else {
    inp.drift = false;
    if (d.driftWait <= 0 && c.grounded && !c.drift && c.empTime === 0 && V > 30) {
      const turn = cornerAhead(track, c.s + V * 0.12, V, 1.1);
      // not before the bend asks for half the grip: a slide begun on the straight crosses the road and has to brake at the inside wall
      if (Math.abs(turn) > 0.34 && Math.sign(demand) === Math.sign(turn) && Math.abs(demand) > 0.55) {
        if (d.rng() < d.cfg.drift + (d.effort > 0 ? d.effort * (1 - d.cfg.drift) * 0.85 : d.effort * d.cfg.drift * 0.85)) { d.drifting = true; d.driftDir = Math.sign(turn); d.stuck = 0; inp.drift = true; steer = d.driftDir * Math.max(0.4, Math.abs(steer)); }
        else d.driftWait = d.rng.range(0.8, 1.6);
      }
    }
  }
  if (d.mistake > 0 && d.mistakeKind === 1) steer *= 0.45;
  if (d.mistake > 0 && d.mistakeKind === 2) steer = clamp(steer + d.driftDir * 0.25 + Math.sin(t * 9) * 0.35, -1, 1);
  inp.steer = steer;

  // tricks over jumps
  if (!c.grounded && c.hopT === 0 && c.airTime > 0.25 && c.trick === 0 && c.h > 1.2 && (d.cfg.drift > 0.3 || d.who.drift > 0.72)) {
    if (((d.tick + c.info.id * 7) >> 3) % 6 === 0) { inp.drift = !c.driftHeld; inp.steer = d.rng() < 0.5 ? steer : d.rng.sign(); }
  }
  // stuck: ask the drone for help
  if (c.V < 5) { d.respawnWait += dt; if (d.respawnWait > 1.6) { inp.respawn = true; d.respawnWait = 0; } } else d.respawnWait = 0;
}

/** Mean share of the lateral limit the racing line asks for between s and s + V·T. Signed, + = right. */
function cornerAhead(track: TrackRuntimeEx, s: number, V: number, T: number): number {
  let k = 0; for (let i = 0; i < 6; i++) k += track.lineCurvature(s + V * T * (i / 5));
  return ((k / 6) * V * V) / (60 * latScale(V));
}
/** Steering that bends a drift by `need` × lateral limit. */
const invBend = (need: number) => {
  const mid = driftBend(0);
  return need < mid ? clamp((need - mid) / (mid - FEEL.driftWide), -1, 0) : clamp((need - mid) / (FEEL.driftTight - mid), 0, 1);
};

/** Is there a car in the lane at `x`, from a little behind to `reach` metres ahead? */
function laneBusy(track: TrackRuntimeEx, c: Car, cars: Car[], x: number, reach: number, skip: number): boolean {
  for (let i = 0; i < cars.length; i++) {
    const o = cars[i]; if (o === c || i === skip || o.respawnTime > 0) continue;
    const gap = track.delta(c.s, o.s); if (gap > -7 && gap < reach && Math.abs(o.x - x) < 2.3 && (gap < 5 || o.V < c.V + 3)) return true;
  }
  return false;
}

function decide(d: Driver, race: RaceState, track: TrackRuntimeEx, c: Car, cars: Car[]) {
  const t = race.time, V = Math.max(20, c.V), rng = d.rng, who = d.who, W = track.widthAt(c.s), w = W * 0.5, tube = track.isTube(c.s);
  // personal line, changes every few seconds so nobody runs on rails
  if (t > d.offUntil) {
    const w1 = track.widthAt(c.s + V) * 0.5;
    d.offT = clamp(who.side * 1.6 + rng.range(-1, 1) * (1.2 + (1 - who.precision) * 5), -w1 * 0.4, w1 * 0.4) * (1 - 0.6 * Math.max(0, d.effort));
    if (Math.abs(track.lineCurvature(c.s + V * 0.8)) > 1 / 120) d.offT *= 0.45;
    d.offUntil = t + rng.range(2, 6);
  }
  island(d, track, c, cars, V);
  const base = d.lane < 900 ? d.lane : track.line(c.s + 20, 200).x + d.off;
  const bend = Math.max(Math.abs(track.lineCurvature(c.s + V * 0.35)), Math.abs(track.lineCurvature(c.s + V * 0.9)), Math.abs(track.lineCurvature(c.s + V * 1.5))) * V * V, straight = bend < 24;
  const inside = Math.sign(track.lineCurvature(c.s + V * 1.2)) || 1;

  // ── traffic ──
  let dodge = 0, best = 1e9, front = -1, back = -1, backGap = 1e9, pressed = false; d.follow = 999; d.nLo = -999; d.nHi = 999;
  for (let i = 0; i < cars.length; i++) {
    const o = cars[i]; if (o === c || o.respawnTime > 0) continue;
    const gap = track.delta(c.s, o.s); if (gap > 90 || gap < -40) continue;
    let side = o.x - c.x; if (tube) { if (side > w) side -= W; else if (side < -w) side += W; }
    const vx = c.V * Math.sin(c.yaw - c.beta), ox = o.V * Math.sin(o.yaw - o.beta), cl = c.V - o.V, soon = side + (ox - vx) * 0.25;
    if (gap > 0) {
      // the same piece of road: match the speed instead of punting them (the hard ones sit closer)
      if (gap < 9 + Math.max(0, cl) * 0.5 && (Math.abs(side) < 2.15 || Math.abs(soon) < 1.9)) d.follow = Math.min(d.follow, o.V + lerp(0.2, 2.4, who.aggression) + (gap - 6) * 0.9 + (o.info.isPlayer ? -0.5 : 0));
      if (gap < 12 + Math.max(0, cl) * 1.15 && Math.abs(side) < 3 && gap < best) { best = gap; front = i; }
      else if (gap < 36 && gap > 6 && Math.abs(side) < 5.5 && cl < 5 && best > 1e8 && front < 0) front = i;
    } else if (gap > -28 && Math.abs(side) < 5) {
      if (gap > -11) pressed = true;
      if (-gap < backGap && (cl < -0.5 || o.slipstream > 0.45)) { backGap = -gap; back = i; }
    }
    // side by side: that part of the road is taken. Hard racers leave less room.
    const a0 = gap > 0 ? 5.6 + Math.max(0, cl) * 0.45 : 5.6 + Math.max(0, -cl) * 0.35;
    if (Math.abs(gap) < a0 && !tube && Math.abs(side) > 1.5) {
      const need = c.p.halfW + o.p.halfW + lerp(0.95, 0.3, who.aggression) + (o.info.isPlayer ? SKILL[race.difficulty].room : 0), dr = ox * 0.12;
      if (side > 0) d.nHi = Math.min(d.nHi, o.x + Math.min(0, dr) - need); else d.nLo = Math.max(d.nLo, o.x + Math.max(0, dr) + need);
    }
  }

  // ── attack: sit in the tow while it charges, then pull out on the better side ──
  if (front >= 0) {
    const o = cars[front], gap = track.delta(c.s, o.s), cl = c.V - o.V;
    if (d.tow !== front || t > d.towUntil) { d.tow = front; d.towUntil = t + rng.range(3, 6); d.towWait = rng() < who.draft * (0.35 + 0.65 * d.cfg.pace); }
    if (d.towWait && straight && c.slipstream < 0.97 && gap > 6 && gap < 34 && cl < 7 && c.boostTime < 0.3) dodge = o.x - base;
    else if (best < 1e8 || (c.slipstream >= 0.97 && gap < 26)) {
      if (cl > -1.5 || who.aggression > 0.55 || c.slipReady > 0) {
        if (d.pass !== front || t > d.passUntil) {
          const L = o.x - 3.15, R = o.x + 3.15; let sl = o.x + w, sr = w - o.x;                    // metres of road on either side
          if (inside > 0) sr += 2.5; else sl += 2.5;
          if (laneBusy(track, c, cars, L, 24, front)) sl -= 7; if (laneBusy(track, c, cars, R, 24, front)) sr -= 7;
          if (o.x + w < 3.3) sl -= 20; if (w - o.x < 3.3) sr -= 20;
          if (c.x < o.x) sl += 1.6; else sr += 1.6;                                                 // no needless crossing
          d.pass = front; d.passSide = sr > sl ? 1 : -1; d.passUntil = t + 1.1;
        }
        dodge = o.x + d.passSide * 3.15 - base;
        if (best > 1e8) best = gap;
      }
    }
  }
  // ── defend: one move to cover the inside, then hold the line ──
  if (back >= 0 && backGap > 5.5 && t > d.guardNext && best > 1e8 && straight && !tube) {
    const o = cars[back];
    if (rng() < who.defend * SKILL[race.difficulty].defend * (o.info.isPlayer && race.difficulty === 'cadet' ? 0.3 : 1)) { d.guardX = clamp(lerp(o.x, inside * w * 0.45, 0.5), c.x - 3.4, c.x + 3.4); d.guardUntil = t + rng.range(1.1, 1.8); }
    d.guardNext = t + rng.range(4.5, 8);
  }
  if (t < d.guardUntil && best > 1e8) dodge = d.guardX - base;
  // ── mistakes: more of them with somebody in the mirrors and on the last lap ──
  d.nextMistake -= (8 / 120) * (1 - 0.8 * Math.max(0, d.effort)) * (pressed ? 2.2 : 1) * (c.lap >= race.laps && c.rank <= 3 ? 1.4 : 1);
  if (d.nextMistake <= 0) {
    d.mistake = rng.range(0.35, 0.8); d.mistakeKind = rng.int(3) as 0 | 1 | 2;
    d.nextMistake = rng.range(30, 90) / Math.max(0.1, who.mistakes * (d.skill < 0.9 ? 1.6 : 1));
  }
  // mines ahead
  for (let i = 0; i < race.mines.length; i++) if (race.mines[i].alive) {
    const mi = race.mines[i], ms = (mi as unknown as { s: number; x: number }), gap = track.delta(c.s, ms.s);
    if (gap > 4 && gap < V * 0.8 && Math.abs(ms.x - c.x) < 2.6 && best > gap) { dodge = (c.x >= ms.x ? 1 : -1) * 3.2; best = gap; }
  }
  // item gates and boost pads worth a detour
  if (best > 1e8 && t > d.guardUntil && d.effort > -0.6) {
    d.padX = NaN;
    const bs = track.features.boosts, bx = race.boxes; for (let i = 0; i < bs.length; i++) { const b = bs[i], g = track.delta(c.s, b.s); if (g > 8 && g < V * 1.3 && Math.abs(b.x - c.x) < 7) { d.padX = b.x; dodge = b.x - (d.lane < 900 ? d.lane : track.line(b.s, 200).x + d.off); } }
    if (Number.isNaN(d.padX) && bx.length && !c.item && c.itemRoll <= 0) for (let i = 0; i < bx.length; i++) {
      const b = bx[i]; if (b.cooldown > 0) continue; const g = track.delta(c.s, b.s);
      if (g > 6 && g < V * 1.1) { const e = b.x - c.x; if (Math.abs(e) < best && Math.abs(e) < 6) { best = Math.abs(e); dodge = b.x - (track.line(b.s, 200).x + d.off); } }
    }
  }
  d.dodgeT = clamp(dodge, -9, 9);
  if (d.cfg.items) useItem(d, race, track, c, cars, straight);
}

/** Split road ahead: wide side, racing line, a boost, or simply where fewer cars go. */
function island(d: Driver, track: TrackRuntimeEx, c: Car, cars: Car[], V: number) {
  const is = track.features.islands;
  if (d.isl >= 0) { const q = is[d.isl], past = track.delta(q.s1, c.s); if (past > 0 && past < track.length * 0.4) { d.isl = -1; d.lane = 999; } return; }
  for (let i = 0; i < is.length; i++) {
    const q = is[i], g = track.delta(c.s, q.s0); if (g < 0 || g > V * 1.9) continue;
    const mid = (q.s1 - q.s0) * 0.5, sm = q.s0 + mid, hw = islandHalf(q, mid), w = track.widthAt(sm) * 0.5, wl = q.x - hw + w, wr = w - q.x - hw, lineX = track.line(sm, 200).x;
    let l = wl * 0.35 + d.rng() * 2.2, r = wr * 0.35 + d.rng() * 2.2;
    if (lineX < q.x) l += 1.6; else r += 1.6; if (c.x < q.x) l += 0.8; else r += 0.8;
    const bs = track.features.boosts; for (let k = 0; k < bs.length; k++) { const e = track.delta(q.s0, bs[k].s); if (e > 0 && e < q.s1 - q.s0) { if (bs[k].x < q.x) l += 1; else r += 1; } }
    for (let k = 0; k < cars.length; k++) { const o = cars[k], e = track.delta(c.s, o.s); if (o === c || e < -6 || e > V * 1.2) continue; if (o.x < q.x) l -= 0.9; else r -= 0.9; }
    d.isl = i; const right = r > l;
    d.lane = right === lineX > q.x ? 999 : right ? q.x + hw + wr / 2 : -w + wl / 2;
    return;
  }
}

/** Items are used when they do something: tows and straights for boosts, clear shots, mines on somebody's line, shields for real threats. */
function useItem(d: Driver, race: RaceState, track: TrackRuntimeEx, c: Car, cars: Car[], straight: boolean) {
  if (!c.item || c.itemRoll > 0) { d.itemAt = 0; return; }
  const t = race.time, rng = d.rng, V = Math.max(20, c.V), sk = SKILL[race.difficulty];
  if (d.itemAt === 0) d.itemAt = t + rng.range(0.6, 2.2) + d.who.hoard * rng.range(0, 7);
  const left = race.laps * track.length - c.progress, lastLap = c.lap >= race.laps, closing = left < V * 9;
  let ahead = 1e9, behind = 1e9, a = -1, b = -1, crowd = 0, hurt = false;
  for (let i = 0; i < cars.length; i++) if (cars[i] !== c) {
    const o = cars[i], g = o.progress - c.progress;
    if (g > 0) { if (g < ahead) { ahead = g; a = i; } if (g < 330 && !o.finished) crowd++; if (g < 700 && t - o.hitAt < sk.mercy) hurt = true; } else if (-g < behind) { behind = -g; b = i; }
  }
  // a gate is coming up: an item kept past it is an item not collected
  let gate = false; const bx = race.boxes; for (let i = 0; i < bx.length; i++) { const g = track.delta(c.s, bx[i].s); if (g > V * 0.6 && g < V * 2.6) { gate = true; break; } }
  const calm = d.effort < -0.45, ready = (t > d.itemAt || closing || (gate && d.who.hoard < 0.75)) && !(calm && !closing && t < d.itemAt + 14);
  const spare = (i: number) => i >= 0 && t - cars[i].hitAt >= sk.mercy * (cars[i].info.isPlayer ? 1 : 1.5);   // somebody who has just been hit gets a break, whoever chases a leader would never arrive otherwise
  let use = false; const th = c.threats, soon = Math.min(th.missile || 9, th.emp || 9, th.comet || 9) % 9;
  switch (c.item) {
    case 'surge': case 'surge3': use = ready && c.grounded && c.boostTime < 0.15 && (straight || (closing && left < V * 3)) && d.follow > 900; break;
    case 'missile': {
      const o = a >= 0 ? cars[a] : null;
      if (o && c.rank > 1) use = ready && spare(a) && ahead > 14 && ahead < 170 && o.shieldTime <= 0 && o.invuln <= 0 && o.cometTime <= 0 && Math.abs(track.kappaAt(c.s + V)) < 1 / 80;
      else if (c.rank === 1 && b >= 0 && behind > 8 && behind < 60 && ready && spare(b) && Math.abs(cars[b].x - c.x) < 3) { use = true; c.input.lookBack = true; }
      break;
    }
    case 'mine': {
      if (c.threat > 0 && c.threat < 0.9) use = true;                                                 // a mine stops a missile
      else if (ready && b >= 0 && behind > 7 && behind < 75 && spare(b)) use = Math.abs(cars[b].x - c.x) < 2.6 || Math.abs(track.line(c.s, 200).x - c.x) < 1.6 || t > d.itemAt + 9;
      break;
    }
    case 'aegis': use = (soon > 0 && soon < lerp(0.7, 1.5, sk.items)) || (closing && behind < 30) || (gate && t > d.itemAt + 9 + d.who.hoard * 8); break;
    case 'emp': use = ready && c.rank > 1 && (crowd >= 2 || lastLap) && crowd > 0 && c.boostTime < 0.5 && !hurt; break;
    case 'comet': use = t > d.itemAt - d.who.hoard * 6 || lastLap; break;
  }
  if (use) { const three = c.item === 'surge3'; c.input.item = true; d.itemAt = three ? t + (closing ? 1.2 : rng.range(1.8, 3.5)) : 0; }
}

/** Comet autopilot and post-finish cruise: clean line, no tactics. */
export function autopilot(track: TrackRuntimeEx, c: Car, pace: number) {
  const inp = c.input, V = Math.max(8, c.V), look = clamp(9 + V * 0.3, 14, 50), L = track.line(c.s + look, 200);
  let ex = L.x - c.x;
  if (track.isTube(c.s)) { const w = track.widthAt(c.s); if (ex > w / 2) ex -= w; else if (ex < -w / 2) ex += w; }
  const phi = c.yaw - c.beta, kap = 0.5 * (track.kappaAt(c.s + V * 0.1) + track.kappaAt(c.s + V * 0.2));
  const omega = (kap * V) / Math.max(0.4, 1 - kap * c.x) + (clamp(Math.atan2(ex, look * 0.7), -0.6, 0.6) - phi) * 5;
  inp.steer = clamp((omega * V) / lateralLimit(track, c), -1, 1);
  let vt = 999;
  for (let q = 0; q < 6; q++) { const a = q * q * 4, lim = track.line(c.s + a, 999).speed * LINE * Math.sqrt(c.p.ls) * pace; vt = Math.min(vt, Math.sqrt(lim * lim + 70 * a)); }
  inp.throttle = V > vt ? 0 : 1; inp.brake = V > vt * 1.05 ? 0.8 : 0; inp.drift = false; inp.item = false; inp.respawn = false; inp.lookBack = false;
}
