import type { TrackDef, TrackModule } from '../core/types';
import { def as meridian } from './meridian/layout';
import { def as shinkai } from './shinkai/layout';
import { def as perihelion } from './perihelion/layout';
import { def as boreal } from './boreal/layout';
import { def as proving } from './proving/layout';
/**
 * Track registry. Layouts load eagerly (menus, minimaps); environments load on demand.
 * Each track folder exports `def` from layout.ts and `module` from index.ts. To add a track:
 *   import { def as meridian } from './meridian/layout';
 *   trackDefs:    [meridian, …, proving]                                        (menu and Grand Prix order)
 *   trackModules: { meridian: () => import('./meridian/index').then((m) => m.module) }
 * The proving ground disappears from the menus as soon as another track is listed. A module that is missing or fails gets the plain environment.
 */
export const trackDefs: TrackDef[] = [meridian, shinkai, perihelion, boreal, proving];
export const trackModules: Record<string, () => Promise<TrackModule>> = {
  meridian: () => import('./meridian/index').then((m) => m.module),
  shinkai: () => import('./shinkai/index').then((m) => m.module),
  boreal: () => import('./boreal/index').then((m) => m.module),
  perihelion: () => import('./perihelion/index').then((m) => m.module),
};
