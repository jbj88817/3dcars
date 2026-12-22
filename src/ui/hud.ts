/** Race HUD. Reads RaceState every frame, listens to the bus for moments. Nothing here writes to the sim. */
import type { AppApi, BoostKind, GameEvents, ItemId, RaceState, ThreatKind, VehicleState } from '../core/types';
import { Flag, Num, Txt, clamp, esc, fmtClock, fmtDelta, fmtTime, kick, ordinal, tpl } from './dom';
import { glyph } from './device';
import { CHEV, ITEMS, ITEM_IDS, PHOTON, UTURN, itemDisc, itemMark, medalName, medalSVG } from './icons';
import { driverColours } from './colours';
import { MiniMap } from './minimap';
import { store } from './store';
import { THREAT_LEAD, THREAT_TEXT, ThreatWatch } from './threat';
import { touchInput } from './touch';
import { trackKm } from './trackmap';
import { DIFF, MODE_NAME, medalTimes, trackName } from './view';

const SPLITS = 48;
const GAP_STEP = 25; // metres between timing points
const BOOST_NAME: Partial<Record<BoostKind, string>> = {
  drift1: 'Glow', drift2: 'Flare', drift3: 'Afterglow', slip: 'Slingshot', trick: 'Trick boost', start: 'Perfect start',
};

interface Row { el: HTMLElement; gap: Txt; code: Txt; chip: HTMLElement; car: number; rank: number }
interface Msg { html: string; cls: string; ms: number; pri: number }
interface Hint { id: string; html: () => string; now?: boolean; when: (v: VehicleState, r: RaceState) => boolean }

export class Hud {
  readonly el: HTMLElement;
  private r;
  private off: (() => void)[] = [];
  private race: RaceState | null = null;
  private lap: Txt; private laps: Txt; private clock: Txt; private lapClock: Txt; private delta: Txt;
  private spd: Txt; private unit: Txt; private pos: Txt; private suf: Txt; private phot: Txt; private count: Txt; private threatT: Txt;
  private rows: Row[] = []; private medals: number[] = []; private intro = false;
  private fShow: Record<string, Flag> = {};
  private driftFill: Num[]; private slip: Num; private statusArc: Num; private boostBar: Num; private threatPos: Num; private threatClose: Num; private threatGlow: Num; private threatWave: Num;
  private frame = 0;
  private lastSpd = -1; private lastPos = 0; private lastItem = ''; private lastPhot = -1; private lastTier = -1; private lastDir = 0; private lastLap = -1;
  private lapStart = 0; private lapN = 0;
  private cur = new Float32Array(SPLITS); private best: number[] | null = null; private bestT = Infinity; private splitI = -1;
  private pass: Float32Array = new Float32Array(0); private passI: Int32Array = new Int32Array(0); private gaps: Float32Array = new Float32Array(0);
  private gapClock = 0;
  private map: MiniMap; private mine = [0];
  private dialC: HTMLCanvasElement; private dialX: CanvasRenderingContext2D; private dialKey = -1;
  private col = { accent: '#fff', hot: '#fff', paper: '#fff', ink: '#000' };
  // announcements
  private msg: Msg | null = null; private msgT = 0; private queue: Msg[] = [];
  private callT = 0; private passT = 0;
  private wrong = false; private respawning = false;
  // hints
  private hints: Hint[]; private hint: Hint | null = null; private hintT = 0; private throttleT = 0;
  private medalNext = -1;

