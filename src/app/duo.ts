/**
 * Two people on one screen (mode `versus`). Car 0 and car 1 each get a camera, a frame, frame effects and a compact display.
 * The engine draws one view at a time and keeps temporal history for one camera, so split screen runs on the `low` pipeline (no temporal passes)
 * at full resolution, and the pieces that do remember something between frames are swapped or reset between the two views.
 */
import * as THREE from 'three';
import type { FrameFx, Look, Quality, RenderEngine, Settings } from '../core/types';
import { clamp, damp } from '../core/math';
import type { Race } from '../sim/race';
import type { Car } from '../sim/vehicle';
import { ITEMS, itemDisc } from '../ui/icons';
import { ordinal } from '../ui/dom';
import { CameraRig, type RigSettings } from './camera';
import { ClearView } from './clearview';
import type { TrackStage } from './stage';

export const newFx = (): FrameFx => ({ speedFx: 0, boost: 0, flash: 0, flashColor: '#ffffff', fade: 1, glitch: 0, focus: null, dof: { enabled: false, focusDistance: 10, aperture: 0 }, motionBlur: 0, exposureBias: 0, filter: null });

/** Parts of the engine that remember the previous frame. Private there; everything is optional so a change in the renderer cannot break the race. */
interface Memory { histValid?: boolean; lookNow?: { set(l: Look): void; snap(): void }; shadows?: { invalidate?(): void }; renderScale?: number }

interface Rect { x: number; y: number; w: number; h: number }

export class Duo {
  readonly rig: CameraRig; readonly fx = newFx(); readonly view = new ClearView();
  private look2: Memory['lookNow'] | null = null; private lookBuf: Look | null; private rects: [Rect, Rect] = [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }];
  private hud: DuoHud; private side = true; active = false; endT = 0;

  constructor(private engine: RenderEngine, private stage: TrackStage, private race: Race, root: HTMLElement, seed: number) {
    this.rig = new CameraRig(stage.track, seed + 1); this.lookBuf = stage.env.lookAt ? structuredClone(stage.env.look) : null; this.hud = new DuoHud(root);
    const m = engine as unknown as Memory, C = m.lookNow?.constructor as (new () => NonNullable<Memory['lookNow']>) | undefined;
    if (C) { this.look2 = new C(); this.look2.set(stage.env.look); this.look2.snap(); }
  }

  /** Split on or off. `quality` is what the player chose for one view. */
  show(on: boolean, quality: Quality) {
    if (on === this.active) return; this.active = on;
    this.engine.setQuality(on ? 'low' : quality); (this.engine as unknown as Memory).renderScale = on && quality !== 'low' ? 1.33 : 1;
    this.hud.show(on);
  }

  /** Wide windows split left and right, tall ones top and bottom. */
  resize(w: number, h: number, dpr: number, one: THREE.PerspectiveCamera) {
    this.side = w > h * 1.25; const W = Math.round(w * dpr), H = Math.round(h * dpr), gap = Math.max(2, Math.round(2 * dpr)), hw = (W - gap) >> 1, hh = (H - gap) >> 1;
    this.rects = this.side ? [{ x: 0, y: 0, w: hw, h: H }, { x: W - hw, y: 0, w: hw, h: H }] : [{ x: 0, y: H - hh, w: W, h: hh }, { x: 0, y: 0, w: W, h: hh }];
    const r = this.rects[0]; this.engine.resize(r.w, r.h, 1); this.engine.renderer.setSize(W, H, false);
    for (const c of [one, this.rig.state.camera]) { c.aspect = r.w / r.h; c.updateProjectionMatrix(); }
    this.hud.layout(this.side);
  }

  update(dt: number, set: RigSettings, st: Settings) {
    const c = this.race.cars[1], fx = this.fx, rig = this.rig; rig.update(dt, this.race, 1, set);
    fx.speedFx = rig.state.speedFx; fx.boost += (c.boostVis - fx.boost) * damp(10, dt); fx.flash *= Math.exp(-dt * 9); fx.focus = rig.state.focus;
    fx.glitch = Math.max(c.empTime > 0 ? 0.35 * (st.reduceFlash ? 0.3 : 1) : 0, fx.glitch * Math.exp(-dt * 3.5));
  }

  /** Call after the stage has been updated for camera one. */
  draw(one: THREE.PerspectiveCamera, fx1: FrameFx, dt: number, time: number) {
    const { engine, stage, race } = this, m = engine as unknown as Memory, two = this.rig.state.camera, R = engine.renderer, [a, b] = this.rects;
    const blur = fx1.motionBlur; fx1.motionBlur = 0;
    m.histValid = false; m.shadows?.invalidate?.(); R.setViewport(a.x, a.y, a.w, a.h); engine.render(one, fx1, dt, time); fx1.motionBlur = blur;
    // the same instant again, seen by the second player: scenery, effects and see-through cars follow the camera, nothing advances
    for (let i = 0; i < stage.visuals.length; i++) { const c = race.cars[i], v = stage.visuals[i]; v.group.visible = !(c.respawnTime > 0 && c.respawnStage === 1 && c.h < -8); }
    this.view.update(dt, race.cars, stage.visuals, 1, two, this.rig.mode); this.view.hide(stage.visuals);
    try { stage.env.update(0, time, two, race); stage.vfx?.update(0, time, two); } catch (e) { console.error('second view:', e); }
    const first = m.lookNow; if (this.look2 && first) { m.lookNow = this.look2; if (this.lookBuf && stage.env.lookAt) this.look2.set(stage.env.lookAt(stage.track.project(two.position, race.cars[1].s).s, this.lookBuf)); }
    this.fx.fade = fx1.fade;
    m.histValid = false; m.shadows?.invalidate?.(); R.setViewport(b.x, b.y, b.w, b.h); engine.render(two, this.fx, dt, time);
    if (first) m.lookNow = first;
    for (let i = 0; i < stage.visuals.length; i++) stage.visuals[i].group.visible = true;
  }

  display(mph: boolean, seats: () => [string, string], racing: boolean) { this.hud.quiet(!racing); if (this.active && racing) this.hud.update(this.race, mph, this.race.time < 0 ? seats() : null); }
  dispose(quality: Quality) { this.show(false, quality); this.hud.dispose(); }
}

