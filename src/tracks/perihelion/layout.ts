/** PERIHELION: the orbital finale. North (heading 0) faces the gas giant, east (heading 88) faces the star. A figure of eight: the asteroid run passes under the launch deck. */
import type { TrackDef } from '../../core/types';
import { TrackPen } from '../../sim/trackbuild';

const pen = new TrackPen({ p: [0, 300, 0], heading: 0 }, { w: 22 });
// ── launch deck, facing the giant ──
pen.straight(150).mark('start').straight(225).mark('edge');
// over the edge, 43 degrees down through the habitat ring
pen.straight(120, { climb: -46, slope: -0.92 }).mark('dive').straight(90, { climb: -83, slope: -0.92 }).mark('diveB').straight(170, { climb: -68, slope: 0 }).mark('floor');
pen.straight(30).mark('t1');
// ── the truss: long left, then right, left ──
pen.turn(-104, 150, { bank: 17, climb: 6 }).mark('t1x').straight(40);
pen.turn(48, 145, { bank: 13, climb: 8 }).mark('t2').turn(-60, 128, { bank: 14, climb: -6 }).mark('t2x');
pen.straight(95).mark('loopIn');
pen.loop({ r: 54, top: 0.62, shift: -30, w: 22 }).mark('loopOut');
// ── docking spindle ──
pen.straight(80).mark('tubeA').tubeIn(160, 52).mark('tubeB').turn(-22, 420, { bank: 0, climb: 14, ease: 0.5 }).mark('tubeC').tubeOut(160, 20).mark('tubeD');
// hard left, corkscrew, harder left
pen.straight(45, { climb: -4 }).turn(-64, 70, { bank: 15, climb: -8, ease: 0.6 }).mark('hardA').straight(70).mark('corkIn');
pen.corkscrew({ len: 280, r: 13, dir: 1 }).mark('corkOut').straight(60).mark('hardB');
pen.turn(-98, 58, { bank: 16, climb: -5, ease: 0.6 }).mark('hardBx');
// ── ribbon over the rings ──
pen.straight(90, { w: 25 }).mark('ribbonA').turn(36, 190, { bank: 9, climb: -10 }).turn(-60, 170, { bank: 10, climb: -4 }).turn(40, 190, { bank: 8, climb: 8 }).mark('ribbonB').straight(90, { w: 21, climb: 6 }).mark('rockA');
// ── the hollow asteroid ──
pen.straight(40).turn(44, 88, { bank: 11, ease: 0.7 }).turn(-62, 72, { bank: 12, climb: 6, ease: 0.75 }).mark('rockM').turn(30, 130, { bank: 5, climb: 6 }).mark('rockB');
// ── out from under the deck, between the sails, star ahead ──
pen.straight(190, { climb: 16, w: 24 }).mark('sailUp').straight(60, { climb: 3 });
pen.gap('sail', 84, 6).straight(60, { climb: -13, slope: -0.3 }).straight(84, { climb: -18, slope: -0.12 }).straight(54, { climb: -3, w: 24 }).mark('pipeA');
// ── outside of the coolant main ──
pen.straight(90, { w: 32, curl: -1 / 11.5 }).mark('pipeB').turn(-24, 300, { bank: 0, climb: 4 }).turn(30, 280, { bank: 0, climb: 6 }).mark('pipeC').straight(90, { w: 22, curl: 0 }).mark('pipeD');
// ── long banked climb inside the second ring, the avenue, one last drift back on to the deck ──
pen.straight(40).mark('ringA').turn(206, 225, { bank: 22, climb: 118, slope: 0.11, ease: 0.35 }).mark('ringB');
const last = 96, lastR = 74;
// where the last corner has to begin so that it ends on the deck's centreline
const probe = new TrackPen({ p: [0, 0, 0], heading: -last }, { w: 22 }); probe.turn(last, lastR, { ease: 0.6 });
pen.straight(120, { climb: 13, slope: 0.08 }).mark('avenue');
pen.to({ p: [-probe.p[0], 297, 46 - probe.p[2]], heading: -last, slope: 0.02 }, { tension: 1.1, maxBank: 9 }).mark('lastA');
pen.turn(last, lastR, { ease: 0.6, bank: 14, climb: 3 }).mark('lastB');
pen.close({ tension: 1 });

