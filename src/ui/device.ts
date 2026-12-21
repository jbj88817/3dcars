/** Which device did the player touch last? Every button prompt follows it. CSS shows the right glyph, nothing is re-rendered. */
export type Device = 'kbd' | 'xbox' | 'ps' | 'touch';

export class DeviceWatch {
  kind: Device;
  usedKeyboard = false;
  private pads: (string | null)[] = [];
  constructor(private root: HTMLElement, private onChange: (d: Device) => void) {
    this.kind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'kbd';
    root.dataset.device = this.kind;
    addEventListener('keydown', () => { this.usedKeyboard = true; this.set('kbd'); }, { capture: true, passive: true });
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.usedKeyboard) this.set('touch'); }, { capture: true, passive: true });
    addEventListener('gamepadconnected', (e) => { this.pads[e.gamepad.index] = e.gamepad.id; });
    addEventListener('gamepaddisconnected', (e) => { this.pads[e.gamepad.index] = null; if (this.kind === 'xbox' || this.kind === 'ps') this.set('kbd'); });
  }
  private set(k: Device) { if (k !== this.kind) { this.kind = k; this.root.dataset.device = k; this.onChange(k); } }
  /** Cheap when no pad is connected. */
  poll() {
    if (!this.pads.some(Boolean)) return;
    for (const p of navigator.getGamepads()) {
      if (!p) continue;
      let active = false;
      for (const b of p.buttons) if (b.value > 0.4) { active = true; break; }
      if (!active) for (let i = 0; i < p.axes.length && i < 4; i++) if (Math.abs(p.axes[i]) > 0.5) { active = true; break; }
      if (active) { this.set(/dualsense|dualshock|054c|playstation|wireless controller/i.test(p.id) ? 'ps' : 'xbox'); return; }
    }
  }
}

type Btn = 'ok' | 'back' | 'alt' | 'drift' | 'item' | 'accel' | 'brake' | 'steer' | 'camera' | 'look' | 'respawn' | 'pause' | 'leftright' | 'move';
const key = (...k: string[]) => k.map((s) => `<kbd${s.length > 2 ? ' class="wide"' : ''}>${s}</kbd>`).join('');
const pad = (s: string, cls = '') => `<i class="pad ${cls}">${s}</i>`;
const SHAPE = {
  cross: '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8"/></svg>', circle: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="4.6"/></svg>',
  square: '<svg viewBox="0 0 16 16"><path d="M4 4h8v8H4z"/></svg>', triangle: '<svg viewBox="0 0 16 16"><path d="M8 3.4l5 8.6H3z"/></svg>',
};
const LR = '<svg class="arr" viewBox="0 0 16 16"><path d="M10.5 3L5.5 8l5 5"/></svg>', RR = '<svg class="arr" viewBox="0 0 16 16"><path d="M5.5 3l5 5-5 5"/></svg>';
const STICK = '<svg class="stick" viewBox="0 0 24 16"><path d="M5 4L1.5 8 5 12M19 4l3.5 4L19 12"/><circle cx="12" cy="8" r="4.2"/></svg>';
const G: Record<Btn, [kbd: string, xbox: string, ps: string]> = {
  ok: [key('Enter'), pad('A'), pad(SHAPE.cross)],
  back: [key('Esc'), pad('B'), pad(SHAPE.circle)],
  alt: [key('Tab'), pad('Y'), pad(SHAPE.triangle)],
  drift: [key('Shift'), pad('RB', 'sh'), pad('R1', 'sh')],
  item: [key('E'), pad('X'), pad(SHAPE.square)],
  accel: [key('W'), pad('RT', 'trg'), pad('R2', 'trg')],
  brake: [key('S'), pad('LT', 'trg'), pad('L2', 'trg')],
  steer: [key('A', 'D'), pad(STICK, 'stk'), pad(STICK, 'stk')],
  camera: [key('C'), pad('Y'), pad(SHAPE.triangle)],
  look: [key('Q'), pad('B'), pad(SHAPE.circle)],
  respawn: [key('R'), pad('View', 'sh'), pad('Create', 'sh')],
  pause: [key('Esc'), pad('Menu', 'sh'), pad('Options', 'sh')],
  leftright: [`<kbd>${LR}</kbd><kbd>${RR}</kbd>`, pad(STICK, 'stk'), pad(STICK, 'stk')],
  move: [key('W', 'A', 'S', 'D'), pad(STICK, 'stk'), pad(STICK, 'stk')],
};
/** Inline prompt for an action, in every device's language. */
export const glyph = (b: Btn) => `<span class="gl" aria-hidden="true"><span class="g-k">${G[b][0]}</span><span class="g-x">${G[b][1]}</span><span class="g-p">${G[b][2]}</span></span>`;
export const glyphSet = (b: Btn) => G[b];
export { key as keycaps, pad as padcap };
