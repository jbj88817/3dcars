/** Keyboard, gamepad and touch merged into one DriverInput, plus menu navigation events and rumble. */
import type { DriverInput, KeyAction, KeyBindings, Settings } from '../core/types';
import { clamp, clamp01 } from '../core/math';
import { keySteer } from '../sim/keys';
import { touchInput } from '../ui/touch';

export type NavAction = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'alt';
export interface FreeCam { x: number; y: number; z: number; yaw: number; pitch: number; zoom: number; fast: boolean }

type KeyMap = Record<KeyAction, string[]>;
const KEYS: KeyMap = {
  gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  drift: ['ShiftLeft', 'ShiftRight', 'Space'], item: ['KeyE', 'Enter'], look: ['KeyQ'], respawn: ['KeyR'],
};
/** Two people on one keyboard. */
const KEYS_LEFT: KeyMap = { gas: ['KeyW'], brake: ['KeyS'], left: ['KeyA'], right: ['KeyD'], drift: ['ShiftLeft', 'Space'], item: ['KeyE'], look: ['KeyQ'], respawn: ['KeyR'] };
const KEYS_RIGHT: KeyMap = { gas: ['ArrowUp'], brake: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], drift: ['ShiftRight', 'Slash', 'Numpad0'], item: ['Enter', 'Period', 'NumpadEnter'], look: ['Comma'], respawn: ['Backspace'] };
const SPLIT_KEYS = new Set([KEYS_LEFT, KEYS_RIGHT].flatMap((m) => Object.values(m).flat()));
const NAV: Record<string, NavAction> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', Tab: 'alt', KeyF: 'alt',
};

/** Keys the browser or the system needs, or that never arrive cleanly. */
const TABOO = /^(Control|Alt|Meta|OS|F\d+$|CapsLock|ContextMenu|NumLock|ScrollLock|PrintScreen|Fn|Unidentified$|$)/;

/** The player's own keys on top of the defaults. `stored` is what goes into the save. */
export class Bindings implements KeyBindings {
  map: KeyMap = structuredClone(KEYS);
  constructor(private stored: () => Settings, private save: () => void) { this.load(); }
  /** Read the save again. Anything odd in it falls back to the default of that action. */
  load() { const k = this.stored().keys; for (const a of Object.keys(KEYS) as KeyAction[]) { const v = k?.[a]; this.map[a] = Array.isArray(v) && v.length && v.every((c) => typeof c === 'string' && !TABOO.test(c) && c !== 'Escape') ? v.slice(0, 3) : [...KEYS[a]]; } }
  get(a: KeyAction) { return this.map[a]; }
  has(code: string) { for (const a in this.map) if (this.map[a as KeyAction].includes(code)) return true; return false; }
  get changed() { return (Object.keys(KEYS) as KeyAction[]).some((a) => this.map[a].join() !== KEYS[a].join()); }
  set(a: KeyAction, code: string): KeyAction | null {
    if (TABOO.test(code) || code === 'Escape') return null;
    let lost: KeyAction | null = null; const old = this.map[a][0];
    for (const b of Object.keys(KEYS) as KeyAction[]) if (b !== a && this.map[b].includes(code)) { lost = b; this.map[b] = this.map[b].filter((c) => c !== code); if (!this.map[b].length) this.map[b] = [old]; } // never without a key: it takes over the one that came free
    this.map[a] = [code, ...this.map[a].filter((c) => c !== code && c !== old)];
    this.write(); return lost;
  }
  reset() { this.map = structuredClone(KEYS); this.write(); }
  private write() { const s = this.stored(); if (this.changed) s.keys = structuredClone(this.map); else delete s.keys; this.save(); }
  capture(done: (code: string | null) => void): () => void {
    let live = true; const eat = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const stop = () => { if (!live) return; live = false; removeEventListener('keydown', down, true); };
    const down = (e: KeyboardEvent) => {
      eat(e); if (e.repeat || (e.code !== 'Escape' && TABOO.test(e.code))) return; stop();
      const up = (u: KeyboardEvent) => { if (u.code === e.code) { eat(u); removeEventListener('keyup', up, true); } }; addEventListener('keyup', up, true); // letting go does nothing either
      done(e.code === 'Escape' ? null : e.code);
    };
    addEventListener('keydown', down, true); return stop;
  }
}

