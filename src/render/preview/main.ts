/**
 * Render preview: real sim and camera, stand-in world and cars, every effect triggerable from the URL.
 *   ?look=day|sunset|night|space  road=ceramic|asphalt|hardlight  rail=glass|barrier|light  q=low|medium|high|ultra
 *   s=<metres> or at=<node mark fraction 0..1>, v=<m/s>, cam=chase|side|front|low|top|far, lod, debug=ao|ssr|vel|gloss|normal|bloom|...
 *   fx=<name>[,name]  live=1 (own loop) gpu=1 (per-pass timings)
 * Without live=1 nothing moves until window.__step(frames, dt) is called, so screenshots are reproducible.
 */
import * as THREE from 'three';
import type { CarVisual, FrameFx, GameEvents, Quality, RoadStyle } from '../../core/types';
import { createBus } from '../../core/bus';
import { CameraRig } from '../../app/camera';
import { createRace } from '../../sim/race';
import { ROSTER } from '../../sim/roster';
import { FALLBACK_LIVERIES, FALLBACK_SPECS } from '../../sim/fallbackSpecs';
import { createTrack } from '../../sim/track';
import { STEP } from '../../sim/tuning';
import { def as proving } from '../../tracks/proving/layout';
import { carLibrary as lib } from '../../cars';
import { createRoad, createVfx, Engine } from '../index';
import { curtain, facade } from './doc';
import { makeEnvironment, makeSky, PRESETS, StandInCar } from './world';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const preset = structuredClone(PRESETS[q.get('look') ?? 'day']);
if (q.has('road')) preset.road.kind = q.get('road') as RoadStyle['kind'];
if (q.has('rail')) preset.road.rail = q.get('rail') as RoadStyle['rail'];
if (q.has('wet')) preset.road.wetness = num('wet', 0);
if (q.has('rain')) preset.look.weather = { kind: 'rain', intensity: num('rain', 1) };
if (q.has('weather')) preset.look.weather = { kind: q.get('weather') as 'snow', intensity: num('wi', 0.8) };
if (q.has('exp')) preset.look.exposure = num('exp', 1);
if (q.has('grain')) preset.look.grain = num('grain', 0);

const canvas = document.getElementById('c') as HTMLCanvasElement, info = document.getElementById('info')!;
const engine = new Engine(canvas, (q.get('q') ?? 'high') as Quality);
const size = () => engine.resize(innerWidth, innerHeight, num('dpr', 1)); size(); addEventListener('resize', size);
engine.debug = q.get('debug') ?? ''; engine.dynamicScale = q.has('dyn');
const track = createTrack(proving), bus = createBus();
// real cars when their assets load, stand-ins otherwise (or with &standin)
let real = false; if (!q.has('standin')) try { await lib.load(); real = true; } catch (e) { console.warn('real cars:', e); }
const specs = real ? lib.specs : FALLBACK_SPECS, liveries = real ? lib.liveries : FALLBACK_LIVERIES;
const livery = (i: number) => (i === 0 && liveries.find((l) => l.id === q.get('livery'))) || liveries[(real ? i * 3 + 1 : i) % liveries.length];
const race = createRace({
  track, mode: 'single', difficulty: (q.get('class') ?? 'pro') as 'pro', laps: 3, seed: num('seed', 5), bus, demo: true,
  entries: Array.from({ length: 8 }, (_, i) => ({ spec: specs[(i + num('car', 0)) % specs.length], livery: livery(i), racer: i ? ROSTER[i - 1] : null, isPlayer: i === 0, name: i ? ROSTER[i - 1].name : 'You', code: 'AAA' })),
});
for (let i = 0; i < 8; i++) race.setAuto(i, true);
let cars: CarVisual[] = race.cars.map((c) => new StandInCar(c.info.livery));
if (real) cars = race.cars.map((c, i) => { const v = lib.create(c.spec.id, c.info.livery, (q.get('q') ?? 'high') as Quality); v.setLod(i ? 1 : 0); return v; });
const env = makeEnvironment(preset, track, engine), sky = makeSky(preset);
engine.scene.add(env); cars.forEach((c) => engine.scene.add(c.group));
engine.setSky(sky); engine.setLook(preset.look);
const road = createRoad(track, preset.road, engine); engine.scene.add(road.group);
const vfx = createVfx(engine); engine.scene.add(vfx.group); vfx.bind(race, cars, bus);

