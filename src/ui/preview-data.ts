/** Stand-in content for the harness. The game uses the real modules. */
import type { CarSpec, Livery, TrackDef, TrackNode } from '../core/types';

const n = (x: number, y: number, z: number, w = 20): TrackNode => ({ p: [x * 2.6, y * 1.8, z * 2.6], w });
const base = { laps: 3, start: 0.5, boosts: [], items: [], photons: [], ramps: [], islands: [] };

export const MOCK_TRACKS: TrackDef[] = [
  {
    ...base, id: 'meridian', name: 'Meridian Bay', subtitle: 'Harbour city, golden hour', difficulty: 1, music: 'meridian', medals: [232, 240, 250, 268],
    blurb: 'Jump the harbour mouth, climb the helix, then dive through glass with whales overhead.',
    theme: { primary: '#ff9d4d', secondary: '#e8563f', ink: '#0c2230', paper: '#fdf3e3' },
    nodes: [n(0, 6, 0), n(160, 6, -10), n(330, 8, -30), n(480, 14, -110), n(540, 22, -260), n(470, 36, -400), n(340, 52, -430), n(270, 66, -340), n(340, 78, -270), n(440, 88, -330), n(420, 92, -470), n(280, 80, -570), n(90, 48, -590), n(-90, 14, -540), n(-230, -18, -430), n(-330, -26, -270), n(-320, -16, -120), n(-180, 0, -30)],
    zones: [{ kind: 'grav', from: 6, to: 9.5 }],
  },
  {
    ...base, id: 'shinkai', name: 'Shinkai-9', subtitle: 'Stacked megacity, 2 a.m., rain', difficulty: 2, music: 'shinkai', medals: [262, 270, 283, 300],
    blurb: 'Lantern market at street level, then straight up the face of a tower and back into the canyon.',
    theme: { primary: '#3fd6a4', secondary: '#ff8a3c', ink: '#0a1020', paper: '#eef4f2' },
    nodes: [n(0, 0, 0), n(0, 0, -180), n(40, 4, -340), n(170, 6, -400), n(300, 6, -360), n(330, 40, -220), n(330, 130, -140), n(330, 210, -60), n(260, 220, 40), n(140, 190, 60), n(120, 140, 180), n(230, 90, 260), n(380, 60, 240), n(480, 40, 330), n(420, 20, 470), n(240, 6, 500), n(60, 0, 440), n(-30, 0, 240)],
    zones: [{ kind: 'grav', from: 5, to: 8.5 }],
  },
  {
    ...base, id: 'perihelion', name: 'Perihelion', subtitle: 'Orbital circuit, low over a star', difficulty: 3, music: 'perihelion', medals: [288, 296, 310, 330],
    blurb: 'Loop, corkscrew, tube. The road is light, the drop is forever, and the star is always in your eyes.',
    theme: { primary: '#ffe2a0', secondary: '#ff5a36', ink: '#08070a', paper: '#fbf7ee' },
    nodes: [n(0, 0, 0), n(220, 0, -20), n(420, 10, -60), n(520, 80, -60), n(480, 160, -80), n(390, 150, -100), n(360, 70, -120), n(450, 10, -150), n(600, 0, -200), n(700, 30, -340), n(620, 80, -480), n(430, 110, -500), n(260, 60, -430), n(120, 0, -480), n(-80, -30, -540), n(-260, -10, -440), n(-280, 30, -250), n(-170, 10, -80)],
    zones: [{ kind: 'grav', from: 2, to: 7 }, { kind: 'grav', from: 10, to: 13 }],
  },
];

export const MOCK_CARS: CarSpec[] = [
  { id: 'halcyon', name: 'Halcyon', maker: 'Oriel Works', tagline: 'Calm at any speed. The one you learn on and never quite sell.', stats: { speed: 6.5, accel: 7, handling: 7.5, drift: 6.5, weight: 5 }, size: [2, 1.2, 4.6] },
  { id: 'vesper', name: 'Vesper S', maker: 'Maison Tarn', tagline: 'Long tail, short temper. It wants the outside line.', stats: { speed: 8.5, accel: 5.5, handling: 6, drift: 7.5, weight: 6 }, size: [2, 1.1, 4.8] },
  { id: 'kestrel', name: 'Kestrel', maker: 'Aoki Dynamics', tagline: 'Four hundred kilos of argument. Blink and it is gone.', stats: { speed: 7, accel: 9, handling: 8.5, drift: 5, weight: 2.5 }, size: [1.8, 1.1, 4.1] },
  { id: 'bastion', name: 'Bastion 8', maker: 'Falk & Sons', tagline: 'Everyone else moves over.', stats: { speed: 8, accel: 4.5, handling: 4.5, drift: 6, weight: 9.5 }, size: [2.2, 1.4, 5], unlock: { stars: 10 } },
  { id: 'nocturne', name: 'Nocturne', maker: 'Maison Tarn', tagline: 'Built for the last lap and nothing else.', stats: { speed: 9.5, accel: 7.5, handling: 7, drift: 9, weight: 4.5 }, size: [2, 1, 4.7], unlock: { stars: 27 } },
];

export const MOCK_LIVERIES: Livery[] = [
  { id: 'salt', name: 'Salt', base: '#ece6da', accent: '#e8563f', glow: '#ff7a4d', finish: 'gloss' },
  { id: 'ember', name: 'Ember', base: '#c8321c', accent: '#f4e9d8', glow: '#ff9a4d', finish: 'metallic' },
  { id: 'lagoon', name: 'Lagoon', base: '#0f6f78', accent: '#ffb45e', glow: '#5ff0e0', finish: 'pearl' },
  { id: 'graphite', name: 'Graphite', base: '#2b2f35', accent: '#d8ff4a', glow: '#d8ff4a', finish: 'satin' },
  { id: 'saffron', name: 'Saffron', base: '#f0a51e', accent: '#1d1a17', glow: '#ffd27a', finish: 'gloss' },
  { id: 'ultramarine', name: 'Ultramarine', base: '#2438c8', accent: '#ffffff', glow: '#7aa2ff', finish: 'metallic' },
  { id: 'orchid', name: 'Orchid', base: '#c77bb8', accent: '#2b1230', glow: '#ff9be6', finish: 'pearl', unlock: { stars: 8 } },
  { id: 'mercury', name: 'Mercury', base: '#c5ccd3', accent: '#0f1216', glow: '#ffffff', finish: 'chrome', unlock: { stars: 20 } },
  { id: 'weave', name: 'Bare Weave', base: '#17181b', accent: '#c8321c', glow: '#ff5a36', finish: 'carbon', unlock: { stars: 32 } },
];