  /** In split screen every player has a HUD of their own: `seat` is their car and `half` leaves out what does not fit or is shared. */
  private me = 0; private solo = false; readonly half: boolean;
  constructor(private app: AppApi, private seat = -1) {
    this.half = seat >= 0;
    const { el, r } = tpl(`<section class="${this.half ? 'hud half' : 'scr hud'}" data-seat="${seat}" aria-label="Race">
<i class="scrim s-tl"></i><i class="scrim s-tr"></i><i class="scrim s-bl"></i><i class="scrim s-br"></i>
${this.half ? '<div class="h-who"><i data-r="whoC"></i><b data-r="who"></b></div>' : ''}<div class="h-time"><div class="h-lap"><span class="lab">Lap</span><span class="num big"><b data-r="lap">1</b><i data-r="laps"></i></span></div>
<div class="h-clocks" data-r="clocks"><span class="lab">Race</span><span class="num" data-r="clock"></span><span class="lab">This lap</span><span class="num" data-r="lapClock"></span><span class="num h-delta" data-r="delta"></span></div></div>
<div class="tower" data-r="tower"><div class="tw-n num" data-r="towerN"></div><div class="tw-rows" data-r="towerR"></div></div>
<div class="targets" data-r="targets"></div>
<div class="h-pos"><div class="pos-c"><span class="pos-n" data-r="pos"></span></div><span class="pos-s" data-r="suf"></span><span class="pos-g" data-r="rival"></span><span class="pos-p" data-r="passed"></span></div>
<div class="h-map" data-r="map"><canvas></canvas></div>
<div class="h-lane" data-r="lane" aria-live="polite"></div>
<div class="h-feed" data-r="feed"></div>
<div class="h-lights" data-r="lights">${[3, 2, 1].map((n) => `<span class="lt" data-n="${n}"><b class="num">${n}</b></span>`).join('')}<span class="lt-go">Go</span><i class="lt-line"></i></div>
<div class="h-car"><div class="h-fol" data-r="follow"><div class="h-call" data-r="call"></div>
<div class="h-drift" data-r="drift"><i><b data-r="d0"></b></i><i><b data-r="d1"></b></i><i><b data-r="d2"></b></i></div>
<div class="h-slip" data-r="slipBox"><span>Slipstream</span><i><b data-r="slip"></b></i></div></div>
<div class="h-hint" data-r="hint"></div></div>
<div class="h-threat" data-r="threat"><i class="th-glow" data-r="thGlow"></i><i class="th-wave" data-r="thWave"></i><div class="th-box" data-r="thBox"><i class="th-l"></i><i class="th-r"></i><span class="th-m" data-r="thMark">${CHEV('u')}</span></div><div class="th-t"><span class="th-i" data-r="thIcon"></span><b data-r="thName"></b><span class="num" data-r="thTime"></span></div></div>
<div class="h-item" data-r="item"><svg class="it-ring" viewBox="0 0 100 100"><circle class="it-bg" cx="50" cy="50" r="46"/><circle class="it-st" data-r="status" cx="50" cy="50" r="46" pathLength="100"/></svg>
<div class="it-win"><div class="it-drum">${[...ITEM_IDS, ITEM_IDS[0]].map(itemDisc).join('')}</div><div class="it-cur" data-r="itemCur"></div></div><b class="it-n num" data-r="count"></b><span class="it-k" data-r="itemKey">${glyph('item')}</span></div>
<div class="h-speed"><canvas></canvas><div class="sp-n num" data-r="spd">0</div><div class="sp-u" data-r="unit"></div><i class="sp-b"><b data-r="boost"></b></i>
<div class="sp-p" data-r="photBox">${PHOTON}<b class="num" data-r="phot">0</b><span class="pips">${'<i></i>'.repeat(10)}</span></div></div>
<div class="h-help" data-r="help"></div>
<div class="h-intro"><p data-r="inEv"></p><h2 data-r="inName"></h2><i class="in-l"></i><p class="in-s" data-r="inSub"></p><p class="in-k"><span class="kb-only">${glyph('ok')} Skip</span><span class="pad-only">${glyph('ok')} Skip</span></p></div>
<div class="h-fin" data-r="fin"></div>
<div class="h-fps num" data-r="fps"></div>
</section>`);
    this.el = el; this.r = r;
    this.lap = new Txt(r.lap, '1'); this.laps = new Txt(r.laps); this.clock = new Txt(r.clock); this.lapClock = new Txt(r.lapClock); this.delta = new Txt(r.delta);
    this.spd = new Txt(r.spd, '0'); this.unit = new Txt(r.unit); this.pos = new Txt(r.pos); this.suf = new Txt(r.suf); this.phot = new Txt(r.phot, '0'); this.count = new Txt(r.count); this.threatT = new Txt(r.thTime);
    this.fps = new Txt(r.fps);
    this.driftFill = [r.d0, r.d1, r.d2].map((e) => new Num(e, 'transform', 0.02, (v) => `scaleX(${v})`));
    this.slip = new Num(r.slip, 'transform', 0.02, (v) => `scaleX(${v})`);
    this.boostBar = new Num(r.boost, 'transform', 0.02, (v) => `scaleX(${v})`);
    this.statusArc = new Num(r.status, 'stroke-dashoffset', 0.5);
    this.threatPos = new Num(r.thMark, 'transform', 0.1, (v) => `translateX(${v}rem)`);
    this.threatClose = new Num(r.thBox, '--gap', 0.1, (v) => `${v}rem`);
    this.threatGlow = new Num(r.thGlow, 'opacity', 0.05);
    this.threatWave = new Num(r.thWave, 'transform', 0.1, (v) => `translateY(${v}rem)`);
    for (const k of ['drift', 'slipBox', 'threat', 'item', 'photBox', 'tower', 'targets', 'fps', 'lights']) this.fShow[k] = new Flag(r[k], 'on');
    this.fRoll = new Flag(r.item, 'roll'); this.fHave = new Flag(r.item, 'have'); this.fStatus = new Flag(r.item, 'status');
    this.fFirst = new Flag(r.clocks, 'first'); this.fEmp = new Flag(el, 'emp'); this.fDone = new Flag(el, 'done'); this.fNeg = new Flag(r.delta, 'neg'); this.fPos = new Flag(r.delta, 'pos');
    this.map = new MiniMap(r.map);
    this.dialC = el.querySelector('.h-speed canvas')!; this.dialX = this.dialC.getContext('2d')!;
    this.pips = [...el.querySelectorAll<HTMLElement>('.pips i')];
    // One line at a time, only when it can be used right now, never again once it has been done. The order is the priority.
    const say = (keys: () => string, thumbs: string) => () => `<span class="hk">${keys()}</span><span class="ht">${thumbs}</span>`;
    this.hints = [
      { id: 'start', html: say(() => `Hold ${glyph('accel')} right after the third light`, ''), when: (_v, rc) => rc.phase === 'countdown' && !touchInput.active },
      { id: 'steer', html: say(() => '', 'Drag on the left to steer. The car accelerates by itself.'), when: (v, rc) => touchInput.active && rc.phase === 'racing' && rc.time < 14 && touchInput.steer === 0 && v.speed > 5 },
      { id: 'accel', html: say(() => `${glyph('accel')} Accelerate ${glyph('steer')} Steer`, ''), when: (v, rc) => !touchInput.active && rc.phase === 'racing' && v.speed < 12 && rc.time > 1.2 && rc.time < 14 },
      { id: 'release', now: true, html: say(() => `Let go of ${glyph('drift')} to boost`, 'Let go of Drift to boost'), when: (v) => v.drift !== 0 && v.driftCharge >= 1 },
      { id: 'drift', html: say(() => `Steer and hold ${glyph('drift')} to drift`, 'Steer and hold Drift'), when: (v, rc) => rc.phase === 'racing' && rc.time > 5 && v.drift === 0 && v.grounded && v.speed > 35 && this.corner(v, rc) },
      { id: 'item', html: say(() => `${glyph('item')} Use your item`, 'Tap the item to use it'), when: (v) => v.item != null && v.itemRoll <= 0 },
      { id: 'trick', now: true, html: say(() => `In the air: tap ${glyph('drift')} with a direction`, 'In the air: tap Drift while steering'), when: (v, rc) => store.known('release') && (v.canTrick ?? (!v.grounded && v.trick === 0 && v.airTime > 0.15 && v.airTime < 0.9 && v.h > 0.4 && rc.time - this.jumped < 1)) },
    ];
    addEventListener('resize', () => { this.sized = false; });
  }
  private fps: Txt; private pips: HTMLElement[];
  private fRoll: Flag; private fHave: Flag; private fStatus: Flag; private fEmp: Flag; private fFirst: Flag; private fDone: Flag; private fNeg: Flag; private fPos: Flag;
  private sized = false;

