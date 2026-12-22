/**
 * Television director for the race behind the title and the menus. It looks for the best story on the road (a jump, a slide, a fight, a boost),
 * picks a shot that suits it and the place, and cuts on the action: right after the car has whipped past, on landing, when a slide begins.
 * The subject stays right of the centre; the left third belongs to the word mark and the menu.
 * At night the car gets two film lights from the effect-light pool, or it would be a black shape in front of the neon.
 *
 * Hook: `focusCar = director.update(dt, race, rig.state, fx)` instead of `rig.update(...)`; `director.light(race)` after the visuals (they fill the same pool); `director.release(camera)` when the show is over.
 */
import * as THREE from 'three';
import { TrackFlag, type CameraRigState, type FrameFx, type Quality, type RenderEngine, type TrackFrame } from '../../core/types';
import { clamp, clamp01, createRng, damp, lerp, smoothstep } from '../../core/math';
import type { Race } from '../../sim/race';
import { fxLights, shiftLens } from './common';
import type { TrackRuntimeEx } from '../../sim/track';
import type { Car } from '../../sim/vehicle';

/** What the director knows about a car at the moment of a cut. */
interface Story { car: number; c: Car; V: number; /** metres to the nearest rival */ near: number; /** metres to the next gap's lip, or Infinity */ gap: number; lip: number; land: number; closed: boolean; grav: boolean; bend: number }
interface Live { def: ShotDef; story: Story; t: number; dur: number; side: 1 | -1; s: number; x: number; h: number; blind: number; passed: number; seed: number }
interface ShotDef {
  id: string;
  /** Stands beside the road and pans; otherwise it flies with the car. */
  fixed?: boolean;
  /** 0 = does not fit this story. */
  score(q: Story): number;
  /** Seconds on screen: least and most. */
  dur: [number, number];
  /** Fixed shots: seconds until the car arrives, how long to hold after it has passed, and where to stand. */
  lead?: [number, number]; hold?: number; stand?(q: Story, half: number, side: number, rnd: () => number): [x: number, h: number];
  /** Fixed: picture height in metres at the car (long lens), or a constant field of view when negative. */
  span?: number;
  /** Moving shots: angle round the car (0 behind, π in front), distance, height above the road, lens. u runs 0..1. */
  path?(u: number, q: Story): { a: number; d: number; h: number; fov: number; aim?: number };
  aperture: number;
}