const CSS = `
.duo { position: fixed; inset: 0; display: none; pointer-events: none !important; }
.duo.on { display: block; } .agp:not(.duo):has(~ .duo.on) .scr.hud, .duo.on ~ .agp .scr.hud { display: none; }
.duo .half { position: absolute; overflow: hidden; } .duo.side .half { top: 0; bottom: 0; width: 50%; } .duo.side .half + .half { right: 0; }
.duo.stack .half { left: 0; right: 0; height: 50%; } .duo.stack .half + .half { bottom: 0; }
.duo .cut { position: absolute; background: var(--ink); } .duo.side .cut { left: calc(50% - 1.5px); top: 0; bottom: 0; width: 3px; } .duo.stack .cut { top: calc(50% - 1.5px); left: 0; right: 0; height: 3px; }
.duo.quiet .half { display: none; }
.duo .shade { position: absolute; inset: 0; background: linear-gradient(to top, rgb(var(--ink-rgb) / .62), transparent 22rem), linear-gradient(to bottom, rgb(var(--ink-rgb) / .5), transparent 14rem); }
.duo .pos { position: absolute; left: 3.2rem; bottom: 2.6rem; display: flex; align-items: flex-start; font-family: var(--display); line-height: .82; } .duo .pos b { font-size: 12rem; letter-spacing: -.03em; } .duo .pos span { font-size: 3.4rem; margin-left: .6rem; }
.duo .spd { position: absolute; right: 3.2rem; bottom: 2.6rem; text-align: right; line-height: .9; } .duo .spd b { font-size: 8.4rem; } .duo .spd span { display: block; font-size: 1.8rem; opacity: .82; margin-top: .4rem; }
.duo .top { position: absolute; left: 3.2rem; right: 3.2rem; top: 2.8rem; display: flex; justify-content: space-between; align-items: baseline; text-shadow: 0 0 1.2rem rgb(var(--ink-rgb) / .7); } .duo .top b { font-size: 4.6rem; line-height: 1; } .duo .top .who { font: 400 2.4rem/1 var(--display); } .duo .top .lab { margin-right: .8rem; }
.duo .item { position: absolute; left: 50%; bottom: 2.8rem; width: 9.6rem; height: 9.6rem; margin-left: -4.8rem; opacity: 0; transition: opacity .15s; } .duo .item.on { opacity: 1; } .duo .item .disc, .duo .item .disc svg { width: 100%; height: 100%; display: block; }
.duo .item .disc { border-radius: 50%; background: var(--c); color: var(--ink); } .duo .item.roll { opacity: .9; } .duo .item.roll::before { content: ''; position: absolute; inset: 0; border-radius: 50%; border: .5rem solid var(--paper); border-right-color: transparent; animation: duoSpin .45s linear infinite; } .duo .item .n { position: absolute; right: -2.2rem; bottom: 0; font-size: 3.4rem; }
.duo .drift { position: absolute; left: 50%; bottom: 14rem; width: 21rem; margin-left: -10.5rem; height: 1rem; display: flex; gap: .4rem; opacity: 0; } .duo .drift.on { opacity: 1; } .duo .drift i { flex: 1; background: rgb(var(--ink-rgb) / .6); overflow: hidden; } .duo .drift i::after { content: ''; display: block; height: 100%; background: var(--t); transform-origin: left; transform: scaleX(var(--v, 0)); }
.duo .drift i:nth-child(1) { --t: #5cc8ff; } .duo .drift i:nth-child(2) { --t: #ffb347; } .duo .drift i:nth-child(3) { --t: #ff4fa3; }
.duo .say { position: absolute; left: 0; right: 0; top: 24%; text-align: center; font: 400 6.4rem/1 var(--display); text-shadow: 0 0 2rem rgb(var(--ink-rgb) / .8); } .duo .say small { display: block; width: fit-content; margin: 1.6rem auto 0; padding: .9rem 1.8rem; font: 500 2.4rem/1.2 var(--text); background: rgb(var(--ink-rgb) / .78); text-shadow: none; } .duo .say small:empty { display: none; }
.duo .warn { position: absolute; left: 50%; bottom: 16.4rem; transform: translateX(-50%); padding: .8rem 1.6rem; background: var(--danger); color: #fff; font: 600 2rem/1 var(--text); white-space: nowrap; opacity: 0; } .duo .warn.on { opacity: 1; }
@keyframes duoSpin { to { transform: rotate(1turn); } }`;

