/**
 * Shared contracts. Every module talks to the others only through these types.
 * Change additively only. See docs/DESIGN.md for the coordinate system.
 */
import type * as THREE from 'three';

// ───────────────────────── Track authoring ─────────────────────────

/** One control point of the closed centreline (centripetal Catmull-Rom through `p`). */
export interface TrackNode {
  p: [number, number, number];
  /** Full road width in metres (arc length across the surface). Typical 16-24. */
  w: number;
  /** Banking in degrees, positive = right edge drops. Ignored if `up` is set. */
  bank?: number;
  /** Explicit surface up, for loops, walls, corkscrews. Interpolated and re-orthogonalised. */
  up?: [number, number, number];
  /** Cross-section curvature 1/m. >0 half-pipe, w*curl=2π closed tube, <0 outside of a pipe. */
  curl?: number;
}

/** All authored positions are in node units: 3.5 = halfway between node 3 and node 4. Ranges may wrap past the last node. */
export type ZoneKind =
  | 'gap'      // no road: cars fly over it (needs a ramp before it)
  | 'grav'     // grav-lock: wheels fold, gravity follows the surface
  | 'norail'   // no wall: you can fall off (respawn)
  | 'glass'    // transparent road
  | 'tunnel'   // enclosed: audio reverb, lighting, env reflections
  | 'wet'
  | 'custom';  // meaning private to the track; carries `tag`

export interface TrackZone { kind: ZoneKind; from: number; to: number; tag?: string }
export interface BoostPadDef { at: number; x: number; w?: number; len?: number }
export interface ItemRowDef { at: number; count?: number; spread?: number; x?: number }
export interface PhotonLineDef { from: number; to: number; count: number; x: number; x2?: number }
/** Launches cars. `at` is the LIP (put a gap's `from` at the same value), the foot is `len` metres before it. `h` lip height in metres. Full width unless x/w are given. */
export interface RampDef { at: number; len: number; h: number; x?: number; w?: number }
/** Solid divider splitting the road into two lanes. */
export interface IslandDef { from: number; to: number; x: number; w: number }

export interface TrackDef {
  id: string;
  name: string;
  subtitle: string;
  /** One evocative sentence for the track-select screen. */
  blurb: string;
  laps: number;
  difficulty: 1 | 2 | 3;
  /** Accent colours for UI theming, hex strings. */
  theme: { primary: string; secondary: string; ink: string; paper: string };
  nodes: TrackNode[];
  /** Node units of the start line. The grid is placed behind it. */
  start: number;
  zones: TrackZone[];
  boosts: BoostPadDef[];
  items: ItemRowDef[];
  photons: PhotonLineDef[];
  ramps: RampDef[];
  islands: IslandDef[];
  /** Time-trial medal times in seconds for the whole race at Pro (author, gold, silver, bronze). */
  medals: [number, number, number, number];
  /** Music cue id for the audio module. */
  music: string;
}

/** Everything on the track resolved to metres. Zones, islands: s1 > s0 always, so s1 may exceed `length` when the range wraps. */
export interface TrackFeatures {
  zones: { kind: ZoneKind; s0: number; s1: number; tag?: string }[];
  /** `s` is the pad centre. */
  boosts: { s: number; x: number; w: number; len: number }[];
  /** s0 = foot (may be negative), s1 = lip. w is Infinity for full-width ramps. Surface height comes from `rampHeight`. */
  ramps: { s0: number; s1: number; h: number; x: number; w: number }[];
  /** Island noses are wedges: use `islandHalf` from sim/track.ts for the half width along the island. */
  islands: { s0: number; s1: number; x: number; w: number }[];
  items: { s: number; xs: number[] }[];
  photons: { s: number; x: number }[];
}

export enum TrackFlag { Gap = 1, Grav = 2, NoRail = 4, Glass = 8, Tunnel = 16, Wet = 32 }

export interface TrackFrame {
  s: number;
  pos: THREE.Vector3;
  /** unit tangent (forward), right, up */
  t: THREE.Vector3;
  r: THREE.Vector3;
  u: THREE.Vector3;
  width: number;
  curl: number;
  /** Signed curvature about up, 1/m, positive = road turns right. */
  kappa: number;
  /** Curvature about right, 1/m, positive = road curves up (compression). */
  pitch: number;
  flags: number;
}

