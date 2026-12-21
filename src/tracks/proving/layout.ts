/** VOLTA PROVING GROUND: the test circuit. Everything the game can do, in one flowing lap. */
import type { TrackDef } from '../../core/types';
import { TrackPen } from '../../sim/trackbuild';

const pen = new TrackPen({ p: [0, 6, 0], heading: 0 }, { w: 20 });
// start straight, heading north
pen.straight(150).mark('start').straight(230).mark('t1');
// long banked right sweeper, climbing
pen.turn(90, 150, { climb: 10, bank: 16 }).mark('t1x');
pen.straight(110, { climb: 6 }).mark('esses');
// fast left-right
pen.turn(-58, 125, { bank: 12 }).turn(58, 115, { bank: 12 }).mark('essesX');
// ramp and gap
pen.straight(170, { climb: 4 });
pen.gap('jump', 72, 8).straight(150, { climb: -4, w: 24 }).mark('split');
// island straight, then braking into the right-left hairpin complex
pen.straight(170).mark('splitX').straight(60, { w: 20 });
pen.turn(125, 62, { bank: 13, climb: -5 }).mark('hairA').straight(90, { climb: -3 }).mark('hairB');
pen.turn(-155, 46, { bank: 11 }).mark('hairX').straight(100);
pen.turn(120, 80, { bank: 14, climb: 4 }).straight(60).mark('wallIn');
// wall-ride, loop
pen.wallRide({ side: 'left', len: 230, ease: 100, angle: 80, turn: 34 }).mark('wallOut');
pen.straight(80).mark('loopIn').loop({ r: 50, top: 0.62, shift: 28 }).mark('loopOut');
pen.straight(110).turn(56, 120, { climb: 4, bank: 12 }).mark('tubeA');
// glass tube, then a flowing run home
pen.tubeIn(130, 48).mark('tubeB').turn(-46, 190, { bank: 0, climb: -6 }).turn(56, 200, { bank: 0 }).mark('tubeC').tubeOut(130, 20).mark('tubeD');
pen.straight(120).mark('home');
pen.turn(-42, 130).turn(60, 130);
pen.close({ tension: 1.35 });

const a = (n: string, m = 0) => pen.at(n, m);
export const def: TrackDef = {
  id: 'proving', name: 'VOLTA PROVING GROUND', subtitle: 'Factory test circuit',
  blurb: 'Every trick in the rulebook on one lap, where the works teams break cars in.',
  laps: 3, difficulty: 1,
  theme: { primary: '#ff7a1a', secondary: '#2b6cff', ink: '#12161d', paper: '#eef1f4' },
  nodes: pen.nodes, start: a('start'),
  zones: [
    { kind: 'gap', from: a('jump.lip'), to: a('jump.land') },
    { kind: 'norail', from: a('jump.lip', -40), to: a('jump.lip') },
    { kind: 'norail', from: a('jump.land'), to: a('jump.land', 50) },
    { kind: 'grav', from: a('wallIn'), to: a('wallOut') },
    { kind: 'grav', from: a('loopIn', -20), to: a('loopOut', 15) },
    { kind: 'grav', from: a('tubeA'), to: a('tubeD') },
    { kind: 'tunnel', from: a('tubeB', -20), to: a('tubeC', 20) },
    { kind: 'glass', from: a('tubeB'), to: a('tubeC') },
    { kind: 'wet', from: a('hairA'), to: a('hairX') },
  ],
  boosts: [
    { at: a('t1', -60), x: 5 }, { at: a('t1x', 35), x: -4 }, { at: a('jump.lip', -70), x: 0, w: 6 },
    { at: a('split', 90), x: 8 }, { at: a('wallIn', -15), x: -3 }, { at: a('loopIn', 10), x: 0, w: 7 }, { at: a('tubeC', -30), x: 8 }, { at: a('home', -30), x: 4 },
  ],
  items: [
    { at: a('t1x', 10), count: 5 }, { at: a('jump.land', 95), count: 5 }, { at: a('wallOut', 20), count: 5 }, { at: a('tubeD', 40), count: 5 },
  ],
  photons: [
    { from: a('t1', 60), to: a('t1x', -60), count: 8, x: 5, x2: 7 }, { from: a('esses', 40), to: a('essesX', -40), count: 9, x: -5, x2: 5 },
    { from: a('split', 40), to: a('split', 130), count: 5, x: -8 }, { from: a('wallIn', 120), to: a('wallOut', -120), count: 8, x: -4, x2: 4 },
    { from: a('tubeB', 10), to: a('tubeC', -20), count: 8, x: -12, x2: 12 },
  ],
  ramps: [{ at: a('jump.lip'), len: 22, h: 2.6 }],
  islands: [{ from: a('split', 20), to: a('splitX', -10), x: 0, w: 4 }],
  medals: [148, 156, 166, 184],
  music: 'proving',
};
