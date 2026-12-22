/**
 * Touch driving. The input module reads `touchInput`; this file only fills it.
 * Left half: drag anywhere to steer. Right side: drift, item, brake. The throttle is on by itself.
 */
export const touchInput = {
  /** True while the race screen shows touch controls. When false, ignore every other field. */
  active: false,
  /** -1 left .. 1 right */
  steer: 0,
  throttle: 0,
  brake: 0,
  drift: false,
  /** Level, not edge: stays true for at least 60 ms so a quick tap is never lost. */
  item: false,
};

export class TouchControls {
  readonly el: HTMLElement;
  private knob: HTMLElement; private base: HTMLElement;
  private steerId = -1; private x0 = 0;
  private itemUp = 0;
  constructor(private onPause: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'touch';
    this.el.innerHTML = `<div class="t-steer"><div class="t-base"><i class="t-knob"></i></div></div>
<div class="t-btn t-brake"><span>Brake</span></div><div class="t-btn t-drift"><span>Drift</span><span class="t-skip">Skip</span></div><div class="t-item"></div><div class="t-pause" role="button" aria-label="Pause"><i></i><i></i></div>`;
    const q = (s: string) => this.el.querySelector<HTMLElement>(s)!;
    this.base = q('.t-base'); this.knob = q('.t-knob');
    const zone = q('.t-steer');
    zone.addEventListener('pointerdown', (e) => {
      if (this.steerId >= 0) return;
      this.steerId = e.pointerId; this.x0 = e.clientX;
      zone.setPointerCapture(e.pointerId);
      const r = zone.getBoundingClientRect();
      this.base.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
      this.base.classList.add('on');
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.steerId) this.steer(e.clientX - this.x0); });
    const end = (e: PointerEvent) => { if (e.pointerId === this.steerId) { this.steerId = -1; this.steer(0); this.base.classList.remove('on'); } };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    this.hold(q('.t-drift'), (v) => { touchInput.drift = v; });
    this.hold(q('.t-brake'), (v) => { touchInput.brake = v ? 1 : 0; touchInput.throttle = v ? 0 : 1; });
    this.hold(q('.t-item'), (v) => { if (v) { touchInput.item = true; this.itemUp = performance.now() + 60; } else this.release(); });
    q('.t-pause').addEventListener('click', () => this.onPause());
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private release() { const wait = this.itemUp - performance.now(); if (wait > 0) setTimeout(() => { touchInput.item = false; }, wait); else touchInput.item = false; }
  private hold(el: HTMLElement, set: (v: boolean) => void) {
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); el.classList.add('on'); set(true); });
    const up = () => { el.classList.remove('on'); set(false); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  private steer(dx: number) {
    const range = Math.max(48, innerWidth * 0.085), v = Math.max(-1, Math.min(1, dx / range));
    // A small dead zone, then a gentle curve so the centre stays precise.
    const a = Math.max(0, Math.abs(v) - 0.06) / 0.94;
    touchInput.steer = Math.sign(v) * a ** 1.35;
    this.knob.style.transform = `translateX(${v * range}px)`;
  }
  setActive(on: boolean) {
    if (on === touchInput.active) return;
    this.el.classList.toggle('on', on);
    touchInput.active = on;
    touchInput.steer = 0; touchInput.brake = 0; touchInput.drift = false; touchInput.item = false;
    touchInput.throttle = on ? 1 : 0;
    this.steerId = -1; this.base.classList.remove('on');
  }
}
