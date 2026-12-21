/** Time-trial ghosts: 15 Hz samples of (s, x, h, yaw), delta-coded into a short base64 string. */
import * as THREE from 'three';
import type { VehicleState } from '../core/types';
import type { TrackRuntimeEx } from './track';
import { poseAt } from './vehicle';

const RATE = 15;
export interface GhostData { v: 1; car: string; livery: string; time: number; laps: number[]; n: number; d: string }
export interface GhostRecorder { sample(c: VehicleState, time: number): void; finish(time: number, laps: number[]): GhostData }
export interface Ghost { carId: string; time: number; laps: number[]; pose(track: TrackRuntimeEx, time: number, out: { pos: THREE.Vector3; quat: THREE.Quaternion; visible: boolean }): void; /** progress in metres at a time */ progressAt(t: number): number }

const Q = [20, 50, 30, 800]; // s 5 cm, x 2 cm, h 3 cm, yaw ~0.07°

export function createRecorder(car: string, livery: string): GhostRecorder {
  const raw: number[] = []; let next = 0;
  return {
    sample(c, t) {
      if (t < next / RATE || c.finished) return;
      next++; raw.push(Math.round(c.progress * Q[0]), Math.round(c.x * Q[1]), Math.round(c.h * Q[2]), Math.round(c.yaw * Q[3]));
    },
    finish(time, laps) { return { v: 1, car, livery, time, laps: laps.map((l) => +l.toFixed(3)), n: raw.length / 4, d: encode(raw) }; },
  };
}

/** Second-order delta for s, first-order for the rest, zig-zag varints. */
function encode(raw: number[]): string {
  const out: number[] = [], p = [0, 0, 0, 0]; let ps = 0;
  for (let i = 0; i < raw.length; i += 4) for (let k = 0; k < 4; k++) {
    let d = raw[i + k] - p[k]; p[k] = raw[i + k];
    if (k === 0) { const q = d; d -= ps; ps = q; }
    let z = d >= 0 ? d * 2 : -d * 2 - 1;
    while (z > 127) { out.push((z & 127) | 128); z = Math.floor(z / 128); }
    out.push(z);
  }
  let s = ''; for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode(...out.slice(i, i + 4096));
  return btoa(s);
}
function decode(d: string, n: number): Float32Array {
  const b = atob(d), out = new Float32Array(n * 4), p = [0, 0, 0, 0]; let ps = 0, j = 0;
  for (let i = 0; i < n * 4; i++) {
    let z = 0, m = 1, c: number; do { c = b.charCodeAt(j++); z += (c & 127) * m; m *= 128; } while (c & 128);
    let v = z & 1 ? -(z + 1) / 2 : z / 2; const k = i & 3;
    if (k === 0) { ps += v; v = ps; }
    p[k] += v; out[i] = p[k] / Q[k];
  }
  return out;
}

export function loadGhost(g: GhostData): Ghost | null {
  try {
    if (g.v !== 1 || g.n < 10) return null;
    const a = decode(g.d, g.n), at = (t: number, k: number) => { const f = Math.min(g.n - 1.001, Math.max(0, t * RATE)), i = Math.floor(f), q = f - i; let d = a[(i + 1) * 4 + k] - a[i * 4 + k]; if (k === 1 && Math.abs(d) > 10) d = 0; return a[i * 4 + k] + d * q; };
    return {
      carId: g.car, time: g.time, laps: g.laps, progressAt: (t) => at(t, 0),
      pose(track, t, out) { out.visible = t < g.time; if (out.visible) poseAt(track, track.startS + at(t, 0), at(t, 1), at(t, 2), at(t, 3), 0, out.pos, out.quat); },
    };
  } catch { return null; }
}
