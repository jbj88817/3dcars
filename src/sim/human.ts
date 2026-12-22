/**
 * A person at the keyboard, for the race lab only. Port of the outside critic's browser driver (shots/critic/driver.mjs): sees the road some frames late,
 * aims with a wandering error, taps the arrow keys in pulses, drifts by holding Shift through the bend, fires items a moment after getting them.
 * Everything goes through the same key ramp as the game, at 60 frames per second.
 */
import { clamp, createRng } from '../core/math';
import { keySteer } from './keys';
import type { Race } from './race';

/** `noise`: metres of aim error. `react`: frames of delay. `hold`: seconds before GO at which the throttle goes down (3 = held through the countdown, negative = late). */
export interface HumanStyle { noise: number; react: number; drift: boolean; items: boolean; hold: number }
export const HUMANS = {
  /** First evening with the game. */ beginner: { noise: 3, react: 5, drift: false, items: true, hold: 3 },
  /** Plays racing games. */ decent: { noise: 1.2, react: 2, drift: true, items: true, hold: 0.95 },
  /** Knows the circuits. */ expert: { noise: 0.4, react: 0, drift: true, items: true, hold: 0.6 },
} satisfies Record<string, HumanStyle>;

interface Seen { s: number; x: number; yaw: number; V: number; lx: number; look: number; lv: number; ks: Float64Array; gr: boolean; dc: number }

export function createHuman(race: Race, car: number, o: HumanStyle, seed: number) {
  const rng = createRng(seed ^ 0x3c6ef372), c = race.cars[car], T = race.track, inp = c.input, q: Seen[] = [], n = T.count;
  const at = (a: Float64Array, s: number) => a[((Math.floor(s / T.ds) % n) + n) % n];
  let nx = 0, tn = 0, duty = 0, steer = 0, dr = 0, dt0 = 0, itT = 0, shift = false, now = 0;
  const log: { s: number; t: number; charge: number }[] = [];
  /** Call before every second sim step. */
  return { log, frame() {
    now += 1 / 60; const V = c.speed, look = Math.max(14, V * 0.42), ks = new Float64Array(17); for (let i = 0; i < 17; i++) ks[i] = at(T.lineK, c.s + i * 10);
    q.push({ s: c.s, x: c.x, yaw: c.yaw, V, lx: at(T.lineX, c.s + look), look, lv: at(T.lineV, c.s + V * 0.8), ks, gr: c.grounded, dc: c.driftCharge }); if (q.length > o.react + 1) q.shift();
    const d = q[0]; if (now > tn) { tn = now + 0.6 + rng() * 0.9; nx = (rng() * 2 - 1) * o.noise; }
    inp.throttle = race.phase !== 'racing' && race.time < -o.hold ? 0 : o.hold < 0 && race.time < -o.hold ? 0 : 1;
    const err = d.lx + nx - d.x, ye = Math.atan2(err, d.look) - d.yaw, kNow = d.ks[1]; let kmax = 0; for (let i = 0; i < 9; i++) if (Math.abs(d.ks[i]) > Math.abs(kmax)) kmax = d.ks[i];
    let u = ye * 7 + kNow * d.V * 0.35; inp.brake = d.V > d.lv + 14 && !shift && d.gr ? 1 : 0;
    if (o.drift) {
      if (!dr && Math.abs(kmax) > 0.0085 && Math.abs(kNow) > 0.006 && d.gr && d.V > 45) { dr = Math.sign(kNow); dt0 = now; shift = true; }
      if (dr) {
        const T0 = now - dt0, end = (Math.abs(d.ks[2]) < 0.004 && T0 > 0.35) || T0 > 5 || d.ks[2] * dr < 0;
        if (end) { log.push({ s: c.s, t: T0, charge: c.driftCharge }); shift = false; dr = 0; } else u = ye * 6 + dr * 0.35;
      }
    }
    const mag = Math.min(1, Math.abs(u)); duty += mag; let on = false; if (duty >= 0.6) { on = true; duty = Math.min(0.5, duty - 1); } if (mag < 0.08) on = false;
    steer = keySteer(steer, on ? Math.sign(u) : 0, 1 / 60); inp.steer = clamp(steer, -1, 1); inp.drift = shift;
    if (o.items && c.item && c.itemRoll <= 0 && !itT) itT = now + 0.5 + rng() * 2.5; if (itT && now > itT) { inp.item = true; itT = 0; }
  } };
}
