/** Test desk for the audio module: npx vite --port 5331, then /src/audio/preview.html */
import * as THREE from 'three';
import { TrackFlag, type BoostKind, type GameEvents, type ItemId, type RaceState, type TrackRuntime, type VehicleState } from '../core/types';
import { createBus } from '../core/bus';
import { createDebugAudio } from './index';
import { CUES, SPRITE } from './manifest.gen';

const $ = (id: string) => document.getElementById(id)!;
const audio = createDebugAudio(), bus = createBus(); audio.bind(bus);
const cam = new THREE.PerspectiveCamera(); cam.position.set(0, 3, 7); cam.updateMatrixWorld();
const LEN = 2400;

function car(i: number, carId: string): VehicleState {
  return {
    info: { id: i, name: `Car ${i}`, code: `C${i}`, isPlayer: i === 0, carId, livery: { id: 'x', name: 'x', base: '#fff', accent: '#fff', glow: '#fff', finish: 'gloss' } },
    s: 0, x: 0, h: 0, yaw: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), speed: 0, slip: 0, topSpeed: 88,
    input: { throttle: 0, brake: 0, steer: 0, drift: false, item: false, lookBack: false, respawn: false }, steerVis: 0, roll: 0, pitch: 0, heave: 0, wheelSpin: 0, grounded: true, airTime: 0, gravLock: 0, drift: 0, driftCharge: 0,
    boostTime: 0, boostKind: null, boostVis: 0, slipstream: 0, trick: 0, shieldTime: 0, stunTime: 0, empTime: 0, cometTime: 0, respawnTime: 0, item: null, itemCount: 0, itemRoll: 0, photons: 0, lap: 1, progress: 0, rank: 4, lapTimes: [], finished: false, finishTime: 0, wrongWay: false, threat: 0,
  };
}
type Zone = [number, number, number];
/** A straight, endless road: enough for the audio, which only needs s, flags and positions. */
class Mock {
  race: RaceState; zones: Zone[] = []; t: number; private i = 0;
  constructor(music: string, private script: [number, (m: Mock) => void][], start = -4.2, carId = 'aurelle', private follow = true) {
    const ids = ['aurelle', 'hadrian', 'lancet', 'basalto'], cars = Array.from({ length: 8 }, (_, i) => car(i, i ? ids[i % 4] : carId));
    const track = { def: { id: music, music }, length: LEN, startS: 0, flagsAt: (s: number) => { let f = 0; for (const [a, b, k] of this.zones) if (s >= a && s < b) f |= k; return f; } } as unknown as TrackRuntime;
    this.t = start; this.race = { track, mode: 'single', difficulty: 'pro', laps: 3, phase: 'intro', time: start, cars, playerIndex: 0, order: [0, 1, 2, 3, 4, 5, 6, 7], missiles: [], mines: [], emps: [], boxes: [], photons: [], ghost: null };
    cars.forEach((c, i) => { c.s = 40 - i * 7; c.x = i % 2 ? 3 : -3; this.place(c); });
  }
  place(c: VehicleState) { c.pos.set(c.x, c.h, -c.s); c.vel.set(0, 0, -c.speed); }
  get p() { return this.race.cars[0]; }
  boost(kind: BoostKind, sec = 1.2) { this.p.boostTime = sec; this.p.boostKind = kind; bus.emit('boost', { car: 0, kind }); }
  step(dt: number) {
    const r = this.race; const was = this.t; this.t += dt; r.time = this.t;
    if (r.phase === 'intro' && this.t > -3.2) r.phase = 'countdown';
    for (const n of [3, 2, 1] as const) if (was < -n && this.t >= -n) bus.emit('countdown', { n });
    if (r.phase === 'countdown' && this.t >= 0) { r.phase = 'racing'; bus.emit('go', {}); }
    while (this.i < this.script.length && this.script[this.i][0] <= this.t) this.script[this.i++][1](this);
    const live = r.phase === 'racing' || r.phase === 'finished';
    r.cars.forEach((c, i) => {
      if (i && live) { c.input.throttle = 1; }
      const top = c.topSpeed * (c.boostTime > 0 ? 1.22 : 1) * (i ? 0.94 + 0.05 * Math.sin(this.t * 0.23 + i * 1.7) : 1);
      if (live) { const a = c.input.throttle * 24 * (1 - (c.speed / top) ** 2) - c.input.brake * 45 - (c.stunTime > 0 ? 60 : 0) - (c.input.throttle ? 0 : 9); c.speed = Math.max(0, c.speed + a * dt); }
      c.boostTime = Math.max(0, c.boostTime - dt); c.boostVis += ((c.boostTime > 0 ? 0.9 : 0) - c.boostVis) * Math.min(1, dt * 8);
      for (const k of ['stunTime', 'empTime', 'cometTime', 'shieldTime', 'respawnTime', 'itemRoll'] as const) c[k] = Math.max(0, c[k] - dt);
      if (c.drift) { const b = Math.floor(c.driftCharge); c.driftCharge = Math.min(3, c.driftCharge + dt / 0.75); const n = Math.floor(c.driftCharge); if (n > b) bus.emit('driftTier', { car: i, tier: n as 1 | 2 | 3 }); c.slip = 12; } else { c.slip = 0; }
      const grav = this.race.track.flagsAt(c.s % LEN) & TrackFlag.Grav; c.gravLock = Math.min(1, Math.max(0, c.gravLock + (grav ? dt : -dt) / 0.32));
      c.s += c.speed * dt; if (c.threat > 0) c.threat = Math.max(0, c.threat - dt);
      this.place(c);
    });
    for (const m of r.missiles) if (m.alive) { m.pos.lerp(this.p.pos, 1 - Math.exp(-dt * 1.4)); m.pos.z -= this.p.speed * dt; }
    if (this.follow) { cam.position.set(this.p.x * 0.7, 2.6, -this.p.s + 6.5); cam.updateMatrixWorld(); }
  }
  endDrift() { const p = this.p, tier = Math.floor(p.driftCharge) as 0 | 1 | 2 | 3; p.drift = 0; p.driftCharge = 0; bus.emit('driftEnd', { car: 0, tier }); if (tier) this.boost(`drift${tier}` as BoostKind, [0, 0.7, 1.3, 2.1][tier]); }
}
const ev = <K extends keyof GameEvents>(k: K, e: GameEvents[K]) => () => bus.emit(k, e);
/** One minute that touches everything. */
const FULL: [number, (m: Mock) => void][] = [
  [-3, (m) => { m.p.input.throttle = 0.4; }], [-2.2, (m) => { m.p.input.throttle = 0; }], [-0.9, (m) => { m.p.input.throttle = 1; }], [0.02, (m) => m.boost('start', 1.6)],
  ...[4, 4.13, 4.26, 4.39, 4.52].map((t, i): [number, (m: Mock) => void] => [t, () => bus.emit('photon', { car: 0, index: i, total: i + 1 })]),
  [6, (m) => { m.p.drift = 1; bus.emit('hop', { car: 0 }); bus.emit('driftStart', { car: 0, dir: 1 }); }], [8.6, (m) => m.endDrift()],
  [10.5, ev('rank', { car: 0, from: 4, to: 3 })], [11.5, (m) => { bus.emit('itemBox', { car: 0, index: 0 }); m.p.itemRoll = 1.35; }], [12.85, (m) => { m.p.item = 'missile'; bus.emit('itemReady', { car: 0, item: 'missile' }); }],
  [14, (m) => { m.p.item = null; bus.emit('itemUse', { car: 0, item: 'missile' }); }], [15.4, (m) => { const pos = m.race.cars[1].pos.clone(); bus.emit('hit', { car: 1, by: 0, item: 'missile', blocked: false, pos }); bus.emit('explode', { pos, up: new THREE.Vector3(0, 1, 0), item: 'missile' }); }],
  [17, (m) => { m.zones.push([m.p.s, m.p.s + 300, TrackFlag.Tunnel]); }], [19, (m) => { m.p.drift = -1; bus.emit('driftStart', { car: 0, dir: -1 }); }], [20, (m) => m.endDrift()],
  [21.5, (m) => { m.zones.push([m.p.s, m.p.s + 330, TrackFlag.Grav]); }], [26.5, (m) => { m.p.grounded = false; bus.emit('jump', { car: 0 }); }], [26.8, (m) => { bus.emit('trick', { car: 0, id: 2 }); }], [27.6, (m) => { m.p.grounded = true; bus.emit('land', { car: 0, force: 17 }); m.boost('trick', 0.9); }],
  [29.5, ev('wall', { car: 0, force: 8, pos: new THREE.Vector3(), normal: new THREE.Vector3(1, 0, 0) })], ...Array.from({ length: 9 }, (_, i): [number, (m: Mock) => void] => [29.6 + i * 0.075, ev('wall', { car: 0, force: 1.6, pos: new THREE.Vector3(), normal: new THREE.Vector3(1, 0, 0) })]),
  [31.5, (m) => { m.p.threat = 3; const q = m.p.pos.clone(); q.z += 80; m.race.missiles.push({ id: 1, alive: true, owner: 2, target: 0, pos: q, quat: new THREE.Quaternion(), s: 0, x: 0, h: 0 }); }],
  [34.5, (m) => { m.race.missiles[0].alive = false; m.p.stunTime = 1.1; const pos = m.p.pos.clone(); bus.emit('hit', { car: 0, by: 2, item: 'missile', blocked: false, pos }); bus.emit('explode', { pos, up: new THREE.Vector3(0, 1, 0), item: 'missile' }); }], [35.2, ev('rank', { car: 0, from: 3, to: 5 })],
  [38, (m) => { m.p.slipstream = 0.3; }], [38.5, (m) => { m.p.slipstream = 0.6; }], [39, (m) => { m.p.slipstream = 1; }], [39.5, (m) => { m.p.slipstream = 0; m.boost('slip', 1.2); }],
  [41, (m) => { m.p.shieldTime = 4; bus.emit('itemUse', { car: 0, item: 'aegis' }); }], [43, (m) => { m.p.shieldTime = 0; bus.emit('hit', { car: 0, by: 1, item: 'missile', blocked: true, pos: m.p.pos.clone() }); }],
  [45, ev('itemUse', { car: 0, item: 'emp' })], [47.5, (m) => { m.p.empTime = 1.6; bus.emit('hit', { car: 0, by: 1, item: 'emp', blocked: false, pos: m.p.pos.clone() }); }],
  [20, (m) => { m.p.lap = 2; }], [51, (m) => { m.p.lap = 3; bus.emit('lap', { car: 0, lap: 2, time: 80, best: true }); bus.emit('finalLap', { car: 0 }); audio.setIntensity(0.9); }],
  ...Array.from({ length: 6 }, (_, i): [number, (m: Mock) => void] => [22.4 + i * 0.7, ev('nearMiss', { car: 0, other: 1 + (i % 3), gap: 0.7 - i * 0.1 })]),
  [55, (m) => m.boost('pad', 1)], [57, (m) => m.boost('surge', 1.6)], [60, (m) => { m.p.cometTime = 2.5; bus.emit('itemUse', { car: 0, item: 'comet' }); }],
  [66, (m) => { m.race.phase = 'finished'; m.p.finished = true; bus.emit('finish', { car: 0, rank: 1, time: 240 }); }],
];

