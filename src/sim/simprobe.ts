/** A running eight-car race for measuring the sim from Node. Not part of the game. */
import type { CarSpec, TrackDef } from '../core/types';
import { createBus } from '../core/bus';
import { entries, getTrack } from './harness';
import { createRace } from './race';
export const make = (def: TrackDef, specs: CarSpec[]) => { const r = createRace({ track: getTrack(def), bus: createBus(), mode: 'single', difficulty: 'pro', laps: 99, entries: entries(specs, 8, 1), seed: 5 }); r.setAuto(0, true); return r; };
