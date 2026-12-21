import type { TrackDef, TrackModule } from '../core/types';
import { def as proving } from './proving/layout';
/**
 * Track registry. Layouts load eagerly (menus, minimaps); environments load on demand.
 * Each track folder exports `def` from layout.ts and `module` from index.ts. To add a track: import its def, add one line to each table.
 */
export const trackDefs: TrackDef[] = [proving];
export const trackModules: Record<string, () => Promise<TrackModule>> = {};
