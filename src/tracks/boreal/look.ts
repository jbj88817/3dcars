/** Mood of the lap: polar dawn. Sun azimuth and elevation must match SUN_AZ / SUN_EL in tools/blender/boreal/common.py (baked shadows). */
import type { Look, RoadStyle, TrackRuntime } from '../../core/types';

const AZ = (26 * Math.PI) / 180, EL = (9.5 * Math.PI) / 180;
export const SUN: [number, number, number] = [Math.sin(AZ) * Math.cos(EL), Math.sin(EL), -Math.cos(AZ) * Math.cos(EL)];

export const LOOK: Look = {
  sunDir: SUN, sunColor: '#ffb48a', sunIntensity: 6.2, hemiSky: '#7f9fe0', hemiGround: '#8fa6cf', hemiIntensity: 0.62, envIntensity: 0.62, exposure: 0.98,
  fog: { color: '#8ea3cf', density: 0.00016, heightFalloff: 0.0032, baseY: 60, sunScatter: '#ff9a63', sunScatterPower: 5, sunScatterStrength: 0.62, maxOpacity: 0.9 },
  bloom: { threshold: 1.15, knee: 0.5, strength: 0.13, radius: 0.8 },
  grade: { lift: [0, 0, 0.002], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1.1, contrast: 1.07, shadowTint: '#4f78b8', highlightTint: '#ffd3b8', tintStrength: 0.14 },
  ssr: { strength: 0.9, maxRoughness: 0.5 }, ao: { strength: 1, radius: 2.4 }, godrays: 0.35, flare: 0.55, vignette: 0.22, grain: 0.015,
  weather: { kind: 'none', intensity: 0 },
};
export const ROAD: RoadStyle = {
  kind: 'ceramic', base: '#59626c', line: '#eef4f8', edge: '#ffa75a', edgeEmissive: 2.6, kerbA: '#e2515c', kerbB: '#eef3f7', roughness: 0.30, wetness: 0.12, rail: 'glass', railColor: '#dfeaf2',
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Canyon: the sun stays on the rims, more air between the walls. Cathedral: no sun, still blue air, no snowfall. */
export function makeLookAt(track: TrackRuntime) {
  const z = (tag: string) => track.features.zones.find((q) => q.tag === tag)!, can = z('canyon'), cave = z('cave');
  return (s: number, out: Look): Look => {
    const c = ss(can.s0 + 20, can.s0 + 160, s) * (1 - ss(cave.s1 - 40, cave.s1 + 30, s)), q = ss(cave.s0 + 4, cave.s0 + 40, s) * (1 - ss(cave.s1 - 30, cave.s1 + 8, s));
    out.exposure = mix(mix(LOOK.exposure, 1.20, c), 1.32, q);
    out.sunIntensity = mix(LOOK.sunIntensity, 5.4, q);
    out.hemiIntensity = mix(mix(LOOK.hemiIntensity, 0.84, c), 0.64, q);
    out.fog.color = q > 0.5 ? '#4f93c4' : c > 0.5 ? '#86b0da' : LOOK.fog.color;
    out.fog.density = mix(mix(LOOK.fog.density, 0.0011, c), 0.0016, q);
    out.fog.heightFalloff = mix(mix(LOOK.fog.heightFalloff, 0.012, c), 0.006, q);
    out.fog.sunScatterStrength = mix(mix(LOOK.fog.sunScatterStrength, 0.25, c), 0, q);
    out.weather.intensity = LOOK.weather.intensity; out.weather.kind = 'none';
    out.flare = mix(LOOK.flare, 0, q); out.godrays = mix(LOOK.godrays, 0.1, q);
    out.ao.strength = 1; out.bloom.strength = mix(LOOK.bloom.strength, 0.17, q);
    return out;
  };
}
