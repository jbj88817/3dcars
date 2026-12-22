/**
 * BOREAL RIFT. Polar dawn, one lap through a living glacier.
 * Station terrace → downhill sweepers → rift mouth → canyon esses → through the frozen waterfall → ice cathedral (wall-ride) →
 * crevasse bridge → ice-river jump → climb → aurora ridge → turbine slalom → half-pipe → banked final corner.
 * The scenery (tools/blender/boreal) is sculpted around this file: after changing nodes run tools/blender/boreal/all.sh.
 */
import type { TrackDef } from '../../core/types';
import { TrackPen } from '../../sim/trackbuild';

export const pen = new TrackPen({ p: [0, 132, 0], heading: 0 }, { w: 22 });
// station terrace, sun low over the ranges ahead
pen.straight(170).mark('start').straight(210, { climb: -1.5, slope: -0.03 }).mark('t1');
// fast downhill sweepers into the valley
pen.turn(62, 175, { climb: -15, slope: -0.08, bank: 12 }).mark('t1x');
pen.turn(-104, 150, { climb: -22, slope: -0.05, bank: 15 }).mark('t2x');
pen.straight(170, { climb: -6 }).mark('mouth');
// canyon esses
pen.turn(52, 112, { climb: -5, bank: 12, w: 20 }).turn(-74, 94, { climb: -5, bank: 14 }).mark('essA').turn(82, 92, { climb: -4, bank: 14 }).turn(-52, 122, { climb: -2, bank: 11 }).mark('essX');
// the grandstand: straight at the frozen waterfall
pen.straight(190, { w: 22 }).mark('fall');
pen.straight(90, { w: 24 }).mark('wallIn');
// ice cathedral: wall-ride round the cavern
pen.wallRide({ side: 'left', len: 400, ease: 105, angle: 76, turn: 172 }).mark('wallOut');
pen.straight(110, { w: 20 }).mark('bridge');
pen.straight(230, { climb: 2, w: 18 }).mark('bridgeX');
pen.straight(60, { climb: 1, w: 22 });
pen.gap('jump', 78, 9).straight(150, { climb: -5, w: 22 }).mark('land');
// hard left at the bottom, then the climb
pen.turn(-118, 58, { bank: 13, climb: 2 }).mark('hairX');
pen.straight(130, { climb: 12, slope: 0.13 }).mark('climb');
pen.turn(128, 128, { climb: 52, slope: 0.14, bank: 15 }).mark('climbX');
pen.straight(230, { climb: 19, slope: 0, w: 29 }).mark('ridge');
pen.straight(260, { climb: 1, w: 24 }).mark('ridgeX');
// long downhill slalom between turbines and under the cable cars
pen.turn(-44, 150, { climb: -14, slope: -0.09, bank: 11 }).turn(84, 104, { climb: -17, slope: -0.09, bank: 14 }).mark('slB');
pen.turn(-82, 100, { climb: -17, slope: -0.08, bank: 14 }).turn(62, 124, { climb: -12, slope: -0.05, bank: 12 }).mark('slX');
pen.straight(200, { climb: -5 }).mark('hard');
pen.turn(92, 70, { climb: -2, bank: 13 }).mark('hardX');
// half-pipe carved in ice
pen.straight(100, { w: 34, curl: 0.066 }).mark('pipeA').turn(34, 150, { bank: 0, climb: 1 }).turn(-46, 140, { bank: 0, climb: 2 }).turn(30, 170, { bank: 0, climb: 2 }).mark('pipeB').straight(100, { w: 28, curl: 0, climb: 3, slope: 0.03 }).mark('pipeX');
pen.straight(300, { climb: 6, slope: 0.05, w: 24 }).mark('split');
// back over the snowfield, then the long banked right that brings the station into view
pen.turn(-80, 125, { climb: 16, slope: 0.07, bank: 14 }).mark('backA').straight(478, { climb: 12, slope: 0.03, w: 25 }).mark('final');
pen.turn(162, 112, { climb: 10, bank: 23, ease: 0.6, w: 22 }).mark('finalX');
pen.close({ tension: 1 });