export class Input {
  /** Receives menu actions while a menu is up. */
  onNav: (a: NavAction) => void = () => {};
  onPause: () => void = () => {};
  onCamera: () => void = () => {};
  /** First key, click, tap or button: audio may start. */
  onGesture: () => void = () => {};
  mode: 'menu' | 'race' | 'photo' | 'none' = 'menu';
  settings!: Settings;
  binds!: Bindings;
  /** Which device was used last. */
  device: 'keyboard' | 'gamepad' | 'touch' = 'keyboard';
  readonly free: FreeCam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, zoom: 0, fast: false };
  private down = new Set<string>();
  /** Two people: one pad = keyboard and pad, two pads = one each, none = WASD and arrows. */
  split = false;
  private hands = [new Hand(), new Hand()] as const; private fresh = new Set<string>(); private padIndex = -1;
  private navHold: { a: NavAction; t: number } | null = null;
  private touchItem = false; private dragX = 0; private dragY = 0; private wheel = 0;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => this.key(e, true));
    target.addEventListener('keyup', (e) => this.key(e, false));
    target.addEventListener('blur', () => this.release());
    target.addEventListener('pointerdown', () => this.onGesture());
    target.addEventListener('pointermove', (e) => { if (this.mode === 'photo' && e.buttons & 1 && (e.target as HTMLElement)?.tagName === 'CANVAS') { this.dragX += e.movementX; this.dragY += e.movementY; } });
    target.addEventListener('wheel', (e) => { if (this.mode === 'photo') this.wheel += e.deltaY; }, { passive: true });
    target.addEventListener('gamepadconnected', (e) => { this.padIndex = (e as GamepadEvent).gamepad.index; });
    target.addEventListener('gamepaddisconnected', (e) => { if ((e as GamepadEvent).gamepad.index === this.padIndex) { this.padIndex = -1; if (this.mode === 'race' && this.device === 'gamepad' && !this.split) this.onPause(); } if (this.split && this.mode === 'race') this.onPause(); });
  }

  /** Let go of everything (blur, pause). */
  release() { this.down.clear(); this.fresh.clear(); this.navHold = null; for (const h of this.hands) { h.steer = 0; h.item = h.respawn = false; } }

  private key(e: KeyboardEvent, on: boolean) {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && (t as HTMLInputElement).type !== 'range') return;
    // Ctrl sits right under the drift key: a finger on it by accident must not save the page, set a bookmark or go back a page, and the car goes on obeying. Reloading (Ctrl R) stays possible.
    const drives = this.mode === 'race' && (this.split ? SPLIT_KEYS.has(e.code) : this.binds.has(e.code));
    if (e.metaKey || ((e.ctrlKey || e.altKey) && (!drives || e.code === 'KeyR'))) { if (!on) this.down.delete(e.code); return; }
    if (drives && (e.ctrlKey || e.altKey)) e.preventDefault();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace'].includes(e.code)) e.preventDefault();
    if (!on) { this.down.delete(e.code); return; }
    this.onGesture(); this.device = 'keyboard'; const bound = this.mode === 'race' && !this.split && this.binds.has(e.code); if (bound) e.preventDefault();
    const first = !this.down.has(e.code); this.down.add(e.code);
    if (this.mode === 'race') {
      if (!first || e.repeat) return;
      this.fresh.add(e.code);
      if (e.code === 'Escape') this.onPause(); else if (bound) return; // a key the player has chosen does only that
      else if (e.code === 'KeyC') this.onCamera(); else if (e.code === 'KeyP') this.onPause();
    } else if (this.mode === 'menu') { const a = NAV[e.code]; if (a && (first || !['ok', 'back', 'alt'].includes(a))) this.onNav(a); }
    else if (this.mode === 'photo' && first) {
      // WASD fly the camera, so only the arrows and the function keys drive the panel
      if (e.code.startsWith('Arrow') || ['Enter', 'Escape', 'Tab', 'KeyF'].includes(e.code)) this.onNav(NAV[e.code]);
    }
  }
  private held(list: string[]) { for (const k of list) if (this.down.has(k)) return true; return false; }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads?.() ?? [];
    let p = this.padIndex >= 0 ? pads[this.padIndex] : null;
    if (!p?.connected) { p = null; for (const q of pads) if (q?.connected) { p = q; this.padIndex = q.index; break; } }
    return p;
  }

  private keys(h: Hand, map: KeyMap, dt: number, out: DriverInput) {
    // keyboard steering ramps like a thumb on a stick
    h.steer = keySteer(h.steer, (this.held(map.right) ? 1 : 0) - (this.held(map.left) ? 1 : 0), dt);
    out.steer = h.steer; out.throttle = this.held(map.gas) ? 1 : 0; out.brake = this.held(map.brake) ? 1 : 0; out.drift = this.held(map.drift); out.lookBack = this.held(map.look);
    for (const c of map.item) if (this.fresh.has(c)) h.item = true; for (const c of map.respawn) if (this.fresh.has(c)) h.respawn = true;
  }
  /** Adds a gamepad to what the keyboard said. */
  private stick(h: Hand, p: Gamepad, out: DriverInput) {
    const b = (i: number) => !!p.buttons[i]?.pressed, v = (i: number) => p.buttons[i]?.value ?? 0, edge = (i: number) => b(i) && !h.prev[i];
    const s = dz(p.axes[0] ?? 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0); if (Math.abs(s) > Math.abs(out.steer)) out.steer = clamp(s, -1, 1);
    out.throttle = Math.max(out.throttle, clamp01((v(7) - 0.04) / 0.9)); out.brake = Math.max(out.brake, clamp01((v(6) - 0.04) / 0.9)); out.drift ||= b(5) || b(0); out.lookBack ||= b(1);
    if (edge(2) || edge(4)) h.item = true; if (edge(3)) this.onCamera(); if (edge(9)) this.onPause(); if (edge(8)) h.respawn = true;
  }
  private done(h: Hand, out: DriverInput) {
    if (this.settings?.autoThrottle && out.brake < 0.1) out.throttle = 1;
    if (h.item) out.item = true; if (h.respawn) out.respawn = true; h.item = h.respawn = false;
  }
  private remember(h: Hand, p: Gamepad) { if (h.prev.length !== p.buttons.length) h.prev = p.buttons.map((q) => q.pressed); else for (let i = 0; i < p.buttons.length; i++) h.prev[i] = p.buttons[i].pressed; }

  /** How each of the two plays, for the countdown. */
  seats(): [string, string] {
    let n = 0; for (const g of navigator.getGamepads?.() ?? []) if (g?.connected) n++;
    return n > 1 ? ['First gamepad', 'Second gamepad'] : n ? ['Keyboard', 'Gamepad'] : ['W A S D, drift Space, item E', 'Arrows, drift right Shift, item Enter'];
  }

  /** Two players, once per frame while racing. */
  pollTwo(dt: number, one: DriverInput, two: DriverInput) {
    let p: Gamepad | null = null, q: Gamepad | null = null; for (const g of navigator.getGamepads?.() ?? []) if (g?.connected) { if (!p) p = g; else if (!q) q = g; }
    if (p && !q) { q = p; p = null; } // a single pad belongs to player two, player one has the keyboard
    const [a, b] = this.hands; this.keys(a, q ? this.binds.map : KEYS_LEFT, dt, one);
    if (q) { two.steer = two.throttle = two.brake = 0; two.drift = two.lookBack = false; this.stick(b, q, two); this.remember(b, q); } else this.keys(b, KEYS_RIGHT, dt, two);
    if (p) { this.stick(a, p, one); this.remember(a, p); }
    this.done(a, one); this.done(b, two); this.fresh.clear();
    const on = !!this.settings?.rumble; a.rumble.drive(p, on); b.rumble.drive(q, on);
  }

  /** Poll once per frame. Fills `out` in race mode; sends nav events in menus. */
  poll(dt: number, out: DriverInput) {
    const h = this.hands[0], p = this.pad(), b = (i: number) => !!p?.buttons[i]?.pressed, v = (i: number) => p?.buttons[i]?.value ?? 0;
    const edge = (i: number) => b(i) && !h.prev[i];
    if (p && (p.buttons.some((q) => q.pressed) || Math.abs(p.axes[0] ?? 0) > 0.3 || Math.abs(p.axes[1] ?? 0) > 0.3)) { if (this.device !== 'gamepad') this.device = 'gamepad'; if (p.buttons.some((q) => q.pressed)) this.onGesture(); }
    if (touchInput.active && (touchInput.steer || touchInput.drift || touchInput.item)) this.device = 'touch';

    if (this.mode === 'race') {
      this.keys(h, this.binds.map, dt, out); if (p) this.stick(h, p, out);
      if (touchInput.active) {
        if (Math.abs(touchInput.steer) > Math.abs(out.steer)) out.steer = touchInput.steer;
        out.throttle = Math.max(out.throttle, touchInput.throttle); out.brake = Math.max(out.brake, touchInput.brake); out.drift ||= touchInput.drift;
        if (touchInput.item && !this.touchItem) h.item = true; this.touchItem = touchInput.item;
      }
      this.done(h, out);
    } else {
      out.steer = 0; out.throttle = 0; out.brake = 0; out.drift = false; out.lookBack = false;
      if (p) {
        const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0, photo = this.mode === 'photo';
        let a: NavAction | null = null;
        if (b(12) || (!photo && ay < -0.55)) a = 'up'; else if (b(13) || (!photo && ay > 0.55)) a = 'down'; else if (b(14) || (!photo && ax < -0.55)) a = 'left'; else if (b(15) || (!photo && ax > 0.55)) a = 'right';
        if (!a) this.navHold = null;
        else if (!this.navHold || this.navHold.a !== a) { this.navHold = { a, t: 0.38 }; this.onNav(a); }
        else if ((this.navHold.t -= dt) <= 0) { this.navHold.t = 0.11; this.onNav(a); }
        if (edge(0) || (edge(9) && this.mode === 'menu')) this.onNav('ok'); if (edge(1)) this.onNav('back'); if (edge(3)) this.onNav('alt');
      }
      if (this.mode === 'photo') {
        const f = this.free, k = (c: string) => (this.down.has(c) ? 1 : 0);
        f.x = clamp(k('KeyD') - k('KeyA') + dz(p?.axes[0] ?? 0), -1, 1); f.z = clamp(k('KeyS') - k('KeyW') + dz(p?.axes[1] ?? 0), -1, 1);
        f.y = clamp(k('KeyE') - k('KeyQ') + v(7) - v(6), -1, 1); f.fast = this.down.has('ShiftLeft') || b(10);
        f.yaw = -this.dragX * 0.0032 - dz(p?.axes[2] ?? 0) * dt * 1.8; f.pitch = -this.dragY * 0.0032 - dz(p?.axes[3] ?? 0) * dt * 1.4; f.zoom = this.wheel * 0.02;
        this.dragX = this.dragY = this.wheel = 0;
      }
    }
    if (p) this.remember(h, p); this.fresh.clear();
    h.rumble.drive(p, !!this.settings?.rumble && this.device === 'gamepad');
  }

  /** One-off kick for player `seat`. */
  rumble(strong: number, weak: number, ms: number, seat = 0) { this.hands[seat].rumble.kick(strong, weak, ms); }
  /** A short figure: [strong, weak, ms, pause after] steps. A new figure replaces a running one. */
  pattern(steps: Figure, seat = 0) { this.hands[seat].rumble.play(steps); }
  /** Background texture (drift, scrape, boost), 0..1, set every frame. */
  hum(v: number, seat = 0) { this.hands[seat].rumble.texture = v; }
}

