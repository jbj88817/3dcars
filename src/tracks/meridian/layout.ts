/**
 * MERIDIAN BAY: the opening circuit. Golden hour in a tropical sea city.
 *
 * World: sea level is y = 0, the sun stands low in the east-north-east (heading 58°), so the boulevard, the esses, the
 * harbour jump and the tunnel exit all look into the light, and the garden return runs with it.
 * boulevard → marina sweeper → viaduct esses between the sail towers → helix round the Meridian Spire → downhill, harbour jump
 * → glass tunnel under the bay → out into the sun → amphitheatre hairpin → garden canyon → the Shell (grav-lock) → boulevard.
 */
import type { TrackDef } from '../../core/types';
import { TrackPen } from '../../sim/trackbuild';

const pen = new TrackPen({ p: [0, 5, 0], heading: 16 }, { w: 24 });
// grand waterfront boulevard
pen.straight(240.2).mark('start').straight(330).mark('t1');
// marina sweeper: one long drift with the whole marina on the inside
pen.turn(94, 128, { bank: 11, w: 22, ease: 0.45 }).mark('t1x');
// up onto the viaduct, esses between the sail towers
pen.straight(110, { climb: 8, slope: 0.07, w: 21 }).mark('esses');
pen.turn(-52, 112, { climb: 6, slope: 0.05, bank: 12 }).mark('e1').turn(66, 106, { climb: 5, slope: 0.02, bank: 13 }).mark('e2').turn(-34, 130, { climb: 1, bank: 9 }).mark('essesX');
pen.straight(90).mark('helixIn');
// one and a bit turns round the spire
pen.helix(1.235, 86, 36, { bank: 12, w: 20 }).mark('helixOut');
// over the crest: the bay opens, long downhill, harbour jump
pen.straight(110, { climb: -6, slope: -0.1 }).mark('crest').straight(250, { climb: -29, slope: -0.09, w: 22 }).mark('run').straight(120, { climb: -4, slope: 0 }).mark('lipA');
pen.mark('jump.lip').straight(80, { climb: -5, slope: -0.09 }).mark('jump.land').straight(130, { climb: -9, slope: -0.05, w: 24 }).mark('landed');
// dive under the sea
pen.turn(-88, 150, { climb: -20, slope: -0.13, bank: 10, w: 21 }).mark('mouth');
pen.straight(100, { climb: -10, slope: -0.04 }).mark('deep').turn(-44, 170, { climb: -2, bank: 7 }).mark('mid').turn(38, 170, { bank: 7 }).mark('deepX');
pen.straight(250, { climb: 31, slope: 0.09 }).mark('out').straight(60, { climb: 2, w: 25 }).mark('hairA');
// amphitheatre hairpin
pen.turn(180, 58, { bank: 10, w: 24, easeIn: 0.5, easeOut: 0.6 }).mark('hairX');
// ribbed garden canyon
pen.straight(90, { w: 21, climb: 3 }).mark('canyon');
pen.turn(-44, 112, { bank: 12, climb: 5 }).mark('c1').turn(70, 104, { bank: 13, climb: 2 }).mark('c2').turn(-28, 122, { bank: 11, climb: -3 }).mark('canyonX');
// garden terraces: two lanes round the palm promenade
pen.straight(60, { w: 29, climb: -2 }).mark('split').straight(250, { climb: -4 }).mark('splitX').straight(70, { w: 20.5, climb: -1 }).mark('home');
pen.turn(56, 115, { bank: 11, climb: -3 }).mark('h1').straight(60).turn(-41, 112, { bank: 12 }).mark('h2');
// causeway: skimming the lagoon
pen.straight(400.7).mark('cause').turn(-30, 170, { bank: 8, climb: 5, slope: 0.02 }).mark('bridge').turn(30, 170, { bank: 8, climb: -5 }).mark('causeX').straight(150).mark('shellIn');
// the Shell: a wall-ride round the inside of a giant ivory seashell, and out onto the boulevard
pen.wallRide({ side: 'left', len: 200, ease: 110, angle: 74, turn: 102, climb: 0 }).mark('shellOut');
pen.close({ tension: 1.0 });

/** Named places in node units, also used by the scenery. */
export const marks = pen.marks;
const a = (n: string, m = 0) => pen.at(n, m);
export const def: TrackDef = {
  id: 'meridian', name: 'MERIDIAN BAY', subtitle: 'Harbour city, golden hour',
  blurb: 'Ivory towers, a low sun on the water, and one long afternoon that never quite ends.',
  laps: 3, difficulty: 1,
  theme: { primary: '#ff8a4c', secondary: '#0f7f86', ink: '#1d1a17', paper: '#f7efe2' },
  nodes: pen.nodes, start: a('start'),
  zones: [
    { kind: 'gap', from: a('jump.lip'), to: a('jump.land') },
    { kind: 'norail', from: a('jump.lip', -30), to: a('jump.lip') },
    { kind: 'norail', from: a('jump.land'), to: a('jump.land', 40) },
    { kind: 'tunnel', from: a('mouth', -60), to: a('out', -60) },
    { kind: 'glass', from: a('deep', 10), to: a('deepX', -20) },
    { kind: 'grav', from: a('shellIn', 12), to: a('shellOut', -12) },
    { kind: 'custom', tag: 'hero', from: a('e1', 20), to: a('e1', 40) },
    { kind: 'custom', tag: 'hero', from: a('jump.land', 150), to: a('jump.land', 170) },
  ],
  boosts: [
    { at: a('t1x', 40), x: 5 }, { at: a('helixOut', 70), x: -5 }, { at: a('jump.lip', -110), x: 0, w: 7 },
    { at: a('deepX', 60), x: 5 }, { at: a('hairX', 40), x: -5 }, { at: a('split', 130), x: 8.5 }, { at: a('cause', -120), x: -5 }, { at: a('shellIn', -20), x: 3, w: 6 },
  ],
  items: [
    { at: a('start', 175), count: 5 }, { at: a('essesX', 40), count: 5 }, { at: a('landed', -20), count: 5 }, { at: a('canyonX', 25), count: 5 }, { at: a('cause', -250), count: 5 },
  ],
  photons: [
    { from: a('t1', 50), to: a('t1x', -50), count: 8, x: 6, x2: 8 },
    { from: a('esses', 30), to: a('e1', -20), count: 6, x: -3, x2: -7 }, { from: a('e1', 40), to: a('e2', -30), count: 6, x: 3, x2: 7 },
    { from: a('helixIn', 260), to: a('helixIn', 400), count: 7, x: 7, x2: 8 },
    { from: a('deep', 30), to: a('deepX', -40), count: 9, x: -5, x2: 5 },
    { from: a('hairA', 60), to: a('hairX', -50), count: 6, x: 7, x2: 8 },
    { from: a('split', 50), to: a('splitX', -60), count: 6, x: -8.5 },
    { from: a('bridge', -100), to: a('bridge', 90), count: 7, x: -4, x2: 5 },
    { from: a('shellIn', 130), to: a('shellOut', -130), count: 7, x: -5, x2: 3 },
  ],
  ramps: [{ at: a('jump.lip'), len: 24, h: 2.8 }],
  islands: [{ from: a('split', 20), to: a('splitX', -10), x: 0, w: 4.5 }],
  medals: [192, 199, 209, 225],
  music: 'meridian',
};