export interface TrackRuntime {
  readonly def: TrackDef;
  readonly length: number;
  /** Start line position in metres. */
  readonly startS: number;
  /** Boosts, ramps, islands, zones, items and photons in metres. */
  readonly features: TrackFeatures;
  /** Node units → metres and back. */
  nodeToS(n: number): number;
  sToNode(s: number): number;
  makeFrame(): TrackFrame;
  /** Allocation-free. */
  frameAt(s: number, out: TrackFrame): TrackFrame;
  /** Track space → world. Optional outputs: surface normal and surface right at that lateral position. */
  toWorld(s: number, x: number, h: number, out: THREE.Vector3, normal?: THREE.Vector3, right?: THREE.Vector3): THREE.Vector3;
  /** World → track space. Pass the last known s as a hint for a local search. The returned object is reused: copy it to keep it. */
  project(p: THREE.Vector3, hintS?: number): { s: number; x: number; h: number };
  /** Racing line: lateral target and a sensible speed for a given top speed. */
  line(s: number, topSpeed: number): { x: number; speed: number };
  flagsAt(s: number): number;
  /** Ramp surface height above the road at a point (0 if none). */
  rampHeight(s: number, x: number): number;
  wrap(s: number): number;
  /** Shortest signed distance from a to b along the loop. */
  delta(a: number, b: number): number;
}

// ───────────────────────── Vehicles and race ─────────────────────────

export type ItemId = 'surge' | 'surge3' | 'missile' | 'mine' | 'aegis' | 'emp' | 'comet';
export type BoostKind = 'pad' | 'drift1' | 'drift2' | 'drift3' | 'surge' | 'slip' | 'trick' | 'start' | 'comet';
export type Difficulty = 'cadet' | 'pro' | 'apex';
export type GameMode = 'gp' | 'single' | 'trial' | 'attract' | 'versus';

export interface CarSpec {
  id: string;
  name: string;
  maker: string;
  tagline: string;
  /** 0..10, shown in UI and mapped to physics by the sim. */
  stats: { speed: number; accel: number; handling: number; drift: number; weight: number };
  /** Approximate body size in metres [width, height, length] for collisions and cameras. */
  size: [number, number, number];
  unlock?: { stars: number };
}

export type PaintFinish = 'gloss' | 'metallic' | 'pearl' | 'satin' | 'chrome' | 'carbon';
export interface Livery {
  id: string;
  name: string;
  base: string;
  accent: string;
  /** Emissive light colour of the car (tail light, wheel rings, thruster tint). */
  glow: string;
  finish: PaintFinish;
  number?: number;
  unlock?: { stars: number };
}

export interface DriverInput {
  throttle: number; // 0..1
  brake: number;    // 0..1
  steer: number;    // -1 left .. 1 right
  drift: boolean;
  /** Edge-triggered: true for one sim step. */
  item: boolean;
  /** Fire backwards / drop. */
  lookBack: boolean;
  respawn: boolean;
}

export interface RacerInfo {
  id: number;
  name: string;
  /** Three-letter broadcast code. */
  code: string;
  isPlayer: boolean;
  carId: string;
  livery: Livery;
}

