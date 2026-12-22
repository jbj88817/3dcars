/** The whole interface: menus, HUD, touch controls. One overlay element, one view per screen, no framework. */
import '@fontsource/special-gothic-expanded-one/latin-400.css';
import '@fontsource/special-gothic-condensed-one/latin-400.css';
import '@fontsource-variable/special-gothic/standard.css';
import './styles/base.css';
import './styles/menus.css';
import './styles/hud.css';
import type { AppApi, GameUI, RaceState, Screen, TrackDef } from '../core/types';
import { DeviceWatch, syncKeys, watchLayout } from './device';
import { Hud } from './hud';
import { installFavicon } from './logo';
import { Nav } from './nav';
import { applyTheme, themeOf } from './theme';
import { splitView } from './split';
import { TouchControls } from './touch';
import type { Ctx, View } from './view';
import { frontView, menuView, modeView } from './screens/front';
import { garageView } from './screens/garage';
import { loadingView, tracksView } from './screens/tracks';
import { settingsView } from './screens/settings';
import { pauseView, photoView } from './screens/pause';
import { podiumView, resultsView } from './screens/results';
import { revealView } from './screens/reveal';

export { touchInput } from './touch';

export function createUI(root: HTMLElement, app: AppApi): GameUI {
  const ui = document.createElement('div');
  ui.className = 'agp';
  root.append(ui);
  installFavicon();
  const nav = new Nav(app.bus);
  const device = new DeviceWatch(ui, () => syncTouch());
  let cur: View | null = null, screen: Screen | null = null, lock = 0, shownTheme = '', backing = false, reduced = false, scene: TrackDef | null = null, entered: RaceState | null = null;

  const cx: Ctx = {
    app, nav, device, root: ui, toRace: false, unlocks: [], reveal: null, before: { lap: false, total: false },
    leaveVia(label, toRace, then) {
      if (!cx.unlocks.length) { then(); return; }
      cx.reveal = { items: cx.unlocks, label, toRace, then }; cx.unlocks = []; cx.go('garage');
    },
    refresh() { if (screen) api.show(screen); },
    go(s) { if (!backing) app.bus.emit('uiSelect', {}); app.go(s); },
    back() { cur?.back?.(); },
    denied() { app.bus.emit('uiDenied', {}); },
    select() { app.bus.emit('uiSelect', {}); },
    theme(def) { const t = themeOf(def); if (t.accent + t.ink === shownTheme) return; shownTheme = t.accent + t.ink; applyTheme(ui, t); },
    track: (id = app.setup.trackId): TrackDef | undefined => app.tracks.find((t) => t.id === id) ?? app.tracks[0],
  };
  cx.theme(cx.track());
  syncKeys(ui, app.keys); watchLayout(ui);

  const touch = new TouchControls(() => app.go('pause'));
  const hud = new Hud(app);
  const hudView: View = { el: hud.el, enter() { cx.theme(app.race?.track.def ?? cx.track()); hud.bind(app.race); return null; }, update: (dt) => hud.update(dt), back() { app.go('pause'); } };

  // Views are built the first time they are needed, so boot stays light.
  const front = frontView(cx);
  const make: Record<Screen, () => View> = {
    boot: () => front, title: () => front, menu: () => menuView(cx), mode: () => modeView(cx), garage: () => garageView(cx), tracks: () => tracksView(cx),
    settings: () => settingsView(cx), loading: () => loadingView(cx), race: () => hudView, pause: () => pauseView(cx), photo: () => photoView(cx), results: () => resultsView(cx), podium: () => podiumView(cx),
  };
  // Two screens have a second face: a race for two people, and the garage while a new paint is unveiled.
  const extra = { split: () => splitView(cx), reveal: () => revealView(cx) };
  type Key = Screen | keyof typeof extra;
  const face = (s: Screen): Key => (s === 'race' && app.race?.mode === 'versus' ? 'split' : s === 'garage' && cx.reveal ? 'reveal' : s);
  const views = new Map<Key, View>();
  const view = (k: Key) => { let v = views.get(k); if (!v) { v = k in extra ? extra[k as keyof typeof extra]() : make[k as Screen](); views.set(k, v); if (!v.el.isConnected) ui.append(v.el); } return v; };
  ui.append(touch.el);

  const syncTouch = () => {
    const on = screen === 'race' && device.kind === 'touch' && !device.usedKeyboard;
    ui.classList.toggle('touching', on);
    touch.setActive(on);
  };

  ui.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (a === 'ok') nav.ok(); else if (a === 'back') doBack(); else if (a === 'alt') cur?.alt?.();
  });
  const doBack = () => { if (!cur?.back) return; const was = screen; backing = true; cur.back(); backing = false; if (screen !== was) app.bus.emit('uiBack', {}); };
  // Tab is the "alt" key; stop the browser from moving its own focus out of the game.
  addEventListener('keydown', (e) => { if (e.key === 'Tab') e.preventDefault(); });

  const api: GameUI = {
    show(s) {
      const next = view(face(s));
      if (s === screen && next === cur) { cur?.enter(s, s); return; }
      const prev = screen, old = cur, race = app.race;
      // Was there anything to beat? Asked when a race starts, because afterwards the save already holds the new time.
      if (s === 'race' && race && race !== entered) { entered = race; const k = `${race.track.def.id}:${race.difficulty}`; cx.before = { lap: k in app.save.bestLap, total: k in app.save.bestTotal }; }
      screen = s; cur = next;
      ui.dataset.screen = s;
      if (s !== 'race' && s !== 'pause' && s !== 'settings' && s !== 'photo') ui.querySelector('.sp-cut.on')?.classList.remove('on'); // a race for two that was left from the pause menu
      old?.leave?.(s);
      if (old !== next) {
        nav.leave();
        old?.el.classList.remove('in');
        if (old) { const o = old.el; o.classList.add('out'); window.setTimeout(() => o.classList.remove('out'), s === 'race' ? 520 : 200); }
        next.el.classList.remove('out');
        next.el.classList.add('in');
      }
      const start = next.enter(prev, s);
      if (s !== 'race' && s !== 'loading' && s !== 'boot') nav.enter(next.el, start);
      // Enter also fires items, so the two screens that follow a race wait until the player has seen them.
      lock = performance.now() + (s === 'results' || s === 'podium' ? 900 : 140);
      syncTouch();
    },
    update(dt) {
      device.poll();
      const calm = !!app.save.settings.reduceFlash;
      if (calm !== reduced) { reduced = calm; ui.classList.toggle('reduce', calm); }
      // Over the running demo race the interface wears the colours of the place that is on screen.
      if (screen === 'title' || screen === 'menu' || screen === 'mode') { const def = app.race?.track.def; if (def && def !== scene) { scene = def; cx.theme(def); } }
      else scene = null;
      cur?.update?.(dt);
    },
    nav(a) {
      // A key press that changed the screen must not also act on the new one.
      if (performance.now() < lock || !cur || screen === 'race' || screen === 'loading' || screen === 'boot') return;
      if (a === 'back') doBack();
      else if (a === 'alt') cur.alt?.();
      else if (a === 'ok') nav.ok();
      else nav.move(a);
    },
  };
  return api;
}
