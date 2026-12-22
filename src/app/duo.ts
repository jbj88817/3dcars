/**
 * Two people on one screen (mode `versus`). Car 0 and car 1 each get a camera, a frame and frame effects (their displays are in src/ui/split.ts, which uses the same rule for side by side or stacked).
 * The engine keeps history, look and reflections per view (`setViews`, `useView`), so both halves run the normal pipeline, one tier down:
 * the pixels are the same as for one player, but scenery, shadows and reflections are drawn twice.
 */
import * as THREE from 'three';
import type { FrameFx, Look, Quality, RenderEngine, Settings, ViewRect } from '../core/types';
import { damp } from '../core/math';
import type { Race } from '../sim/race';
import type { Car } from '../sim/vehicle';
import { CameraRig, type RigSettings } from './camera';
import { ClearView } from './clearview';
import type { TrackStage } from './stage';

export const newFx = (): FrameFx => ({ speedFx: 0, boost: 0, flash: 0, flashColor: '#ffffff', fade: 1, glitch: 0, focus: null, dof: { enabled: false, focusDistance: 10, aperture: 0 }, motionBlur: 0, exposureBias: 0, filter: null });

const TIER: Record<Quality, Quality> = { low: 'low', medium: 'low', high: 'medium', ultra: 'high' };

export class Duo {
  readonly rig: CameraRig; readonly fx = newFx(); readonly view = new ClearView();
  private lookBuf: Look | null; private rects: [ViewRect, ViewRect] = [{ x: 0, y: 0, w: 1, h: 1 }, { x: 0, y: 0, w: 1, h: 1 }];
  active = false; endT = 0;

  constructor(private engine: RenderEngine, private stage: TrackStage, private race: Race, seed: number) {
    this.rig = new CameraRig(stage.track, seed + 1); this.lookBuf = stage.env.lookAt ? structuredClone(stage.env.look) : null;
  }

  /** Split on or off. `quality` is what the player chose for one view. */
  show(on: boolean, quality: Quality) {
    if (on === this.active) return; this.active = on;
    if (!on) this.engine.setViews?.(null); this.engine.setQuality(on ? TIER[quality] : quality);
  }

  /** Wide windows split left and right, tall ones top and bottom. */
  resize(w: number, h: number, dpr: number, one: THREE.PerspectiveCamera) {
    const side = w > h * 1.25, W = Math.round(w * dpr), H = Math.round(h * dpr), gap = Math.max(2, Math.round(2 * dpr)), hw = (W - gap) >> 1, hh = (H - gap) >> 1;
    this.rects = side ? [{ x: 0, y: 0, w: hw, h: H }, { x: W - hw, y: 0, w: hw, h: H }] : [{ x: 0, y: H - hh, w: W, h: hh }, { x: 0, y: 0, w: W, h: hh }];
    const r = this.rects[0]; this.rects.forEach((q, i) => { q.focus = this.stage.visuals[i]?.group; }); this.engine.setViews?.(this.rects); this.engine.resize(W, H, 1);
    for (const c of [one, this.rig.state.camera]) { c.aspect = r.w / r.h; c.updateProjectionMatrix(); }
  }

  update(dt: number, set: RigSettings, st: Settings) {
    const c = this.race.cars[1], fx = this.fx, rig = this.rig; rig.update(dt, this.race, 1, set);
    fx.speedFx = rig.state.speedFx; fx.boost += (c.boostVis - fx.boost) * damp(10, dt); fx.flash *= Math.exp(-dt * 9); fx.focus = rig.state.focus;
    fx.glitch = Math.max(c.empTime > 0 ? 0.35 * (st.reduceFlash ? 0.3 : 1) : 0, fx.glitch * Math.exp(-dt * 3.5));
  }

  /** Call after the stage has been updated for camera one. */
  draw(one: THREE.PerspectiveCamera, fx1: FrameFx, dt: number, time: number) {
    const { engine, stage, race } = this, two = this.rig.state.camera, R = engine.renderer, [a, b] = this.rects, plain = !engine.setViews;
    if (plain) R.setViewport(a.x, a.y, a.w, a.h); engine.useView?.(0); engine.render(one, fx1, dt, time);
    // the same instant again, seen by the second player: scenery, effects and see-through cars follow the camera, nothing advances
    engine.useView?.(1); for (let i = 0; i < stage.visuals.length; i++) { const c = race.cars[i], v = stage.visuals[i]; v.group.visible = !(c.respawnTime > 0 && c.respawnStage === 1 && c.h < -40); }
    this.view.update(dt, race.cars, stage.visuals, 1, two, this.rig.mode); this.view.hide(stage.visuals);
    if (this.lookBuf && stage.env.lookAt) engine.setLook(stage.env.lookAt(stage.track.project(two.position, race.cars[1].s).s, this.lookBuf)); else engine.setLook(stage.env.look);
    engine.updateReflections(race.cars[1].pos);
    try { stage.env.update(0, time, two, race); stage.vfx?.update(0, time, two); } catch (e) { console.error('second view:', e); }
    this.fx.fade = fx1.fade; this.fx.motionBlur = fx1.motionBlur;
    if (plain) R.setViewport(b.x, b.y, b.w, b.h); engine.render(two, this.fx, dt, time); engine.useView?.(0);
    for (let i = 0; i < stage.visuals.length; i++) stage.visuals[i].group.visible = true;
  }

  dispose(quality: Quality) { this.show(false, quality); }
}
