/** The lap as plain numbers: samples for walking along it, and a hash of the space cars and cameras need, to keep everything else out of it. */
import * as THREE from 'three';
import type { TrackRuntime } from '../../core/types';
import { marks } from './layout';

export const rng = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export interface At { x: number; y: number; z: number; /** horizontal right */ rx: number; rz: number; half: number; /** y of the road edge on the asked side */ ey: number; up: number }

const CELL = 16, GROW = 2.4;
export class Path {
  readonly L: number; private f; private cells = new Map<number, number[]>(); private v = new THREE.Vector3();
  constructor(readonly track: TrackRuntime) {
    this.L = track.length; this.f = track.makeFrame();
    for (let s = 0; s < this.L; s += 3) {
      track.frameAt(s, this.f); const w = this.f.width / 2 + 0.6, tun = s > this.m('under', -28) && s < this.m('underX', 3);
      for (const h of tun ? [-1.6, 3, 7] : s > this.m('drop.lip', -5) && s < this.m('canyon2', 12) ? [-1.6, 3.2, 8.2, 13.5, 19] : s > this.m('jump.lip', -5) && s < this.m('jump.lip', 175) ? [-1.6, 3.2, 8.2, 13.5] : [-1.6, 3.2, 8.2]) for (let k = -3; k <= 3; k++) { track.toWorld(s, (w * k) / 3, h, this.v); const key = this.key(this.v.x, this.v.z); let c = this.cells.get(key); if (!c) this.cells.set(key, c = []); c.push(this.v.x, this.v.y, this.v.z, s); }
    }
  }
  private key(x: number, z: number) { return (Math.floor(x / CELL) + 2000) * 5000 + Math.floor(z / CELL) + 2000; }
  /** metres of a layout mark plus an offset */
  m(name: string, d = 0) { return this.track.nodeToS(marks[name]) + d; }
  at(s: number, side = 1, out: At = { x: 0, y: 0, z: 0, rx: 1, rz: 0, half: 10, ey: 0, up: 1 }): At {
    const f = this.track.frameAt(this.track.wrap(s), this.f), l = Math.hypot(f.t.x, f.t.z) || 1; out.x = f.pos.x; out.y = f.pos.y; out.z = f.pos.z; out.rx = -f.t.z / l; out.rz = f.t.x / l; out.half = f.width / 2; out.ey = f.pos.y + f.r.y * side * out.half; out.up = f.u.y; return out;
  }
  /** Calls back for every track sample inside an upright box (half sizes hw along its x, hd along its z) grown by the clearance radius. */
  private scan(cx: number, cz: number, hw: number, hd: number, yaw: number, y0: number, y1: number, cb: (y: number, s: number) => boolean, R = GROW): boolean {
    const c = Math.cos(yaw), n = Math.sin(yaw), r = Math.hypot(hw, hd) + R, W = hw + R, D = hd + R;
    for (let i = Math.floor((cx - r) / CELL); i <= Math.floor((cx + r) / CELL); i++) for (let k = Math.floor((cz - r) / CELL); k <= Math.floor((cz + r) / CELL); k++) {
      const a = this.cells.get((i + 2000) * 5000 + k + 2000); if (!a) continue;
      for (let j = 0; j < a.length; j += 4) { const dx = a[j] - cx, dz = a[j + 2] - cz, y = a[j + 1]; if (y < y0 - R || y > y1 + R || Math.abs(dx * c - dz * n) > W || Math.abs(dx * n + dz * c) > D) continue; if (cb(y, a[j + 3])) return true; }
    }
    return false;
  }
  hits(cx: number, cz: number, hw: number, hd: number, yaw: number, y0: number, y1: number, grow = GROW): boolean { return this.scan(cx, cz, hw, hd, yaw, y0, y1, () => true, grow); }
  /** Highest top a building standing on y0 may have (≤ y1). */
  top(cx: number, cz: number, hw: number, hd: number, yaw: number, y0: number, y1: number): number { let t = y1; this.scan(cx, cz, hw, hd, yaw, y0, y1, (y) => { t = Math.min(t, y - GROW - 0.4); return false; }); return t; }
  /** Horizontal distance from a point to the nearest piece of road (coarse), and its height. */
  near(x: number, z: number): { d: number; y: number; s: number } {
    let d = 1e9, y = 0, s0 = 0; for (let s = 0; s < this.L; s += 8) { const f = this.track.frameAt(s, this.f), e = Math.hypot(f.pos.x - x, f.pos.z - z); if (e < d) { d = e; y = f.pos.y; s0 = s; } } return { d, y, s: s0 };
  }
}