/** Live state, owned and mutated by the sim. Visuals, audio and UI only read it. */
export interface VehicleState {
  readonly info: RacerInfo;
  // track space
  s: number; x: number; h: number;
  /** Heading relative to the road tangent, radians, positive = nose right. */
  yaw: number;
  // world space, interpolated for rendering
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  vel: THREE.Vector3;
  /** Forward speed m/s and lateral slip m/s in the car frame. */
  speed: number;
  slip: number;
  topSpeed: number;
  input: DriverInput;
  /** Smoothed front-wheel steer -1..1. */
  steerVis: number;
  /** Body dynamics for the visual: radians and metres. */
  roll: number; pitch: number; heave: number;
  /** Radians, accumulated. */
  wheelSpin: number;
  grounded: boolean;
  airTime: number;
  /** 0 wheels down .. 1 folded into rotors. */
  gravLock: number;
  drift: -1 | 0 | 1;
  /** 0..3 continuous charge; floor = tier. */
  driftCharge: number;
  boostTime: number;
  boostKind: BoostKind | null;
  /** 0..1 smoothed boost strength for visuals, audio and camera. */
  boostVis: number;
  slipstream: number;
  trick: number;       // 0 none, else 1..4 trick id while in the air
  shieldTime: number;
  stunTime: number;
  empTime: number;
  cometTime: number;
  respawnTime: number;
  item: ItemId | null;
  itemCount: number;
  /** >0 while the item roulette spins. */
  itemRoll: number;
  photons: number;
  lap: number;         // 1-based, 0 before the first crossing
  /** Total distance raced, monotonic, for ranking. */
  progress: number;
  rank: number;        // 1..8
  lapTimes: number[];
  finished: boolean;
  finishTime: number;
  wrongWay: boolean;
  /** Seconds until the nearest homing missile hits, 0 = none. Missiles only; for the rest see `threats`. */
  threat: number;
  /** Every kind of danger on its own. Always there on cars of a real race; optional so that hand-made stand-ins stay valid. */
  threats?: Threats;
  /** 0..1 how hard the car leans on a wall right now: drives shake, sparks and sound. A brush stays near 0. */
  grind?: number;
  /** Seconds in which no weapon can hit this car again (after a hit). */
  immune?: number;
  /** 0..1 before the start: throttle held too long, the motor is hot. Costs a little at GO. */
  overheat?: number;
  /** Off the road and going down, or being carried back: no tips, no item prompts. */
  falling?: boolean;
  /** In the air with room for a trick: the moment to show the trick tip. */
  canTrick?: boolean;
}

export type ThreatKind = 'missile' | 'emp' | 'comet' | 'mine';
/** Seconds until each danger arrives, 0 = none. `missile`, `emp` and `comet` come from behind, `mine` lies ahead in the car's path. `…X`: metres to the right (+) or left (-) of the car. */
export interface Threats { missile: number; emp: number; comet: number; mine: number; missileX: number; cometX: number; mineX: number }

export interface MissileState { id: number; alive: boolean; owner: number; target: number; pos: THREE.Vector3; quat: THREE.Quaternion; s: number; x: number; h: number }
export interface MineState { id: number; alive: boolean; owner: number; pos: THREE.Vector3; up: THREE.Vector3; armed: boolean; age: number }
export interface EmpState { id: number; alive: boolean; owner: number; s: number; age: number }
export interface ItemBoxState { pos: THREE.Vector3; up: THREE.Vector3; s: number; x: number; /** 0 = available, else seconds to respawn */ cooldown: number }
export interface PhotonState { pos: THREE.Vector3; up: THREE.Vector3; s: number; x: number; cooldown: number }

export type RacePhase = 'intro' | 'countdown' | 'racing' | 'finished';

export interface RaceState {
  readonly track: TrackRuntime;
  readonly mode: GameMode;
  readonly difficulty: Difficulty;
  readonly laps: number;
  phase: RacePhase;
  /** Seconds since GO (negative during the countdown). */
  time: number;
  cars: VehicleState[];
  playerIndex: number;
  /** Indices of cars in race order. */
  order: number[];
  missiles: MissileState[];
  mines: MineState[];
  emps: EmpState[];
  boxes: ItemBoxState[];
  photons: PhotonState[];
  /** Time-trial ghost pose, if any. */
  ghost: { pos: THREE.Vector3; quat: THREE.Quaternion; carId: string; visible: boolean } | null;
}

export interface GameEvents {
  countdown: { n: 3 | 2 | 1 };
  go: {};
  lap: { car: number; lap: number; time: number; best: boolean };
  finalLap: { car: number };
  finish: { car: number; rank: number; time: number };
  rank: { car: number; from: number; to: number };
  driftStart: { car: number; dir: -1 | 1 };
  driftTier: { car: number; tier: 1 | 2 | 3 };
  driftEnd: { car: number; tier: 0 | 1 | 2 | 3 };
  boost: { car: number; kind: BoostKind };
  hop: { car: number };
  /** `car` shot past `other` with `gap` metres between the bodies and gets a small push. */
  nearMiss: { car: number; other: number; gap: number };
  jump: { car: number };
  trick: { car: number; id: number };
  land: { car: number; force: number };
  wall: { car: number; force: number; pos: THREE.Vector3; normal: THREE.Vector3 };
  bump: { a: number; b: number; force: number; pos: THREE.Vector3 };
  photon: { car: number; index: number; total: number };
  itemBox: { car: number; index: number };
  itemReady: { car: number; item: ItemId };
  itemUse: { car: number; item: ItemId };
  hit: { car: number; by: number; item: ItemId; blocked: boolean; pos: THREE.Vector3 };
  explode: { pos: THREE.Vector3; up: THREE.Vector3; item: ItemId };
  respawn: { car: number };
  wrongWay: { on: boolean };
  uiMove: {}; uiSelect: {}; uiBack: {}; uiDenied: {};
}

