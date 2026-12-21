/** Balanced stand-in cars for tests and for the time before the real library is there. */
import type { CarSpec, Livery } from '../core/types';
export const FALLBACK_SPECS: CarSpec[] = [
  { id: 'fb-even', name: 'Baseline', maker: 'Volta', tagline: 'The yardstick', stats: { speed: 5, accel: 5, handling: 5, drift: 5, weight: 5 }, size: [1.95, 1.1, 4.3] },
  { id: 'fb-fast', name: 'Longbow', maker: 'Volta', tagline: 'Straight-line queen', stats: { speed: 9, accel: 3, handling: 4, drift: 3, weight: 6 }, size: [2, 1.05, 4.5] },
  { id: 'fb-drift', name: 'Sidewinder', maker: 'Volta', tagline: 'Sideways first', stats: { speed: 4, accel: 5, handling: 5, drift: 9, weight: 4 }, size: [1.95, 1.1, 4.2] },
  { id: 'fb-light', name: 'Wasp', maker: 'Volta', tagline: 'Quick off the line', stats: { speed: 3, accel: 9, handling: 7, drift: 5, weight: 1 }, size: [1.85, 1.05, 3.9] },
  { id: 'fb-heavy', name: 'Anvil', maker: 'Volta', tagline: 'Wins arguments', stats: { speed: 7, accel: 3, handling: 4, drift: 4, weight: 9 }, size: [2.1, 1.2, 4.6] },
];
export const FALLBACK_LIVERIES: Livery[] = [
  { id: 'fb-ivory', name: 'Ivory', base: '#ece6da', accent: '#ff6a2b', glow: '#ff9a4a', finish: 'gloss', number: 7 },
  { id: 'fb-teal', name: 'Deep Teal', base: '#0c4a50', accent: '#f0d9a8', glow: '#46e0c8', finish: 'metallic', number: 21 },
  { id: 'fb-ember', name: 'Ember', base: '#b3231c', accent: '#1a1a1c', glow: '#ff4326', finish: 'pearl', number: 44 },
  { id: 'fb-ink', name: 'Ink', base: '#14202e', accent: '#7fb2ff', glow: '#5aa0ff', finish: 'satin', number: 3 },
  { id: 'fb-lime', name: 'Citrus', base: '#c6d334', accent: '#20242a', glow: '#e4ff5a', finish: 'gloss', number: 88 },
  { id: 'fb-plum', name: 'Plum', base: '#4a1f4e', accent: '#ffc27a', glow: '#ff7ad0', finish: 'metallic', number: 12 },
];