/** Two people: the same things happen left and right, first apart, then together. */
const DUO: [number, (m: Mock) => void][] = [
  [-2, (m) => { m.p.input.throttle = 0.6; }], [-1.6, (m) => { m.race.cars[1].input.throttle = 0.5; }], [0.02, (m) => { m.p.input.throttle = 1; m.race.cars[1].input.throttle = 1; }],
  [3, ev('nearMiss', { car: 0, other: 3, gap: 0.4 })], [4, ev('nearMiss', { car: 1, other: 3, gap: 0.4 })], [5, (m) => { m.p.drift = 1; bus.emit('driftStart', { car: 0, dir: 1 }); }], [6, (m) => { m.race.cars[1].drift = 1; bus.emit('driftStart', { car: 1, dir: -1 }); }], [7.6, (m) => m.endDrift()],
  [8.4, (m) => { const c = m.race.cars[1]; c.drift = 0; c.driftCharge = 0; bus.emit('driftEnd', { car: 1, tier: 3 }); c.boostTime = 1.2; bus.emit('boost', { car: 1, kind: 'drift3' }); }],
  [11, (m) => { m.race.cars[1].itemRoll = 1.35; bus.emit('itemBox', { car: 1, index: 0 }); }], [12.4, ev('itemReady', { car: 1, item: 'missile' })], [13, ev('itemUse', { car: 1, item: 'missile' })], [13, (m) => { m.p.threat = 2; }],
  [15, (m) => { m.p.threat = 0; m.p.stunTime = 1; const pos = m.p.pos.clone(); bus.emit('hit', { car: 0, by: 1, item: 'missile', blocked: false, pos }); bus.emit('explode', { pos, up: new THREE.Vector3(0, 1, 0), item: 'missile' }); }],
  [18, (m) => { m.p.lap = 2; }], [30, (m) => { m.p.lap = 3; bus.emit('finalLap', { car: 0 }); }], [33, (m) => { m.race.cars[1].lap = 3; bus.emit('finalLap', { car: 1 }); }],
  [42, (m) => { m.p.finished = true; bus.emit('finish', { car: 0, rank: 1, time: 100 }); }], [45, (m) => { m.race.cars[1].finished = true; bus.emit('finish', { car: 1, rank: 2, time: 103 }); }],
];

