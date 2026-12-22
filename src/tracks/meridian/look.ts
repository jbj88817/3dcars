/** Mood of Meridian Bay: golden hour above, sunlit teal below the surface. */
import type { Look, RoadStyle, TrackRuntime } from '../../core/types';
import { DEFAULT_LOOK } from '../../render/look';

/** Towards the sun: heading 58°, about 11° above the horizon. */
export const SUN: [number, number, number] = [0.848, 0.2, -0.53];

export const LOOK: Look = {
  ...DEFAULT_LOOK,
  sunDir: SUN, sunColor: '#ffc186', sunIntensity: 6.4, hemiSky: '#9ab4e6', hemiGround: '#8f6f58', hemiIntensity: 0.74, envIntensity: 0.95, exposure: 0.86,
  fog: { color: '#b79a9e', density: 0.00021, heightFalloff: 0.0075, baseY: 0, sunScatter: '#ffa968', sunScatterPower: 22, sunScatterStrength: 0.17, maxOpacity: 0.95 },
  bloom: { threshold: 1.25, knee: 0.5, strength: 0.12, radius: 0.8 }, flare: 0.65, godrays: 0.11,
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.14, contrast: 1.13, shadowTint: '#2f6a80', highlightTint: '#ffdcb4', tintStrength: 0.16 },
  ssr: { strength: 1, maxRoughness: 0.5 }, ao: { strength: 1.05, radius: 1.8 }, vignette: 0.22, grain: 0.015,
};

/** Refraction bends the low sun down to about 43° under water. */
export const DEEP: Look = {
  ...LOOK,
  sunDir: [0.62, 0.68, -0.39], sunColor: '#9ff2e6', sunIntensity: 2.4, hemiSky: '#5fd0d2', hemiGround: '#1d5a62', hemiIntensity: 0.95, envIntensity: 0.9, exposure: 1.06,
  fog: { color: '#0e6a78', density: 0.0105, heightFalloff: 0, baseY: 0, sunScatter: '#58e0d0', sunScatterPower: 3, sunScatterStrength: 0.30, maxOpacity: 1 },
  bloom: { threshold: 1.0, knee: 0.5, strength: 0.2, radius: 0.85 }, flare: 0, godrays: 0,
  grade: { ...LOOK.grade, saturation: 1.12, contrast: 1.05, shadowTint: '#0f4f66', highlightTint: '#d8fff0', tintStrength: 0.25 },
  vignette: 0.3, weather: { kind: 'none', intensity: 0 },
};

export const ROAD: RoadStyle = { kind: 'ceramic', base: '#c2b5a0', line: '#f7f0e2', edge: '#ffa04a', edgeEmissive: 3.2, kerbA: '#e0573a', kerbB: '#f6efe2', roughness: 0.34, wetness: 0, rail: 'glass', railColor: '#ebe3d4' };

const hex = (a: number) => Math.round(a).toString(16).padStart(2, '0');
const blendHex = (a: string, b: string, t: number) => { let r = '#'; for (let i = 1; i < 7; i += 2) { const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); r += hex(x + (y - x) * t); } return r; };
const STEPS = 24;
/** All in-between looks are made once, so nothing is allocated per frame. */
function table(): Look[] {
  const lerp = (a: unknown, b: unknown, t: number): unknown => typeof a === 'number' ? a + ((b as number) - a) * t : typeof a === 'string' ? (a[0] === '#' ? blendHex(a, b as string, t) : a) : Array.isArray(a) ? a.map((v, i) => lerp(v, (b as unknown[])[i], t)) : Object.fromEntries(Object.entries(a as object).map(([k, v]) => [k, lerp(v, (b as Record<string, unknown>)[k], t)]));
  return Array.from({ length: STEPS + 1 }, (_, i) => { const t = i / STEPS, l = lerp(LOOK, DEEP, t) as Look; l.fog.density = LOOK.fog.density * Math.pow(DEEP.fog.density / LOOK.fog.density, t); return l; });
}
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeLookAt(T: TrackRuntime, tube0: number, tube1: number) {
  const L = table();
  return (s: number, out: Look): Look => { const q = T.wrap(s), w = smooth(tube0 + 6, tube0 + 66, q) * (1 - smooth(tube1 - 62, tube1 - 8, q)); return Object.assign(out, L[Math.round(w * STEPS)]); };
}
