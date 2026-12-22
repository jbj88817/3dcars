export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent approach factor: 1 - e^(-rate·dt). */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const wrapPi = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const sign = (v: number): 1 | -1 => (v < 0 ? -1 : 1);

/**
 * Tell the JS engine up front which fields hold fractions. A field that starts as 0 is stored as an integer; its first fraction later changes the
 * object's layout, throws away compiled code and leaves boxed numbers behind, thousands per second in the sim. `ints` stay integers.
 */
export function primeNumbers<T extends object>(o: T, ints: readonly string[] = []): T {
  const r = o as Record<string, unknown>;
  for (const k of Object.keys(o)) { const v = r[k]; if (typeof v !== 'number') continue; r[k] = ints.includes(k) ? 1 : 0.5; r[k] = v; }
  return o;
}

/** Small seeded generator (mulberry32). Every random choice in the sim goes through one of these. */
export interface Rng { (): number; range(a: number, b: number): number; int(n: number): number; pick<T>(a: readonly T[]): T; chance(p: number): boolean; sign(): 1 | -1 }
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const f = (() => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;
  f.range = (x, y) => x + (y - x) * f();
  f.int = (n) => Math.floor(f() * n);
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}
