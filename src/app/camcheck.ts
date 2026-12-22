/** Headless framing check for tools/camera.mjs: races, moves the real camera rig, measures where the player's car is on screen. Not part of the game. */
import * as THREE from 'three';
import { TrackFlag, type CarSpec, type Difficulty, type TrackDef } from '../core/types';
import { createBus } from '../core/bus';
import { entries, getTrack } from '../sim/harness';
import { createRace } from '../sim/race';
import { CameraRig, type CamMode } from './camera';
import { specs as SPECS } from '../cars/specs';

export { SPECS };
export interface Frame { t: number; s: number; cy: number; cx: number; lo: number; hi: number; l: number; r: number; size: number; tag: string }
/** Screen box of the car in -1..1, y up. */
export function measure(def: TrackDef, spec: CarSpec, difficulty: Difficulty, mode: CamMode, seed = 3, laps = 1, aspect = 16 / 9): Frame[] {
  const track = getTrack(def), bus = createBus(), field = entries(SPECS, 8, seed); field[0] = { ...field[0], spec };
  const race = createRace({ track, bus, mode: 'single', difficulty, laps, entries: field, seed }), rig = new CameraRig(track, seed), cam = rig.state.camera, out: Frame[] = [];
  race.setAuto(0, true); rig.mode = mode; cam.aspect = aspect; const c = race.cars[0], v = new THREE.Vector3(); let land = 9;
  bus.on('land', (e) => { if (e.car === 0) { rig.land(e.force); land = 0; } });
  while (race.phase !== 'racing') race.step();
  for (let k = 0; k < 60 * 200 && !c.finished; k++) {
    race.step(); race.step(); race.interpolate(1); rig.update(1 / 60, race, 0, { fov: 62, shake: 0, lookBack: false }); land += 1 / 60;
    if (c.respawnTime > 0) continue;
    const f: Frame = { t: race.time, s: c.s, cy: 0, cx: 0, lo: 9, hi: -9, l: 9, r: -9, size: 0, tag: '' }, [w, h, L] = c.spec.size;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? w / 2 : -w / 2, i & 2 ? h : 0, i & 4 ? L / 2 : -L / 2).applyQuaternion(c.quat).add(c.pos).project(cam); f.lo = Math.min(f.lo, v.y); f.hi = Math.max(f.hi, v.y); f.l = Math.min(f.l, v.x); f.r = Math.max(f.r, v.x); }
    v.set(0, h / 2, 0).applyQuaternion(c.quat).add(c.pos).project(cam); f.cx = v.x; f.cy = v.y; f.size = f.r - f.l;
    const fl = track.flagsAt(c.s), bend = Math.abs(track.kappaAt(c.s));
    f.tag = c.trick ? 'trick' : !c.grounded && c.airTime > 0.15 ? 'air' : land < 0.5 ? 'landing' : track.isTube(c.s) ? 'tube' : Math.abs(track.pitchAt(c.s)) > 1 / 90 ? 'loop' : fl & TrackFlag.Grav ? 'grav' : c.drift ? 'drift' : bend > 1 / 70 ? 'hairpin' : bend > 1 / 220 ? 'corner' : 'straight';
    out.push(f);
  }
  return out;
}
