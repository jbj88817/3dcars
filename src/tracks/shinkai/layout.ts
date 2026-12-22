/** SHINKAI-9: gate plaza → lantern canyon → shrine corner → expressway → hologram sweeper → wall-ride → roofs → the drop → underpass. */
import type { TrackDef } from '../../core/types';
import { TrackPen } from '../../sim/trackbuild';

const pen = new TrackPen({ p: [0, 62, 0], heading: 0 }, { w: 24 });
// gate plaza, heading north
pen.straight(150).mark('start').straight(200).mark('gate');
// the street falls away under the gate and tightens into the market
pen.straight(190, { climb: -22, w: 22 }).mark('market');
pen.turn(48, 134, { bank: 9, climb: -3, w: 21, ease: 0.8 }).mark('e1').turn(-80, 100, { bank: 11 }).mark('e2').turn(76, 94, { bank: 11, climb: -2 }).mark('e3').turn(-80, 96, { bank: 11 }).mark('e4').turn(36, 118, { bank: 8 }).mark('e5');
pen.straight(140, { w: 22 }).mark('shrineIn');
// ninety degrees at the shrine, uphill out of it
pen.turn(94, 54, { bank: 10, ease: 0.78 }).mark('shrineOut');
pen.straight(150, { climb: 17, slope: 0.07, w: 22 }).turn(-20, 240, { climb: 5, bank: 5 }).mark('exp');
// expressway beside the trains
pen.straight(560, { w: 28 }).mark('expMid').turn(16, 300, { bank: 3 }).straight(160, { w: 24 }).mark('sweepIn');
// long banked sweeper around the hologram plaza
pen.turn(176, 126, { bank: 18, ease: 0.34 }).mark('sweepOut');
pen.straight(100, { climb: 3, w: 22 });
pen.mark('jump.lip').straight(58, { climb: -4 }).mark('jump.land').straight(125, { climb: -2, w: 21 }).mark('wallIn');
// up the face of the tower
pen.wallRide({ side: 'left', len: 360, ease: 125, angle: 84, turn: -80, climb: 52 }).mark('wallOut');
// roofs: open rain, skyline
pen.straight(60, { climb: 3 }).mark('roof').turn(-46, 145, { bank: 10, climb: 3 }).mark('r1').straight(150, { w: 23 }).turn(66, 124, { bank: 13, ease: 0.7 }).mark('r2').straight(140).turn(-10, 260, { bank: 3 }).straight(230, { w: 22 }).mark('r3');
// the drop: the street falls away under the cars, the landing slopes with them
pen.mark('drop.lip').straight(76, { climb: -15.5, slope: -0.4 }).mark('drop.land').straight(230, { climb: -52, slope: -0.08, w: 22 }).mark('canyon2');
pen.straight(208, { climb: -2, w: 22 }).turn(-34, 124, { bank: 8, climb: -1, ease: 0.6 }).mark('c2x').turn(40, 118, { bank: 8 }).straight(90, { w: 22.5 }).turn(70, 82, { bank: 13, climb: -4, ease: 0.65 }).mark('under');
// flooded underpass
pen.straight(28, { climb: -3, w: 23 }).turn(-18, 200, { bank: 4 }).turn(20, 220, { bank: 4, ease: 0.7 }).straight(84, { climb: 5, slope: 0.08 }).mark('underX');
pen.turn(86, 72, { bank: 13, climb: 11, slope: 0.05, w: 23, ease: 0.7 }).mark('home');
// chicane between the last blocks, then the plaza
pen.straight(96, { climb: 5, w: 21.5 }).mark('alley').turn(44, 96, { bank: 7, climb: 2, ease: 0.8 }).turn(-84, 84, { bank: 9, climb: 3, ease: 0.72 }).turn(40, 96, { bank: 7, climb: 1, ease: 0.85 }).mark('chicaneX').straight(50);
pen.close({ tension: 1.0 });
if ((globalThis as { process?: { env: Record<string, string> } }).process?.env.MARKS) for (const k in pen.marks) console.log(k.padEnd(10), pen.marks[k], pen.nodes[pen.marks[k]].p.map(Math.round).join(' '), 'd', Math.round(pen.dist[pen.marks[k]]));

const a = (n: string, m = 0) => pen.at(n, m);
export const def: TrackDef = {
  id: 'shinkai', name: 'SHINKAI-9', subtitle: 'Ninth level, 2 a.m., heavy rain',
  blurb: 'Nine cities stacked on top of each other, and the rain finds its way down through all of them.',
  laps: 3, difficulty: 2,
  theme: { primary: '#ff8a2b', secondary: '#2fd6a0', ink: '#0a1222', paper: '#f1ece2' },
  nodes: pen.nodes, start: a('start'),
  zones: [
    { kind: 'gap', from: a('jump.lip'), to: a('jump.land') },
    { kind: 'grav', from: a('wallIn'), to: a('wallOut') },
    { kind: 'norail', from: a('r1', 10), to: a('r1', 140) },
    { kind: 'gap', from: a('drop.lip'), to: a('drop.land') },
    { kind: 'tunnel', from: a('under', -30), to: a('underX', 5) },
    { kind: 'wet', from: a('under', -60), to: a('underX', 30) },
    { kind: 'custom', tag: 'hero', from: a('gate', -40), to: a('gate', 40) },
    { kind: 'custom', tag: 'hero', from: a('sweepIn', 60), to: a('sweepIn', 200) },
    { kind: 'custom', tag: 'hero', from: a('wallIn', 180), to: a('wallIn', 320) },
  ],
  boosts: [
    { at: a('gate', 40), x: 0, w: 6 }, { at: a('shrineOut', 25), x: -5 }, { at: a('exp', 215), x: 8.6, w: 4.4 }, { at: a('expMid', 60), x: -6 },
    { at: a('sweepOut', 15), x: 5 }, { at: a('wallIn', 150), x: 5 }, { at: a('wallIn', 330), x: -5 }, { at: a('r2', 60), x: -6 },
    { at: a('drop.lip', -60), x: 0, w: 6 }, { at: a('underX', -60), x: -5 }, { at: a('chicaneX', 20), x: -4 },
  ],
  items: [
    { at: a('market', -50), count: 5 }, { at: a('exp', 60), count: 6 }, { at: a('sweepOut', 60), count: 5 }, { at: a('wallOut', 30), count: 5 }, { at: a('under', 25), count: 5 },
  ],
  photons: [
    { from: a('market', 30), to: a('e1', -10), count: 6, x: 4.5, x2: 5.5 }, { from: a('e1', 40), to: a('e2', -20), count: 7, x: -5.5, x2: -5.5 }, { from: a('e2', 40), to: a('e3', -20), count: 6, x: 5.5, x2: 5.5 },
    { from: a('exp', 150), to: a('exp', 290), count: 7, x: 8.6 }, { from: a('sweepIn', 110), to: a('sweepOut', -110), count: 12, x: 7, x2: 6 },
    { from: a('wallIn', 180), to: a('wallIn', 300), count: 7, x: 5, x2: -5 }, { from: a('r1', 30), to: a('r1', 130), count: 6, x: -7, x2: 5 }, { from: a('under', -130), to: a('under', -20), count: 6, x: 6, x2: 6 },
  ],
  ramps: [{ at: a('jump.lip'), len: 22, h: 1.9 }, { at: a('drop.lip'), len: 20, h: 1.1 }],
  islands: [{ from: a('r2', 140), to: a('r2', 260), x: 2.8, w: 2.6 }],
  medals: [214, 217, 224, 245],
  music: 'shinkai',
};
export const marks = pen.marks;
