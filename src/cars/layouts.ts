import type { DecalLayout } from './decals';

/** Where each car wears its numbers and sponsors. Metres, three.js axes (z < 0 is the nose). */
export const layouts: Record<string, DecalLayout> = {
  aurelle: {
    top: [{ x: 0, z: -1.62, size: 0.30, dir: -1 }],
    // rear numbers sit on the wing endplates and, on the same line, on the dorsal fin
    side: [{ z: 2.20, y: 0.915, size: 0.13 }, { z: -0.02, y: 0.345, size: 0.17 }],
    sideText: [{ z: 2.12, y: 0.60, size: 0.055, s: 1 }, { z: 0.34, y: 0.375, size: 0.045, s: 2 }, { z: -0.42, y: 0.36, size: 0.045, s: 0 }],
  },
  hadrian: {
    top: [{ x: 0, z: -1.72, size: 0.24, dir: -1 }],
    side: [{ z: -0.12, y: 0.42, size: 0.21 }],
    topText: [{ x: 0.80, z: 1.76, size: 0.040, s: 0 }, { x: -0.80, z: 1.76, size: 0.040, s: 0 }],
    sideText: [{ z: -0.13, y: 0.245, size: 0.045, s: 1 }, { z: 1.98, y: 0.735, size: 0.055, s: 2 }],
  },
  lancet: {
    top: [{ x: 0, z: -1.02, size: 0.17, dir: -1 }],
    side: [{ z: -0.18, y: 0.485, size: 0.125 }],
    sideText: [{ z: 0.22, y: 0.44, size: 0.042, s: 1 }, { z: 1.62, y: 0.55, size: 0.045, s: 2 }, { z: -0.92, y: 0.385, size: 0.042, s: 0 }],
  },
  basalto: {
    side: [{ z: 0.02, y: 0.735, size: 0.22 }],
    sideText: [{ z: -0.42, y: 0.51, size: 0.055, s: 0 }, { z: 0.32, y: 0.51, size: 0.055, s: 2 }, { z: 1.36, y: 1.045, size: 0.055, s: 1 }],
  },
  selkie: {
    top: [{ x: 0, z: -2.16, size: 0.17, dir: -1 }],
    side: [{ z: 0.36, y: 0.43, size: 0.19 }],
    sideText: [{ z: 1.86, y: 0.50, size: 0.050, s: 0 }, { z: -0.72, y: 0.335, size: 0.045, s: 2 }],
    sideFrom: 0.5,
  },
  shrike: {
    side: [{ z: 1.86, y: 1.36, size: 0.27 }, { z: -0.10, y: 0.63, size: 0.13 }],
    topText: [{ x: 0, z: 1.80, size: 0.075, s: 0 }],
    sideText: [{ z: 0.665, y: 0.56, size: 0.032, s: 1 }, { z: 1.94, y: 1.10, size: 0.055, s: 2 }],
    sideFrom: 0.4,
  },
};
