/** Small UI-only memory in localStorage: which hints the player has learned, and the split trace of the best lap. */
interface Trace { t: number; p: number[] }
interface Ride { carId: string; liveryId: string }
interface UiStore { learned: Record<string, 1>; shown: Record<string, number>; trace: Record<string, Trace>; p2?: Ride }
const KEY = 'afterglow.ui';
let data: UiStore = { learned: {}, shown: {}, trace: {} };
try { const s = localStorage.getItem(KEY); if (s) data = { ...data, ...JSON.parse(s) }; } catch { /* private mode or bad data: start fresh */ }
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked: hints simply repeat */ } };

export const store = {
  known: (id: string) => id in data.learned || (data.shown[id] ?? 0) >= 4,
  learn(id: string) { if (!data.learned[id]) { data.learned[id] = 1; write(); } },
  showed(id: string) { data.shown[id] = (data.shown[id] ?? 0) + 1; write(); },
  trace: (k: string): Trace | undefined => data.trace[k],
  saveTrace(k: string, t: Trace) { data.trace[k] = t; write(); },
  /** What the second player drove last time. */
  get p2() { return data.p2; },
  set p2(v: Ride | undefined) { data.p2 = v; write(); },
  reset() { data = { learned: {}, shown: {}, trace: {} }; write(); },
};
