import type { TrackDef, TrackModule } from '../core/types';
/** Track registry. Layouts load eagerly (menus, minimaps); environments load on demand. Each track folder exports `def` from layout.ts and `module` from index.ts. */
export const trackDefs: TrackDef[] = [];
export const trackModules: Record<string, () => Promise<TrackModule>> = {};