if (q.has('doc')) { // the examples of docs/RENDERING.md, next to the road
  const f = track.frameAt(num('s', 640) + 26, track.makeFrame()), P = new THREE.Vector3(), im = new THREE.InstancedMesh(new THREE.BoxGeometry(7, 22, 7), facade(engine.shared), 6), d = new THREE.Object3D(); im.castShadow = true;
  for (let i = 0; i < 6; i++) { track.toWorld(num('s', 640) + 20 + i * 14, (i % 2 ? 1 : -1) * (f.width * 0.5 + 8), 0, P); d.position.copy(P); d.position.y += 8; d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.computeBoundingSphere(); engine.scene.add(im);
  track.toWorld(num('s', 640) + 24, 0, 2.5, P); const c = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), curtain(engine.shared)); c.position.copy(P); c.lookAt(P.clone().add(f.t)); engine.scene.add(c);
}
const rig = new CameraRig(track), fx: FrameFx = { speedFx: 0, boost: 0, flash: 0, flashColor: '#ffffff', fade: 0, glitch: 0, focus: null, dof: { enabled: q.has('dof'), focusDistance: num('focus', 8), aperture: num('dof', 0.5) }, motionBlur: num('mb', 1), exposureBias: num('ev', 0), filter: q.get('filter') };
const cam2 = new THREE.PerspectiveCamera(num('fov', 50), 1, 0.1, 9000);
let time = 0, acc = 0, tick = 0;
const mode = q.get('cam') ?? 'chase', scripted = (q.get('fx') ?? '').split(',').filter(Boolean);