/** One text or class write only when something changed. */
class Cell { private last: string | number | null = null; constructor(private write: (v: string) => void) {} set(v: string | number) { if (v !== this.last) { this.last = v; this.write(String(v)); } } }
class Half {
  readonly el = document.createElement('div'); private c: Record<string, Cell> = {}; private bars: Cell[];
  constructor(k: number) {
    this.el.className = 'half';
    this.el.innerHTML = `<div class="shade"></div><div class="top"><span><span class="lab">Lap</span><b class="num" data-k="lap"></b></span><span class="who">Player ${k + 1}</span></div><div class="pos"><b data-k="pos"></b><span data-k="suf"></span></div><div class="spd"><b class="num" data-k="spd"></b><span data-k="unit"></span></div>
<div class="item" data-k="item"><span data-k="disc"></span><b class="n num" data-k="n"></b></div><div class="drift" data-k="drift"><i></i><i></i><i></i></div><div class="warn" data-k="warn"></div><div class="say" data-k="say"></div>`;
    const q = (n: string) => this.el.querySelector<HTMLElement>(`[data-k=${n}]`)!;
    for (const n of ['lap', 'pos', 'suf', 'spd', 'unit', 'n', 'warn']) { const e = q(n); this.c[n] = new Cell((v) => { e.textContent = v; }); }
    for (const n of ['item', 'drift', 'warn']) { const e = q(n), base = n; this.c[n + 'On'] = new Cell((v) => { e.className = `${base} ${v}`; }); }
    const d = q('disc'), s = q('say'); this.c.disc = new Cell((v) => { d.innerHTML = v ? itemDisc(v as keyof typeof ITEMS) : ''; }); this.c.say = new Cell((v) => { s.innerHTML = v; });
    this.bars = [...q('drift').children].map((e) => new Cell((v) => { (e as HTMLElement).style.setProperty('--v', v); }));
  }
  update(race: Race, c: Car, o: Car, mph: boolean, help: string) {
    const s = this.c; s.lap.set(`${clamp(c.lap, 1, race.laps)}/${race.laps}`); s.pos.set(c.rank); s.suf.set(ordinal(c.rank)); s.spd.set(Math.round(Math.abs(c.speed) * (mph ? 2.23694 : 3.6))); s.unit.set(mph ? 'mph' : 'km/h');
    const roll = c.itemRoll > 0; s.itemOn.set(roll ? 'on roll' : c.item ? 'on' : ''); s.disc.set(roll ? '' : c.item ?? ''); s.n.set(!roll && c.item && c.itemCount > 1 ? `×${c.itemCount}` : '');
    s.driftOn.set(c.drift ? 'on' : ''); if (c.drift) for (let i = 0; i < 3; i++) this.bars[i].set(Math.round(clamp(c.driftCharge - i, 0, 1) * 40) / 40);
    const t = race.time, gap = Math.round(Math.abs(c.progress - o.progress)); s.warnOn.set(c.threat > 0 && c.threat < 2.5 ? 'on' : ''); if (c.threat > 0) s.warn.set('Incoming');
    s.say.set(c.finished ? `${c.rank}${ordinal(c.rank)}<small>${o.finished ? '' : 'Waiting for the other player'}</small>` : c.wrongWay ? 'Wrong way' : race.phase === 'countdown' ? `${Math.min(3, Math.ceil(-t))}<small>${help}</small>` : t >= 0 && t < 1 ? 'Go' : c.lap === race.laps && race.laps > 1 && c.progress - (race.laps - 1) * race.track.length < 220 ? `Final lap<small>${gap < 9 ? 'Side by side' : `${gap} m ${c.progress > o.progress ? 'ahead of' : 'behind'} the other player`}</small>` : '');
  }
}
class DuoHud {
  private el = document.createElement('div'); private halves = [new Half(0), new Half(1)];
  constructor(root: HTMLElement) {
    if (!document.getElementById('duo-css')) { const s = document.createElement('style'); s.id = 'duo-css'; s.textContent = CSS; document.head.append(s); }
    this.el.className = 'agp duo'; const cut = document.createElement('div'); cut.className = 'cut'; this.el.append(...this.halves.map((h) => h.el), cut); root.prepend(this.el);
    // same theme colours as the interface
    const ui = root.querySelector<HTMLElement>('.agp:not(.duo)'); if (ui) this.el.style.cssText = ui.style.cssText;
  }
  show(on: boolean) { this.el.classList.toggle('on', on); }
  /** Behind a menu only the dividing line stays. */
  quiet(v: boolean) { if (v !== this.hushed) { this.hushed = v; this.el.classList.toggle('quiet', v); } } private hushed = false;
  layout(side: boolean) { this.el.classList.toggle('side', side); this.el.classList.toggle('stack', !side); }
  update(race: Race, mph: boolean, help: [string, string] | null) { const [a, b] = race.cars; this.halves[0].update(race, a, b, mph, help?.[0] ?? ''); this.halves[1].update(race, b, a, mph, help?.[1] ?? ''); }
  dispose() { this.el.remove(); }
}
