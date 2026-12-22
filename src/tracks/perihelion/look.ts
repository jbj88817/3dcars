import type { Look, RoadStyle } from '../../core/types';
import { SUN } from './space';

/** Hard white-gold sun, almost no fill from above, warm bounce from the giant and its rings below. */
export const look: Look = {
  sunDir: [SUN.x, SUN.y, SUN.z], sunColor: '#fff0d6', sunIntensity: 5.8,
  hemiSky: '#3b3734', hemiGround: '#b4502c', hemiIntensity: 0.95, envIntensity: 1.0, exposure: 1.0,
  fog: { color: '#000000', density: 0, heightFalloff: 0, baseY: 0, sunScatter: '#000000', sunScatterPower: 8, sunScatterStrength: 0, maxOpacity: 0 },
  bloom: { threshold: 1.15, knee: 0.5, strength: 0.17, radius: 0.72 },
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.06, contrast: 1.08, shadowTint: '#6f7f96', highlightTint: '#8d8272', tintStrength: 0.22 },
  ssr: { strength: 1, maxRoughness: 0.5 }, ao: { strength: 1.1, radius: 1.8 }, godrays: 0.0, flare: 0.26, vignette: 0.26, grain: 0.018,
  weather: { kind: 'none', intensity: 0 },
};
/** Hard light with solid deck sections (custom zones tagged 'deck'). */
export const road: RoadStyle = {
  kind: 'hardlight', base: '#78746f', line: '#f4efe4', edge: '#3a9dff', edgeEmissive: 2.6, kerbA: '#e2401f', kerbB: '#efe8da',
  roughness: 0.24, wetness: 0, rail: 'light', railColor: '#d9b26a',
  boards: false, // its own gold signs stand in every bend (world.ts)
};