let mock: Mock | null = null;
const start = (music: string, script = FULL, at?: number, carId?: string, two = false) => { mock = new Mock(music, script, at, carId); if (two) (mock.race as { mode: string }).mode = 'versus'; audio.setRace(mock.race); audio.setIntensity(0.62); audio.music(music); return mock; };
const stop = () => { mock = null; audio.setRace(null); audio.music(null); };

// ── capture for the measuring scripts ──
const rec: { on: boolean; l: Float32Array[]; r: Float32Array[]; node: ScriptProcessorNode | null } = { on: false, l: [], r: [], node: null };
async function recorder() {
  await audio.unlock(); const c = audio.debug.ctx!; if (rec.node) return;
  const n = rec.node = c.createScriptProcessor(4096, 2, 2); audio.debug.mixer!.out.connect(n); n.connect(c.destination);
  n.onaudioprocess = (e) => { if (rec.on) { rec.l.push(e.inputBuffer.getChannelData(0).slice()); rec.r.push(e.inputBuffer.getChannelData(1).slice()); } };
}
function pack(b: AudioBuffer) { const l = b.getChannelData(0), r = b.getChannelData(1), a = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { a[i * 2] = l[i]; a[i * 2 + 1] = r[i]; } const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }
async function sync(c: BaseAudioContext) { const b = await c.decodeAudioData(await (await fetch('/assets/audio/sfx.webm')).arrayBuffer()), d = b.getChannelData(0); let pk = 0; for (let i = 0; i < 6700; i++) pk = Math.max(pk, Math.abs(d[i])); let i = 0; while (Math.abs(d[i]) < pk * 0.5) i++; return i / b.sampleRate - 0.05; }
const desk = {
  audio, bus, CUES, SPRITE, DUO, start, stop, get mock() { return mock; }, Mock,
  /** Decode a cue, loop it across its seam offline, return 4 s (seam in the middle) and the timing. */
  async seam(id: string) {
    const m = CUES[id], c = new OfflineAudioContext(2, 48000 * 4, 48000), t0 = performance.now();
    const raw = await Promise.all(m.stems.map(async (f) => (await fetch(`/assets/audio/${f}`)).arrayBuffer())), t1 = performance.now();
    const b = await Promise.all(raw.map((r) => c.decodeAudioData(r))), t2 = performance.now();
    const at = (await sync(c));
    for (const x of b) { const s = c.createBufferSource(); s.buffer = x; s.loop = true; s.loopStart = m.loopStart + at; s.loopEnd = m.loopEnd + at; s.connect(c.destination); s.start(0, m.loopEnd - 2 + at); }
    return { pcm: pack(await c.startRendering()), fetchMs: Math.round(t1 - t0), decodeMs: Math.round(t2 - t1), mb: Math.round(b.reduce((a, x) => a + x.length * 8, 0) / 1e6), sync: at, len: b[0].length, tail: b[0].duration - m.loopEnd };
  },
  /** The final-lap buffer: 2 s before its wrap and 2 s after, plus how much decoded audio is held along the way. */
  async lift(id: string) {
    const M = audio.debug.music!, mb: Record<string, number> = {}; await M.play(id); mb.race = await M.held(); let slow = 0, l = performance.now(), go = true;
    const watch = () => { const t = performance.now(); slow = Math.max(slow, t - l); l = t; if (go) requestAnimationFrame(watch); }; watch(); const t0 = performance.now();
    M.prepareLift(); const b = (await (M as unknown as { high: { buf: Promise<AudioBuffer | null> } }).high.buf)!, ms = performance.now() - t0; go = false; mb.ready = await M.held(); await M.finalLap(0.1); mb.lifted = await M.held();
    const c = new OfflineAudioContext(2, 48000 * 4, 48000), s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = b.duration; s.connect(c.destination); s.start(0, b.duration - 2);
    const o = { pcm: pack(await c.startRendering()), mb, ms: Math.round(ms), slowestFrame: Math.round(slow), length: b.duration }; await M.play(null); return o;
  },
  async recStart() { await recorder(); rec.l = []; rec.r = []; rec.on = true; },
  recStop() { rec.on = false; const n = rec.l.length * 4096, a = new Float32Array(n * 2); rec.l.forEach((x, i) => { const y = rec.r[i]; for (let k = 0; k < 4096; k++) { a[(i * 4096 + k) * 2] = x[k]; a[(i * 4096 + k) * 2 + 1] = y[k]; } }); const b = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); },
};
(window as unknown as { __desk: typeof desk }).__desk = desk;

