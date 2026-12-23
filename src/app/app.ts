/** The game shell: owns the screens, the loop, the save and the glue between sim, visuals, UI and audio. */
import * as THREE from 'three';
import type { AppApi, AudioEngine, CarLibrary, Difficulty, DriverInput, FrameFx, GameUI, Livery, Quality, RaceResults, RaceSetup, RenderEngine, ResultRow, Screen, Settings, TrackDef } from '../core/types';
import { createBus, type Bus } from '../core/bus';
import { clamp, clamp01, createRng, damp } from '../core/math';
import { trackDefs, trackModules } from '../tracks/index';
import { medalTimes } from '../ui/view';
import { createRecorder, loadGhost, type GhostRecorder } from '../sim/ghost';
import type { Entry, Race } from '../sim/race';
import { ROSTER, type Racer } from '../sim/roster';
import { STEP } from '../sim/tuning';
import { DRONE } from '../sim/vehicle';
import type { CamMode } from './camera';
import { Duo, newFx } from './duo';
import { ClearView } from './clearview';
import { paintDistance, rivalPaints } from './paints';
import { fallbackEngine, safeCars } from './fallback';
import { GarageStage } from './garage';
import { Director } from './stages/director';
import { GhostCar } from './ghostcar';
import { Bindings, Input, type NavAction } from './input';
import type { Modules } from './modules';
import type { Params } from './params';
import { loadGhostData, loadSave, saveGhostData, writeSave } from './save';
import { TrackStage } from './stage';

const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
const QUALITIES: Quality[] = ['low', 'medium', 'high', 'ultra'];
/** Most pixels we are willing to shade per tier. */
const MAX_PIXELS: Record<Quality, number> = { low: 1.3e6, medium: 2.3e6, high: 3.8e6, ultra: 8.4e6 };
/** Rumble figures: [strong, weak, ms, pause]. Told apart by rhythm, not by strength. */
type Figure = readonly (readonly [number, number, number, number])[];
const RUMBLE = {
  tier1: [[0, 0.45, 45, 0]], tier2: [[0, 0.6, 45, 55], [0, 0.7, 45, 0]], tier3: [[0.2, 0.7, 45, 45], [0.3, 0.8, 45, 45], [0.5, 1, 90, 0]],
  small: [[0.3, 0.6, 90, 0], [0, 0.3, 120, 0]], big: [[0.9, 0.9, 80, 0], [0.45, 0.7, 160, 0], [0.12, 0.35, 260, 0]], start: [[1, 1, 110, 0], [0.6, 0.8, 220, 0], [0.2, 0.4, 420, 0]],
  hit: [[1, 1, 170, 40], [0.7, 0.5, 120, 40], [0.35, 0.3, 160, 0]], blocked: [[0.5, 0.3, 60, 40], [0, 0.6, 90, 0]], scored: [[0.5, 0.2, 50, 60], [0.7, 0.4, 90, 0]], near: [[0, 0.9, 35, 30], [0.25, 0.5, 60, 0]], warn: [[0, 0.55, 40, 0]],
} satisfies Record<string, Figure>;
/** Camera kick per boost: how far the car leaps ahead of the lens. */
const PUNCH: Record<string, number> = { pad: 0.6, drift1: 0.5, drift2: 0.75, drift3: 1.1, surge: 1, slip: 0.55, trick: 0.5, start: 1.25, comet: 1.3 };
const WARM_MENU: Screen[] = ['title', 'menu', 'mode', 'tracks', 'settings'];

interface GpState { order: string[]; round: number; totals: number[]; seed: number; entries: Entry[]; lastRanks: number[] }

export class App implements AppApi {
  readonly bus: Bus = createBus();
  readonly save = loadSave();
  readonly tracks: TrackDef[];
  readonly lib: CarLibrary;
  screen: Screen = 'boot';
  setup: RaceSetup;
  results: RaceResults | null = null;
  loading = 0;
  readonly input = new Input();
  readonly keys = new Bindings(() => this.save.settings, () => writeSave(this.save));
  /** After a pause the world waits this long, so nobody is thrown into a corner. */
  resumeIn = 0;
  readonly engine: RenderEngine;
  readonly fx: FrameFx = newFx();
  /** Second player and split screen, only in `versus`. */
  private duo: Duo | null = null;
  stage: TrackStage | null = null;
  ready = false; frozen = false;
  /** Main-thread time per frame, smoothed. */
  cpuMs = 0;
  private garage: GarageStage | null = null; private ghostCar: GhostCar | null = null; private view = new ClearView(); private inGarage = false; private director: Director | null = null;
  private audio: AudioEngine; private ui: GameUI | null = null;
  private quiet: Bus = createBus();
  private quality: Quality; private fps = 60; private slow = 0; private frameMs = 16;
  private time = 0; private acc = 0; private last = 0; private gp: GpState | null = null; private seq = 0; private recorder: GhostRecorder | null = null;
  private camMode: 'chase' | 'far' | 'hood' = 'chase'; private focusCar = 0; private focusT = 0; private endT = 0; private fadeT = 0; private dead = false;
  private playerInput: DriverInput | null = null; private started = false; private lastSetup: RaceSetup | null = null; private settingsDirty = 0; private cineT = 0; private unlocked0 = false; private wasRace = false; private relaunching = false;

