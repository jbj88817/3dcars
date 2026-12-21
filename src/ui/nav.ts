/**
 * Spatial focus. Any element with `data-nav` inside the current scope can be focused.
 * Elements are divs, not buttons, so the browser never fires a second click for Enter or Space.
 */
import type { EventBus } from '../core/types';

export type NavAction = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'alt';
export interface Handlers {
  ok?: () => void;
  /** Return true when the element consumed the direction (sliders, steppers). */
  dir?: (d: 'left' | 'right' | 'up' | 'down') => boolean;
  focus?: () => void;
}

export class Nav {
  private map = new WeakMap<Element, Handlers>();
  cur: HTMLElement | null = null;
  private scope: HTMLElement | null = null;
  constructor(private bus: EventBus) {}

  /** Register an element. Mouse hover focuses, click activates. With `data-pick` hover does nothing and a click only selects. */
  bind(el: HTMLElement, h: Handlers): HTMLElement {
    el.dataset.nav = '';
    el.tabIndex = -1;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    this.map.set(el, h);
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !('pick' in el.dataset) && this.cur !== el && this.scope?.contains(el)) this.focus(el, true); });
    el.addEventListener('click', () => {
      if (!this.scope?.contains(el)) return;
      if ('pick' in el.dataset) { this.focus(el, true); return; }
      const fresh = this.cur !== el;
      if (fresh) this.focus(el, 'tap' in el.dataset);
      // `data-tap`: the first tap selects, the second confirms (touch has no hover to preview with).
      if (!(fresh && 'tap' in el.dataset)) this.ok();
    });
    return el;
  }

  enter(scope: HTMLElement, start: HTMLElement | null) {
    this.scope = scope;
    this.blur();
    const el = start ?? this.items()[0] ?? null;
    if (el) this.focus(el, false);
  }
  leave() { this.blur(); this.scope = null; }
  private blur() { this.cur?.classList.remove('f'); this.cur = null; }

  focus(el: HTMLElement, sound: boolean) {
    if (el === this.cur) return;
    this.blur();
    this.cur = el;
    el.classList.add('f');
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (sound) this.bus.emit('uiMove', {});
    this.map.get(el)?.focus?.();
  }

  private items(): HTMLElement[] {
    if (!this.scope) return [];
    return [...this.scope.querySelectorAll<HTMLElement>('[data-nav]')].filter((e) => e.getClientRects().length > 0);
  }

  ok() {
    const el = this.cur;
    if (el) this.map.get(el)?.ok?.();
  }

  move(d: 'left' | 'right' | 'up' | 'down') {
    const cur = this.cur;
    if (cur && this.map.get(cur)?.dir?.(d)) return;
    const items = this.items();
    if (!cur || !items.includes(cur)) { if (items[0]) this.focus(items[0], true); return; }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    const horiz = d === 'left' || d === 'right', sign = d === 'right' || d === 'down' ? 1 : -1;
    let best: HTMLElement | null = null, bestD = Infinity;
    for (const it of items) {
      if (it === cur) continue;
      const b = it.getBoundingClientRect();
      const along = horiz ? (sign > 0 ? b.left - a.right : a.left - b.right) : (sign > 0 ? b.top - a.bottom : a.top - b.bottom);
      if (along < -4) continue;
      // Sideways distance is measured between edges, so wide and narrow items line up naturally.
      const across = horiz ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
      const centre = horiz ? Math.abs(b.top + b.height / 2 - ay) : Math.abs(b.left + b.width / 2 - ax);
      if (horiz && across > 0) continue; // left/right stays on its row
      const score = Math.max(0, along) + across * 2.5 + centre * 0.12;
      if (score < bestD) { bestD = score; best = it; }
    }
    if (best) this.focus(best, true);
  }
}