// ── page ──
const vol = () => audio.setVolumes(+($('vm') as HTMLInputElement).value, +($('vmu') as HTMLInputElement).value, +($('vs') as HTMLInputElement).value);
for (const i of ['vm', 'vmu', 'vs']) $(i).oninput = vol; vol();
$('int').oninput = () => audio.setIntensity(+($('int') as HTMLInputElement).value);
const btn = (p: string, label: string, fn: () => void) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { void audio.unlock().then(fn); }; $(p).append(b); return b; };
for (const c of Object.keys(CUES)) btn('cues', c, () => { mock = null; audio.setRace(null); audio.setIntensity(+($('int') as HTMLInputElement).value); audio.music(c); });
btn('cues', 'silence', () => audio.music(null)); btn('cues', 'final lap lift', () => void audio.debug.music!.finalLap(1));
for (const t of ['meridian', 'shinkai', 'boreal', 'perihelion']) btn('race', `race: ${t}`, () => { start(t); });
for (const c of ['aurelle', 'hadrian', 'lancet', 'basalto']) btn('race', `drive ${c}`, () => { start('meridian', [[0.02, (m) => { m.p.input.throttle = 1; }], [9, (m) => { m.p.input.throttle = 0; m.p.input.brake = 0.6; }], [12, (m) => { m.p.input.throttle = 1; m.p.input.brake = 0; }]], -1, c); audio.music(null); });
btn('race', 'versus', () => { start('meridian', DUO, -3.2, 'aurelle', true); });
let paused = false; btn('race', 'pause', () => { paused = !paused; audio.setPaused(paused); }); btn('race', 'stop', stop);
for (const n of Object.keys(SPRITE).filter((k) => !SPRITE[k].loop)) btn('fx', n, () => audio.debug.shots!.play(n));