function place() {
  if (q.has('grid')) return;
  while (race.phase !== 'racing') race.step();
  const s = q.has('at') ? track.nodeToS(num('at', 0) * track.def.nodes.length) : num('s', track.startS + 120), v = num('v', 85);
  race.cars.forEach((_, i) => race.place(i, s + (i === 0 ? 0 : num('gap', 14) + Math.floor((i - 1) / 2) * 13 + (i % 2) * 5), v, i === 0 ? (q.has('x') ? num('x', 0) : undefined) : (i % 2 ? 1 : -1) * (2.2 + (i % 3))));
}
function pose(dt: number) {
  const c = race.cars[num('who', 0)];
  if (mode === 'chase' || mode === 'far' || mode === 'hood' || mode === 'top') { rig.mode = mode; rig.update(dt, race, c.info.id, { fov: num('fov', 62), shake: num('shake', 0.6), lookBack: q.has('back') }); return rig.state.camera; }
  // AA test cameras: a frozen world, and a camera whose path depends only on the frame count (pan = px per frame, dolly = m per frame)
  if (mode === 'pan' || mode === 'dolly') {
    const k = tick++, s0 = c.s - 12 + (mode === 'dolly' ? k * num('step', 1.4) : 0), f = track.frameAt(s0, track.makeFrame()), up = new THREE.Vector3(), e = new THREE.Vector3(); track.toWorld(s0, 1.5, 0, e, up); e.addScaledVector(up, 2.2);
    cam2.fov = num('fov', 50); cam2.aspect = innerWidth / innerHeight; const px = (2 * Math.tan(cam2.fov * Math.PI / 360)) / 1080 * num('step', 0.31) * (mode === 'pan' ? k : 0);
    cam2.position.copy(e); cam2.up.copy(up); cam2.lookAt(e.clone().addScaledVector(f.t, 100).addScaledVector(f.r, 100 * px).addScaledVector(up, 42 * px)); cam2.updateProjectionMatrix(); return cam2;
  }
  const F = track.frameAt(c.s, track.makeFrame()), P = c.pos, n = new THREE.Vector3(), o = new THREE.Vector3(); track.toWorld(c.s, c.x, 0, o, n);
  const at = (f: number, r: number, u: number) => P.clone().addScaledVector(F.t, f).addScaledVector(F.r, r).addScaledVector(n, u);
  const k: Record<string, [THREE.Vector3, THREE.Vector3]> = {
    side: [at(1.2, 6.5, 1.3), at(0, 0, 0.5)], front: [at(6.8, 2.6, 1.0), at(0, 0, 0.5)], low: [at(-6, 1.6, 0.55), at(6, 0, 0.6)], rear: [at(-5.2, -2.4, 1.6), at(1, 0, 0.5)], crane: [at(-22, 14, 13), at(12, 0, 0)], out: [at(-30, 46, -8), at(20, 0, 0)], under: [at(-26, 30, -9), at(24, 4, -1)], rail: [at(-2, num('r', 7), 1.1), at(12, num('r', 7) + 2.5, 0.6)], close: [at(0.6, 3.4, 1.25), at(0.1, 0, 0.45)], road: [at(-3, 1.2, num('h', 1.4)), at(num('d', 14), 0.6, 0)],
  };
  // follow a live missile or mine: d = metres behind it, h = height, x2 = sideways
  if (mode === 'obj') { const o2 = race.missiles.find((m) => m.alive) ?? race.mines.find((m) => m.alive); const q2 = o2 ? o2.pos.clone() : P.clone(); k.obj = [q2.clone().addScaledVector(F.t, -num('d', 3)).addScaledVector(F.r, num('x2', 1.6)).addScaledVector(n, num('h', 0.8)), q2]; }
  const [e, t] = k[mode] ?? k.side; cam2.position.copy(e); cam2.up.copy(n); cam2.lookAt(t); cam2.aspect = innerWidth / innerHeight; cam2.fov = num('fov', 50); cam2.updateProjectionMatrix(); return cam2;
}
rig.state.camera.aspect = innerWidth / innerHeight;