const open = (q: Story, k: number) => (q.closed ? 0 : k);
const SHOTS: ShotDef[] = [
  // beside the landing, the cars fly in overhead
  { id: 'jump', fixed: true, score: (q) => (q.gap < q.V * 0.36 && q.gap > q.V * 0.08 && !q.grav ? 5 : 0), dur: [1.4, 5.5], hold: 0.45, span: 12, aperture: 0.10 },
  // wing to wing through the air
  { id: 'fly', score: (q) => (q.gap < q.V * 0.35 && q.gap > 3 ? 5 : 0), dur: [1.2, 3.2], path: (u) => ({ a: lerp(2.35, 1.35, smoothstep(0, 1, u)), d: lerp(12, 10.5, u), h: lerp(0.9, 1.6, u), fov: 44 }), aperture: 0.03 },
  // long lens on the edge of the road, a second car stacked behind
  { id: 'tele', fixed: true, score: (q) => open(q, q.near < 22 ? 1.7 : 1.0), dur: [1.6, 5], lead: [2.2, 3.1], hold: 0.30, span: 6.4, stand: (_q, w, s, r) => [s * (w - 0.7), lerp(1.1, 2.4, r())], aperture: 0.20 },
  // lens almost on the tarmac, the car fills the picture for an instant
  { id: 'whip', fixed: true, score: (q) => open(q, 1.25), dur: [1.0, 3.6], lead: [1.25, 1.7], hold: 0.42, span: -46, stand: (_q, w, s, r) => [s * (w - 1.0), lerp(0.42, 0.75, r())], aperture: 0.05 },
  { id: 'track', score: (q) => 1.4 + (q.near < 12 ? 0.6 : 0), dur: [2.6, 4.4], path: (u) => ({ a: lerp(2.62, 1.78, u), d: lerp(8.3, 7.6, u), h: lerp(0.55, 0.8, u), fov: 42 }), aperture: 0.05 },
  // from the rear wheel forward: rim, flank, horizon
  { id: 'flank', score: (q) => (q.c.boostVis > 0.3 ? 1.6 : 0.8), dur: [2.2, 3.6], path: (u) => ({ a: lerp(0.52, 1.05, u), d: lerp(7.2, 8.0, u), h: lerp(0.62, 1.0, u), fov: 43, aim: 1.2 }), aperture: 0.05 },
  { id: 'front', score: (q) => (q.near < 26 ? 1.9 : 0.8), dur: [2.6, 4.6], path: (u) => ({ a: Math.PI - lerp(0.42, 0.16, u), d: lerp(9.2, 7.6, u), h: lerp(0.85, 1.35, u), fov: 38, aim: -1.0 }), aperture: 0.06 },
  { id: 'slide', score: (q) => (q.c.drift ? 3.2 : q.bend > 0.008 ? 0.9 : 0), dur: [2.2, 4.4], path: (u) => ({ a: lerp(2.35, 0.95, smoothstep(0, 1, u)), d: lerp(9.0, 8.2, u), h: lerp(0.8, 1.7, u), fov: 42 }), aperture: 0.05 },
  // high behind the pack, then down to the tail lights
  { id: 'dive', score: (q) => open(q, 1.25), dur: [3.2, 5], path: (u) => { const k = smoothstep(0, 0.9, u); return { a: lerp(0.30, 0.10, k), d: lerp(30, 10.5, k), h: lerp(15, 2.7, k), fov: lerp(46, 50, k), aim: lerp(14, 3, k) }; }, aperture: 0.02 },
  // drone that lets the pack run underneath
  { id: 'drone', score: (q) => open(q, 1.1), dur: [3.4, 5.4], path: (u) => ({ a: Math.PI - 0.32 + 0.1 * u, d: lerp(38, 24, u), h: lerp(9, 13, u), fov: 34, aim: -7 }), aperture: 0.03 },
  { id: 'orbit', score: (q) => (q.grav ? 2.6 : 0.6), dur: [3, 4.8], path: (u) => ({ a: lerp(2.9, 0.7, smoothstep(0, 1, u)), d: 8.2, h: lerp(1.0, 2.4, u), fov: 44 }), aperture: 0.04 },
];
/** The twelve pictures worth waiting for: kind of shot and the stretch of road (metres) where a cut to it pays. Chosen by eye from the reels of the finished circuits. */
const PICKS: Record<string, [shot: string, from: number, to: number][]> = {
  meridian: [['front', 1660, 1800], ['track', 3040, 3200], ['track', 4760, 4920]], // the pack under the skyway, the glass tunnel in the sea, palms against the sun
  boreal: [['slide', 1680, 1800], ['flank', 2440, 2580], ['flank', 4980, 5090]], // ice cave, out through the rings, boost along the kerb
  shinkai: [['track', 1880, 1960], ['front', 3640, 3780], ['front', 5380, 5500]], // rain under the towers, lantern street, the green arcade
  perihelion: [['orbit', 1540, 1680], ['flank', 3300, 3440], ['front', 3780, 3910]], // up the wall, past the gas giant, the pack on the rings
};
const UP = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), r = new THREE.Vector3(), d3 = new THREE.Vector3();

export class Director {
  /** Id of the running shot, for debugging and tests. */
  get shot() { return this.live?.def.id ?? ''; }
  /** Force one kind of shot (screenshots). */
  only: string | null = null;
  private live: Live | null = null; private rng; private recent: string[] = []; private side: 1 | -1 = 1; private up = new THREE.Vector3(0, 1, 0); private aim = new THREE.Vector3(); private aimV = new THREE.Vector3(); private t = 0; private f: TrackFrame; private gaps: { s0: number; s1: number }[];
  private picks: (typeof PICKS)[string]; private block = 0; private lat = 0; private lift = 0; private wasDrift: number[] = []; private shown = -1;
  constructor(private track: TrackRuntimeEx, private engine: RenderEngine, private quality: Quality, seed = 1) { this.rng = createRng(seed); this.f = track.makeFrame(); this.gaps = track.features.zones.filter((z) => z.kind === 'gap'); this.picks = PICKS[track.def.id] ?? []; }

