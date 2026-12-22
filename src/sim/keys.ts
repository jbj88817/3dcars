/** Keyboard steering, shared by the game's input and the headless human driver. */
/** Next steer value for a held direction `want` (-1, 0, 1). Bites at once, then eases towards full lock: taps give small corrections, holding gives the full turn; quicker back through the centre. */
export function keySteer(k: number, want: number, dt: number): number {
  if (want && k * want < 0.32) k = want * 0.32;
  const near = Math.abs(k) < 0.72; k += (want - k) * (1 - Math.exp(-(want === 0 ? 15 : near ? 13 : 7.5) * dt));
  return Math.abs(want - k) < 0.01 ? want : k;
}