  /** Called when the race screen appears, and again whenever app.race changed identity. */
  bind(race: RaceState | null) {
    if (race === this.race) return;
    this.off.forEach((f) => f()); this.off = [];
    this.race = race;
    if (!race) return;
    const cs = getComputedStyle(this.el), g = (n: string) => cs.getPropertyValue(n).trim();
    this.col = { accent: g('--accent') || '#fff', hot: g('--hot') || '#fff', paper: g('--paper') || '#fff', ink: g('--ink') || '#000' };
    const n = race.cars.length, bus = this.app.bus, me = this.me = this.half ? this.seat : race.playerIndex;
    this.mine = [me]; this.solo = race.mode === 'trial' || n < 2;
    if (this.half) { const c = race.cars[me]; this.r.who.textContent = c?.info.name ?? ''; if (c) this.r.whoC.style.background = driverColours(race)[me]; }
    this.lapStart = 0; this.lapN = 0; this.splitI = -1; this.cur.fill(0); this.lastPos = 0; this.lastItem = ''; this.lastLap = -1; this.lastPhot = -1; this.lastSpd = -1; this.dialKey = -1;
    this.wrong = false; this.respawning = false; this.msg = null; this.queue = []; this.hint = null; this.throttleT = 0; this.medalNext = -1;
    this.r.lane.replaceChildren(); this.r.feed.replaceChildren(); this.r.fin.replaceChildren(); this.r.fin.classList.remove('on'); this.r.hint.classList.remove('on'); this.r.call.replaceChildren(); this.r.passed.replaceChildren();
    this.r.lights.classList.remove('on', 'go'); this.r.lights.querySelectorAll('.lt').forEach((e) => e.classList.remove('lit'));
    this.fDone.set(false);
    this.laps.set(`/${race.laps}`); this.lap.set('1');
    this.unit.set(this.app.save.settings.units === 'mph' ? 'mph' : 'km/h');
    const saved = this.half ? undefined : store.trace(this.traceKey());
    this.best = saved?.p.length === SPLITS ? saved.p : null; this.bestT = saved?.t ?? Infinity;
    this.delta.set('');
    // timing points for real time gaps
    const pts = Math.ceil((race.track.length * (race.laps + 1)) / GAP_STEP) + 8;
    this.pass = new Float32Array(pts).fill(-1); this.passI = new Int32Array(n).fill(-1); this.gaps = new Float32Array(n);
    this.buildTower(race);
    this.sized = false;
    // The bus also carries the demo race that runs behind the menus: only listen to the race this display belongs to.
    const on = <K extends keyof GameEvents>(k: K, f: (e: GameEvents[K]) => void) => this.off.push(bus.on(k, (e) => { if (this.app.race === race) f(e); }));
    on('countdown', (e) => this.light(e.n));
    on('go', () => this.go());
    on('lap', (e) => { if (e.car === me) this.onLap(e.lap, e.time, e.best); });
    on('finalLap', (e) => { if (e.car === me) this.say({ html: `<b class="m-big">Final lap</b>`, cls: 'final', ms: 2400, pri: 2 }); });
    on('finish', (e) => { if (e.car === me) this.onFinish(e.rank, e.time); });
    on('rank', (e) => this.onRank(e.car, e.from, e.to));
    on('hit', (e) => this.onHit(e));
    on('boost', (e) => { if (e.car === me && BOOST_NAME[e.kind]) this.callout(BOOST_NAME[e.kind]!, e.kind); });
    on('nearMiss', (e) => { if (e.car === me) this.nearMiss(e.gap); });
    on('driftStart', (e) => { if (e.car === me) this.learned('drift'); });
    on('driftEnd', (e) => { if (e.car === me && e.tier > 0) this.learned('release'); });
    on('jump', (e) => { if (e.car === me) this.jumped = race.time; });
    on('trick', (e) => { if (e.car === me) this.learned('trick'); });
    on('itemReady', (e) => { if (e.car === me) kick(this.r.item, 'pop'); });
    on('itemUse', (e) => { if (e.car === me) { kick(this.r.item, 'fire'); this.learned('item'); } });
    on('photon', (e) => { if (e.car === me) kick(this.r.photBox, 'pop'); });
    if (!this.half) on('wrongWay', (e) => { this.wrong = e.on; });
    if (race.phase === 'countdown') this.fShow.lights.set(true);
    this.setIntro(race, race.phase === 'intro');
  }

