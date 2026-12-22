import type { AppApi, Difficulty, Screen, TrackDef } from '../core/types';
import type { Nav } from './nav';
import type { DeviceWatch } from './device';
import { glyph } from './device';
import { clamp } from './dom';
import { STAR } from './icons';
import type { Reveal, Unlock } from './unlock';

export interface Ctx {
  app: AppApi;
  nav: Nav;
  device: DeviceWatch;
  root: HTMLElement;
  /** Go to a screen with the select sound. */
  go(s: Screen): void;
  /** Run the current screen's back action. */
  back(): void;
  denied(): void;
  select(): void;
  /** Set when the player is on the way to a race (mode → garage → tracks), so the garage knows where "ok" leads. */
  toRace: boolean;
  /** Opened by stars and not celebrated yet. */
  unlocks: Unlock[];
  /** While set, the garage shows the unveiling instead of the normal page. */
  reveal: Reveal | null;
  /** Whether this circuit and class had a best lap and a best time before the current race. */
  before: { lap: boolean; total: boolean };
  /** Do `then`, but unveil new cars and paints first if there are any. `label` names what `then` does. */
  leaveVia(label: string, toRace: boolean, then: () => void): void;
  /** Show the current screen again, for example after `reveal` changed. */
  refresh(): void;
  /** Recolour the interface for a track. */
  theme(def: TrackDef | undefined): void;
  track(id?: string): TrackDef | undefined;
}

export interface View {
  el: HTMLElement;
  /** Fill with current data and return the element to focus first. */
  enter(prev: Screen | null, now: Screen): HTMLElement | null;
  leave?(next: Screen): void;
  update?(dt: number): void;
  back?(): void;
  alt?(): void;
}

export const DIFF: Record<Difficulty, { name: string; text: string }> = {
  cadet: { name: 'Cadet', text: 'Calmer speed. Rivals leave you room.' },
  pro: { name: 'Pro', text: 'The speed these circuits were drawn for.' },
  apex: { name: 'Apex', text: 'Everything faster. Rivals defend every line.' },
};
export const DIFFS: Difficulty[] = ['cadet', 'pro', 'apex'];
export const MODE_NAME = { gp: 'Grand Prix', single: 'Single Race', trial: 'Time Trial', attract: 'Demo', versus: 'Versus' } as const;

type Btn = Parameters<typeof glyph>[0];
/** Prompt strip along the bottom edge. `data-act` prompts can be clicked too. */
export function foot(items: [btn: Btn, label: string, act?: 'back' | 'alt' | 'ok'][]): string {
  return `<div class="foot">${items.map(([b, l, a]) => `<span class="pr"${a ? ` data-act="${a}"` : ''}>${glyph(b)}<span>${l}</span></span>`).join('')}</div>`;
}

export const stars = (n: number) => `<span class="stars">${STAR}<b class="num">${n}</b></span>`;

const TICK_PATHS = [false, true].map((major) => `<path class="${major ? 'maj' : 'min'}" d="${Array.from({ length: 51 }, (_, i) => i).filter((i) => (i % 5 === 0) === major).map((i) => `M${i * 2} ${major ? 0 : 4.8}V10`).join('')}"/>`).join('');
const TICKS = (cls: string) => `<svg class="${cls}" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">${TICK_PATHS}</svg>`;

/** The ruler: one component for car stats, sliders and progress. Ticks light up to the hand. */
export function ruler(cls = ''): string {
  return `<div class="ruler ${cls}">${TICKS('ru-a')}${TICKS('ru-b')}<i class="ru-g"></i><i class="ru-h"></i></div>`;
}
export function setRuler(el: HTMLElement, v: number, ghost?: number) {
  el.style.setProperty('--v', String(clamp(v, 0, 1)));
  if (ghost != null) el.style.setProperty('--g', String(clamp(ghost, 0, 1)));
}

/** Medal times for a speed class: author, gold, silver, bronze. The app awards medals with the same factors. A good driver gains more from a faster class than a beginner, so each medal has its own factor (measured with tools/sim.mjs). */
export const MEDAL_SCALE: Record<Difficulty, readonly [number, number, number, number]> = { cadet: [1.28, 1.275, 1.245, 1.22], pro: [1, 1, 1, 1], apex: [0.832, 0.833, 0.863, 0.872] };
export const medalTimes = (def: TrackDef, d: Difficulty) => def.medals.map((t, i) => t * MEDAL_SCALE[d][i]);

/** Track names are set in mixed case everywhere, also when the data shouts. */
export const trackName = (def: TrackDef | undefined) => (!def ? '' : /[a-z]/.test(def.name) ? def.name : def.name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase()));

export const diffPips = (n: number) => `<span class="pipd" role="img" aria-label="Difficulty ${n} of 3">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

/** Best data for a track at a difficulty. Medals may be stored with or without the difficulty suffix. */
export function record(app: AppApi, id: string, d: Difficulty) {
  const s = app.save, k = `${id}:${d}`;
  return { lap: s.bestLap[k], total: s.bestTotal[k], rank: s.bestRank[k] as number | undefined, medal: (s.medals[id] ?? s.medals[k] ?? 0) as number };
}
