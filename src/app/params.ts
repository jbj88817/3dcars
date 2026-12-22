/** URL parameters for automation and deep links. See docs/TOOLS.md. */
import type { Difficulty, GameMode, Quality, Screen } from '../core/types';

export interface Params {
  track?: string; mode?: GameMode; car?: string; livery?: string; /** second player in `versus` */ car2?: string; livery2?: string; diff?: Difficulty; laps?: number; seed?: number;
  /** straight into the race, no intro */ skip: boolean; /** AI drives the player */ demo: boolean; cam?: string; ui: boolean; q?: Quality; screen?: Screen; mute: boolean; freeze: boolean; /** Force the plain stand-in visuals. */ plain: boolean;
  /** Any automation parameter present: no auto-pause, no adaptive quality. */ auto: boolean;
}
export function readParams(search = location.search): Params {
  const p = new URLSearchParams(search), one = <T extends string>(k: string, list: readonly T[]): T | undefined => { const v = p.get(k) as T | null; return v && list.includes(v) ? v : undefined; };
  const num = (k: string) => { const v = p.get(k); return v !== null && v !== '' && Number.isFinite(+v) ? +v : undefined; }, on = (k: string) => p.has(k) && p.get(k) !== '0';
  return {
    track: p.get('track') ?? undefined, mode: one('mode', ['gp', 'single', 'trial', 'attract', 'versus']), car: p.get('car') ?? undefined, livery: p.get('livery') ?? undefined, car2: p.get('car2') ?? undefined, livery2: p.get('livery2') ?? undefined, diff: one('diff', ['cadet', 'pro', 'apex']), laps: num('laps'), seed: num('seed'),
    skip: on('skip'), demo: on('demo'), cam: p.get('cam') ?? undefined, ui: p.get('ui') !== '0', q: one('q', ['low', 'medium', 'high', 'ultra']),
    screen: one('screen', ['boot', 'title', 'menu', 'mode', 'garage', 'tracks', 'settings', 'loading', 'race', 'pause', 'photo', 'results', 'podium']), mute: on('mute'), freeze: on('freeze'), plain: on('plain'),
    auto: ['skip', 'demo', 'cam', 'ui', 'seed', 'freeze', 'auto', 'plain'].some((k) => p.has(k)),
  };
}
