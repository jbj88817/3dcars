/**
 * Standalone harness for the interface: mock AppApi, simulated race, painted backdrops. Not part of the game bundle.
 * http://localhost:5321/src/ui/preview.html?screen=race&track=meridian&t=20
 * `window.agp` drives it from Playwright.
 */
import * as THREE from 'three';
import { createUI } from './index';
import { centreline } from './trackmap';
import { paint } from './preview-scenes';
import { MOCK_CARS, MOCK_LIVERIES, MOCK_TRACKS } from './preview-data';
import type { AppApi, EventBus, GameEvents, ItemId, KeyAction, RaceResults, RaceSetup, RaceState, Screen, TrackDef, TrackRuntime, VehicleState } from '../core/types';

const q = new URLSearchParams(location.search);
if (q.has('fresh')) localStorage.removeItem('afterglow.ui');

// ───────── bus ─────────
const subs = new Map<string, Set<(e: never) => void>>();
const bus: EventBus = {
  on(k, fn) { let s = subs.get(k); if (!s) subs.set(k, (s = new Set())); s.add(fn as never); return () => s.delete(fn as never); },
  emit(k, e) { log.push(k); if (log.length > 400) log.shift(); subs.get(k)?.forEach((f) => (f as (x: unknown) => void)(e)); },
};
const log: string[] = [];

// ───────── track runtime ─────────
function runtime(def: TrackDef): TrackRuntime {
  const L = centreline(def), cum = new Float32Array(L.n + 1);
  for (let i = 0; i < L.n; i++) { const j = (i + 1) % L.n; cum[i + 1] = cum[i] + Math.hypot(L.x[j] - L.x[i], L.y[j] - L.y[i], L.z[j] - L.z[i]); }
  const len = L.length, wrap = (s: number) => ((s % len) + len) % len;
  const at = (s: number, out: THREE.Vector3) => { s = wrap(s); let a = 0, b = L.n; while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= s) a = m; else b = m; } const t = (s - cum[a]) / (cum[a + 1] - cum[a] || 1), j = (a + 1) % L.n; return out.set(L.x[a] + (L.x[j] - L.x[a]) * t, L.y[a] + (L.y[j] - L.y[a]) * t, L.z[a] + (L.z[j] - L.z[a]) * t); };
  return { def, length: len, line: (s: number, v: number) => ({ x: 0, speed: wrap(s) % 900 < 120 ? v * 0.7 : v }), startS: cum[Math.round(def.start * L.per) % L.n], wrap, toWorld: (s: number, _x: number, _h: number, o: THREE.Vector3) => at(s, o), delta: (a: number, b: number) => { let d = wrap(b - a); if (d > len / 2) d -= len; return d; } } as unknown as TrackRuntime;
}

const NAMES: [string, string][] = [['Kade Orlov', 'KAD'], ['You', 'YOU'], ['Mira Sol', 'MIR'], ['Tamsin Vey', 'VEY'], ['Ito Ran', 'ITO'], ['Bruno Falk', 'FLK'], ['Juno Achebe', 'JUN'], ['Pascal Wren', 'WRN']];
function makeCar(i: number, track: TrackRuntime, livery = MOCK_LIVERIES[i % MOCK_LIVERIES.length]): VehicleState {
  const isPlayer = i === 1;
  return {
    info: { id: i, name: NAMES[i][0], code: NAMES[i][1], isPlayer, carId: MOCK_CARS[i % MOCK_CARS.length].id, livery },
    s: track.startS - 12 - i * 9, x: i % 2 ? 4 : -4, h: 0, yaw: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), speed: 0, slip: 0, topSpeed: 118,
    input: { throttle: 0, brake: 0, steer: 0, drift: false, item: false, lookBack: false, respawn: false }, steerVis: 0, roll: 0, pitch: 0, heave: 0, wheelSpin: 0, grounded: true, airTime: 0, gravLock: 0,
    drift: 0, driftCharge: 0, boostTime: 0, boostKind: null, boostVis: 0, slipstream: 0, trick: 0, shieldTime: 0, stunTime: 0, empTime: 0, cometTime: 0, respawnTime: 0,
    item: null, itemCount: 0, itemRoll: 0, photons: 0, lap: 0, progress: -12 - i * 9, rank: i + 1, lapTimes: [], finished: false, finishTime: 0, wrongWay: false, threat: 0,
  };
}

