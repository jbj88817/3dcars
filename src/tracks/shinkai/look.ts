import type { Look, RoadStyle } from '../../core/types';
import type { Path } from './path';

export const look: Look = {
  sunDir: [-0.35, 0.86, 0.36], sunColor: '#7f9fe6', sunIntensity: 0.16, hemiSky: '#25406e', hemiGround: '#5a3417', hemiIntensity: 0.30, envIntensity: 1.25, exposure: 1.18,
  fog: { color: '#0f1c33', density: 0.0024, heightFalloff: 0.024, baseY: 44, sunScatter: '#2c4a86', sunScatterPower: 3, sunScatterStrength: 0.03, maxOpacity: 0.93 },
  bloom: { threshold: 0.95, knee: 0.5, strength: 0.2, radius: 0.85 },
  grade: { lift: [0, 0.001, 0.004], gamma: [1, 1, 1.01], gain: [1.02, 1, 0.99], saturation: 1.06, contrast: 1.05, shadowTint: '#2f4f86', highlightTint: '#ffd3a0', tintStrength: 0.16 },
  ssr: { strength: 1, maxRoughness: 0.5 }, ao: { strength: 1, radius: 1.8 }, godrays: 0, flare: 0.35, vignette: 0.3, grain: 0.022, weather: { kind: 'rain', intensity: 0.85 },
};
export const road: RoadStyle = { kind: 'asphalt', base: '#15171b', line: '#cfd3d6', edge: '#ff7a1c', edgeEmissive: 2.6, kerbA: '#a81f24', kerbB: '#b9bcbf', roughness: 0.6, wetness: 1, rail: 'barrier', railColor: '#2b3036' };

interface Mood { s: number; fog: string; density: number; hemi: number; exposure: number; rain: number; sky: string; ground: string }
/** The colour script of the lap. */
export function moods(path: Path): (s: number, out: Look) => Look {
  const m = (n: string, d = 0) => path.m(n, d), W = '#14203a', O = '#2a1a14', J = '#0c211f', I = '#0c1830', C = '#141a2a';
  const k: Mood[] = [
    { s: 0, fog: W, density: 0.0021, hemi: 0.54, exposure: 1.15, rain: 0.85, sky: '#2a4676', ground: '#5a3a1e' },
    { s: m('market', -40), fog: O, density: 0.0042, hemi: 0.45, exposure: 1.12, rain: 0.7, sky: '#2a3a66', ground: '#7a3f14' },
    { s: m('e5', -40), fog: O, density: 0.0042, hemi: 0.45, exposure: 1.12, rain: 0.7, sky: '#2a3a66', ground: '#7a3f14' },
    { s: m('shrineIn'), fog: C, density: 0.0036, hemi: 0.51, exposure: 1.2, rain: 0.9, sky: '#2b4270', ground: '#4a2d1c' },
    { s: m('exp', -40), fog: I, density: 0.0020, hemi: 0.61, exposure: 1.2, rain: 0.9, sky: '#2d4c82', ground: '#3c2c22' },
    { s: m('sweepIn', -60), fog: I, density: 0.0020, hemi: 0.61, exposure: 1.2, rain: 0.9, sky: '#2d4c82', ground: '#3c2c22' },
    { s: m('sweepIn', 90), fog: '#0d2228', density: 0.0026, hemi: 0.58, exposure: 1.14, rain: 0.85, sky: '#27506a', ground: '#1f4a3c' },
    { s: m('jump.lip'), fog: C, density: 0.0026, hemi: 0.54, exposure: 1.18, rain: 0.85, sky: '#2b4270', ground: '#4a3020' },
    { s: m('wallOut', -40), fog: I, density: 0.0019, hemi: 0.61, exposure: 1.18, rain: 0.9, sky: '#2f5088', ground: '#33302e' },
    { s: m('roof', 40), fog: '#101d36', density: 0.0012, hemi: 0.72, exposure: 1.24, rain: 1, sky: '#345690', ground: '#2c2a2c' },
    { s: m('drop.lip'), fog: '#101d36', density: 0.0012, hemi: 0.72, exposure: 1.24, rain: 1, sky: '#345690', ground: '#2c2a2c' },
    { s: m('canyon2', -60), fog: J, density: 0.0044, hemi: 0.48, exposure: 1.16, rain: 0.7, sky: '#234a58', ground: '#1c4a34' },
    { s: m('under', -40), fog: J, density: 0.0044, hemi: 0.48, exposure: 1.16, rain: 0.7, sky: '#234a58', ground: '#1c4a34' },
    { s: m('under', -24), fog: '#1c130c', density: 0.0070, hemi: 0.20, exposure: 1.2, rain: 0, sky: '#3a2c20', ground: '#4a2c14' },
    { s: m('underX', -6), fog: '#1c130c', density: 0.0070, hemi: 0.20, exposure: 1.2, rain: 0, sky: '#3a2c20', ground: '#4a2c14' },
    { s: m('underX', 14), fog: '#1d1a20', density: 0.0036, hemi: 0.51, exposure: 1.14, rain: 0.7, sky: '#2a4270', ground: '#5a371c' },
    { s: m('chicaneX', -40), fog: '#1b1c28', density: 0.0030, hemi: 0.51, exposure: 1.14, rain: 0.8, sky: '#2a4270', ground: '#5a371c' },
    { s: path.L, fog: W, density: 0.0021, hemi: 0.54, exposure: 1.15, rain: 0.85, sky: '#2a4676', ground: '#5a3a1e' },
  ];
  return (s, out) => { // the colours switch, the numbers glide (the engine smooths both)
    let i = 0; while (i < k.length - 2 && k[i + 1].s <= s) i++; const a = k[i], b = k[i + 1], t = Math.max(0, Math.min(1, (s - a.s) / Math.max(1, b.s - a.s))), c = t < 0.5 ? a : b;
    out.fog.color = c.fog; out.hemiSky = c.sky; out.hemiGround = c.ground; out.fog.density = a.density + (b.density - a.density) * t; out.hemiIntensity = a.hemi + (b.hemi - a.hemi) * t; out.exposure = a.exposure + (b.exposure - a.exposure) * t; out.weather.intensity = a.rain + (b.rain - a.rain) * t; return out;
  };
}
