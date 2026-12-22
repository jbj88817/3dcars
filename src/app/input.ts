/** Keyboard, gamepad and touch merged into one DriverInput, plus menu navigation events and rumble. */
import type { DriverInput, Settings } from '../core/types';
import { clamp, clamp01 } from '../core/math';
import { touchInput } from '../ui/touch';

export type NavAction = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'alt';
export interface FreeCam { x: number; y: number; z: number; yaw: number; pitch: number; zoom: number; fast: boolean }

const KEYS = {
  gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  drift: ['ShiftLeft', 'ShiftRight', 'Space'], item: ['KeyE', 'Enter'],
};
const NAV: Record<string, NavAction> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back', Tab: 'alt', KeyF: 'alt',
};

export class Input {
  /** Receives menu actions while a menu is up. */
  onNav: (a: NavAction) => void = () => {};
  onPause: () => void = () => {};
  onCamera: () => void = () => {};
  /** First key, click, tap or button: audio may start. */
  onGesture: () => void = () => {};
  mode: 'menu' | 'race' | 'photo' | 'none' = 'menu';
  settings!: Settings;
  /** Which device was used last. */
  device: 'keyboard' | 'gamepad' | 'touch' = 'keyboard';
  readonly free: FreeCam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, zoom: 0, fast: false };
  private down = new Set<string>();
  private itemEdge = false; private respawnEdge = false;
  private steerKey = 0; private padIndex = -1; private padPrev: boolean[] = [];
  private navHold: { a: NavAction; t: number } | null = null;
  private touchItem = false; private dragX = 0; private dragY = 0; private wheel = 0;
  private rumbleUntil = 0; private rumbleS = 0; private rumbleW = 0; private continuous = 0; private lastRumble = 0;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => this.key(e, true));
    target.addEventListener('keyup', (e) => this.key(e, false));
    target.addEventListener('blur', () => this.release());
    target.addEventListener('pointerdown', () => this.onGesture());
    target.addEventListener('pointermove', (e) => { if (this.mode === 'photo' && e.buttons & 1 && (e.target as HTMLElement)?.tagName === 'CANVAS') { this.dragX += e.movementX; this.dragY += e.movementY; } });
    target.addEventListener('wheel', (e) => { if (this.mode === 'photo') this.wheel += e.deltaY; }, { passive: true });
    target.addEventListener('gamepadconnected', (e) => { this.padIndex = (e as GamepadEvent).gamepad.index; });
    target.addEventListener('gamepaddisconnected', (e) => { if ((e as GamepadEvent).gamepad.index === this.padIndex) { this.padIndex = -1; if (this.mode === 'race' && this.device === 'gamepad') this.onPause(); } });
  }

  /** Let go of everything (blur, pause). */
  release() { this.down.clear(); this.steerKey = 0; this.navHold = null; this.itemEdge = false; this.respawnEdge = false; }

  private key(e: KeyboardEvent, on: boolean) {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && (t as HTMLInputElement).type !== 'range') return;
    if (e.ctrlKey || e.metaKey || e.altKey) { if (!on) this.down.delete(e.code); return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace'].includes(e.code)) e.preventDefault();
    if (!on) { this.down.delete(e.code); return; }
    this.onGesture(); this.device = 'keyboard';
    const first = !this.down.has(e.code); this.down.add(e.code);
    if (this.mode === 'race') {
      if (!first || e.repeat) return;
      if (KEYS.item.includes(e.code)) this.itemEdge = true;
      else if (e.code === 'KeyR') this.respawnEdge = true;
      else if (e.code === 'KeyC') this.onCamera();
      else if (e.code === 'Escape' || e.code === 'KeyP') this.onPause();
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

  /** Poll once per frame. Fills `out` in race mode; sends nav events in menus. */
  poll(dt: number, out: DriverInput) {
    const p = this.pad(), b = (i: number) => !!p?.buttons[i]?.pressed, v = (i: number) => p?.buttons[i]?.value ?? 0;
    const edge = (i: number) => b(i) && !this.padPrev[i];
    const dz = (x: number, d = 0.12) => { const a = Math.abs(x); return a < d ? 0 : Math.sign(x) * Math.pow((a - d) / (1 - d), 1.35); };
    if (p && (p.buttons.some((q) => q.pressed) || Math.abs(p.axes[0] ?? 0) > 0.3 || Math.abs(p.axes[1] ?? 0) > 0.3)) { if (this.device !== 'gamepad') this.device = 'gamepad'; if (p.buttons.some((q) => q.pressed)) this.onGesture(); }
    if (touchInput.active && (touchInput.steer || touchInput.drift || touchInput.item)) this.device = 'touch';

    if (this.mode === 'race') {
      // keyboard steering ramps like a thumb on a stick: quick in, quicker back through the centre
      const want = (this.held(KEYS.right) ? 1 : 0) - (this.held(KEYS.left) ? 1 : 0);
      // bites at once, then eases towards full lock: taps give small corrections, holding gives the full turn
      if (want && this.steerKey * want < 0.32) this.steerKey = want * 0.32;
      const k = this.steerKey, near = Math.abs(k) < 0.72; this.steerKey += (want - k) * (1 - Math.exp(-(want === 0 ? 15 : near ? 13 : 7.5) * dt)); if (Math.abs(want - this.steerKey) < 0.01) this.steerKey = want;
      let steer = this.steerKey, gas = this.held(KEYS.gas) ? 1 : 0, brake = this.held(KEYS.brake) ? 1 : 0, drift = this.held(KEYS.drift), look = this.down.has('KeyQ');
      if (p) {
        const s = dz(p.axes[0] ?? 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0); if (Math.abs(s) > Math.abs(steer)) steer = clamp(s, -1, 1);
        gas = Math.max(gas, clamp01((v(7) - 0.04) / 0.9)); brake = Math.max(brake, clamp01((v(6) - 0.04) / 0.9)); drift ||= b(5) || b(0); look ||= b(1);
        if (edge(2) || edge(4)) this.itemEdge = true; if (edge(3)) this.onCamera(); if (edge(9)) this.onPause(); if (edge(8)) this.respawnEdge = true;
      }
      if (touchInput.active) {
        if (Math.abs(touchInput.steer) > Math.abs(steer)) steer = touchInput.steer;
        gas = Math.max(gas, touchInput.throttle); brake = Math.max(brake, touchInput.brake); drift ||= touchInput.drift;
        if (touchInput.item && !this.touchItem) this.itemEdge = true; this.touchItem = touchInput.item;
      }
      if (this.settings?.autoThrottle && brake < 0.1) gas = 1;
      out.steer = steer; out.throttle = gas; out.brake = brake; out.drift = drift; out.lookBack = look;
      if (this.itemEdge) out.item = true; if (this.respawnEdge) out.respawn = true;
      this.itemEdge = this.respawnEdge = false;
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
    if (p) { if (this.padPrev.length !== p.buttons.length) this.padPrev = p.buttons.map((q) => q.pressed); else for (let i = 0; i < p.buttons.length; i++) this.padPrev[i] = p.buttons[i].pressed; }
    this.driveRumble(p);
  }

  /** One-off kick. */
  rumble(strong: number, weak: number, ms: number) {
    const now = performance.now(), live = now < this.rumbleUntil;
    this.rumbleS = Math.max(live ? this.rumbleS : 0, strong); this.rumbleW = Math.max(live ? this.rumbleW : 0, weak); this.rumbleUntil = Math.max(live ? this.rumbleUntil : 0, now + ms); this.lastRumble = 0;
  }
  /** A short figure: [strong, weak, ms, pause after] steps. A new figure replaces a running one. */
  pattern(steps: readonly (readonly [number, number, number, number])[]) { this.steps = steps; this.stepAt = performance.now(); this.stepI = 0; }
  private steps: readonly (readonly [number, number, number, number])[] | null = null; private stepAt = 0; private stepI = 0;
  /** Background texture (drift, scrape, boost), 0..1, set every frame. */
  hum(v: number) { this.continuous = v; }
  private driveRumble(p: Gamepad | null) {
    const now = performance.now();
    if (this.steps && now >= this.stepAt) { const q = this.steps[this.stepI++]; if (q) { this.rumble(q[0], q[1], q[2]); this.stepAt = now + q[2] + q[3]; } else this.steps = null; }
    if (!p?.vibrationActuator || !this.settings?.rumble || this.device !== 'gamepad' || now - this.lastRumble < 60) return;
    const on = now < this.rumbleUntil, s = on ? this.rumbleS : 0, w = Math.max(on ? this.rumbleW : 0, this.continuous);
    if (s < 0.01 && w < 0.01) return;
    this.lastRumble = now; p.vibrationActuator.playEffect('dual-rumble', { duration: 90, strongMagnitude: clamp01(s), weakMagnitude: clamp01(w) }).catch(() => {});
  }
}