export interface EventBus {
  on<K extends keyof GameEvents>(k: K, fn: (e: GameEvents[K]) => void): () => void;
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]): void;
}

// ───────────────────────── Rendering ─────────────────────────

export type Quality = 'low' | 'medium' | 'high' | 'ultra';

/** Everything the pipeline needs to give a track its look. */
export interface Look {
  /** Direction *towards* the key light, its colour (linear hex) and intensity. */
  sunDir: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string; hemiGround: string; hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  fog: {
    color: string; density: number;
    /** Height falloff (1/m) and base height. */
    heightFalloff: number; baseY: number;
    /** In-scatter colour and strength towards the sun. */
    sunScatter: string; sunScatterPower: number; sunScatterStrength: number;
    maxOpacity: number;
  };
  bloom: { threshold: number; knee: number; strength: number; radius: number };
  grade: {
    /** Lift/gamma/gain per channel, neutral = 0,1,1. */
    lift: [number, number, number]; gamma: [number, number, number]; gain: [number, number, number];
    saturation: number; contrast: number;
    /** Split tone. */
    shadowTint: string; highlightTint: string; tintStrength: number;
  };
  ssr: { strength: number; maxRoughness: number };
  ao: { strength: number; radius: number };
  godrays: number;
  flare: number;
  vignette: number;
  grain: number;
  weather: { kind: 'none' | 'rain' | 'snow' | 'dust' | 'embers'; intensity: number };
  /** Strength of the invisible key and rim light that keeps cars readable in dark places (default 1, 0 = off). */
  carLight?: number;
}

export interface RoadStyle {
  kind: 'ceramic' | 'asphalt' | 'hardlight';
  base: string;
  line: string;
  edge: string;
  edgeEmissive: number;
  kerbA: string; kerbB: string;
  roughness: number;
  /** 0 dry .. 1 mirror puddles. */
  wetness: number;
  rail: 'glass' | 'barrier' | 'light' | 'none';
  railColor: string;
  /** Red chevron boards on the outside of tight bends (default true). `false` when the track puts up its own signs. */
  boards?: boolean;
}

export interface EnvContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  track: TrackRuntime;
  quality: Quality;
  /** Shared uniforms: uTime (seconds) and friends. Use these objects by reference. */
  shared: Record<string, THREE.IUniform>;
  /** GLB loader with caching, path relative to /assets/. */
  loadModel(path: string): Promise<THREE.Group>;
  /** Report 0..1 for the loading bar. */
  progress(v: number): void;
}

export interface TrackEnvironment {
  group: THREE.Group;
  /** Rendered as the background and into the reflection cubemap. */
  sky: THREE.Object3D;
  look: Look;
  road: RoadStyle;
  /** Optional look changes along the lap (tunnels, underwater). Mutate and return `out`, starting from a copy of `look`. */
  lookAt?(s: number, out: Look): Look;
  update(dt: number, time: number, camera: THREE.Camera, race: RaceState): void;
  dispose(): void;
}

export interface TrackModule {
  def: TrackDef;
  build(ctx: EnvContext): Promise<TrackEnvironment>;
}

export interface CarVisual {
  group: THREE.Group;
  /** World positions of things the VFX need; refreshed by update(). */
  anchors: {
    wheels: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]; // FL FR RL RR contact points
    exhausts: THREE.Vector3[];
    tail: [THREE.Vector3, THREE.Vector3]; // light-trail emitters, left and right
  };
  update(car: VehicleState, dt: number, time: number): void;
  setLivery(l: Livery): void;
  setEnvMap(tex: THREE.Texture | null, intensity: number): void;
  /** 0 = full detail (player), 1 = rival, 2 = far. */
  setLod(level: 0 | 1 | 2): void;
  /** 1 = solid, 0 = gone: dissolves a car that blocks the camera's view of the player. */
  setFade?(v: number): void;
  dispose(): void;
}