// ───────── simulated race ─────────
class Sim {
  race: RaceState; frozen = false; scripted = true;
  private fired = new Set<string>(); private count = 4; private lapT = 0; hold: Partial<VehicleState> | null = null;
  constructor(def: TrackDef, readonly setup: RaceSetup, readonly speedup = 1) {
    const track = runtime(def), trial = setup.mode === 'trial', cars = trial ? [makeCar(1, track)] : NAMES.map((_, i) => makeCar(i, track));
    if (trial) cars[0].rank = 1;
    this.race = { track, mode: setup.mode, difficulty: setup.difficulty, laps: 3, phase: 'countdown', time: -3.6, cars, playerIndex: trial ? 0 : 1, order: cars.map((_, i) => i), missiles: [], mines: [], emps: [], boxes: [], photons: [], ghost: trial ? { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), carId: 'x', visible: true } : null };
    cars.forEach((c) => track.toWorld(c.s, 0, 0, c.pos));
  }
  private once(k: string, at: number, f: () => void) { if (this.race.time >= at && !this.fired.has(k)) { this.fired.add(k); f(); } }
  step(dt: number) {
    if (this.frozen) return;
    const r = this.race, me = r.cars[r.playerIndex], pi = r.playerIndex, L = r.track.length;
    r.time += dt;
    if (r.time < 0) { const n = Math.ceil(-r.time); if (n < this.count && n <= 3) { this.count = n; bus.emit('countdown', { n: n as 1 | 2 | 3 }); } return; }
    if (r.phase === 'countdown') { r.phase = 'racing'; bus.emit('go', {}); me.input.throttle = 1; bus.emit('boost', { car: pi, kind: 'start' }); me.boostVis = 1; }
    const t = r.time, tmp = new THREE.Vector3();
    r.cars.forEach((c, i) => {
      if (c.finished) return;
      const target = (94 + 5 * Math.sin(t * 0.31 + i * 1.7) + (i === pi ? 2.6 : 0)) * this.speedup + c.boostVis * 26;
      c.speed += (target - c.speed) * Math.min(1, dt * 0.9);
      c.s = r.track.wrap(c.s + c.speed * dt); c.progress += c.speed * dt;
      r.track.toWorld(c.s, 0, 0, c.pos); r.track.toWorld(c.s + 4, 0, 0, tmp); c.vel.copy(tmp.sub(c.pos)).normalize().multiplyScalar(c.speed);
      const lap = Math.floor(c.progress / L) + 1;
      if (c.progress > 0 && lap > c.lap) {
        if (c.lap > 0) { const sum = c.lapTimes.reduce((a, b) => a + b, 0), lt = t - sum; c.lapTimes.push(lt); bus.emit('lap', { car: i, lap: c.lap, time: lt, best: lt <= Math.min(...c.lapTimes) && c.lapTimes.length > 1 }); }
        if (lap > r.laps) { c.finished = true; c.finishTime = t; bus.emit('finish', { car: i, rank: c.rank, time: t }); if (i === pi) r.phase = 'finished'; } else { c.lap = lap; if (lap === r.laps) bus.emit('finalLap', { car: i }); }
      }
    });
    const ord = [...r.order].sort((a, b) => (r.cars[a].finished || r.cars[b].finished ? r.cars[a].rank - r.cars[b].rank : r.cars[b].progress - r.cars[a].progress));
    r.order = ord;
    ord.forEach((i, k) => { const c = r.cars[i]; if (c.rank !== k + 1) { const from = c.rank; c.rank = k + 1; bus.emit('rank', { car: i, from, to: k + 1 }); } });
    if (r.ghost) r.track.toWorld(me.s + 60, 0, 0, r.ghost.pos);
    me.boostVis = Math.max(0, me.boostVis - dt * 0.8);
    if (this.scripted) this.script(t, dt, me, pi);
    if (this.hold) Object.assign(me, this.hold);
  }
  /** A tour of every HUD state, repeating every 40 s. */
  private script(t: number, dt: number, me: VehicleState, pi: number) {
    const k = Math.floor(t / 40), u = t % 40, on = (n: string, at: number, f: () => void) => { if (u >= at) this.once(k + n, 0, f); };
    const give = (it: ItemId, n: number) => { me.item = it; me.itemCount = n; bus.emit('itemReady', { car: pi, item: it }); };
    on('ph', 3, () => { me.photons = Math.min(10, me.photons + 1); bus.emit('photon', { car: pi, index: 0, total: me.photons }); });
    for (let i = 0; i < 6; i++) on('ph' + i, 3.4 + i * 0.3, () => { me.photons = Math.min(10, me.photons + 1); bus.emit('photon', { car: pi, index: 0, total: me.photons }); });
    if (u > 6 && u < 9.4) { me.input.steer = 0.8; me.drift = 1; me.driftCharge = Math.min(3, (u - 6) * 0.95); }
    on('de', 9.4, () => { me.drift = 0; me.driftCharge = 0; me.input.steer = 0; bus.emit('driftEnd', { car: pi, tier: 3 }); bus.emit('boost', { car: pi, kind: 'drift3' }); me.boostVis = 1; });
    on('box', 11, () => { me.itemRoll = 1.6; bus.emit('itemBox', { car: pi, index: 0 }); });
    if (me.itemRoll > 0) { me.itemRoll -= dt; if (me.itemRoll <= 0) { me.itemRoll = 0; give((['surge3', 'missile', 'aegis'] as ItemId[])[k % 3], k % 3 === 0 ? 3 : 1); } }
    on('use', 15, () => { const it = me.item; if (it) { bus.emit('itemUse', { car: pi, item: it }); me.itemCount--; me.boostVis = 1; if (me.itemCount <= 0) me.item = null; } });
    on('hitk', 16.5, () => bus.emit('hit', { car: 0, by: pi, item: 'missile', blocked: false, pos: me.pos }));
    if (u > 18 && u < 21) me.slipstream = (u - 18) / 3; else me.slipstream = 0;
    on('sl', 21, () => { bus.emit('boost', { car: pi, kind: 'slip' }); me.boostVis = 1; });
    if (u > 23 && u < 26) { me.threat = 26 - u; this.race.missiles = [{ id: 1, alive: true, owner: 0, target: pi, pos: me.pos, quat: me.quat, s: this.race.track.wrap(me.s - me.threat * 40), x: me.x + 6 * Math.cos(u * 2), h: 1 }]; } else { me.threat = 0; this.race.missiles = []; }
    me.threats = { missile: me.threat, emp: u > 26.6 && u < 28 ? 28 - u : 0, comet: u > 13 && u < 14.8 ? 14.8 - u : 0, mine: u > 4.2 && u < 5.6 ? 5.6 - u : 0, missileX: 6 * Math.cos(u * 2), cometX: 5 - (u - 13) * 3, mineX: (u - 4.2) * 3 };
    on('hitme', 26, () => { bus.emit('hit', { car: pi, by: 0, item: 'missile', blocked: false, pos: me.pos }); me.photons = Math.max(0, me.photons - 3); me.speed *= 0.3; });
    me.empTime = u > 28 && u < 29.5 ? 1 : 0;
    if (u > 30 && u < 32) me.wrongWay = true; else me.wrongWay = false;
    me.respawnTime = u > 33.5 && u < 35 ? 35 - u : 0;
    if (u > 36 && u < 40) me.shieldTime = 40 - u; else me.shieldTime = 0;
  }
}