  private traceKey() { return `${this.race!.track.def.id}:${this.race!.difficulty}`; }

  /** While the camera flies over the grid the instruments wait and a title card names the place. */
  private setIntro(race: RaceState, on: boolean) {
    this.intro = on;
    this.el.classList.toggle('intro', on);
    if (!on) return;
    const d = race.track.def, i = this.app.tracks.findIndex((t) => t.id === d.id);
    this.r.inEv.textContent = `${race.mode === 'gp' ? `Grand Prix, round ${i + 1} of ${this.app.tracks.length}` : MODE_NAME[race.mode]}, ${DIFF[race.difficulty].name} class`;
    this.r.inName.textContent = trackName(d);
    this.r.inSub.innerHTML = `<span>${esc(d.subtitle)}</span><span><b class="num">${race.laps}</b> ${race.laps === 1 ? 'lap' : 'laps'}</span><span><b class="num">${trackKm(d)}</b></span>`;
  }

  // ───────── tower ─────────
  private buildTower(race: RaceState) {
    const trial = this.solo;
    this.fShow.tower.set(!trial && !this.half); this.fShow.targets.set(trial);
    this.rows = [];
    this.r.towerR.replaceChildren(); this.r.towerN.replaceChildren();
    this.el.classList.toggle('trial', trial);
    if (trial) {
      const m = medalTimes(race.track.def, race.difficulty);
      this.medals = m;
      this.r.targets.innerHTML = [4, 3, 2, 1].map((l) => `<div class="tg" data-l="${l}">${medalSVG(l)}<span>${medalName(l)}</span><b class="num">${fmtTime(m[4 - l])}</b></div>`).join('');
      return;
    }
    if (!this.half) race.cars.forEach((c, i) => {
      const num = document.createElement('span'); num.textContent = String(i + 1); this.r.towerN.append(num);
      const { el, r } = tpl(`<div class="tw-row${c.info.isPlayer ? ' me' : ''}"><i data-r="chip"></i><b data-r="code"></b><span class="num" data-r="gap"></span></div>`);
      r.chip.style.background = driverColours(race)[i];
      this.r.towerR.append(el);
      const row: Row = { el, chip: r.chip, code: new Txt(r.code, c.info.code), gap: new Txt(r.gap), car: i, rank: 0 };
      this.rows.push(row);
      this.place(row, c.rank || i + 1, false);
    });
  }
  private place(row: Row, rank: number, animate: boolean) {
    if (row.rank === rank) return;
    if (animate && row.rank) kick(row.el, rank < row.rank ? 'up' : 'dn');
    row.rank = rank;
    row.el.style.transform = `translateY(calc(${rank - 1} * var(--rh)))`;
  }
  private updateGaps(race: RaceState, dt: number) {
    // Leader stamps each timing point; everyone else reads the stamp as they pass it. Same method as real timing loops.
    for (let i = 0; i < race.cars.length; i++) {
      const c = race.cars[i];
      if (c.finished) continue;
      const k = Math.floor(c.progress / GAP_STEP);
      if (k > this.passI[i] && k >= 0 && k < this.pass.length) {
        this.passI[i] = k;
        if (this.pass[k] < 0) { this.pass[k] = race.time; this.gaps[i] = 0; } else this.gaps[i] = race.time - this.pass[k];
      }
    }
    this.gapClock -= dt;
    if (this.gapClock > 0) return;
    this.gapClock = 0.4;
    const lead = race.cars[race.order[0]];
    for (const row of this.rows) {
      const c = race.cars[row.car];
      if (c.finished) row.gap.set(c.rank === 1 ? fmtTime(c.finishTime) : lead?.finished ? '+' + (c.finishTime - lead.finishTime).toFixed(2) : 'Finished');
      else if (row.rank === 1) row.gap.set(race.time > 0 ? 'Leader' : '');
      else row.gap.set(race.time > 1.5 ? '+' + this.gaps[row.car].toFixed(2) : '');
    }
  }

