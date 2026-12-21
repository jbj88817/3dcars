/** Physics constants shared by the track solver, the vehicle model and the AI. */
import type { Difficulty } from '../core/types';

/** Arcade gravity, m/s². Snappy jumps. */
export const GRAVITY = 25;
/** Grip-limited lateral acceleration at the Pro reference speed, m/s². */
export const LAT_REF = 60;
/** Brake deceleration, m/s². */
export const BRAKE_REF = 50;
/** Pro top speed, m/s (320 km/h). */
export const TOP_REF = 320 / 3.6;

export const CLASS_TOP: Record<Difficulty, number> = { cadet: 250 / 3.6, pro: TOP_REF, apex: 400 / 3.6 };

/** Lateral grip and braking scale with the class so faster classes stay drivable. 1 at Pro. */
export const latScale = (top: number) => Math.pow(top / TOP_REF, 0.8);

/** Tyre load → grip. `n` is the normal acceleration pressing the car on the road (m/s²). Crests go light, dips and banks bite. */
export const gripScale = (n: number) => {
  const r = n / GRAVITY;
  return r <= 0 ? 0.3 : Math.min(1.45, 0.3 + 0.7 * Math.sqrt(r));
};

/** Engine acceleration from standstill, m/s². */
export const ACCEL_REF = 36;