// ───────── app ─────────
const save: AppApi['save'] = {
  version: 1, stars: 14,
  settings: { quality: 'auto', renderScale: 1, motionBlur: 0.6, cameraShake: 0.8, fov: 72, master: 0.8, music: 0.6, sfx: 0.9, units: 'kmh', steerAssist: false, autoThrottle: false, showFps: false, rumble: true, reduceFlash: false },
  bestRank: { 'meridian:pro': 1, 'shinkai:pro': 3 }, bestLap: { 'meridian:pro': 81.204, 'shinkai:pro': 92.618 }, bestTotal: { 'meridian:pro': 247.913, 'shinkai:pro': 281.440 }, medals: { meridian: 3, shinkai: 1 }, cups: { cadet: 3, pro: 2 },
  lastCar: MOCK_CARS[0].id, lastLivery: MOCK_LIVERIES[1].id, playerName: 'You',
};
if (q.has('empty')) Object.assign(save, { stars: 0, bestRank: {}, bestLap: {}, bestTotal: {}, medals: {}, cups: {} });

let tracks = MOCK_TRACKS, cars = MOCK_CARS, liveries = MOCK_LIVERIES;
if (q.has('real')) {
  // Use the other modules' real data once it exists.
  const [t, c] = await Promise.all([import('../tracks'), import('../cars')]);
  if (t.trackDefs.length) tracks = t.trackDefs.filter((d) => d.id !== 'proving');
  if (c.carLibrary.specs.length) { cars = c.carLibrary.specs; liveries = c.carLibrary.liveries; save.lastCar = cars[0].id; save.lastLivery = liveries[0].id; }
}

