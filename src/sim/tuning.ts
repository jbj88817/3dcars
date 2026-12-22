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

export const STEP = 1 / 120;

/** Everything about how a car feels lives here. Accelerations in m/s², rates in 1/s. */
export const FEEL = {
  // steering
  steerIn: 28, steerOut: 30,          // input smoothing
  yawRate: 22,                        // how fast the car reaches the asked yaw rate
  maxOmega: 2.0,                      // rad/s at low speed
  grip: 9.5,                          // how fast the velocity follows the nose
  gripCap: 1.22,                      // × lateral limit: above this the tyres let go
  aero: 0.6,                          // downforce: above class speed grip grows with this share of the extra speed squared, so a boost does not throw a car off a bend it can take flat
  brakeTurn: 0.14, liftTurn: 0.07,    // extra turn-in
  scrub: 0.75,                        // speed lost to slip angle
  align: 0.9,                         // hands-off: nose drifts back to the road direction
  bankPull: 0.5,
  // drift
  hopV: 4.7, hopG: 47, driftMinV: 15,
  driftLat: 1.1,                      // × lateral limit at neutral steer 'g' below
  driftWide: 0.16, driftMid: 0.72, driftTight: 1.42,
  driftAngle: 0.31, driftAngleSteer: 0.19,
  driftDrag: 0.03,                    // speed lost per second at full angle, share
  driftBrake: 0.05,                   // and at full lock into the corner: tight costs speed
  tier: [0.33, 0.66, 0.91] as const,    // seconds of ideal drifting per tier
  /** Held past the last tier, the release lasts longer: share of its time per extra second, and the most. */
  over: 0.5, overMax: 1,
  /** Linked drifts: a slide begun within `linkTime` s of the last release starts with this share of its charge, but always below the first tier. */
  linkTime: 1.6, link: 0.6, linkMax: 0.95,
  /**
   * Drift boosts draw on a reserve that refills in `spool` s, bent by the power `spoolPow`: half full after eight seconds, next to nothing after three, so one good slide per bend beats
   * pumping it with short ones. `spoolUse`: share of the reserve a boost of tier 1, 2, 3 takes, so a small slide does not spoil the big one after it.
   */
  spool: 10.5, spoolPow: 2.2, spoolUse: [0.2, 0.6, 0.9] as const,
  /** A faster class is through the same bend sooner, so it charges quicker: power of the speed ratio. */
  classCharge: 3,
  // boosts: [seconds, top speed multiplier, instant kick m/s]
  boost: {
    pad: [1.1, 1.22, 8], drift1: [1.6, 1.18, 9], drift2: [3, 1.22, 11], drift3: [3.9, 1.25, 12], surge: [1.9, 1.25, 11],
    slip: [1.2, 1.14, 5], trick: [0.85, 1.15, 5], start: [1.3, 1.18, 7], comet: [0.3, 1.3, 6],
  } as Record<string, readonly [number, number, number]>,
  /** A second boost on top of a running one adds this share of the shorter time, and no speed. */
  boostStack: 0.3, boostMax: 5.5,
  /** Nothing goes much faster than this × class speed (Pro 420, Apex 520 km/h): photons, tow, boost and slopes share it. */
  vCap: 1.3,
  boostAccel: 86,
  overspeedDecay: 0.48,               // momentum: how slowly extra speed fades
  /** The drawn nose runs ahead of the physics by this much at full lock (rad), so hands and eyes agree within a frame; more in a slide. */
  lead: 0.05, leadDrift: 0.075, leadRate: 48,
  /** Passing a car this close (m between the bodies), this much faster (m/s): a small push. */
  nearGap: 0.95, nearSpeed: 4.5, nearKick: 3.5, nearTime: 0.45,
  // air
  airLat: 15, airGuide: 0.75, stick: 9,
  /** Half-pipes and the outside of pipes hold a car at least this hard, m/s²: nobody floats off the inner wall for seconds. */
  pipeHold: 13,
  // walls
  /**
   * A touch takes the share `wallTouch` + `wallLoss` x sin(angle)^`wallPow` of the speed: 1% at 3 degrees, 6% at 8, 23% at 16. Speed alone comes back within a second, so from `wallHard[0]` to `wallHard[1]` (sin of the
   * angle) the engine also gasps for up to `wallGasp` s and a running boost gets up to `wallBoost` s shorter. From `wallWipe` on the drift charge is gone.
   */
  wallBounce: 0.22, wallTouch: 0.005, wallLoss: 3.0, wallPow: 2.0, wallMax: 0.5, wallHard: [0.14, 0.34] as const, wallGasp: 0.9, wallBoost: 0.4, wallWipe: 0.26, wallScrape: 9,
  /** `grind` (0..1) grows with every knock and every second along the wall and fades away from it. Up to `grindFree` it costs nothing extra: a brush is forgiven, leaning on the barrier is not. */
  grindHit: 0.1, grindAngle: 1.3, grindTime: 0.95, grindFade: 0.32, grindFree: 0.22, grindDrag: 1.28, grindHitLoss: 1.6,
  /** Unrailed edges pull a car back that slides out slowly: metres of reach and the most it can do, m/s². */
  edgeReach: 3.4, edgePull: 60,
  /** Extra shove of the engine at low speed, so nobody crawls after the lights, a hit or a rescue. */
  launch: 0.85, launchTo: 62,
  /** Weapon hits: speed kept at the blow and at the end of the spin, seconds of spin, seconds nobody can hit the car again. */
  hitKeep: 0.76, hitEnd: 0.45, hitTime: 1.15, hitSafe: 4,
  slope: 0.36,
};