  // ───────── moments ─────────
  private light(n: number) {
    this.fShow.lights.set(true);
    this.r.lights.classList.remove('go');
    this.r.lights.querySelectorAll<HTMLElement>('.lt').forEach((e) => { if (+e.dataset.n! >= n) e.classList.add('lit'); else e.classList.remove('lit'); });
  }
  private go() {
    this.fShow.lights.set(true);
    this.r.lights.classList.add('go');
    this.learned('start');
    setTimeout(() => { this.fShow.lights.set(false); this.r.lights.classList.remove('go'); }, 1300);
  }
  private onLap(lap: number, time: number, best: boolean) {
    const race = this.race!;
    const ref = this.bestT;
    const d = isFinite(ref) ? time - ref : NaN;
    const total = race.laps;
    if (lap < total) {
      const tag = (best && lap > 1) || d < 0 ? '<span class="tag">Best lap</span>' : '';
      this.say({ html: `<span class="m-sub">Lap ${lap}</span><b class="num m-time">${fmtTime(time)}</b>${Number.isNaN(d) ? '' : `<span class="num m-delta ${d < 0 ? 'neg' : 'pos'}">${fmtDelta(d)}</span>`}${tag}`, cls: 'split', ms: 2800, pri: 1 });
    }
    if (!this.half && time < this.bestT && this.splitI > SPLITS * 0.8) {
      this.bestT = time; this.best = Array.from(this.cur, (v) => +v.toFixed(3));
      store.saveTrace(this.traceKey(), { t: time, p: this.best });
    }
  }
  private onRank(car: number, from: number, to: number) {
    const race = this.race!;
    if (race.phase !== 'racing' || race.time < 2.5 || this.solo) return;
    if (car !== this.me) return;
    // Who did we trade places with? The car that now sits where we were (or between).
    const other = race.cars[race.order[to < from ? Math.min(to, race.order.length - 1) : Math.max(0, to - 2)]];
    if (!other || other === race.cars[this.me]) return;
    const p = this.r.passed;
    p.innerHTML = `${CHEV(to < from ? 'u' : 'd')}<span>${esc(other.info.name)}</span>`;
    p.dataset.dir = to < from ? 'up' : 'dn';
    kick(p, 'on');
    this.passT = 1.8;
  }
  private onHit(e: GameEvents['hit']) {
    const race = this.race!, me = this.me;
    if (e.car !== me && e.by !== me) return;
    const who = (i: number) => (i === me ? 'You' : esc(race.cars[i]?.info.name ?? ''));
    const { el } = tpl(`<div class="fd ${e.car === me ? 'bad' : 'good'}${e.blocked ? ' blk' : ''}"><span>${who(e.by)}</span>${itemDisc(e.item)}<span>${who(e.car)}</span>${e.blocked ? '<em>blocked</em>' : ''}</div>`);
    this.r.feed.prepend(el);
    while (this.r.feed.children.length > 2) this.r.feed.lastElementChild!.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 2600);
    if (e.car === me && !e.blocked) kick(this.el, 'hurt');
  }
  private onFinish(rank: number, time: number) {
    const race = this.race!, trial = this.solo;
    this.msg = null; this.queue = []; this.r.lane.replaceChildren();
    this.fDone.set(true);
    this.setHint(null);
    const other = this.half ? race.cars[1 - this.me] : null;
    this.r.fin.innerHTML = `${other && !other.finished ? `<p class="fin-w">Waiting for ${esc(other.info.name)}</p>` : ''}<i class="fin-line"></i><div class="fin-t"><span class="fin-a">${trial ? 'Finished' : rank === 1 ? 'Winner' : 'Finished'}</span><span class="fin-b">${trial ? '' : `<b>${rank}</b><sup>${ordinal(rank)}</sup>`}<b class="num">${fmtTime(time)}</b></span></div>`;
    kick(this.r.fin, 'on');
  }
  private callout(text: string, kind: BoostKind) {
    const c = this.r.call;
    c.textContent = text; c.dataset.k = kind; kick(c, 'on'); this.callT = 1.1;
  }
  /** Side by side with a rival at speed: how close it was. Never over a boost that was just earned. */
  private nearMiss(gap: number) {
    if (this.nearT > 0 || this.hint || this.callT > 0.35 || this.race?.phase !== 'racing') return;
    const c = this.r.call, feet = this.app.save.settings.units === 'mph';
    c.innerHTML = `Near miss<b class="num">${feet ? Math.max(1, Math.round(gap * 3.281)) + ' ft' : Math.max(0.1, gap).toFixed(1) + ' m'}</b>`;
    c.dataset.k = 'near'; kick(c, 'on'); this.callT = 1; this.nearT = 2.4;
  }
  private nearT = 0;
  private say(m: Msg) {
    if (this.msg && m.pri < this.msg.pri) { this.queue.push(m); return; }
    if (this.msg && m.pri === this.msg.pri && this.msgT > 0.6 && m.cls !== this.msg.cls) { this.queue.push(m); return; }
    this.showMsg(m);
  }
  private showMsg(m: Msg | null) {
    const lane = this.r.lane, old = lane.lastElementChild;
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 220); }
    this.msg = m;
    if (!m) return;
    const { el } = tpl(`<div class="msg ${m.cls}"><div>${m.html}</div></div>`);
    lane.append(el);
    this.msgT = m.ms / 1000;
  }
  private updateLane(v: VehicleState, dt: number) {
    const wrong = this.wrong || v.wrongWay, resp = v.respawnTime > 0;
    if (wrong && this.msg?.cls !== 'wrong') this.showMsg({ html: `${UTURN}<b class="m-big">Wrong way</b>`, cls: 'wrong', ms: 1e9, pri: 9 });
    else if (!wrong && this.msg?.cls === 'wrong') this.showMsg(this.queue.shift() ?? null);
    else if (resp && !this.respawning && !wrong) this.showMsg({ html: '<b class="m-mid">Returning to track</b><i class="m-bar"></i>', cls: 'resp', ms: 1e9, pri: 5 });
    else if (!resp && this.msg?.cls === 'resp') this.showMsg(this.queue.shift() ?? null);
    this.respawning = resp;
    if (this.msg) { this.msgT -= dt; if (this.msgT <= 0) this.showMsg(this.queue.shift() ?? null); }
    if (this.callT > 0 && (this.callT -= dt) <= 0) this.r.call.classList.remove('on');
    if (this.nearT > 0) this.nearT -= dt;
    if (this.passT > 0 && (this.passT -= dt) <= 0) this.r.passed.classList.remove('on');
  }

  // ───────── first-race hints ─────────
  private learned(id: string) { if (this.half || this.race?.mode === 'attract') return; store.learn(id); if (this.hint?.id === id) this.setHint(null); }
  private setHint(h: Hint | null) {
    if (h === this.hint) return;
    this.hint = h; this.hintT = 0;
    if (h) this.r.hint.innerHTML = h.html();
    this.r.hint.classList.toggle('on', !!h);
  }
  /** A bend that asks for a drift is about a second away, or the player is already leaning into one. */
  private corner(v: VehicleState, rc: RaceState) {
    if (Math.abs(v.input.steer) > 0.3) return true;
    const t = rc.track;
    return t.line(t.wrap(v.s + v.speed * 1.1), v.topSpeed).speed < v.topSpeed * 0.9;
  }
  private updateHints(v: VehicleState, race: RaceState, dt: number) {
    if (race.phase === 'racing' && v.input.throttle > 0.5) { this.throttleT += dt; if (this.throttleT > 1 && v.speed > 12) this.learned('accel'); }
    if (touchInput.active && Math.abs(touchInput.steer) > 0.3) this.learned('steer');
    // Spinning, falling, dazed, going the wrong way or about to be hit: that is not the moment for advice.
    if (v.finished || this.resumeN || v.stunTime > 0 || v.empTime > 0 || v.respawnTime > 0 || v.wrongWay || this.threat.kind || (v.falling ?? v.h < -0.5) || (this.msg?.pri ?? 0) >= 2) { this.setHint(null); this.hintCool = Math.max(this.hintCool, 1.2); return; }
    if (this.hint) {
      this.hintT += dt;
      // The moment to let go is short, so that line may cut in.
      if (!this.hint.now) for (const h of this.hints) if (h.now && !store.known(h.id) && h.when(v, race)) { this.setHint(h); return; }
      if (this.hintT > 7 || (this.hintT > (this.hint.now ? 0.5 : 2.2) && !this.hint.when(v, race))) { store.showed(this.hint.id); this.setHint(null); this.hintCool = 2; }
      return;
    }
    if ((this.hintCool -= dt) > 0 && !(v.drift !== 0 && v.driftCharge >= 1)) return;
    for (const h of this.hints) if (!store.known(h.id) && h.when(v, race)) { this.setHint(h); return; }
  }
  private hintCool = 0; private jumped = -9;

  // ───────── per frame ─────────
  update(dt: number) {
    const race = this.app.race;
    if (race !== this.race) this.bind(race);
    if (!race) return;
    const v = race.cars[this.me];
    if (!v) return;
    if (!this.sized) this.size(race);
    if ((race.phase === 'intro') !== this.intro) this.setIntro(race, race.phase === 'intro');
    const f = this.frame++, s = this.app.save.settings;

    // clocks: race on even frames, lap on odd ones; two displays share the same four slots, so split screen writes no more text than one HUD
    const slot = this.half ? (f + this.seat * 2) & 3 : f & 1;
    const t = v.finished ? v.finishTime : Math.max(0, race.time);
    if (slot === 1) this.clock.set(fmtClock(t));
    else if (slot === (this.half ? 3 : 0)) {
      if (v.lapTimes.length !== this.lapN) { this.lapN = v.lapTimes.length; this.lapStart = 0; for (const l of v.lapTimes) this.lapStart += l; this.splitI = -1; this.cur.fill(0); }
      const lt = v.finished ? v.lapTimes[v.lapTimes.length - 1] ?? 0 : Math.max(0, race.time - this.lapStart);
      if (v.lap > 1) this.lapClock.set(fmtClock(lt));
      if (!v.finished && v.lap >= 1) this.updateDelta(v, race, lt);
    }
    const lap = clamp(v.lap, 1, race.laps);
    if (lap !== this.lastLap) { if (this.lastLap > 0) kick(this.r.lap, 'tick'); this.lastLap = lap; this.lap.set(String(lap)); this.fFirst.set(lap < 2); if (lap > 1) this.lapClock.set(fmtClock(0)); } // on lap one both clocks would say the same

    // speed
    const k = s.units === 'mph' ? 2.23694 : 3.6, sp = Math.max(0, Math.round(Math.abs(v.speed) * k));
    if (sp !== this.lastSpd) { this.lastSpd = sp; this.spd.set(String(sp)); }
    if (!(f & 63)) this.unit.set(s.units === 'mph' ? 'mph' : 'km/h');
    // Under thumbs there is no room for the dial: a number and a boost line instead.
    if (touchInput.active) this.boostBar.set(clamp(v.boostVis, 0, 1)); else this.drawDial(v);

    // position
    if (!this.solo && v.rank !== this.lastPos) {
      const up = v.rank < this.lastPos;
      if (this.lastPos) { this.r.pos.dataset.dir = up ? 'up' : 'dn'; kick(this.r.pos, 'roll'); }
      this.lastPos = v.rank; this.pos.set(String(v.rank)); this.suf.set(ordinal(v.rank));
    }
    if (this.rows.length) {
      for (const row of this.rows) this.place(row, race.cars[row.car].rank, race.phase !== 'countdown');
      this.updateGaps(race, dt);
    } else if (this.solo && !(f & 15)) this.updateTargets(race, t);

    // item
    const rolling = v.itemRoll > 0;
    this.fRoll.set(rolling);
    const it: ItemId | '' = rolling ? '' : v.item ?? '';
    if (it !== this.lastItem) { this.lastItem = it; if (it) this.r.itemCur.innerHTML = itemDisc(it); this.r.item.style.setProperty('--ic', it ? ITEMS[it].color : ''); }
    this.fHave.set(!!it);
    this.count.set(it && v.itemCount > 1 ? '×' + v.itemCount : '');
    const st = v.cometTime > 0 ? v.cometTime / 6 : v.shieldTime / 8;
    this.fStatus.set(st > 0);
    if (st > 0) { this.statusArc.set(100 - clamp(st, 0, 1) * 100); }

    // photons
    if (v.photons !== this.lastPhot) { this.lastPhot = v.photons; this.phot.set(String(v.photons)); this.pips.forEach((p, i) => p.classList.toggle('on', i < v.photons)); this.fShow.photBox.set(v.photons >= 10); }

    // drift charge, next to the car
    const drifting = v.drift !== 0;
    this.fShow.drift.set(drifting);
    if (drifting) {
      if (v.drift !== this.lastDir) { this.lastDir = v.drift; this.r.drift.dataset.dir = v.drift < 0 ? 'l' : 'r'; }
      const tier = Math.min(3, Math.floor(v.driftCharge));
      if (tier !== this.lastTier) { if (tier > this.lastTier && tier > 0) kick(this.r.drift, 'tier'); this.lastTier = tier; this.r.drift.dataset.t = String(tier); }
      for (let i = 0; i < 3; i++) this.driftFill[i].set(clamp(v.driftCharge - i, 0, 1));
    } else this.lastTier = -1;
    const slip = !drifting && !this.hint && v.slipstream > 0.08;
    this.fShow.slipBox.set(slip);
    if (slip) this.slip.set(clamp(v.slipstream, 0, 1));

    this.follow(dt, drifting || slip || this.callT > 0);
    this.updateThreat(v, f, dt);
    this.updateResume(race);
    this.fEmp.set(v.empTime > 0);
    this.updateLane(v, dt);
    if (!this.half) { if (race.mode !== 'attract') this.updateHints(v, race, dt); this.map.draw(race, this.mine); }
    this.fShow.fps.set(s.showFps);
    if (s.showFps && !(f % 20)) { const q = this.app.stats(); this.fps.set(`${q.fps.toFixed(0)} fps  ${q.gpuMs.toFixed(1)} ms  ${q.calls} calls  ${(q.tris / 1e6).toFixed(2)} M tris`); }
  }

  // The drift meter, slipstream and boost names ride under the rear bumper instead of the middle of the screen.
  private at = { x: 0, y: 0 }; private fx = 0; private fy = 0; private fOn = false; private vw = 1; private vh = 1; private rem = 10;
  private follow(dt: number, on: boolean) {
    if (!on) { this.fOn = false; return; }
    let x = 0, y = 0;
    if (!touchInput.active && this.app.carOnScreen?.(this.me, this.at)) {
      // Offsets from the resting place, kept clear of the position number, the item and the edge of the road ahead.
      x = clamp((this.at.x - 0.5) * this.vw, this.vw * -0.2, this.vw * 0.17);
      y = clamp(this.at.y * this.vh + 5.4 * this.rem - (this.vh - 12.4 * this.rem), this.vh * -0.24, 0.6 * this.rem);
    }
    // Snap when it appears, then glide; steps below a pixel and a half are camera shake, not movement.
    if (!this.fOn) { this.fOn = true; this.fx = x; this.fy = y; }
    else { const k = 1 - Math.exp(-dt * 13); if (Math.abs(x - this.fx) > 1.5) this.fx += (x - this.fx) * k; if (Math.abs(y - this.fy) > 1.5) this.fy += (y - this.fy) * k; }
    const q = `translate(${Math.round(this.fx * 2) / 2}px, ${Math.round(this.fy * 2) / 2}px)`;
    if (q !== this.fT) { this.fT = q; this.r.follow.style.transform = q; }
  }
  private fT = '';

  private updateDelta(v: VehicleState, race: RaceState, lt: number) {
    const tr = race.track, u = tr.wrap(v.s - tr.startS) / tr.length, i = Math.min(SPLITS - 1, Math.floor(u * SPLITS));
    if (i !== this.splitI + 1) return; // only when the next split line is crossed, never backwards
    this.splitI = i; this.cur[i] = lt;
    if (this.best && i > 0) { const d = lt - this.best[i]; this.delta.set(fmtDelta(d, 2)); this.fNeg.set(d < 0); this.fPos.set(d >= 0); }
  }
  private updateTargets(race: RaceState, t: number) {
    const m = this.medals;
    let next = 0;
    for (let i = 0; i < 4; i++) if (t < m[i]) { next = 4 - i; break; }
    if (next === this.medalNext) return;
    this.medalNext = next;
    this.r.targets.querySelectorAll<HTMLElement>('.tg').forEach((e) => { const l = +e.dataset.l!; e.classList.toggle('next', l === next); e.classList.toggle('gone', l > next); });
  }
  private threat = new ThreatWatch(); private threatK: ThreatKind | null = null; private threatHold = 0;
  private updateThreat(v: VehicleState, f: number, dt: number) {
    const w = this.threat; w.read(v);
    this.threatHold = w.kind ? 0.18 : this.threatHold - dt;
    const on = w.kind !== null || (this.threatHold > 0 && !v.finished);
    this.fShow.threat.set(on);
    if (!w.kind) return;
    if (w.kind !== this.threatK) { this.threatK = w.kind; this.r.threat.dataset.kind = w.kind; this.r.thIcon.innerHTML = itemMark(w.kind); this.r.thName.innerHTML = THREAT_TEXT[w.kind]; }
    const urgency = clamp(1 - w.time / THREAT_LEAD[w.kind], 0, 1);
    this.threatPos.set(clamp(w.side * 1.3, -13, 13));
    // A mine does not close in: the brackets are the width of the car, and the arrow leaves them once the line is clear.
    this.threatClose.set(w.kind === 'mine' ? 3 : 3.2 + (1 - urgency) * 12);
    this.threatWave.set((1 - urgency) * 15);
    if (f % 3 === 0) this.threatT.set(w.time.toFixed(1) + ' s');
    const pulse = this.app.save.settings.reduceFlash ? 1 : 0.7 + 0.3 * Math.sin(performance.now() * (0.006 + urgency * 0.022));
    this.threatGlow.set((0.25 + urgency * 0.75) * pulse);
  }

  /** Back from the pause menu: the same three lights count the player in before the world moves. */
  private resumeN = 0;
  private updateResume(race: RaceState) {
    const n = race.phase === 'racing' || race.phase === 'finished' ? Math.ceil(clamp(this.app.resumeIn ?? 0, 0, 3)) : 0;
    if (n === this.resumeN) return;
    this.resumeN = n; this.r.lights.classList.toggle('again', n > 0);
    if (n) this.light(n); else { this.fShow.lights.set(false); this.r.lights.querySelectorAll('.lt').forEach((e) => e.classList.remove('lit')); }
  }

  // ───────── split screen ─────────
  /** Called by the split view: distance to the other person, their name, and which controls this seat has. */
  setRival(text: string, ahead: boolean) { if (text !== this.rivalV) { this.rivalV = text; this.r.rival.innerHTML = text; this.r.rival.dataset.a = ahead ? '1' : ''; } }
  private rivalV = '';
  setHelp(html: string | null, item?: string) { if (html) this.r.help.innerHTML = html; if (item) this.r.itemKey.innerHTML = item; this.r.help.classList.toggle('on', !!html); }
  get colours() { return this.col; }
  resize() { this.sized = false; }

  // ───────── canvases ─────────
  private size(race: RaceState) {
    this.sized = true;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (!this.half) this.map.size(race, this.col);
    this.vw = this.el.clientWidth; this.vh = this.el.clientHeight; this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const d = this.dialC.getBoundingClientRect();
    this.dialC.width = Math.round(d.width * dpr); this.dialC.height = Math.round(d.height * dpr);
    this.dialKey = -1;
  }

  /** Speed as a chapter ring: ticks light up to the hand; the outer arc burns while boosting. */
  private drawDial(v: VehicleState) {
    const q = clamp(Math.abs(v.speed) / Math.max(40, v.topSpeed * 1.4), 0, 1), b = clamp(v.boostVis, 0, 1);
    const key = Math.round(q * 600) * 1000 + Math.round(b * 50);
    if (key === this.dialKey) return;
    this.dialKey = key;
    const x = this.dialX, W = this.dialC.width, H = this.dialC.height, cx = W / 2, cy = H * 0.56, R = W * 0.455;
    const A0 = Math.PI * 0.86, A1 = Math.PI * 2.14, N = 72, at = A0 + (A1 - A0) * q;
    x.clearRect(0, 0, W, H);
    x.lineCap = 'butt';
    for (let pass = 0; pass < 2; pass++) {
      x.beginPath();
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        if ((u <= q) !== (pass === 1)) continue;
        const a = A0 + (A1 - A0) * u, len = i % 12 === 0 ? 0.105 : i % 6 === 0 ? 0.075 : 0.045, c = Math.cos(a), s = Math.sin(a);
        x.moveTo(cx + c * R, cy + s * R); x.lineTo(cx + c * R * (1 - len), cy + s * R * (1 - len));
      }
      x.globalAlpha = pass ? 1 : 0.38; x.lineWidth = W * (pass ? 0.0085 : 0.005); x.strokeStyle = this.col.paper; x.stroke();
    }
    x.globalAlpha = 1;
    if (b > 0.02) {
      x.beginPath(); x.arc(cx, cy, R * 1.045, A0, at); x.lineWidth = W * 0.02 * (0.3 + b * 0.7); x.strokeStyle = this.col.accent; x.stroke();
      x.beginPath(); x.arc(cx, cy, R * 1.045, Math.max(A0, at - 0.5 * b), at); x.strokeStyle = this.col.hot; x.stroke();
    }
    const c = Math.cos(at), s = Math.sin(at);
    x.beginPath(); x.moveTo(cx + c * R * 0.8, cy + s * R * 0.8); x.lineTo(cx + c * R * 1.07, cy + s * R * 1.07);
    x.lineWidth = W * 0.016; x.strokeStyle = b > 0.02 ? this.col.hot : this.col.accent; x.stroke();
  }
}