  constructor(private canvas: HTMLCanvasElement, private uiRoot: HTMLElement, readonly params: Params, private mod: Modules) {
    const visible = trackDefs.filter((t) => t.id !== 'proving');
    this.tracks = visible.length ? visible : trackDefs;
    this.lib = safeCars(params.plain ? { ...mod.cars, specs: [], liveries: [] } : mod.cars);
    if (!this.lib.specs.some((s) => s.id === this.save.lastCar)) this.save.lastCar = this.lib.specs.find((s) => !s.unlock)?.id ?? this.lib.specs[0].id;
    if (!this.lib.liveries.some((l) => l.id === this.save.lastLivery)) this.save.lastLivery = this.lib.liveries.find((l) => !l.unlock)?.id ?? this.lib.liveries[0].id;
    this.setup = { mode: 'single', trackId: this.tracks[0].id, difficulty: 'pro', carId: this.save.lastCar, liveryId: this.save.lastLivery };
    this.quality = params.q ?? (this.save.settings.quality === 'auto' ? guessQuality() : this.save.settings.quality);
    this.fx.motionBlur = this.save.settings.motionBlur;
    let engine: RenderEngine;
    try { if (params.plain) throw new Error('plain=1'); engine = mod.render.createRenderEngine(canvas, this.quality); }
    catch (e) {
      // road and effects are written against the real engine, so they fall back together with it
      console.warn('render engine:', (e as Error).message, '- using the plain renderer'); engine = fallbackEngine(canvas, this.quality);
      const no = () => { throw new Error('plain renderer'); }; this.mod = mod = { ...mod, render: { createRenderEngine: no, createRoad: no, createVfx: no, makeHologram: no } };
    }
    this.engine = engine; if (params.auto) (engine as unknown as { dynamicScale?: boolean }).dynamicScale = false;
    this.audio = mod.createAudio(); this.audio.bind(this.bus); this.applyVolumes();
    if (params.ui) try { this.ui = mod.createUI(uiRoot, this as never); } catch (e) { console.error('ui:', e); }
    this.input.settings = this.save.settings; this.input.binds = this.keys;
    this.input.onNav = (a) => this.nav(a); this.input.onPause = () => { if (this.screen === 'race') this.go('pause'); };
    this.input.onCamera = () => this.cycleCamera();
    this.input.onGesture = () => { if (!this.unlocked0 && !params.mute) { this.unlocked0 = true; this.audio.unlock().catch(() => {}); } };
    this.wire();
    addEventListener('resize', () => this.resize()); this.resize();
    if (!params.auto) {
      const away = () => { if (this.screen === 'race') this.go('pause'); this.input.release(); };
      addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) { away(); this.flush(); } this.audio.setPaused(document.hidden || this.screen === 'pause'); });
    }
    addEventListener('pagehide', () => this.flush());
    // Ctrl W, Alt Left, a side button of the mouse or a file dropped on the window would end a race or a Grand Prix without a word: the browser asks first. Nobody is asked in the menus.
    if (!params.auto) addEventListener('beforeunload', (e) => { if (this.midRace && !document.querySelector('.ag-fatal')) e.preventDefault(); });
  }

  /** Something would be lost if the page went away now. */
  private get midRace() { const r = this.race, g = this.gp; return (!!g && !(this.results && g.round >= g.order.length - 1)) || (!!r && r.mode !== 'attract' && !this.results && r.phase !== 'finished'); }

  get cars() { return this.lib.specs; }
  get liveries() { return this.lib.liveries; }
  get race(): Race | null { return this.stage?.race ?? null; }

  // ── boot ──
  async boot() {
    this.setScreen('boot');
    requestAnimationFrame((t) => { this.last = t; this.loop(t); });
    await this.lib.load((v) => { this.loading = v * 0.35; });
    const p = this.params;
    if (this.cars.some((c) => c.id === p.car)) this.setup.carId = p.car!; if (this.liveries.some((l) => l.id === p.livery)) this.setup.liveryId = p.livery!;
    if (p.track || p.skip) {
      const def = trackDefs.find((t) => t.id === p.track) ?? this.tracks[0];
      this.setup = { mode: p.mode ?? 'single', trackId: def.id, difficulty: p.diff ?? 'pro', carId: this.setup.carId, liveryId: this.setup.liveryId, laps: p.laps, ...(p.car2 || p.livery2 ? { p2: this.second(this.setup, p.car2, p.livery2) } : {}) };
      if (p.mode === 'attract') { await this.attract(def.id); this.setScreen(p.screen ?? 'title'); this.ready = true; return; }
      if (p.mode === 'gp') this.beginGp(this.setup);
      await this.launch(this.setup, p.skip);
      if (p.screen) this.go(p.screen);
      this.ready = true; return;
    }
    await this.attract(this.tracks[0].id);
    this.loading = 1; this.setScreen('title'); if (p.screen && p.screen !== 'title') this.go(p.screen);
    this.ready = true; this.garage ??= new GarageStage(this.engine, this.lib, this.quality); // the sets download and compile while the title runs
  }

  private wire() {
    const b = this.bus, In = this.input;
    /** Whose car is it? 0 and 1 are the seats of the people playing, -1 anybody else. */
    const seat = (id: number) => this.screen !== 'race' ? -1 : id === this.race?.playerIndex ? 0 : this.duo && id === 1 ? 1 : -1, rig = (n: number) => n ? this.duo!.rig : this.stage!.rig, fx = (n: number) => n ? this.duo!.fx : this.fx;
    b.on('land', (e) => { const n = seat(e.car); if (n >= 0) { rig(n).land(e.force); In.rumble(clamp01(e.force / 34), 0.4, 160, n); } });
    b.on('wall', (e) => { const n = seat(e.car); if (n >= 0) { rig(n).kick(clamp01(e.force / 34)); In.rumble(clamp01(e.force / 26), 0.3, 120, n); } });
    b.on('bump', (e) => { for (const id of [e.a, e.b]) { const n = seat(id); if (n >= 0) { rig(n).kick(clamp01(e.force / 40)); In.rumble(clamp01(e.force / 20), 0.4, 110, n); } } });
    b.on('hit', (e) => {
      const n = seat(e.car), m = seat(e.by);
      if (n >= 0) {
        rig(n).kick(e.blocked ? 0.35 : 0.9); In.pattern(e.blocked ? RUMBLE.blocked : RUMBLE.hit, n);
        if (!e.blocked) { fx(n).glitch = (e.item === 'emp' ? 1 : 0.55) * (this.save.settings.reduceFlash ? 0.3 : 1); this.flash(e.item === 'emp' ? '#9fd8ff' : '#ffd9a0', 0.15, fx(n)); if (e.item !== 'emp') this.warp(0.2, 0.05, 0.22); }
      } else if (m >= 0 && !e.blocked && e.item === 'missile') { In.pattern(RUMBLE.scored, m); this.warp(0.5, 0.04, 0.16); }
    });
    b.on('boost', (e) => {
      const n = seat(e.car); if (n < 0) return; const big = e.kind === 'surge' || e.kind === 'drift3' || e.kind === 'comet', perfect = e.kind === 'start' && this.race!.cars[e.car].boostTime > 1.2;
      rig(n).kick(big || perfect ? 0.24 : 0.1); rig(n).punch(PUNCH[e.kind] ?? 0.6); In.pattern(perfect ? RUMBLE.start : big ? RUMBLE.big : RUMBLE.small, n);
      if (perfect) this.warp(0.3, 0.05, 0.24); else if (e.kind === 'drift3') this.warp(0.3, 0.05, 0.18);
    });
    b.on('driftTier', (e) => { const n = seat(e.car); if (n >= 0) In.pattern(e.tier === 1 ? RUMBLE.tier1 : e.tier === 2 ? RUMBLE.tier2 : RUMBLE.tier3, n); });
    b.on('hop', (e) => { const n = seat(e.car); if (n >= 0) In.rumble(0, 0.3, 35, n); });
    b.on('nearMiss', (e) => { const n = seat(e.car); if (n >= 0) { rig(n).punch(0.45); In.pattern(RUMBLE.near, n); this.warp(0.55, 0.03, 0.12); } });
    b.on('finish', (e) => {
      if (this.duo) { this.duoFinish(e.car); return; }
      if (e.car === this.race?.playerIndex && this.screen !== 'title') { this.race!.setAuto(e.car, true); this.stage!.rig.setMode(this.params.cam === 'cine' ? 'cine' : 'finish'); this.endT = 5; this.fx.boost = 0; } });
    b.on('respawn', (e) => { if (seat(e.car) === 0) this.fadeT = Math.max(0.36, this.race!.cars[e.car].respawnTime - DRONE + 0.2); });
    b.on('go', () => { if (this.stage?.rig.mode === 'intro') this.stage.rig.setMode(this.camMode); });
  }
  /** The race is over when both have arrived, or a while after the first one did. */
  private duoFinish(car: number) {
    const race = this.race!; if (car > 1 || this.results) return; race.setAuto(car, true); (car ? this.duo!.rig : this.stage!.rig).setMode('finish');
    this.endT = race.cars[0].finished && race.cars[1].finished ? 4 : 25;
  }
  /** Hit-stop: the world runs at `to` for `hold` seconds, then eases back. The interface and the input never slow down. */
  private warp(to: number, hold: number, ease: number) {
    if (this.duo) return; // both players share one clock
    this.warpTo = to; this.warpHold = hold; this.warpEase = this.warpLen = ease; }
  private warpTo = 1; private warpHold = 0; private warpEase = 0; private warpLen = 1; private warnT = 0; private warnT2 = 0;
  private timeScale(real: number) {
    if (this.warpHold > 0) { this.warpHold -= real; return this.warpTo; }
    if (this.warpEase > 0) { this.warpEase -= real; const k = clamp01(1 - this.warpEase / this.warpLen); return this.warpTo + (1 - this.warpTo) * k * k * (3 - 2 * k); }
    return 1;
  }
  private flash(color: string, v: number, fx = this.fx) { fx.flashColor = color; fx.flash = this.save.settings.reduceFlash ? v * 0.25 : v; }

  // ── screens ──
  private setScreen(s: Screen) {
    this.screen = s; if (s !== 'race') this.resumeIn = 0;
    this.input.release();
    this.input.mode = s === 'race' ? 'race' : s === 'photo' ? 'photo' : s === 'loading' || s === 'boot' ? 'none' : 'menu';
    this.audio.setPaused(s === 'pause' || s === 'photo');
    const cue = s === 'race' || s === 'pause' || s === 'photo' ? this.stage?.def.music ?? null : s === 'garage' ? 'garage' : s === 'results' ? 'results' : s === 'podium' ? 'podium' : s === 'loading' || s === 'boot' ? null : s === 'settings' && this.inRace ? this.stage?.def.music ?? null : 'title';
    this.audio.music(cue);
    this.ui?.show(s);
  }
  /** A real race (not attract) is loaded and not over. */
  private get inRace() { return !!this.race && this.race.mode !== 'attract' && !this.results; }

  go(s: Screen) {
    if (s === this.screen) return;
    if (s === 'race') { if (this.inRace) this.resume(); return; }
    if (s === 'pause') { if (this.screen !== 'race' && !this.inRace) return; if (this.fx.dof.enabled || this.screen === 'photo') this.leavePhoto(); this.setScreen('pause'); return; }
    if (s === 'photo') { if (!this.race) return; this.splitView(false); this.setScreen('photo'); this.stage!.rig.setMode('free'); this.setupPhoto(); return; }
    if (s === 'results' && !this.results) return;
    if (s === 'podium') { this.showPodium(); return; }
    if (s === 'garage') { this.enterGarage(); this.setScreen('garage'); return; }
    if (WARM_MENU.includes(s)) {
      if (s === 'settings' && this.inRace) { this.setScreen('settings'); return; }
      this.leaveGarage();
      if (this.results || (this.race && this.race.mode !== 'attract')) { this.results = null; void this.attract(this.stage!.def.id); }
    }
    this.setScreen(s);
  }
  private nav(a: NavAction) { this.ui?.nav(a); }

  private enterGarage() {
    if (!this.garage) this.garage = new GarageStage(this.engine, this.lib, this.quality);
    if (!this.inGarage) { this.inGarage = true; if (this.stage) this.engine.scene.remove(this.stage.group); this.engine.scene.add(this.garage.group); this.engine.setSky(this.garage.sky); this.engine.setLook(this.garage.look); this.garage.resume(); this.fx.fade = 1; }
    this.preview(this.setup.carId, this.setup.liveryId);
  }
  private leaveGarage() {
    if (!this.inGarage) return;
    this.inGarage = false; this.fx.dof.enabled = false; this.engine.scene.remove(this.garage!.group); this.fx.fade = 1; if (this.stage) this.mountStage(this.stage);
  }
  private mountStage(s: TrackStage) { this.engine.scene.add(s.group); s.trackCars(this.focusCar); this.engine.setSky(s.env.sky); this.engine.setLook(s.env.look); }
  preview(carId: string, liveryId: string) {
    const liv = this.liveries.find((l) => l.id === liveryId) ?? this.liveries[0];
    if (this.garage && this.inGarage) this.garage.show(carId, liv);
  }
  private showPodium() {
    if (!this.results) return;
    const rows = [...this.results.rows].sort((a, b) => b.total - a.total || a.rank - b.rank), race = this.race!;
    const top = rows.slice(0, 3).map((r) => ({ carId: race.cars[r.car].spec.id, livery: race.cars[r.car].info.livery, name: r.name, code: r.code }));
    this.setup = { ...this.setup, carId: this.setup.carId }; this.enterGarage(); this.garage!.podium(top); this.setScreen('podium');
  }

  // ── loading ──
  private async loadTrack(id: string, from: number, to: number): Promise<TrackStage> {
    this.ghostCar?.dispose(); this.ghostCar = null;
    if (this.stage?.def.id === id) return this.stage;
    const def = trackDefs.find((t) => t.id === id) ?? trackDefs[0];
    if (this.stage) { this.engine.scene.remove(this.stage.group); this.stage.dispose(); this.stage = null; }
    const stage = new TrackStage(def, this.engine, this.lib, this.quality, this.mod.render);
    await nextFrame();
    await stage.load(trackModules[id], (v) => { this.loading = from + (to - from) * clamp01(v); });
    this.stage = stage; if (!this.inGarage) this.mountStage(stage);
    return stage;
  }

  private async attract(id: string) {
    this.endDuo(); const my = ++this.seq, stage = await this.loadTrack(id, 0.35, 0.85);
    if (my !== this.seq) return;
    const seed = this.params.seed ?? (Math.random() * 1e9) | 0;
    const race = stage.startRace({ mode: 'attract', difficulty: 'pro', laps: stage.def.laps, entries: this.field(seed, 8, null), seed, introTime: 0 }, this.quiet);
    race.cars.forEach((_, i) => race.setAuto(i, true));
    // already in full swing when the title appears
    for (let i = 0; i < 120 * 16; i++) race.step();
    race.interpolate(1); this.director = null; this.focusCar = race.order[2]; this.focusT = 14; stage.rig.setMode('cine'); this.acc = 0; this.wasRace = false;
    this.audio.setRace(null); await this.warm(stage);
  }

  private async warm(stage: TrackStage) {
    const cam = stage.rig.state.camera; stage.rig.update(0.016, stage.race!, this.focusCar, this.rigSet()); stage.updateVisuals(0.016, this.time, this.focusCar, cam, this.fx);
    // one car see-through: its shaders are then ready before a rival first gets in the way
    this.view.reset(); const v = stage.visuals[(this.focusCar + 1) % stage.visuals.length]; v?.setFade?.(0.5);
    try { await this.engine.warmup(cam); } catch (e) { console.warn('warmup:', e); }
    v?.setFade?.(1);
  }

  /** Grid of AI racers, with the player as car 0 when `player` is given. Rivals wear paints that cannot be taken for the player's, see paints.ts. */
  private field(seed: number, n: number, player: RaceSetup | null): Entry[] {
    const rng = createRng(seed ^ 0x5bd1e995), shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = rng.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const racers: Racer[] = shuffle([...ROSTER]), specs = shuffle([...this.cars]), mine = player ? this.liveries.find((l) => l.id === player.liveryId) ?? this.liveries[0] : null;
    const out: Entry[] = [];
    if (player) { const name = this.save.playerName || 'You'; out.push({ spec: this.cars.find((c) => c.id === player.carId) ?? this.cars[0], livery: mine!, racer: racers[n % racers.length], isPlayer: true, name, code: name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3).toUpperCase().padEnd(3, 'X') }); }
    if (player?.mode === 'versus') {
      const q = player.p2 ?? this.second(player), l = this.liveries.find((v) => v.id === q.liveryId) ?? this.liveries[1] ?? this.liveries[0];
      out[0].name = 'Player 1'; out[0].code = 'P1'; out.push({ spec: this.cars.find((c) => c.id === q.carId) ?? this.cars[0], livery: l, racer: racers[(n + 1) % racers.length], isPlayer: true, name: 'Player 2', code: 'P2' });
    }
    const paints = rivalPaints(shuffle([...this.liveries]), out.map((e) => e.livery), n - out.length);
    for (let i = 0; out.length < n; i++) { const r = racers[i]; out.push({ spec: specs[i % specs.length], livery: paints[i % Math.max(1, paints.length)] ?? this.liveries[0], racer: r, isPlayer: false, name: r.name, code: r.code }); }
    return out;
  }

  /** Car and paint for the second player: what was asked for, else another unlocked car in the paint least like the first one. */
  private second(one: RaceSetup, carId?: string, liveryId?: string) {
    const open = this.cars.filter((c) => c.id !== one.carId && this.unlocked('car', c.id)), first = this.liveries.find((l) => l.id === one.liveryId) ?? this.liveries[0], far = (l: Livery) => paintDistance(first, l);
    const paint = this.liveries.filter((l) => this.unlocked('livery', l.id)).sort((x, y) => far(y) - far(x))[0] ?? this.liveries[0];
    return { carId: this.cars.some((c) => c.id === carId) ? carId! : open[0]?.id ?? one.carId, liveryId: this.liveries.some((l) => l.id === liveryId) ? liveryId! : paint.id };
  }

  startRace(setup: RaceSetup) {
    this.setup = { ...setup };
    if (setup.mode === 'gp') this.beginGp(setup); else this.gp = null;
    this.save.lastCar = setup.carId; this.save.lastLivery = setup.liveryId; this.dirty();
    void this.launch(this.setup, false);
  }
  private beginGp(setup: RaceSetup) {
    const seed = this.params.seed ?? (Math.random() * 1e9) | 0, order = this.tracks.map((t) => t.id);
    this.gp = { order, round: 0, totals: Array(8).fill(0), seed, entries: this.field(seed, 8, setup), lastRanks: [] };
    this.setup = { ...setup, trackId: order[0] };
  }

  private async launch(setup: RaceSetup, skipIntro: boolean) {
    const two = setup.mode === 'versus'; skipIntro ||= two; // two people share one screen: no fly-over, straight to the lights
    const my = ++this.seq; this.endDuo(); this.started = false; this.results = null; this.leaveGarage();
    if (this.stage?.def.id !== setup.trackId || !this.ready) { this.loading = this.ready ? 0 : 0.35; }
    else this.loading = 0.6;
    this.setScreen('loading'); this.fx.fade = 1;
    const t0 = performance.now();
    const stage = await this.loadTrack(setup.trackId, this.loading, 0.85); if (my !== this.seq) return;
    await nextFrame();
    const trial = setup.mode === 'trial', seed = this.gp ? this.gp.seed + this.gp.round * 977 : this.params.seed ?? (Math.random() * 1e9) | 0;
    const all = this.gp ? this.gp.entries : this.field(seed, 8, setup), entries = trial ? all.slice(0, 1) : all;
    const gd = trial ? loadGhostData(setup.trackId, setup.difficulty) : null, ghost = gd ? loadGhost(gd) : null;
    this.recorder = trial ? createRecorder(setup.carId, setup.liveryId) : null;
    let grid: number[] | undefined;
    if (this.gp && this.gp.lastRanks.length) { const by = this.gp.lastRanks.map((r, i) => ({ r, i })).sort((a, b) => b.r - a.r); grid = Array(8); by.forEach((q, slot) => { grid![q.i] = slot; }); } // reversed grid keeps rounds lively
    if (two) grid = [6, 7, 0, 1, 2, 3, 4, 5]; // side by side on the last row
    const race = stage.startRace({ mode: setup.mode, difficulty: setup.difficulty, laps: setup.laps ?? stage.def.laps, entries, seed, introTime: skipIntro ? 0 : 6.4, recorder: this.recorder, steerAssist: this.save.settings.steerAssist, grid }, this.bus);
    if (ghost) { race.attachGhost(ghost); try { this.ghostCar = new GhostCar(race, stage.visuals[race.playerIndex], stage.group, this.engine, this.lib, this.liveries.find((l) => l.id === gd!.livery) ?? this.liveries[0], this.quality, this.mod.render); } catch (e) { console.warn('ghost:', e); } }
    if (two) { this.duo = new Duo(this.engine, stage, race, seed); this.duo.rig.setMode(this.camMode); race.setAuto(1, !!this.params.demo); this.input.split = true; this.duo.show(true, this.quality); this.resize(); }
    race.setAuto(race.playerIndex, !!this.params.demo); this.playerInput = race.cars[race.playerIndex].input;
    this.focusCar = race.playerIndex; this.acc = 0; this.endT = 0; this.lastSetup = { ...setup }; this.fx.glitch = 0; this.fx.flash = 0; this.warpHold = this.warpEase = 0; this.wasRace = true;
    stage.rig.introDur = 6.4; stage.rig.setMode(skipIntro ? this.camMode : 'intro'); this.applyCamParam();
    race.interpolate(1); this.loading = 0.88;
    await this.warm(stage); if (my !== this.seq) return;
    // let the reflections and temporal effects settle behind the loading screen
    for (let i = 0; i < 4; i++) { await nextFrame(); this.loading = 0.9 + i * 0.03; }
    const wait = this.params.auto ? 0 : 900 - (performance.now() - t0); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (my !== this.seq) return;
    this.loading = 1; this.audio.setRace(race); this.started = true; this.fx.fade = skipIntro ? 0 : 1; this.setScreen('race');
  }
  private endDuo() { const d = this.duo; if (!d) return; this.duo = null; this.input.split = false; d.dispose(this.quality); this.resize(); }
  seats() { return this.input.seats(); }
  private rear = new THREE.Vector3();
  carOnScreen(car: number, out: { x: number; y: number }) {
    const c = this.race?.cars[car], cam = this.duo && car === 1 ? this.duo.rig.state.camera : this.stage?.rig?.state.camera; if (!c || !cam) return false;
    const v = this.rear.set(0, 0, 2.3).applyQuaternion(c.quat).add(c.pos).project(cam); if (!(Math.abs(v.z) < 1)) return false;
    out.x = v.x * 0.5 + 0.5; out.y = 0.5 - v.y * 0.5; return true;
  }
  /** Split only while both are racing; menus over the race keep it, photo mode and the results take the whole screen. */
  private splitView(on: boolean) { const d = this.duo; if (d && d.active !== on) { d.show(on, this.quality); this.resize(); } }
  private applyCamParam() {
    const c = this.params.cam, rig = this.stage?.rig; if (!c || !rig) return;
    if (c.startsWith('free:')) { const v = c.slice(5).split(',').map(Number); rig.setFree(v[0], v[1], v[2], v[3], v[4], v[5]); }
    else { if (c === 'chase' || c === 'far' || c === 'hood') this.camMode = c; rig.setMode(c as CamMode); this.duo?.rig.setMode(c as CamMode); }
  }

  nextRound() {
    const g = this.gp; if (!g || !this.results) return;
    g.lastRanks = []; for (const r of this.results.rows) g.lastRanks[r.car] = r.rank;
    if (g.round >= g.order.length - 1) { this.go('podium'); return; }
    g.round++; this.setup = { ...this.setup, trackId: g.order[g.round] }; void this.launch(this.setup, false);
  }
  restart() { const s = this.lastSetup ?? this.setup; if (this.gp && this.results) { this.beginGp(this.setup); void this.launch(this.setup, false); return; } void this.launch(s, true); }
  resume() { if (!this.race || this.race.mode === 'attract') return; if (this.screen === 'photo') this.leavePhoto(); this.acc = 0; this.resumeIn = this.race.phase === 'racing' ? 3 : 0; this.setScreen('race'); if (this.resumeIn) this.audio.setPaused(true); }
  quit() { this.gp = null; this.results = null; this.setup = { ...this.setup, mode: this.setup.mode === 'attract' ? 'single' : this.setup.mode, laps: undefined }; this.leaveGarage(); this.fx.fade = 1; this.audio.setRace(null); this.setScreen('menu'); void this.attract(this.stage?.def.id ?? this.tracks[0].id); }

  // ── results ──
  private finishRace() {
    const race = this.race!, s = this.lastSetup!, sv = this.save, key = `${s.trackId}:${s.difficulty}`, me = race.playerIndex, pc = race.cars[me];
    const idx = race.cars.map((_, i) => i).sort((a, b) => race.timeOf(a) - race.timeOf(b));
    const g = this.gp, rank = idx.indexOf(me) + 1;
    const rows: ResultRow[] = idx.map((i, k) => {
      const c = race.cars[i], pts = g ? POINTS[k] ?? 0 : 0; if (g) g.totals[i] += pts;
      return { car: i, name: c.info.name, code: c.info.code, rank: k + 1, time: race.timeOf(i), bestLap: c.lapTimes.length ? Math.min(...c.lapTimes) : 0, points: pts, total: g ? g.totals[i] : 0, isPlayer: c.info.isPlayer, color: c.info.livery.base };
    });
    const lap = pc.lapTimes.length ? Math.min(...pc.lapTimes) : Infinity, full = race.laps === race.track.def.laps;
    const own = s.mode !== 'versus'; // records and stars belong to one person
    const newBestLap = own && lap < (sv.bestLap[key] ?? Infinity), newBestTotal = own && full && pc.finished && pc.finishTime < (sv.bestTotal[key] ?? Infinity);
    if (newBestLap) sv.bestLap[key] = lap; if (newBestTotal) sv.bestTotal[key] = pc.finishTime;
    let medal: 0 | 1 | 2 | 3 | 4 = 0; const before = this.countStars();
    if (s.mode === 'trial' && full) {
      const k = medalTimes(race.track.def, s.difficulty), t = pc.finishTime; medal = t <= k[0] ? 4 : t <= k[1] ? 3 : t <= k[2] ? 2 : t <= k[3] ? 1 : 0;
      if (medal > (sv.medals[key] ?? 0)) sv.medals[key] = medal;
      if (newBestTotal && this.recorder) saveGhostData(s.trackId, s.difficulty, this.recorder.finish(pc.finishTime, pc.lapTimes));
    } else if (own && full && rank < (sv.bestRank[key] ?? 99)) sv.bestRank[key] = rank;
    const gpDone = !!g && g.round >= g.order.length - 1;
    if (gpDone) { const pos = 1 + g!.totals.filter((t) => t > g!.totals[me]).length, cup = (pos === 1 ? 3 : pos === 2 ? 2 : pos === 3 ? 1 : 0) as 0 | 1 | 2 | 3; if (cup > (sv.cups[s.difficulty] ?? 0)) sv.cups[s.difficulty] = cup; }
    sv.stars = this.countStars(); this.dirty();
    this.results = { rows, mode: s.mode, trackId: s.trackId, newBestLap, newBestTotal, medal, starsEarned: sv.stars - before, gp: g ? { round: g.round + 1, rounds: g.order.length, finished: gpDone } : null };
    if (gpDone) void this.garage?.prepare(); // the podium set downloads while the results are read
    this.splitView(false); this.stage!.rig.setMode('cine'); this.setScreen('results');
  }
  /** Stars are derived from records, so they can never be farmed or lost. */
  private countStars() {
    const v = this.save; let n = 0;
    for (const r of Object.values(v.bestRank)) n += r === 1 ? 3 : r === 2 ? 2 : r === 3 ? 1 : 0;
    for (const m of Object.values(v.medals)) n += m; for (const c of Object.values(v.cups)) n += c * 2;
    return n;
  }
  unlocked(kind: 'car' | 'livery', id: string) { const it: { unlock?: { stars: number } } | undefined = (kind === 'car' ? this.cars : this.liveries as { id: string; unlock?: { stars: number } }[]).find((q) => q.id === id); return !it?.unlock || this.save.stars >= it.unlock.stars; }

  // ── settings ──
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]) {
    this.save.settings[k] = v; this.dirty();
    if (k === 'quality') { this.setQuality(v === 'auto' ? guessQuality() : (v as Quality)); }
    if (k === 'renderScale') this.resize(); if (k === 'motionBlur') this.fx.motionBlur = v as number;
    if (k === 'master' || k === 'music' || k === 'sfx') this.applyVolumes();
  }
  private applyVolumes() { const s = this.save.settings, m = this.params.mute ? 0 : s.master; this.audio.setVolumes(m, s.music, s.sfx); }
  private setQuality(q: Quality) { if (q === this.quality) return; this.quality = q; if (!this.duo?.active) this.engine.setQuality(q); this.resize(); }
  private dirty() { this.settingsDirty = 0.5; }
  private flush() { if (this.settingsDirty > 0 || this.started) { this.settingsDirty = 0; writeSave(this.save); } }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), rs = this.save.settings.renderScale;
    let dpr = Math.min(devicePixelRatio || 1, 2); const px = w * h * dpr * dpr, cap = MAX_PIXELS[this.quality]; if (px > cap) dpr *= Math.sqrt(cap / px);
    if (this.duo?.active && this.stage) { this.duo.resize(w, h, dpr * rs, this.stage.rig.state.camera); return; }
    this.engine.resize(w, h, dpr * rs);
    for (const c of [this.stage?.rig?.state.camera, this.garage?.camera]) if (c) { c.aspect = w / h; c.updateProjectionMatrix(); }
  }
  /** The engine shrinks its internal resolution by itself; when that is used up, step the quality tier down between races. */
  private adapt(ms: number) {
    if (this.params.auto || this.frozen || document.hidden || this.save.settings.quality !== 'auto') return;
    this.frameMs += (Math.min(ms, 100) - this.frameMs) * 0.03;
    this.slow = this.frameMs > 20 ? this.slow + ms : Math.max(0, this.slow - ms * 0.5);
    if (this.slow > 2500 && this.screen !== 'race' && this.screen !== 'loading') { this.slow = 0; const i = QUALITIES.indexOf(this.quality); if (i > 0) this.setQuality(QUALITIES[i - 1]); }
  }
  stats() { const s = this.engine.stats(); return { fps: this.fps, gpuMs: s.gpuMs, calls: s.calls, tris: s.tris }; }

  // ── photo mode ──
  readonly photo = {
    set: (p: Partial<{ fov: number; roll: number; exposure: number; focus: number; aperture: number; filter: string | null }>) => {
      const rig = this.stage?.rig, fx = this.fx; if (!rig) return;
      if (p.fov !== undefined) rig.freeFov = p.fov; if (p.roll !== undefined) rig.freeRoll = rig.baseRoll + THREE.MathUtils.degToRad(p.roll); if (p.exposure !== undefined) fx.exposureBias = p.exposure;
      if (p.focus !== undefined) fx.dof.focusDistance = p.focus <= 1 ? clamp(this.photoDist * 125 ** (p.focus - 0.35), 0.8, 400) : p.focus; // slider 0..1; its start value 0.35 is the car
      if (p.aperture !== undefined) { fx.dof.aperture = p.aperture ** 2 * 0.55; fx.dof.enabled = p.aperture > 0.001; } if (p.filter !== undefined) fx.filter = p.filter;
    },
    capture: async () => {
      const blob = await this.engine.capture(), a = document.createElement('a'), d = new Date(), z = (n: number) => String(n).padStart(2, '0');
      a.href = URL.createObjectURL(blob); a.download = `afterglow-${this.stage?.def.id ?? 'shot'}-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    },
  };
  private photoDist = 8;
  private setupPhoto() { this.photoDist = clamp(this.stage!.rig.state.camera.position.distanceTo(this.race!.cars[this.focusCar].pos) - 2, 1.5, 60); this.fx.dof.focusDistance = this.photoDist; }
  private leavePhoto() { this.fx.dof.enabled = false; this.fx.dof.aperture = 0; this.fx.exposureBias = 0; this.fx.filter = null; this.splitView(!this.results); this.stage?.rig.setMode(this.race?.phase === 'finished' ? 'finish' : this.camMode); }

  private cycleCamera() {
    const rig = this.stage?.rig, r = this.race; if (!rig || !r) return;
    if (r.phase === 'intro') { this.skipIntro(); return; }
    this.camMode = this.camMode === 'chase' ? 'far' : this.camMode === 'far' ? 'hood' : 'chase'; if (r.phase !== 'finished') rig.setMode(this.camMode); if (this.duo && !r.cars[1].finished) this.duo.rig.setMode(this.camMode);
  }
  private skipIntro() { const r = this.race; if (r?.phase === 'intro') { r.time = -3.2; this.stage!.rig.setMode(this.camMode); this.fx.fade = 0.8; } }
  private rigSet(inp = this.playerInput) { const s = this.save.settings; return { fov: s.fov, shake: s.cameraShake, lookBack: this.screen === 'race' && !!inp?.lookBack }; }

  // ── loop ──
  private loop = (now: number) => {
    if (this.dead) return;
    requestAnimationFrame(this.loop);
    const raw = now - this.last; this.last = now; if (raw <= 0) return;
    const dt = Math.min(raw / 1000, 0.1);
    this.fps += (1000 / raw - this.fps) * 0.06; this.adapt(raw);
    const c0 = performance.now();
    try { this.tick(this.frozen ? 0 : dt, dt); } catch (e) { this.dead = true; console.error(e); fatal('The game hit an unexpected error.', e); }
    this.cpuMs += (performance.now() - c0 - this.cpuMs) * 0.05;
  };

  /** One displayed frame. `dt` drives the world (0 while frozen), `real` the interface. */
  private tick(dt: number, real: number) {
    const race = this.race, two = this.duo && race && this.screen === 'race' && !this.params.demo;
    if (two) this.input.pollTwo(real, race.cars[0].finished ? idle : race.cars[0].input, race.cars[1].finished ? idle2 : race.cars[1].input);
    else this.input.poll(real, this.playerInput && this.screen === 'race' && !this.params.demo && this.race && !this.race.cars[this.race.playerIndex].finished ? this.playerInput : idle);
    if (this.settingsDirty > 0 && (this.settingsDirty -= real) <= 0) { this.settingsDirty = 0; writeSave(this.save); }
    this.ui?.update(real);
    const cam = this.inGarage && this.garage ? this.garage.camera : this.stage?.rig?.state.camera;
    if (this.inGarage && this.garage) { this.time += dt; this.garage.update(dt, this.time); this.fade(real, this.garage.loaded ? 0 : 1); this.garage.frameFx(this.fx); this.draw(this.garage.camera, dt); }
    else if (this.stage?.race && (this.started || this.race!.mode === 'attract' || this.screen === 'loading')) {
      const hold = this.resumeIn > 0; if (hold) { this.resumeIn = Math.max(0, this.resumeIn - real); if (!this.resumeIn) this.audio.setPaused(false); const c = this.race!.cars; c[0].input.item = c[0].input.respawn = false; if (this.duo) c[1].input.item = c[1].input.respawn = false; }
      const halted = hold || this.screen === 'pause' || this.screen === 'photo' || this.screen === 'loading' || (this.screen === 'settings' && this.inRace);
      this.world(halted ? 0 : this.screen === 'race' ? dt * this.timeScale(real) : dt, true, real); this.fade(real, this.screen === 'loading' || (this.fadeT > 0.18 && this.fadeT < 0.37) ? 1 : 0); // a blink over the cut from a fall to the rescue 
      if (this.duo?.active) { this.duo.draw(this.stage.rig.state.camera, this.fx, halted ? 0 : dt, this.time); } else this.draw(this.stage.rig.state.camera, halted ? 0 : dt);
    }
    if (cam) this.audio.update(real, cam);
  }
  private fade(dt: number, to: number) { this.fx.fade += (to - this.fx.fade) * damp(to ? 10 : 4.5, dt); if (Math.abs(this.fx.fade - to) < 0.004) this.fx.fade = to; }
  private draw(cam: THREE.PerspectiveCamera, dt: number) { this.engine.render(cam, this.fx, dt, this.time); }

  /** Advance sim, visuals and camera by dt. */
  private world(dt: number, visible: boolean, real = dt) {
    const stage = this.stage!, race = stage.race!, rig = stage.rig, me = race.cars[this.focusCar];
    this.time += dt; this.acc += dt;
    while (this.acc >= STEP) { race.step(); this.acc -= STEP; }
    race.interpolate(this.acc / STEP);
    // camera
    if (this.screen === 'photo') { rig.flyFree(real, this.input.free); rig.state.focus.copy(me.pos); rig.state.speedFx = 0; }
    else if (dt > 0 || visible) {
      if (race.phase !== 'intro' && rig.mode === 'intro' && race.time > -3.15) { rig.setMode(this.camMode); }
      if (race.phase === 'intro' && rig.introT > rig.introDur - 0.28) this.fx.fade = Math.max(this.fx.fade, 0.0);
      if (race.mode === 'attract' && !this.params.cam) { // the show behind the title: src/app/stages/director.ts picks car, shot and cut
        const i = (this.director ??= new Director(stage.track, this.engine, this.quality, race.steps)).update(dt, race, rig.state, this.fx); if (i !== this.focusCar) { this.focusCar = i; stage.trackCars(i); }
      } else { if (this.director) { this.director = null; this.fx.dof.enabled = false; } rig.update(dt, race, this.focusCar, this.rigSet()); if (this.duo?.active) this.duo.update(dt, this.rigSet(race.cars[1].input), this.save.settings); }
    }
    // attract: follow the action, change car now and then
    if (!this.params.cam && race.mode !== 'attract' && this.results) { this.focusT -= dt; if (this.focusT <= 0) { this.focusT = 11 + (race.steps % 7); const near = race.order[(race.steps >> 3) % Math.min(5, race.cars.length)]; if (near !== this.focusCar) { this.focusCar = near; rig.snap(); stage.trackCars(near); } } }
    if (race.mode === 'attract' && race.cars[race.order[0]].progress > race.laps * race.track.length && !this.relaunching) { this.relaunching = true; this.fx.fade = 1; void this.attract(stage.def.id).finally(() => { this.relaunching = false; }); }
    this.view.update(dt, race.cars, stage.visuals, this.focusCar, rig.state.camera, rig.mode);
    stage.updateVisuals(dt, this.time, this.focusCar, rig.state.camera, this.fx, false); this.director?.light(race); this.view.hide(stage.visuals); this.ghostCar?.update(dt, this.time, rig.state.camera);
    // frame effects
    const fx = this.fx, st = this.save.settings; fx.speedFx = rig.state.speedFx; fx.boost += ((race.mode === 'attract' ? 0 : me.boostVis) - fx.boost) * damp(10, dt);
    fx.flash *= Math.exp(-real * 9); fx.glitch = Math.max(me.empTime > 0 && race.mode !== 'attract' ? 0.35 * (st.reduceFlash ? 0.3 : 1) : 0, fx.glitch * Math.exp(-real * 3.5)); fx.focus = rig.state.focus;
    if (this.fadeT > 0) this.fadeT -= dt;
    if (race.mode !== 'attract' && this.screen === 'race') {
      const v = me.V / me.p.top; this.audio.setIntensity(race.phase === 'intro' ? 0.2 : clamp01(0.25 + v * 0.35 + (me.lap >= race.laps ? 0.25 : 0) + (me.rank <= 3 ? 0.1 : 0) + me.boostVis * 0.1));
      this.input.hum(me.wallT < 0.1 ? 0.4 : me.drift ? 0.12 + me.driftCharge * 0.07 : me.boostVis * 0.2 + me.slipstream * 0.18);
      if (me.threat > 0 && me.threat < 2.5) { if ((this.warnT -= real) <= 0) { this.warnT = 0.1 + me.threat * 0.16; this.input.pattern(RUMBLE.warn); } } else this.warnT = 0;
      if (this.duo) { const c = race.cars[1]; this.input.hum(c.wallT < 0.1 ? 0.4 : c.drift ? 0.12 + c.driftCharge * 0.07 : c.boostVis * 0.2 + c.slipstream * 0.18, 1); if (c.threat > 0 && c.threat < 2.5) { if ((this.warnT2 -= real) <= 0) { this.warnT2 = 0.1 + c.threat * 0.16; this.input.pattern(RUMBLE.warn, 1); } } else this.warnT2 = 0; }
      if (this.endT > 0 && (this.endT -= dt) <= 0) this.finishRace();
      const inp = this.playerInput; if (race.phase === 'intro' && inp && (inp.drift || inp.item)) { inp.item = false; this.skipIntro(); }
    } else { this.input.hum(0); this.input.hum(0, 1); }
    void clamp; void this.cineT; void this.wasRace;
  }

  // ── automation ──
  /** Deterministic fast-forward in 1/60 s frames: sim always, visuals for the last seconds. */
  advance(sec: number) {
    if (!this.stage?.race) return;
    const vis = Math.min(sec, 3), pre = Math.floor((sec - vis) * 120), race = this.stage.race;
    this.acc = 0; for (let i = 0; i < pre; i++) { race.step(); if (i % 12 === 11) this.ui?.update(0.1); } if (pre) { this.time += pre / 120; this.stage.rig.snap(); }
    const n = Math.round(vis * 60); for (let i = 0; i < n; i++) { this.world(1 / 60, false); this.ui?.update(1 / 60); }
    this.fx.fade = 0;
  }
  at(s: number, speed?: number) {
    const race = this.race; if (!race) return;
    while (race.phase === 'intro' || race.phase === 'countdown') race.step();
    const me = race.playerIndex, off = [0, 17, 34, -24, 58, 88, -42, 130], lead = 0.7;
    const want = race.track.wrap(s), T = race.track;
    s -= lead * (speed ?? T.line(s, race.cars[me].p.top).speed * 0.96); // still rolling when the picture is taken at s
    for (const z of T.features.zones) if (z.kind === 'gap' && T.delta(z.s0 - 4, s) > 0 && T.delta(s, z.s1 + 4) > 0) s = z.s0 - 45; // never dropped into a gap: take the ramp and fly there
    race.cars.forEach((c, i) => { const q = race.track.wrap(s + (i === me ? 0 : off[i % off.length])), v = speed ?? race.track.line(q, c.p.top).speed * 0.96, L = race.track.line(q, 90).x; race.place(i, q, v, i === me ? L : clamp(L + (i % 2 ? 3.4 : -3.4), -race.track.widthAt(q) / 2 + 2.5, race.track.widthAt(q) / 2 - 2.5)); });
    this.stage!.rig.snap(); this.duo?.rig.snap(); if (this.stage!.rig.mode === 'intro') this.stage!.rig.setMode(this.camMode); this.applyCamParam(); this.acc = 0; race.interpolate(1); this.advance(0.7);
    for (let i = 0; i < 180 && T.delta(race.cars[me].s, want) > 1.5 && T.delta(race.cars[me].s, want) < 200; i++) this.advance(1 / 60);
  }
}
const idle: DriverInput = { throttle: 0, brake: 0, steer: 0, drift: false, item: false, lookBack: false, respawn: false };
const idle2 = { ...idle };
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** First guess from the GPU name; `adapt` corrects it while playing. */
function guessQuality(): Quality {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), n = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software/i.test(n)) return 'low';
    if (/Mali|Adreno|PowerVR|Intel(?!.*Arc)|Apple GPU/i.test(n) && matchMedia('(pointer: coarse)').matches) return 'medium';
    if (/Intel(?!.*Arc)|UHD|Iris/i.test(n)) return 'medium';
    return 'high';
  } catch { return 'medium'; }
}

export function fatal(msg: string, err?: unknown) {
  if (document.querySelector('.ag-fatal')) return;
  const d = document.createElement('div'); d.className = 'ag-fatal'; d.setAttribute('role', 'alert');
  d.innerHTML = '<div><h1></h1><p></p><button type="button">Reload</button></div>'; d.querySelector('h1')!.textContent = msg; d.querySelector('p')!.textContent = err ? String((err as Error)?.message ?? err) : ''; d.querySelector('button')!.addEventListener('click', () => location.reload()); document.body.append(d);
}
export type { Livery };
