/** Which paints the rivals wear: never the player's, never one that could be taken for it, and as different from each other as the collection allows. */
import type { Livery } from '../core/types';

/** sRGB hex to OKLab, where distances match what eyes see. */
export function lab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]), m = Math.cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]), s = Math.cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** 1 for whites and pastels, 0 for full or dark colours: low sun and neon wash the hue out of a pale paint. */
const pale = (p: [number, number, number]) => Math.max(0, Math.min(1, (p[0] - 0.68) / 0.1)) * Math.max(0, Math.min(1, (0.12 - Math.hypot(p[1], p[2])) / 0.04));
/** 0 = same, about 0.1 = easily confused at speed, 0.3 = plainly different. Hue counts more than lightness: sun and shade change the latter. Two pale paints count as closer than their numbers say. */
export function paintDistance(a: Livery, b: Livery): number { const p = lab(a.base), q = lab(b.base); return Math.hypot((p[0] - q[0]) * 0.75, (p[1] - q[1]) * 1.6, (p[2] - q[2]) * 1.6) * (1 - 0.4 * Math.min(pale(p), pale(q))); }

/** How far a rival's paint has to be from the player's. */
export const APART = 0.17;

/** `count` paints from `all` for the rivals of whoever wears `taken`. `all` should come shuffled: it decides between equally good choices. */
export function rivalPaints(all: Livery[], taken: Livery[], count: number): Livery[] {
  const near = (l: Livery, to: Livery[]) => to.reduce((m, t) => Math.min(m, paintDistance(l, t)), 9);
  const pool = all.filter((l) => taken.every((t) => t.id !== l.id)), out: Livery[] = [], fair = pool.filter((l) => near(l, taken) >= APART), rest = pool.filter((l) => !fair.includes(l)).sort((a, b) => near(b, taken) - near(a, taken));
  // ask for a wide gap between the rivals first, then for less and less
  for (let gap = 0.2; out.length < count && fair.length && gap > -0.01; gap -= 0.03) for (let i = 0; i < fair.length && out.length < count; i++) if (near(fair[i], out) >= gap) { out.push(fair[i]); fair.splice(i--, 1); }
  while (out.length < count && rest.length) out.push(rest.shift()!);
  return out;
}
