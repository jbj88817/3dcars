/** What the stars of the last race opened. Filled by the results, shown by the reveal in the garage. */
import type { AppApi, CarSpec, Livery } from '../core/types';

export type Unlock = { kind: 'car'; item: CarSpec; stars: number } | { kind: 'livery'; item: Livery; stars: number };

/** Everything whose price lies between the stars before and after. */
export function opened(app: AppApi, before: number, after: number): Unlock[] {
  const hit = (u?: { stars: number }) => !!u && u.stars > before && u.stars <= after;
  return [
    ...app.cars.filter((c) => hit(c.unlock)).map((c): Unlock => ({ kind: 'car', item: c, stars: c.unlock!.stars })),
    ...app.liveries.filter((l) => hit(l.unlock)).map((l): Unlock => ({ kind: 'livery', item: l, stars: l.unlock!.stars })),
  ].sort((a, b) => a.stars - b.stars);
}

/** A pending celebration: what to show, and what the player was about to do when it interrupted them. */
export interface Reveal { items: Unlock[]; label: string; then: () => void; toRace: boolean }
