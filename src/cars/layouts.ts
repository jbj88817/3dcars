import type { DecalLayout } from './decals';

/** Where each car wears its numbers and sponsors. Metres, three.js axes (z < 0 is the nose). */
export const layouts: Record<string, DecalLayout> = {
  aurelle: {
    top: [{ x: 0, z: -1.62, size: 0.30, dir: -1 }],
    side: [{ z: 1.86, y: 0.86, size: 0.16 }, { z: -0.02, y: 0.345, size: 0.17 }],
    topText: [{ x: 0.79, z: 1.72, size: 0.05, s: 0 }, { x: -0.79, z: 1.72, size: 0.05, s: 0 }],
    sideText: [{ z: 1.90, y: 0.60, size: 0.075, s: 1 }, { z: 0.36, y: 0.40, size: 0.05, s: 2 }, { z: -0.45, y: 0.36, size: 0.05, s: 0 }],
  },
};