let sim: Sim | null = null, attract: Sim | null = null, round = 1, loadT = 0, bg = '';
const results = (mode: RaceSetup['mode'], gp: RaceResults['gp']): RaceResults => {
  const names = [['Mira Sol', 'MIR'], ['You', 'YOU'], ['Kade Orlov', 'KAD'], ['Juno Achebe', 'JUN'], ['Tamsin Vey', 'VEY'], ['Ito Ran', 'ITO'], ['Bruno Falk', 'FLK'], ['Pascal Wren', 'WRN']];
  const pts = [15, 12, 10, 8, 6, 4, 2, 1], prev = gp && gp.round > 1 ? [8, 27, 25, 12, 22, 10, 6, 4] : [0, 0, 0, 0, 0, 0, 0, 0];
  const rows = names.map((n, i) => ({ car: i, name: n[0], code: n[1], rank: i + 1, time: 247.913 + [0, 0.482, 2.114, 5.021, 7.7, 11.32, 14.08, 21.5][i], bestLap: 81.9 + [0.2, -0.7, 0.4, 0.9, 1.3, 1.1, 2, 2.8][i], points: gp ? pts[i] : 0, total: gp ? pts[i] + prev[i] : 0, isPlayer: i === 1, color: MOCK_LIVERIES[(i * 3 + 1) % MOCK_LIVERIES.length].base }));
  if (mode === 'trial') rows[1].time = 236.395;
  return { rows: mode === 'trial' ? [rows[1]] : rows, mode, trackId: app.setup.trackId, newBestLap: true, newBestTotal: mode === 'trial', medal: mode === 'trial' ? 3 : 0, starsEarned: 2, gp };
};

const app: AppApi = {
  bus, save, tracks, cars, liveries, screen: 'boot', race: null, results: null, loading: 0,
  setup: { mode: 'gp', trackId: tracks[0].id, difficulty: 'pro', carId: save.lastCar, liveryId: save.lastLivery },
  stats: () => ({ fps: 60, gpuMs: 7.4, calls: 312, tris: 1.62e6 }),
  go(s) {
    app.screen = s;
    if (s === 'title' || s === 'menu') { attract ??= new Sim(tracks[0], { ...app.setup, mode: 'attract' }); attract.scripted = false; app.race = attract.race; }
    ui.show(s); backdrop();
  },
  preview(c, l) { prev = [c, l]; backdrop(); },
  startRace(setup) { app.setup = { ...setup }; app.loading = 0; loadT = 0; sim = null; app.race = null; app.go('loading'); },
  nextRound() { round++; app.setup = { ...app.setup, trackId: tracks[(round - 1) % tracks.length].id }; app.startRace(app.setup); },
  restart() { app.startRace(app.setup); },
  resume() { app.resumeIn = 3; app.go('race'); },
  quit() { round = 1; sim = null; app.go('menu'); },
  setSetting(k, v) { save.settings[k] = v; },
  photo: { set(p) { photo.push(p); }, capture: () => new Promise((r) => setTimeout(r, 120)) },
  keys: {
    get: (a) => binds[a], capture(done) { listener = done; return () => { listener = null; }; }, reset() { binds = structuredClone(BASE); }, get changed() { return JSON.stringify(binds) !== JSON.stringify(BASE); },
    set(a, code) { let lost: KeyAction | null = null; for (const k of Object.keys(binds) as KeyAction[]) if (k !== a && binds[k].includes(code)) { lost = k; binds[k] = binds[k].filter((c) => c !== code); if (!binds[k].length) binds[k] = [binds[a][0]]; } binds[a] = [code, ...binds[a].slice(1).filter((c) => c !== code)]; return lost; },
  },
  unlocked(kind, id) { const x = (kind === 'car' ? cars : liveries).find((c) => c.id === id); return !x?.unlock || x.unlock.stars <= save.stars; },
};
// Remapping as the input module does it: the first listed key is the one in the prompts.
const BASE: Record<KeyAction, string[]> = { gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], drift: ['ShiftLeft', 'ShiftRight', 'Space'], item: ['KeyE', 'Enter'], look: ['KeyQ'], respawn: ['KeyR'] };
let binds = structuredClone(BASE), listener: ((c: string | null) => void) | null = null;
const photo: unknown[] = [];
let prev: [string, string] = [save.lastCar, save.lastLivery];
const canvas = document.getElementById('scene') as HTMLCanvasElement;
function backdrop() {
  const s = app.screen, t = q.get('bg') ?? app.setup.trackId, liv = liveries.find((l) => l.id === (s === 'garage' ? prev[1] : app.setup.liveryId)) ?? liveries[0];
  const kind = s === 'garage' || s === 'mode' || s === 'tracks' || (s === 'settings' && !sim) ? 'studio' : s === 'podium' ? 'podium' : t.startsWith('shinkai') ? 'night' : t.startsWith('perihelion') ? 'space' : 'day';
  const key = [q.get('scene') ?? kind, liv.id, innerWidth, innerHeight].join();
  if (key !== bg) { bg = key; paint(canvas, (q.get('scene') ?? kind) as Parameters<typeof paint>[1], liv); }
}
addEventListener('resize', backdrop);

