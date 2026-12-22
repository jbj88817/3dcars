/** The live circuit map: one for the race HUD, one shared by both players in split screen. */
import type { RaceState, VehicleState } from '../core/types';
import { drawPlan, project, type Projection } from './trackmap';

export interface MapColours { accent: string; hot: string; paper: string; ink: string }

/** The chip has to be told apart on a dark tower and on the map, so very dark paint falls back to the accent or glow. */
export function chipColor(c: VehicleState): string {
  const l = c.info.livery, y = (h: string) => { const n = parseInt(h.replace('#', ''), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; };
  return y(l.base) > 70 ? l.base : y(l.accent) > 70 ? l.accent : l.glow;
}

export class MiniMap {
  private c: HTMLCanvasElement; private x: CanvasRenderingContext2D; private bg = document.createElement('canvas');
  private proj: Projection | null = null; private p = { x: 0, y: 0 }; private head: number[] = [];
  private col: MapColours = { accent: '#fff', hot: '#fff', paper: '#fff', ink: '#000' };
  constructor(private host: HTMLElement) { this.c = host.querySelector('canvas')!; this.x = this.c.getContext('2d')!; }

  size(race: RaceState, col: MapColours) {
    const dpr = Math.min(2, devicePixelRatio || 1), r = this.host.getBoundingClientRect(), w = Math.max(60, r.width), h = Math.max(60, r.height);
    this.col = col;
    for (const c of [this.c, this.bg]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    this.proj = project(race.track.def, w * dpr, h * dpr, w * dpr * 0.07);
    drawPlan(race.track.def, this.bg.getContext('2d')!, this.proj, col.paper, `rgb(${getComputedStyle(this.host).getPropertyValue('--ink-rgb')} / .82)`, col.accent, w * dpr * 0.0155);
  }

  /** `mine`: cars drawn as arrows, the first one on top. `tint` colours them, default the accent. */
  draw(race: RaceState, mine: readonly number[], tint?: readonly string[]) {
    const { x, proj: P, p: a, col } = this, W = this.c.width;
    if (!P) return;
    x.clearRect(0, 0, W, this.c.height);
    x.drawImage(this.bg, 0, 0);
    const R = W * 0.021;
    if (race.ghost?.visible) { P.to(race.ghost.pos.x, race.ghost.pos.y, race.ghost.pos.z, a); x.beginPath(); x.arc(a.x, a.y, R, 0, 7); x.lineWidth = R * 0.5; x.strokeStyle = col.hot; x.stroke(); }
    for (let k = race.order.length - 1; k >= 0; k--) {
      const i = race.order[k], c = race.cars[i];
      if (!c || mine.includes(i)) continue;
      P.to(c.pos.x, c.pos.y, c.pos.z, a);
      x.beginPath(); x.arc(a.x, a.y, R, 0, 7); x.fillStyle = chipColor(c); x.fill();
      x.lineWidth = R * 0.5; x.strokeStyle = col.ink; x.stroke();
    }
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    for (let k = mine.length - 1; k >= 0; k--) {
      const v = race.cars[mine[k]];
      if (!v) continue;
      P.to(v.pos.x, v.pos.y, v.pos.z, a);
      // heading: rotate the world velocity into map space
      const vx = v.vel.x * c - v.vel.z * s, vy = v.vel.x * s + v.vel.z * c;
      if (vx * vx + vy * vy > 4) this.head[k] = Math.atan2(vy, vx);
      x.save(); x.translate(a.x, a.y); x.rotate(this.head[k] ?? 0);
      x.beginPath(); x.moveTo(R * 2.5, 0); x.lineTo(-R * 1.5, R * 1.6); x.lineTo(-R * 0.7, 0); x.lineTo(-R * 1.5, -R * 1.6); x.closePath();
      x.lineJoin = 'round'; x.lineWidth = R * 1.1; x.strokeStyle = tint ? col.paper : col.ink; x.stroke(); x.fillStyle = tint?.[k] ?? col.accent; x.fill();
      x.restore();
    }
  }
}