  /** Shift of the picture: subject at 64 % of the width and a little above the middle on wide windows (the word mark lies below), centred on tall ones. */
  private lens(cam: THREE.PerspectiveCamera, fov: number) { const k = smoothstep(0.9, 1.6, cam.aspect); cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.max(1, 1.45 / cam.aspect))); shiftLens(cam, -0.135 * k, 0.065); }
  release(cam: THREE.PerspectiveCamera, fx: FrameFx) { this.live = null; cam.clearViewOffset(); fx.dof.enabled = false; }

  private read(i: number, race: Race): Story {
    const { track } = this, c = race.cars[i], v = c.view, V = Math.max(20, v.V); let near = 999, gap = Infinity, lip = 0, land = 0;
    for (const o of race.cars) if (o !== c) near = Math.min(near, Math.abs(track.delta(v.s, o.view.s)));
    for (const z of this.gaps) { const d = track.delta(v.s, z.s0); if (d > 0 && d < gap) { gap = d; lip = z.s0; land = z.s1; } }
    const fl = track.flagsAt(v.s) | track.flagsAt(v.s + V * 1.2) | track.flagsAt(v.s + V * 2.4); track.frameAt(v.s + V, this.f);
    const grav = (fl & TrackFlag.Grav) !== 0 || track.isTube(v.s) || track.isTube(v.s + V * 1.5) || this.f.u.y < 0.6;
    return { car: i, c, V, near, gap, lip, land, closed: grav || (fl & TrackFlag.Tunnel) !== 0, grav, bend: Math.abs(this.f.kappa) };
  }

  private cut(race: Race) {
    const { rng, track } = this, take: { q: Story; def: ShotDef; k: number }[] = [];
    for (const i of race.order) {
      const c = race.cars[i]; if (c.respawnTime > 0 || c.stunTime > 0 || c.view.V < 25) continue; const q = this.read(i, race);
      for (const def of SHOTS) { if (this.only && def.id !== this.only) continue; let k = def.score(q); if (k <= 0) continue; const age = this.recent.indexOf(def.id); if (age >= 0) k *= 0.12 + 0.17 * age; if (i === this.shown) k *= def.fixed ? 0.8 : 0.45; k *= 1.15 - 0.06 * c.rank; for (const p of this.picks) if (p[0] === def.id && c.view.s > p[1] && c.view.s < p[2]) k = Math.max(k, def.score(q)) * 3; take.push({ q, def, k: k * rng.range(0.6, 1.4) }); }
    }
    take.sort((x, y) => y.k - x.k); if (rng() < 0.32) this.side = this.side > 0 ? -1 : 1; // mostly the same side of the road from cut to cut, so the race keeps its direction on screen
    for (const { q, def } of take) {
      const v = q.c.view, L: Live = { def, story: q, t: 0, dur: rng.range(def.dur[0] + (def.dur[1] - def.dur[0]) * 0.45, def.dur[1]), side: q.c.drift && def.id === 'slide' ? (q.c.drift > 0 ? -1 : 1) : this.side, s: 0, x: 0, h: 0, blind: 0, passed: -1, seed: rng() * 100 };
      if (def.fixed) {
        let ok = false;
        for (let k = 0; k < 5 && !ok; k++) {
          if (def.id === 'jump') { L.s = track.wrap(q.land + rng.range(16, 34)); L.x = L.side * (track.widthAt(L.s) / 2 - 0.8); L.h = rng.range(1.4, 3.4); }
          else { L.s = track.wrap(v.s + q.V * rng.range(def.lead![0], def.lead![1])); [L.x, L.h] = def.stand!(q, track.widthAt(L.s) / 2, L.side, rng); }
          ok = !(track.flagsAt(L.s) & TrackFlag.Gap) && (def.id === 'jump' ? this.over(L.s, L.x, L.h, q.lip, v.x) : this.clear(L.s, L.x, L.h, v.s, v.x)); if (!ok) L.side = L.side > 0 ? -1 : 1;
        }
        if (!ok) continue;
      }
      this.live = L; this.shown = q.car; this.recent.unshift(def.id); this.recent.length = Math.min(5, this.recent.length); q.c.pos && this.aim.copy(q.c.pos); this.aimV.set(0, 0, 0); this.lat = v.x; (this.engine as unknown as { snapLook?: () => void }).snapLook?.(); return;
    }
    if (!this.live && take.length) { const { q } = take[0], def = SHOTS.find((s) => s.id === 'track')!; this.live = { def, story: q, t: 0, dur: 3, side: 1, s: 0, x: 0, h: 0, blind: 0, passed: -1, seed: 0 }; this.shown = q.car; this.aim.copy(q.c.pos); } else if (this.live) { this.live.t = 0; this.live.dur = 1.2; }
  }

  /** The line of sight stays above the tarmac and inside the barriers: then nothing of the scenery can be in the way. */
  private clear(s1: number, x1: number, h1: number, s0: number, x0: number): boolean {
    const { track } = this; track.toWorld(s1, x1, h1, a); track.toWorld(s0, x0, 0.8, b); const d = track.delta(s0, s1);
    for (let i = 1; i < 10; i++) { const u = i / 10, s = s0 + d * u; track.frameAt(s, this.f); d3.copy(b).lerp(a, u).sub(this.f.pos); if (d3.dot(this.f.u) < 0.12 || Math.abs(d3.dot(this.f.r)) > this.f.width / 2 + 1.2) return false; }
    return true;
  }

  /** From behind a landing the lip can be seen: neither edge of the road is in the way. */
  private over(s1: number, x1: number, h1: number, lip: number, x0: number): boolean {
    const { track } = this; track.toWorld(s1, x1, h1, a); track.toWorld(lip, x0, track.rampHeight(lip - 0.5, x0) + 1.5, b); const d = track.delta(lip, s1);
    for (let i = 0; i < 12; i++) { const u = i / 12, s = lip + d * u; if (track.flagsAt(s) & TrackFlag.Gap) continue; track.frameAt(s, this.f); if (d3.copy(b).lerp(a, u).sub(this.f.pos).dot(this.f.u) < 0.4) return false; }
    return true;
  }

  /** How much higher a low camera has to be so that no crest or bank hides the car (metres at the camera). */
  private rise(s1: number, cam: THREE.Vector3, s0: number, car: THREE.Vector3): number {
    const { track } = this, d = track.delta(s0, s1); let up = 0;
    for (let i = 2; i <= 10; i++) { const u = i / 10, s = s0 + d * u; if (track.flagsAt(s) & TrackFlag.Gap) continue; track.frameAt(s, this.f); up = Math.max(up, (0.42 - d3.copy(car).lerp(cam, u).sub(this.f.pos).dot(this.f.u)) / u); }
    return Math.min(up, 6);
  }

  /** Key and rim light on the hero car in the dark. Takes the two weakest slots of the pool, no shader variant and no new light. */
  light(race: Race) {
    const L = this.live, pool = fxLights(this.engine), dark = (this.engine as unknown as { darkness?: number }).darkness ?? 0; if (!L || dark < 0.05 || pool.length < 4) return;
    const c = race.cars[L.story.car], sd = L.side, key = pool[pool.length - 2], rim = pool[pool.length - 1]; d3.set(0, 0, 1).applyQuaternion(c.quat); n.set(0, 1, 0).applyQuaternion(c.quat); r.crossVectors(d3, n); this.track.frameAt(c.view.s, this.f); const q = r.dot(this.f.r) < 0 ? -sd : sd, k = d3.dot(this.f.t) < 0 ? -1 : 1;
    key.pos.copy(c.pos).addScaledVector(r, q * 3.0).addScaledVector(n, 4.4).addScaledVector(d3, k * 2.2); key.color.setRGB(0.86, 0.93, 1); key.radius = 10; key.intensity = 38 * dark;
    rim.pos.copy(c.pos).addScaledVector(r, -q * 3.4).addScaledVector(n, 3.0).addScaledVector(d3, -k * 3.2); rim.color.setRGB(1, 0.72, 0.46); rim.radius = 9.5; rim.intensity = 30 * dark;
  }

  /** Something worth cutting to happens right now. */
  private action(race: Race): boolean {
    let hit = false; for (let i = 0; i < race.cars.length; i++) { const c = race.cars[i]; if (c.drift && !this.wasDrift[i] && c.rank <= 5 && i !== this.shown) hit = true; this.wasDrift[i] = c.drift; if (c.rank <= 4) for (const z of this.gaps) { const g = this.track.delta(c.view.s, z.s0); if (g > c.V * 0.22 && g < c.V * 0.35) hit = true; } } return hit;
  }

  update(dt: number, race: Race, state: CameraRigState, fx: FrameFx): number {
    this.t += dt; if (!this.live) this.cut(race); let L = this.live; if (!L) return race.order[0];
    const { track } = this; L.t += dt; let c = L.story.c, v = c.view; const act = this.action(race); let done = c.respawnTime > 0 || c.stunTime > 0.2;
    if (L.def.fixed) {
      const past = track.delta(L.s, v.s); if (past > 0 && L.passed < 0) L.passed = L.t; if (L.passed >= 0 && L.t > L.passed + L.def.hold!) done = true; if (L.t > L.def.dur[1] + 1.5) done = true;
      if (dt > 0 && L.def.id !== 'jump') { L.blind = this.clear(L.s, L.x, L.h, v.s, v.x) ? 0 : L.blind + dt; if (L.blind > 0.4 && L.passed < 0) done = true; }
    } else if (L.t > L.dur || (act && L.t > L.def.dur[0]) || (L.def.id === 'fly' && track.delta(L.story.land + 14, v.s) > 0)) done = true;
    // a rival between the lens and the subject: fine as a flash in the foreground, but the picture must not stay hidden
    if (!L.def.fixed) { const cam = state.camera.position; d3.copy(c.pos).sub(cam); const D = d3.length(); d3.divideScalar(Math.max(D, 0.1)); let near = 0; for (const o of race.cars) if (o !== c) { a.copy(o.pos).sub(cam); const f = a.dot(d3); if (f > -1 && f < D - 2) near = Math.max(near, smoothstep(2.6, 1.0, a.addScaledVector(d3, -f).length()) * smoothstep(8, 4, f)); } this.block = near > 0.5 ? this.block + dt : 0; if (this.block > 0.55 && L.t > 1.1) done = true; }
    if (done) { this.block = 0; this.cut(race); L = this.live!; c = L.story.c; v = c.view; }
    this.pose(L, dt, c, state.camera); state.focus.copy(c.pos).addScaledVector(n.set(0, 1, 0).applyQuaternion(c.quat), 0.5); state.speedFx = L.def.fixed ? 0 : clamp01(smoothstep(0.55, 1.1, v.V / c.p.top) * 0.35 + c.boostVis * 0.15);
    const cam = state.camera; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); fx.dof.enabled = this.quality !== 'low'; fx.dof.focusDistance = cam.position.distanceTo(state.focus); fx.dof.aperture = L.def.aperture; return L.story.car;
  }

  private wob(i: number, f: number, s: number) { const t = this.t * f + s; return Math.sin(t + i * 12.9) * 0.5 + Math.sin(t * 1.73 + i * 78.2) * 0.3 + Math.sin(t * 2.91 + i * 37.7) * 0.2; }

  private pose(L: Live, dt: number, c: Car, cam: THREE.PerspectiveCamera) {
    const { track } = this, v = c.view, def = L.def, fresh = L.t <= dt * 1.01; n.set(0, 1, 0).applyQuaternion(c.quat); b.copy(c.pos).addScaledVector(n, 0.55); let fov: number;
    if (def.fixed) {
      track.toWorld(L.s, L.x, L.h, cam.position, n); cam.up.copy(n.y < 0.7 ? n : UP); const d = cam.position.distanceTo(b);
      // the operator leads the car and is a touch late when it flies past
      if (fresh) this.aim.copy(b); else { const k = damp(def.span! < 0 ? 15 : 24, dt); this.aim.addScaledVector(c.vel, dt).lerp(b, k); }
      fov = def.span! < 0 ? lerp(-def.span! * 0.62, -def.span!, smoothstep(60, 8, d)) : clamp(THREE.MathUtils.radToDeg(2 * Math.atan(def.span! / 2 / d)), def.id === 'jump' ? 9 : 5.5, 52);
      cam.lookAt(this.aim); const j = fov / 45; cam.rotateZ(this.wob(1, 1.1, L.seed) * 0.012); cam.rotateX(this.wob(2, 2.3, L.seed) * 0.0032 * j); cam.rotateY(this.wob(3, 1.9, L.seed) * 0.0032 * j);
    } else {
      const u = clamp01(L.t / L.dur), p = def.path!(u, L.story), tube = track.isTube(v.s), ang = p.a * L.side; let D = p.d + this.wob(4, 0.9, L.seed) * 0.18 + c.boostVis * (p.a < 1.4 ? 0.9 : -0.5);
      const size = c.spec.size; D += (size[2] - 4.7) * 0.7;
      this.lat = fresh ? v.x : this.lat + (v.x - this.lat) * damp(7, dt); const s = v.s - Math.cos(ang) * D; let x = this.lat + Math.sin(ang) * D, h = p.h + (def.id === 'fly' ? v.h : Math.max(0, v.h) * 0.75) + track.rampHeight(s, x) * (def.id === 'fly' ? 0 : 1);
      // the road is only so wide: near a barrier the camera rises over it instead of being pushed into the car
      if (!tube) { const half = track.widthAt(s) / 2, over = Math.abs(x) - (half - 0.7); if (over > 0) { if (def.id === 'fly') x = clamp(x, 0.8 - half, half - 0.8); else if (p.h > 6) x = clamp(x, -half - 2, half + 2); else { x = Math.sign(x) * (half - 0.7 + Math.min(1.1, over * 0.4)); h += smoothstep(0, 1.6, over) * 1.0; } } }
      track.toWorld(s, x, h, a, n, r);
      if (!tube && def.id !== 'fly' && p.h < 6) { const need = this.rise(s, a, v.s, b); this.lift = fresh ? need : this.lift + (need - this.lift) * damp(need > this.lift ? 12 : 1.6, dt); if (this.lift > 0.01) a.addScaledVector(n, this.lift); } else this.lift = 0;
      if (fresh) { cam.position.copy(a); this.up.copy(n); } else cam.position.copy(a);
      this.up.lerp(n, fresh ? 1 : damp(9, dt)).normalize(); d3.copy(this.up); if (n.y > 0.75) d3.lerp(UP, 0.5).normalize(); cam.up.copy(d3);
      // look a little along the road so the car has room to drive into
      if (p.aim) { track.toWorld(v.s + p.aim, v.x, v.h + 0.6, r); b.lerp(r, 0.85); } cam.lookAt(b); cam.rotateZ(this.wob(1, 0.8, L.seed) * 0.014 - (c.latG / c.p.lat) * 0.03 * Math.cos(ang)); const k = smoothstep(0.7, 1.1, v.V / c.p.top) * 0.0014 + c.boostVis * 0.002; cam.rotateX(this.wob(2, 31, 0) * k); cam.rotateY(this.wob(3, 27, 0) * k); const near = clamp(D / Math.max(2, cam.position.distanceTo(c.pos)), 1, 1.55); fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad((p.fov + c.boostVis * 4) / 2)) * near)); // squeezed against a barrier: a wider lens keeps the whole car in the picture
    }
    this.lens(cam, fov);
  }
}