export type Figure = readonly (readonly [number, number, number, number])[];
/** Vibration of one controller. */
class Rumble {
  texture = 0;
  private until = 0; private s = 0; private w = 0; private last = 0; private steps: Figure | null = null; private stepAt = 0; private stepI = 0;
  kick(strong: number, weak: number, ms: number) {
    const now = performance.now(), live = now < this.until;
    this.s = Math.max(live ? this.s : 0, strong); this.w = Math.max(live ? this.w : 0, weak); this.until = Math.max(live ? this.until : 0, now + ms); this.last = 0;
  }
  play(steps: Figure) { this.steps = steps; this.stepAt = performance.now(); this.stepI = 0; }
  drive(p: Gamepad | null, allowed: boolean) {
    const now = performance.now();
    if (this.steps && now >= this.stepAt) { const q = this.steps[this.stepI++]; if (q) { this.kick(q[0], q[1], q[2]); this.stepAt = now + q[2] + q[3]; } else this.steps = null; }
    if (!allowed || !p?.vibrationActuator || now - this.last < 60) return;
    const on = now < this.until, s = on ? this.s : 0, w = Math.max(on ? this.w : 0, this.texture);
    if (s < 0.01 && w < 0.01) return;
    this.last = now; p.vibrationActuator.playEffect('dual-rumble', { duration: 90, strongMagnitude: clamp01(s), weakMagnitude: clamp01(w) }).catch(() => {});
  }
}
/** What one player holds: steering memory, last button state, vibration. */
class Hand { steer = 0; prev: boolean[] = []; item = false; respawn = false; readonly rumble = new Rumble(); }
const dz = (x: number, d = 0.12) => { const a = Math.abs(x); return a < d ? 0 : Math.sign(x) * Math.pow((a - d) / (1 - d), 1.35); };