const a = (n: string, m = 0) => pen.at(n, m);
export const marks = pen.marks;
/** Sections with a solid deck; everything else is hard light. */
const deck = (from: number, to: number) => ({ kind: 'custom' as const, tag: 'deck', from, to });
export const def: TrackDef = {
  id: 'perihelion', name: 'PERIHELION', subtitle: 'Orbital finale, Station Aurea',
  blurb: 'A road of light threaded through a station the size of a city, close enough to a white-gold star to feel it.',
  laps: 3, difficulty: 3,
  theme: { primary: '#ffb547', secondary: '#4fb4ff', ink: '#07080b', paper: '#f6efe2' },
  nodes: pen.nodes, start: a('start'),
  zones: [
    { kind: 'grav', from: a('edge', -30), to: a('floor', 20) },
    { kind: 'grav', from: a('loopIn', -20), to: a('loopOut', 15) },
    { kind: 'grav', from: a('tubeA'), to: a('tubeD') },
    { kind: 'tunnel', from: a('tubeB', -20), to: a('tubeC', 20) },
    { kind: 'grav', from: a('corkIn', -10), to: a('corkOut', 10) },
    { kind: 'norail', from: a('ribbonA', -30), to: a('ribbonB', 10) },
    { kind: 'tunnel', from: a('rockA', 60), to: a('rockB', -40) },
    { kind: 'norail', from: a('sail.lip', -40), to: a('sail.lip') },
    { kind: 'gap', from: a('sail.lip'), to: a('sail.land') },
    { kind: 'norail', from: a('sail.land'), to: a('sail.land', 40) },
    { kind: 'grav', from: a('pipeA'), to: a('pipeD') },
    deck(a('avenue', -10), a('edge', -4)), deck(a('floor', 30), a('loopIn', -34)), deck(a('tubeD', 4), a('corkIn', -24)), deck(a('corkOut', 16), a('hardBx', 40)),
    deck(a('rockA', 10), a('rockB', 40)), deck(a('pipeA', 14), a('pipeD', -10)),
    { kind: 'custom', tag: 'hero', from: a('edge', -20), to: a('edge', 60) }, { kind: 'custom', tag: 'hero', from: a('loopIn', -120), to: a('loopIn', -20) },
  ],
  boosts: [
    { at: a('edge', -55), x: 0, w: 7 }, { at: a('t1x', 14), x: -5 }, { at: a('loopIn', -25), x: 0, w: 7 }, { at: a('tubeB', 60), x: 9 }, { at: a('tubeC', -10), x: -9 },
    { at: a('corkOut', 24), x: 5 }, { at: a('ribbonA', 150), x: -9, w: 4.5 }, { at: a('ribbonB', -170), x: 9, w: 4.5 }, { at: a('sailUp', -40), x: 0, w: 7 }, { at: a('pipeB', 30), x: -9 },
    { at: a('ringA', 330), x: 6 }, { at: a('avenue', 180), x: 7.6, w: 4.5 }, { at: a('avenue', 290), x: 7.6, w: 4.5 },
  ],
  items: [
    { at: a('t1x', 30), count: 5 }, { at: a('tubeA', -40), count: 5 }, { at: a('hardBx', 62), count: 5 }, { at: a('rockB', 60), count: 5 }, { at: a('avenue', 40), count: 5 },
  ],
  photons: [
    { from: a('edge', 60), to: a('floor', -60), count: 9, x: -4, x2: 4 }, { from: a('t1', 90), to: a('t1x', -60), count: 8, x: -6, x2: -7 }, { from: a('t1x', 90), to: a('t2x', -60), count: 9, x: 5, x2: -6 },
    { from: a('loopIn', 60), to: a('loopOut', -60), count: 7, x: 0 }, { from: a('tubeB', 90), to: a('tubeC', -40), count: 8, x: -13, x2: 13 },
    { from: a('ribbonA', 60), to: a('ribbonB', -60), count: 14, x: 8, x2: -8 }, { from: a('rockA', 90), to: a('rockB', -50), count: 9, x: 5, x2: -5 },
    { from: a('pipeB', 60), to: a('pipeC', -40), count: 9, x: -9, x2: 9 }, { from: a('ringA', 120), to: a('ringA', 640), count: 14, x: 6 }, { from: a('avenue', 215), to: a('avenue', 265), count: 5, x: 7.6 },
  ],
  ramps: [{ at: a('sail.lip'), len: 24, h: 2.6 }],
  islands: [{ from: a('avenue', 130), to: a('avenue', 340), x: 3.2, w: 2.6 }],
  medals: [225, 229, 236, 257],
  music: 'perihelion',
};
