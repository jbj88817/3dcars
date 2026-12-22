/**
 * One colour per driver, used by every list, map and score. It starts from the paint of the car, is lifted until it reads on the dark
 * panels, and gives way to a mix with the second colour or the light colour of the livery when somebody in the same race already looks like that.
 */
import type { AppApi, Livery, RaceState, ResultRow } from '../core/types';
import { contrast, parseHex, toHex, type RGB } from './theme';

type Paint = Pick<Livery, 'base' | 'accent' | 'glow'>;
type Lab = [number, number, number];
const GROUND: RGB = [22, 22, 26], READ = 3, APART = 0.16;

const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);
function toLab(c: RGB): Lab {
  const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function toRgb([L, a, b]: Lab): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
/** Hue counts more than brightness: chips are small and sit on different grounds. */
export const apart = (p: Lab, q: Lab) => Math.hypot((p[0] - q[0]) * 0.75, (p[1] - q[1]) * 1.6, (p[2] - q[2]) * 1.6);
/** Same hue, just bright enough for a dark panel. Dark paints gain a little strength, so navy stays blue instead of turning grey. */
function lift(p: Lab): Lab {
  let q: Lab = [...p]; const strong = Math.hypot(p[1], p[2]) > 0.03 ? 1.012 : 1;
  for (let i = 0; i < 60 && contrast(toRgb(q), GROUND) < READ; i++) q = [q[0] + 0.012, q[1] * strong, q[2] * strong];
  return q;
}
const mixed = (p: Lab, q: Lab, t: number): Lab => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];

/** Colours for a field of cars. `first`: these keep the colour of their own paint, the others make room. */
export function distinct(paints: readonly Paint[], first: readonly number[] = []): string[] {
  const out: Lab[] = [], order = [...first, ...paints.map((_, i) => i).filter((i) => !first.includes(i))];
  const wish = paints.map((p) => { const b = toLab(parseHex(p.base)), a = toLab(parseHex(p.accent)), g = toLab(parseHex(p.glow)); return [b, mixed(b, a, 0.35), g, mixed(b, g, 0.5), a, mixed(b, [0.55, b[1], b[2]], 0.8), mixed(g, a, 0.4), mixed(g, [0.6, 0, 0], 0.35)].map(lift); });
  const near = (c: Lab, skip = -1) => out.reduce((m, q, i) => (i === skip || !q ? m : Math.min(m, apart(c, q))), 9);
  // Paint colours that nobody else has are settled first; whoever shares one looks for an alternative among what is left.
  const clash = (i: number) => wish.filter((w, k) => k !== i && apart(w[0], wish[i][0]) < APART).length;
  const rest = order.slice(first.length).sort((a, b) => clash(a) - clash(b) || a - b);
  for (const i of [...first, ...rest]) { const w = wish[i]; out[i] = w.find((c) => near(c) >= APART) ?? w.reduce((m, c) => (near(c) > near(m) ? c : m)); }
  // Rare: a late choice landed next to an earlier one. The rivals involved choose once more, now that everybody is known.
  for (let k = 0; k < 3; k++) for (const i of rest) if (near(out[i], i) < APART * 0.8) out[i] = wish[i].reduce((m, c) => (near(c, i) > near(m, i) ? c : m));
  return out.map((c) => toHex(toRgb(c)));
}

const cache = new WeakMap<RaceState, string[]>();
/** The colours of everybody in a race, by car index. */
export function driverColours(race: RaceState): string[] {
  let c = cache.get(race);
  if (!c) { c = distinct(race.cars.map((v) => v.info.livery), race.cars.flatMap((v, i) => (v.info.isPlayer ? [i] : []))); cache.set(race, c); }
  return c;
}
/** The same colours for the rows of a result: the race they belong to is still there. */
export function rowColours(app: AppApi, rows: readonly ResultRow[]): Map<ResultRow, string> {
  const race = app.race, same = !!race && rows.every((x) => race.cars[x.car]?.info.name === x.name);
  const own = same ? null : distinct(rows.map((x) => ({ base: x.color, accent: x.color, glow: x.color })), rows.flatMap((x, i) => (x.isPlayer ? [i] : [])));
  return new Map(rows.map((x, i) => [x, own ? own[i] : driverColours(race!)[x.car]]));
}