const a = (n: string, m = 0) => pen.at(n, m);
export const def: TrackDef = {
  id: 'boreal', name: 'BOREAL RIFT', subtitle: 'Polar glacier canyon',
  blurb: 'First light finds a road of warm ceramic winding through the heart of a glacier.',
  laps: 3, difficulty: 2,
  theme: { primary: '#5cc8e8', secondary: '#f2a58e', ink: '#0d1f30', paper: '#f1f6f9' },
  nodes: pen.nodes, start: a('start'),
  zones: [
    { kind: 'gap', from: a('jump.lip'), to: a('jump.land') },
    { kind: 'norail', from: a('jump.lip', -30), to: a('jump.lip') },
    { kind: 'norail', from: a('jump.land'), to: a('jump.land', 40) },
    { kind: 'grav', from: a('wallIn'), to: a('wallOut') },
    { kind: 'tunnel', from: a('fall', 10), to: a('bridge', -25) },
    // what the scenery is sculpted from
    { kind: 'custom', tag: 'hero', from: a('fall', -150), to: a('fall', -60) },
    { kind: 'custom', tag: 'hero', from: a('wallIn', 260), to: a('wallIn', 340) },
    { kind: 'custom', tag: 'canyon', from: a('mouth', -60), to: a('fall') },
    { kind: 'custom', tag: 'cave', from: a('fall'), to: a('bridge', -20) },
    { kind: 'custom', tag: 'bridge', from: a('bridge', 5), to: a('bridgeX', -5) },
    { kind: 'custom', tag: 'river', from: a('jump.lip', -25), to: a('jump.land', 10) },
    { kind: 'custom', tag: 'ridge', from: a('climbX', 40), to: a('ridgeX', 30) },
    { kind: 'custom', tag: 'slalom', from: a('ridgeX'), to: a('hard') },
    { kind: 'custom', tag: 'pipe', from: a('hardX', 40), to: a('pipeX', -20) },
    { kind: 'custom', tag: 'station', from: a('final', 120), to: a('t1', -40) },
  ],
  boosts: [
    { at: a('t1', -30), x: 5 }, { at: a('t2x', 40), x: -5 }, { at: a('essX', 60), x: 5 }, { at: a('wallIn', -25), x: -5 },
    { at: a('wallIn', 330), x: -7 }, { at: a('bridge', 40), x: 0, w: 6 }, { at: a('jump.lip', -75), x: 0, w: 6 }, { at: a('climb', -30), x: 5 },
    { at: a('ridge', 30), x: -9 }, { at: a('slB', 10), x: 5 }, { at: a('pipeA', 110), x: -11.5 }, { at: a('pipeB', -70), x: 11.5 }, { at: a('backA', 170), x: 8.2 }, { at: a('finalX', 25), x: 5 },
  ],
  items: [
    { at: a('t1x', 20), count: 5 }, { at: a('essX', 20), count: 5 }, { at: a('land', -60), count: 5 }, { at: a('ridgeX', -45), count: 5 }, { at: a('pipeX', 40), count: 5 },
  ],
  photons: [
    { from: a('t1', 70), to: a('t1x', -70), count: 7, x: 4, x2: 7 }, { from: a('t1x', 90), to: a('t2x', -80), count: 9, x: -5, x2: -7 },
    { from: a('mouth', 60), to: a('essA', -40), count: 10, x: 5, x2: -6 }, { from: a('wallIn', 140), to: a('wallIn', 300), count: 9, x: 5, x2: -7 },
    { from: a('climb', 60), to: a('climbX', -120), count: 9, x: 5, x2: 7 }, { from: a('slB', -90), to: a('slB', 160), count: 10, x: 6, x2: -6 },
    { from: a('pipeA', 20), to: a('pipeA', 100), count: 5, x: 0, x2: -11 }, { from: a('backA', 60), to: a('backA', 150), count: 5, x: 6, x2: 8 }, { from: a('final', 60), to: a('finalX', -100), count: 8, x: 5, x2: 7 },
  ],
  ramps: [{ at: a('jump.lip'), len: 24, h: 2.6 }],
  // the narrow lane has the boost
  islands: [{ from: a('ridge', -100), to: a('ridge', 110), x: -2.5, w: 4 }, { from: a('backA', 90), to: a('backA', 290), x: 3, w: 4 }],
  medals: [221, 223, 228, 252],
  music: 'boreal',
};