const emit = <K extends keyof GameEvents>(k: K, e: GameEvents[K]) => bus.emit(k, e);
const triggers: Record<string, () => void> = {
  // events and forced states, applied every frame from t0
};
(window as unknown as Record<string, unknown>).__fx = triggers;
const hold: Record<string, (t: number) => void> = {
  drift1: () => force(1.2), drift2: () => force(2.2), drift3: () => force(3), boost: () => { const c = race.cars[0]; c.boostTime = 1; c.boostKind = 'surge'; c.boostVis = 1; },
  shield: () => { race.cars[0].shieldTime = 5; }, comet: () => { race.cars[0].cometTime = 4; }, emped: () => { race.cars[0].empTime = 1; }, slip: () => { race.cars[0].slipstream = 0.9; },
};
function force(ch: number) { const c = race.cars[0]; c.drift = 1; c.driftCharge = ch; }
const once: Record<string, () => void> = {
  tier1: () => emit('driftTier', { car: 0, tier: 1 }), tier2: () => emit('driftTier', { car: 0, tier: 2 }), tier3: () => emit('driftTier', { car: 0, tier: 3 }),
  ignite: () => emit('boost', { car: 0, kind: 'surge' }), land: () => emit('land', { car: 0, force: 18 }), respawn: () => { race.cars[0].respawnTime = 1.6; emit('respawn', { car: 0 }); },
  wall: () => { const c = race.cars[0], n = new THREE.Vector3(), r = new THREE.Vector3(), p = new THREE.Vector3(); track.toWorld(c.s + 1, c.x + 1.1, 0.5, p, n, r); emit('wall', { car: 0, force: 26, pos: p, normal: r.negate() }); },
  bump: () => emit('bump', { a: 0, b: 1, force: 12, pos: race.cars[0].pos.clone().add(new THREE.Vector3(0, 0.5, 0)) }),
  explode: () => { const p = new THREE.Vector3(), u = new THREE.Vector3(); track.toWorld(race.cars[0].s + num('fxd', 16), num('fxx', 1), 0.6, p, u); emit('explode', { pos: p, up: u, item: 'missile' }); },
  mine: () => { const m = race.mines[0], c = race.cars[0]; track.toWorld(c.s + num('fxd', 12), 1.5, 0.05, m.pos, m.up); m.alive = true; m.armed = true; m.age = 1; m.owner = 7; },
  missile: () => { const m = race.missiles[0]; m.alive = true; (m as unknown as { life: number }).life = 6; m.owner = 7; m.target = 1; const c = race.cars[0]; m.s = c.s + num('fxd', 6); m.x = 2.5; m.h = 0.7; (m as unknown as { V: number }).V = 105; },
  emp: () => { const e = race.emps[0]; e.alive = true; e.owner = 0; e.s = race.cars[0].s + 6; e.age = 0; emit('itemUse', { car: 0, item: 'emp' }); }, box: () => emit('itemBox', { car: 0, index: 0 }), photon: () => emit('photon', { car: 0, index: 0, total: 3 }),
  finish: () => emit('finish', { car: 0, rank: 1, time: 100 }), go: () => emit('go', {}), count3: () => emit('countdown', { n: 3 }), count2: () => emit('countdown', { n: 2 }), count1: () => emit('countdown', { n: 1 }), trick: () => emit('trick', { car: 0, id: 1 }),
};
let fired = false, cpu = 0, frames = 0;
function frame(dt: number) {
  const t0 = performance.now(); if (!q.has('freeze')) time += dt; acc += dt;
  if (scripted.some((n) => n.startsWith('drift'))) { race.cars[0].drift = 0; race.cars[0].driftCharge = 0; }
  if (!q.has('hold')) while (acc >= STEP) { race.step(); acc -= STEP; }
  race.interpolate(acc / STEP);
  for (const n of scripted) hold[n]?.(time);
  if (!fired && frames++ >= num('wait', 20)) { fired = true; for (const n of scripted) once[n]?.(); }
  const p = race.cars[0]; cars.forEach((c, i) => c.update(race.cars[i], dt, time));
  const cam = pose(dt); fx.speedFx = mode === 'chase' || mode === 'far' || mode === 'hood' ? rig.state.speedFx : num('sfx', 0); fx.boost = p.boostVis; fx.glitch = p.empTime > 0 ? 0.7 : 0; fx.focus = rig.state.focus;
  { const env = engine.updateReflections(p.pos); for (const c of cars) c.setEnvMap(env, preset.look.envIntensity); }
  road.update(dt, time, race); vfx.update(dt, time, cam); engine.render(cam, fx, dt, time);
  cpu += (performance.now() - t0 - cpu) * 0.05;
}
function stats() { const s = engine.stats(); return { ...s, cpu: +cpu.toFixed(2), gpu: Object.fromEntries(Object.entries(engine.timer.ms).map(([k, v]) => [k, +v.toFixed(2)])), err: engine.renderer.getContext().getError() }; }

(async () => {
  place(); race.interpolate(1); cars.forEach((c, i) => c.update(race.cars[i], 0.016, 0)); rig.snap(); const cam = pose(1 / 60);
  const t0 = performance.now(); await engine.warmup(cam); const warm = performance.now() - t0; engine.timer.profile = q.has('gpu');
  const W = window as unknown as Record<string, unknown>;
  W.__step = (n: number, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); return stats(); };
  W.__stats = stats; W.__engine = engine; W.__race = race; W.__track = track; W.__q = q; W.__warm = warm; W.THREE = THREE;
  W.__fire = (n: string) => once[n]?.();
  if (q.has('live')) { let last = performance.now(); const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; frame(dt); if (engine.frameIndex % 20 === 0) info.textContent = JSON.stringify(stats(), null, 1); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  W.__ready = true;
})();
