import type { KeyAction, KeyBindings } from '../core/types';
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
/** Prompts that follow the player's own keys. */
const BOUND: Partial<Record<Btn, KeyAction[]>> = { drift: ['drift'], item: ['item'], accel: ['gas'], brake: ['brake'], steer: ['left', 'right'], look: ['look'], respawn: ['respawn'] };
const UA = '<svg class="arr" viewBox="0 0 16 16"><path d="M3 10.5L8 5.5l5 5"/></svg>', DA = '<svg class="arr" viewBox="0 0 16 16"><path d="M3 5.5l5 5 5-5"/></svg>';
export const ARROWS = { up: UA, down: DA, left: LR, right: RR };
const NAMED: Record<string, string> = {
  ArrowUp: UA, ArrowDown: DA, ArrowLeft: LR, ArrowRight: RR, ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', MetaLeft: 'Cmd', MetaRight: 'Right Cmd',
  Space: 'Space', Enter: 'Enter', Backspace: 'Backspace', Tab: 'Tab', CapsLock: 'Caps', Escape: 'Esc', PageUp: 'Page Up', PageDown: 'Page Down', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=', IntlBackslash: '&lt;',
  NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
};
/** What is printed on the keys of this keyboard (AZERTY has Z where QWERTY has W). Chrome and Edge know, others fall back to QWERTY. */
let printed: ReadonlyMap<string, string> | null = null;
export const keyName = (code: string): string => {
  const own = printed?.get(code);
  if (own && own.trim().length === 1 && !code.startsWith('Numpad')) return own === '<' ? '&lt;' : own === '&' ? '&amp;' : own.toUpperCase();
  return NAMED[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ').replace(/([a-z])([A-Z])/g, '$1 $2');
};
/** All keys of an action as caps; both Shift keys count as one. */
export const keyCaps = (codes: readonly string[], max = 9): string => {
  const both = codes.includes('ShiftLeft') && codes.includes('ShiftRight');
  return key(...codes.filter((c) => !(both && c === 'ShiftRight')).slice(0, max).map(keyName));
};
let keysNow: KeyBindings | undefined;
/** Rewrites every key prompt on the page after the bindings or the keyboard layout changed. */
export function syncKeys(root: HTMLElement, keys: KeyBindings | undefined): void {
  keysNow = keys;
  if (!keys) return;
  for (const [b, as] of Object.entries(BOUND) as [Btn, KeyAction[]][]) G[b][0] = as.map((a) => keyCaps(keys.get(a), 1)).join('');
  root.querySelectorAll<HTMLElement>('.g-k[data-b]').forEach((e) => { e.innerHTML = G[e.dataset.b as Btn][0]; });
}
type Layout = { getLayoutMap?(): Promise<ReadonlyMap<string, string>> };
/** Ask once what the keys are called here. */
export function watchLayout(root: HTMLElement): void {
  void (navigator as Navigator & { keyboard?: Layout }).keyboard?.getLayoutMap?.().then((m) => { printed = m; syncKeys(root, keysNow); }, () => { /* not allowed here: QWERTY names stay */ });
}

/** Inline prompt for an action, in every device's language. Build it when it is shown: the keys can change. */
export const glyph = (b: Btn) => `<span class="gl" aria-hidden="true"><span class="g-k"${b in BOUND ? ` data-b="${b}"` : ''}>${G[b][0]}</span><span class="g-x">${G[b][1]}</span><span class="g-p">${G[b][2]}</span></span>`;
export const glyphSet = (b: Btn) => G[b];
export { key as keycaps, pad as padcap };