let last = performance.now(), an: AnalyserNode | null = null; const buf = new Float32Array(2048), cv = $('scope') as HTMLCanvasElement, g = cv.getContext('2d')!;
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (mock && !paused) mock.step(dt);
  audio.update(dt, cam);
  const d = audio.debug; if (d.ctx && d.mixer && !an) { an = d.ctx.createAnalyser(); an.fftSize = 2048; d.mixer.out.connect(an); }
  if (an) { an.getFloatTimeDomainData(buf); g.clearRect(0, 0, 1100, 90); g.strokeStyle = '#e0a13a'; g.beginPath(); let pk = 0; for (let i = 0; i < 1100; i++) { const v = buf[Math.floor(i * 1.86)]; pk = Math.max(pk, Math.abs(v)); g.lineTo(i, 45 - v * 42); } g.stroke();
    $('log').textContent = `peak ${(20 * Math.log10(pk + 1e-6)).toFixed(1)} dBFS   main thread ${d.cpuMs.toFixed(3)} ms/frame   song ${d.music!.time().toFixed(1)} s of ${d.music!.cue}   key shift ${d.music!.keyShift}   codec offset ${(d.shots!.offset * 1000).toFixed(2)} ms${mock ? `\nrace ${mock.t.toFixed(1)} s  ${(mock.p.speed * 3.6).toFixed(0)} km/h` : ''}`; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
export type { ItemId };