export interface CarLibrary {
  specs: CarSpec[];
  liveries: Livery[];
  load(progress?: (v: number) => void): Promise<void>;
  create(carId: string, livery: Livery, quality: Quality): CarVisual;
}

export interface CameraRigState {
  camera: THREE.PerspectiveCamera;
  /** 0..1 how fast it feels; drives motion blur, streaks and CA. */
  speedFx: number;
  /** World point to keep sharp for DOF and motion-blur masking. */
  focus: THREE.Vector3;
}

export interface FrameFx {
  speedFx: number;
  boost: number;
  /** 0..1 white/tint flash and full-screen fade. */
  flash: number; flashColor: string;
  fade: number;
  /** EMP / hit glitch 0..1 */
  glitch: number;
  focus: THREE.Vector3 | null;
  dof: { enabled: boolean; focusDistance: number; aperture: number };
  motionBlur: number;
  /** Photo-mode overrides. */
  exposureBias: number;
  filter: string | null;
}

/** Part of the canvas in pixels, origin at the bottom left. `focus` = the car this camera follows: it stays sharp and gets the full light rig. */
export interface ViewRect { x: number; y: number; w: number; h: number; focus?: THREE.Object3D }

export interface RenderEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly shared: Record<string, THREE.IUniform>;
  quality: Quality;
  setQuality(q: Quality): void;
  resize(w: number, h: number, dpr: number): void;
  setLook(look: Look): void;
  /**
   * Split screen: one rectangle per camera, all of the same size; null = one view over the whole canvas. Each view keeps its own
   * temporal history, look, reflections and cut detection. Every frame, for each view in order: `useView(i)`, `setLook`,
   * `updateReflections`, `render`. `resize` sets the size of the whole canvas. Optional: the plain stand-in engine has one view only.
   */
  setViews?(rects: ViewRect[] | null): void;
  /** The view that `setLook`, `updateReflections`, `resetView` and `render` act on. */
  useView?(index: number): void;
  /** Forget the previous frames of the current view (a cut to somewhere near; jumps of more than 40 m are noticed anyway). */
  resetView?(): void;
  /** Sky object used as background and for reflections. */
  setSky(sky: THREE.Object3D | null): void;
  /** Live reflection cubemap centred on a point; amortised over frames. */
  updateReflections(center: THREE.Vector3): THREE.Texture;
  /** Pre-compile everything in the scene. */
  warmup(camera: THREE.Camera): Promise<void>;
  render(camera: THREE.PerspectiveCamera, fx: FrameFx, dt: number, time: number): void;
  capture(): Promise<Blob>;
  stats(): { gpuMs: number; calls: number; tris: number; scale: number };
}

export interface RoadView { group: THREE.Group; update(dt: number, time: number, race: RaceState | null): void; dispose(): void }

export interface VfxSystem {
  group: THREE.Group;
  bind(race: RaceState, cars: CarVisual[], bus: EventBus): void;
  update(dt: number, time: number, camera: THREE.PerspectiveCamera): void;
  dispose(): void;
}

// ───────────────────────── Settings, save, UI, audio ─────────────────────────

export interface Settings {
  quality: Quality | 'auto';
  renderScale: number;
  motionBlur: number;
  cameraShake: number;
  fov: number;
  master: number; music: number; sfx: number;
  units: 'kmh' | 'mph';
  steerAssist: boolean;
  autoThrottle: boolean;
  showFps: boolean;
  rumble: boolean;
  /** Accessibility: tone down flashes, strobing and full-screen pulses. Optional so older saves stay valid. */
  reduceFlash?: boolean;
  /** Keys changed by the player, by action. Written by `AppApi.keys`, absent = defaults. */
  keys?: Partial<Record<KeyAction, string[]>>;
}

