import type { EventBus, GameEvents } from './types';

export interface Bus extends EventBus { clear(): void; /** While muted, emits are dropped (used by fast-forward). */ muted: boolean }

export function createBus(): Bus {
  const map = new Map<keyof GameEvents, Set<(e: never) => void>>();
  return {
    muted: false,
    on(k, fn) {
      let set = map.get(k);
      if (!set) map.set(k, (set = new Set()));
      set.add(fn as (e: never) => void);
      return () => { set.delete(fn as (e: never) => void); };
    },
    emit(k, e) {
      if (this.muted) return;
      const set = map.get(k);
      if (set) for (const fn of set) {
        // one broken listener must not stop the race
        try { (fn as (e: unknown) => void)(e); } catch (err) { console.error(`event ${String(k)}:`, err); }
      }
    },
    clear() { map.clear(); },
  };
}