const ui = createUI(document.getElementById('ui')!, app);
ui.show('boot'); backdrop();

// The real app routes input; this does the same job for the harness.
const KEYS: Record<string, Parameters<typeof ui.nav>[0]> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', Enter: 'ok', ' ': 'ok', Escape: 'back', Tab: 'alt' };
addEventListener('keydown', (e) => { if (listener) { e.preventDefault(); if (e.repeat) return; const f = listener; listener = null; f(e.code === 'Escape' ? null : e.code); return; } if (app.screen === 'race') { if (e.key === 'Escape') app.go('pause'); return; } const a = KEYS[e.key]; if (a) { e.preventDefault(); ui.nav(a); } });

let last = performance.now(), cost = 0, frames = 0, worst = 0, timeScale = 1;
const tick = (now: number) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (app.screen === 'boot' && !q.has('screen')) { app.loading = Math.min(1, app.loading + dt * 0.7); bootT += dt; if (bootT > 2.6) app.go('title'); }
  if (app.screen === 'loading' && !holdLoading) { loadT += dt; app.loading = Math.min(1, loadT / 2.4); if (loadT > 2.7) { const def = tracks.find((t) => t.id === app.setup.trackId) ?? tracks[0]; sim = new Sim(def, app.setup); app.race = sim.race; app.go('race'); } }
  if (app.screen === 'race' && app.resumeIn) app.resumeIn = Math.max(0, app.resumeIn - dt);
  else if (app.screen === 'race') for (let i = 0; i < timeScale; i++) sim?.step(dt);
  if (app.screen === 'title' || app.screen === 'menu') attract?.step(dt);
  if (app.screen === 'race' && sim?.race.phase === 'finished') { finT += dt; if (finT > 3.4) { finT = 0; app.results = results(app.setup.mode, app.setup.mode === 'gp' ? { round, rounds: 3, finished: round >= 3 } : null); app.go('results'); } }
  const a = performance.now(); ui.update(dt); const c = performance.now() - a;
  if (app.screen === 'race') { cost += c; frames++; worst = Math.max(worst, c); }
  requestAnimationFrame(tick);
};
let bootT = 0, finT = 0, holdLoading = false;
requestAnimationFrame(tick);

/** Playwright handle. */
const agp = {
  app, ui, bus, log, photo, get sim() { return sim; },
  cost: () => ({ avg: +(cost / Math.max(1, frames)).toFixed(3), worst: +worst.toFixed(2), frames }), resetCost() { cost = 0; frames = 0; worst = 0; },
  speed(n: number) { timeScale = n; },
  race(trackId = tracks[0].id, mode: RaceSetup['mode'] = 'single', at = 14, scripted = false) {
    app.setup = { ...app.setup, trackId, mode }; const def = tracks.find((t) => t.id === trackId) ?? tracks[0];
    sim = new Sim(def, app.setup); app.race = sim.race; app.go('race'); sim.scripted = scripted;
    const n = Math.round((at + 3.6) * 30); for (let i = 0; i < n; i++) sim.step(1 / 30);
    return sim;
  },
  load(trackId: string, v: number) { holdLoading = true; app.setup = { ...app.setup, trackId }; app.go('loading'); app.loading = v; },
  results(mode: RaceSetup['mode'], gp: RaceResults['gp'] = null) { app.setup = { ...app.setup, mode }; app.results = results(mode, gp); app.go('results'); },
  podium() { app.setup = { ...app.setup, mode: 'gp' }; app.results = results('gp', { round: 3, rounds: 3, finished: true }); app.go('podium'); },
  me: () => sim!.race.cars[sim!.race.playerIndex],
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]) { bus.emit(k, e); },
};
(window as unknown as { agp: typeof agp }).agp = agp;
const first = q.get('screen') as Screen | null;
if (first === 'race') agp.race(q.get('track') ?? undefined, (q.get('mode') as RaceSetup['mode']) ?? 'single', Number(q.get('t') ?? 14), q.has('tour'));
else if (first) app.go(first);
