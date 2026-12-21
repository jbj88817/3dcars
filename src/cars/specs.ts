import type { CarSpec } from '../core/types';

export const specs: CarSpec[] = [
  { id: 'aurelle', name: 'Aurelle LM', maker: 'Vantreux', tagline: 'Low, long and slippery. Built to hold flat-out until something melts.',
    stats: { speed: 9, accel: 6, handling: 7, drift: 5, weight: 5 }, size: [2.04, 1.13, 5.1] },
  { id: 'hadrian', name: 'Hadrian', maker: 'Okoro', tagline: 'All hips and torque. Points where it likes, arrives sideways, leaves first.',
    stats: { speed: 7, accel: 7, handling: 5, drift: 9, weight: 7 }, size: [2.12, 1.22, 4.75] },
  { id: 'lancet', name: 'Lancet', maker: 'Kessig', tagline: 'A needle with four wheels attached. Weighs nothing, forgives nothing.',
    stats: { speed: 7, accel: 9, handling: 9, drift: 6, weight: 2 }, size: [2.0, 1.12, 5.3] },
  { id: 'basalto', name: 'Basalto', maker: 'Mesa Norte', tagline: 'Desert-bred and hard to argue with. Other cars bounce off.',
    stats: { speed: 6, accel: 8, handling: 6, drift: 6, weight: 10 }, size: [2.18, 1.66, 4.6] },
];