export type KeyAction = 'gas' | 'brake' | 'left' | 'right' | 'drift' | 'item' | 'look' | 'respawn';
/** Keyboard remapping. Keys are `KeyboardEvent.code`. Menus keep their own fixed keys; the shared keyboard of `versus` does too. */
export interface KeyBindings {
  /** The keys of an action, the one to show in prompts first. */
  get(a: KeyAction): readonly string[];
  /** The next key goes only to `done` and does nothing else; Escape gives null. Returns a function that stops waiting. */
  capture(done: (code: string | null) => void): () => void;
  /** Makes `code` the main key of an action, saved at once. Returns the action that lost this key, if any. */
  set(a: KeyAction, code: string): KeyAction | null;
  reset(): void;
  /** Anything different from the defaults? */
  readonly changed: boolean;
}

export interface SaveData {
  version: number;
  settings: Settings;
  stars: number;
  /** key: `${trackId}:${difficulty}` */
  bestRank: Record<string, number>;
  bestLap: Record<string, number>;
  bestTotal: Record<string, number>;
  medals: Record<string, 0 | 1 | 2 | 3 | 4>;
  cups: Record<string, 0 | 1 | 2 | 3>;
  lastCar: string;
  lastLivery: string;
  playerName: string;
}

export interface RaceSetup {
  mode: GameMode;
  trackId: string;
  difficulty: Difficulty;
  carId: string;
  liveryId: string;
  laps?: number;
  /** `versus`: what the second player drives. Left out: something that contrasts with the first car. */
  p2?: { carId: string; liveryId: string };
}

export interface ResultRow { car: number; name: string; code: string; rank: number; time: number; bestLap: number; points: number; total: number; isPlayer: boolean; color: string }
export interface RaceResults {
  rows: ResultRow[];
  mode: GameMode;
  trackId: string;
  newBestLap: boolean;
  newBestTotal: boolean;
  medal: 0 | 1 | 2 | 3 | 4;
  starsEarned: number;
  gp: { round: number; rounds: number; finished: boolean } | null;
}

export type Screen = 'boot' | 'title' | 'menu' | 'mode' | 'garage' | 'tracks' | 'settings' | 'loading' | 'race' | 'pause' | 'photo' | 'results' | 'podium';

/** What the app exposes to the UI. The UI never touches the sim or the renderer directly. */
export interface AppApi {
  readonly bus: EventBus;
  readonly save: SaveData;
  readonly tracks: TrackDef[];
  readonly cars: CarSpec[];
  readonly liveries: Livery[];
  screen: Screen;
  setup: RaceSetup;
  race: RaceState | null;
  results: RaceResults | null;
  /** 0..1 while loading. */
  loading: number;
  /** Seconds until the world moves again after a pause, 3 counting down to 0; 0 or absent = running. `screen` is already 'race' while it counts. */
  resumeIn?: number;
  stats(): { fps: number; gpuMs: number; calls: number; tris: number };
  go(screen: Screen): void;
  /** Garage preview: which car/livery the 3D turntable shows. */
  preview(carId: string, liveryId: string): void;
  startRace(setup: RaceSetup): void;
  nextRound(): void;
  restart(): void;
  resume(): void;
  quit(): void;
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void;
  photo: {
    set(p: Partial<{ fov: number; roll: number; exposure: number; focus: number; aperture: number; filter: string | null }>): void;
    capture(): Promise<void>;
  };
  unlocked(kind: 'car' | 'livery', id: string): boolean;
  /** Where the rear bumper of a car is in its player's picture, 0..1 from the top left. False while it is out of view. */
  carOnScreen?(car: number, out: { x: number; y: number }): boolean;
  /** `versus`: what each of the two players holds right now ("Keyboard", "First gamepad", "W A S D, …"). */
  seats?(): [string, string];
  keys?: KeyBindings;
}

export interface GameUI {
  /** Called by the app whenever `screen` changes. */
  show(screen: Screen): void;
  update(dt: number): void;
  /** Menu navigation from gamepad/keyboard, routed by the app. */
  nav(action: 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'alt'): void;
}

export interface AudioEngine {
  /** Must be called from a user gesture. */
  unlock(): Promise<void>;
  bind(bus: EventBus): void;
  setRace(race: RaceState | null): void;
  /** Cue ids: 'title', 'garage', 'results', 'podium', or a track's `music`. */
  music(cue: string | null): void;
  /** 0..1 adaptive intensity layers. */
  setIntensity(v: number): void;
  setVolumes(master: number, music: number, sfx: number): void;
  setPaused(p: boolean): void;
  update(dt: number, listener: THREE.Camera): void;
}
