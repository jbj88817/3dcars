/** Look → linear numbers, with a smooth crossfade. Allocation-free after the first use of each colour string. */
import * as THREE from 'three';
import type { Look } from '../core/types';

const cache = new Map<string, THREE.Color>();
export function hex(s: string): THREE.Color {
  let c = cache.get(s);
  if (!c) { c = new THREE.Color(s); cache.set(s, c); if (cache.size > 4000) cache.clear(); }
  return c;
}

export const DEFAULT_LOOK: Look = {
  sunDir: [0.4, 0.7, 0.3], sunColor: '#fff2dd', sunIntensity: 3,
  hemiSky: '#9fc4ff', hemiGround: '#4a4038', hemiIntensity: 0.6, envIntensity: 1, exposure: 1,
  fog: { color: '#a9bfd6', density: 0.0004, heightFalloff: 0.01, baseY: 0, sunScatter: '#ffd9a0', sunScatterPower: 8, sunScatterStrength: 0.6, maxOpacity: 0.95 },
  bloom: { threshold: 1.0, knee: 0.5, strength: 0.18, radius: 0.75 },
  grade: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], saturation: 1, contrast: 1, shadowTint: '#808080', highlightTint: '#808080', tintStrength: 0 },
  ssr: { strength: 1, maxRoughness: 0.5 }, ao: { strength: 1, radius: 1.6 }, godrays: 0, flare: 0, vignette: 0.25, grain: 0.02,
  weather: { kind: 'none', intensity: 0 },
};

/** Flat numeric state that can be interpolated in one loop. */
const N = 80;
const I = {
  sunDir: 0, sun: 3, hemiS: 6, hemiG: 9, env: 12, exposure: 13, fogC: 14, fogD: 17, fogF: 18, fogB: 19, scatC: 20, scatP: 23, fogM: 24,
  blT: 25, blK: 26, blS: 27, blR: 28, lift: 29, gamma: 32, gain: 35, sat: 38, con: 39, shT: 40, hiT: 43, tS: 46, ssrS: 47, ssrR: 48,
  aoS: 49, aoR: 50, god: 51, flare: 52, vig: 53, grain: 54, rain: 55, snow: 56, dust: 57, embers: 58, sunTint: 59, rig: 62,
} as const;
export { I as LK };

export class LookState {
  readonly v = new Float64Array(N);
  private t = new Float64Array(N);
  private fresh = true;
  set(l: Look) {
    const t = this.t;
    const col = (o: number, s: string, k = 1) => { const c = hex(s); t[o] = c.r * k; t[o + 1] = c.g * k; t[o + 2] = c.b * k; };
    const vec = (o: number, a: [number, number, number]) => { t[o] = a[0]; t[o + 1] = a[1]; t[o + 2] = a[2]; };
    const sl = Math.hypot(l.sunDir[0], l.sunDir[1], l.sunDir[2]) || 1;
    t[0] = l.sunDir[0] / sl; t[1] = l.sunDir[1] / sl; t[2] = l.sunDir[2] / sl;
    col(I.sun, l.sunColor, l.sunIntensity); col(I.sunTint, l.sunColor);
    col(I.hemiS, l.hemiSky, l.hemiIntensity); col(I.hemiG, l.hemiGround, l.hemiIntensity);
    t[I.env] = l.envIntensity; t[I.exposure] = l.exposure;
    col(I.fogC, l.fog.color); t[I.fogD] = l.fog.density; t[I.fogF] = l.fog.heightFalloff; t[I.fogB] = l.fog.baseY;
    col(I.scatC, l.fog.sunScatter, l.fog.sunScatterStrength); t[I.scatP] = l.fog.sunScatterPower; t[I.fogM] = l.fog.maxOpacity;
    t[I.blT] = l.bloom.threshold; t[I.blK] = l.bloom.knee; t[I.blS] = l.bloom.strength; t[I.blR] = l.bloom.radius;
    vec(I.lift, l.grade.lift); vec(I.gamma, l.grade.gamma); vec(I.gain, l.grade.gain); t[I.sat] = l.grade.saturation; t[I.con] = l.grade.contrast;
    col(I.shT, l.grade.shadowTint); col(I.hiT, l.grade.highlightTint); t[I.tS] = l.grade.tintStrength;
    t[I.ssrS] = l.ssr.strength; t[I.ssrR] = l.ssr.maxRoughness; t[I.aoS] = l.ao.strength; t[I.aoR] = l.ao.radius;
    t[I.god] = l.godrays; t[I.flare] = l.flare; t[I.vig] = l.vignette; t[I.grain] = l.grain; t[I.rig] = l.carLight ?? 1;
    const w = l.weather, k = w.intensity;
    t[I.rain] = w.kind === 'rain' ? k : 0; t[I.snow] = w.kind === 'snow' ? k : 0; t[I.dust] = w.kind === 'dust' ? k : 0; t[I.embers] = w.kind === 'embers' ? k : 0;
  }
  /** Next update() jumps straight to the target. */
  snap() { this.fresh = true; }
  update(dt: number) {
    const k = this.fresh ? 1 : 1 - Math.exp(-dt / 0.28); this.fresh = false;
    const v = this.v, t = this.t;
    for (let i = 0; i < N; i++) { const d = t[i] - v[i]; v[i] = Math.abs(d) < 1e-7 ? t[i] : v[i] + d * k; }
    const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l;
  }
}
