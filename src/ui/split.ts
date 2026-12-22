/** Split screen: a race HUD per player, one shared map on the dividing line, and the only number that matters between two friends: the gap. */
import type { RaceState } from '../core/types';
import { Num, esc, tpl } from './dom';
import { glyphSet, keycaps } from './device';
import { Hud } from './hud';
import { MiniMap, chipColor } from './minimap';
import type { Ctx, View } from './view';

const STEP = 20; // metres between timing points
const UP = '<svg class="arr" viewBox="0 0 16 16"><path d="M3 10.5L8 5.5l5 5"/></svg>', DOWN = '<svg class="arr" viewBox="0 0 16 16"><path d="M3 5.5l5 5 5-5"/></svg>';
const LEFT = '<svg class="arr" viewBox="0 0 16 16"><path d="M10.5 3L5.5 8l5 5"/></svg>', RIGHT = '<svg class="arr" viewBox="0 0 16 16"><path d="M5.5 3l5 5-5 5"/></svg>';

/** Which controls belong to a seat, as keycaps. `name` comes from the input module. */
function controls(name: string, seat: number): string {
  const row = (a: string, b: string, c: string) => `<span>${a} Drive</span><span>${b} Drift</span><span>${c} Item</span>`;
  if (/gamepad/i.test(name)) return `<b>${esc(name)}</b>` + row(glyphSet('accel')[1] + glyphSet('steer')[1], glyphSet('drift')[1], glyphSet('item')[1]);
  if (/^keyboard$/i.test(name)) return row(keycaps('W', 'A', 'S', 'D'), keycaps('Shift'), keycaps('E'));
  return seat ? row(keycaps(UP, LEFT, DOWN, RIGHT), keycaps('Right Shift'), keycaps('Enter')) : row(keycaps('W', 'A', 'S', 'D'), keycaps('Space'), keycaps('E'));
}

export function splitView(cx: Ctx): View {
  const { app } = cx, huds = [new Hud(app, 0), new Hud(app, 1)];
  const { el, r } = tpl('<section class="scr split" aria-label="Race, two players"><div class="sp-map" data-r="map"><canvas></canvas></div></section>');
  el.prepend(huds[0].el, huds[1].el);
  const map = new MiniMap(r.map), cut = document.createElement('i');
  cut.className = 'sp-cut'; cx.root.prepend(cut);
  let race: RaceState | null = null, stamps: Float32Array[] = [], at = [0, 0], sized = false, clock = 0, tint: string[] = [], help = false, side = true;
  const fade = new Num(r.map, 'opacity', 0.05);
  addEventListener('resize', () => { sized = false; });
  const layout = () => {
    side = innerWidth > innerHeight * 1.25;
    for (const e of [el, cut]) { e.classList.toggle('side', side); e.classList.toggle('stack', !side); }
  };
  const bind = (rc: RaceState) => {
    race = rc; at = [-1, -1]; clock = 0; sized = false; help = false;
    const n = Math.ceil((rc.track.length * (rc.laps + 1)) / STEP) + 8;
    stamps = [new Float32Array(n).fill(-1), new Float32Array(n).fill(-1)];
    tint = [chipColor(rc.cars[0]), chipColor(rc.cars[1])];
  };
  /** Seconds between the two, read at the last timing point the one behind has passed. */
  const gap = (rc: RaceState, dt: number) => {
    const a = rc.cars[0], b = rc.cars[1];
    for (let i = 0; i < 2; i++) { const c = rc.cars[i], k = Math.floor(c.progress / STEP); if (!c.finished && k > at[i] && k >= 0 && k < stamps[i].length) { for (let j = Math.max(at[i] + 1, k - 6); j <= k; j++) stamps[i][j] = rc.time; at[i] = k; } }
    if ((clock -= dt) > 0) return;
    clock = 0.25;
    for (let i = 0; i < 2; i++) {
      const me = i ? b : a, o = i ? a : b, name = esc(o.info.name);
      if (me.finished) { huds[i].setRival(o.finished ? '' : `<b>${name}</b><span>still racing</span>`, true); continue; }
      if (rc.phase !== 'racing' && rc.phase !== 'finished' || rc.time < 2) { huds[i].setRival('', false); continue; }
      const ahead = o.finished ? false : me.progress >= o.progress, back = ahead ? 1 - i : i, front = 1 - back, k = at[back];
      const t = o.finished ? NaN : k >= 0 && stamps[front][k] >= 0 ? stamps[back][k] - stamps[front][k] : 0;
      huds[i].setRival(Number.isNaN(t) ? `<b>${name}</b><span>is home</span>` : `<b class="num">${Math.max(0, t).toFixed(1)} s</b><span>${ahead ? 'ahead of' : 'behind'} ${name}</span>`, ahead);
    }
  };
  return {
    el,
    enter() {
      cx.theme(app.race?.track.def ?? cx.track());
      layout(); cut.classList.add('on');
      if (app.race && app.race !== race) bind(app.race);
      huds.forEach((h) => h.bind(app.race));
      return null;
    },
    leave(next) { if (next !== 'pause' && next !== 'settings') cut.classList.remove('on'); },
    back() { app.go('pause'); },
    update(dt) {
      const rc = app.race;
      if (!rc || rc.mode !== 'versus') return;
      if (rc !== race) bind(rc);
      if (!sized) { layout(); sized = true; huds.forEach((h) => { h.bind(rc); h.resize(); }); map.size(rc, huds[0].colours); }
      huds[0].update(dt); huds[1].update(dt);
      const show = rc.phase === 'countdown' || rc.time < 3.5;
      if (show !== help) { help = show; const s = app.seats?.() ?? ['Keyboard', 'Gamepad']; huds.forEach((h, i) => h.setHelp(show ? controls(s[i], i) : null)); }
      gap(rc, dt);
      fade.set(rc.cars[0].finished && rc.cars[1].finished ? 0 : 1);
      map.draw(rc, [0, 1], tint);
    },
  };
}
