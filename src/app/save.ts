/** Versioned save in localStorage. Never throws: private mode simply does not persist. */
import type { SaveData, Settings } from '../core/types';
import type { GhostData } from '../sim/ghost';

/** Raise `TIMES` whenever a circuit's length or the handling changes: best times and ghosts from before cannot be compared. Medals, ranks and stars stay earned. */
const TIMES = 4, KEY = 'afterglow.save', GHOST = `afterglow.ghost${TIMES}.`, OLD_GHOST = /^afterglow\.ghost(\d*)\./, VERSION = 4;

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto', renderScale: 1, motionBlur: 0.6, cameraShake: 0.7, fov: 62, master: 0.8, music: 0.7, sfx: 0.9,
  units: 'kmh', steerAssist: false, autoThrottle: false, showFps: false, rumble: true, reduceFlash: false,
};
const fresh = (): SaveData => ({
  version: VERSION, settings: { ...DEFAULT_SETTINGS }, stars: 0, bestRank: {}, bestLap: {}, bestTotal: {}, medals: {}, cups: {}, lastCar: '', lastLivery: '', playerName: 'You',
});

const rec = (v: unknown): Record<string, number> => {
  const o: Record<string, number> = {};
  if (v && typeof v === 'object') for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n)) o[k] = n;
  return o;
};

/** Validate field by field: a damaged or older save loses only what is broken. */
function migrate(raw: unknown): SaveData {
  const d = fresh();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<SaveData>;
  if (r.settings && typeof r.settings === 'object') for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const v = r.settings[k]; if (typeof v === typeof DEFAULT_SETTINGS[k]) (d.settings as unknown as Record<string, unknown>)[k] = v;
  }
  const kb = r.settings?.keys; if (kb && typeof kb === 'object' && !Array.isArray(kb)) d.settings.keys = kb; // checked key by key when it is read, see Bindings in input.ts
  if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(d.settings.quality)) d.settings.quality = 'auto';
  if (typeof r.stars === 'number') d.stars = Math.max(0, r.stars);
  d.bestRank = rec(r.bestRank); if ((r.version ?? 0) >= TIMES) { d.bestLap = rec(r.bestLap); d.bestTotal = rec(r.bestTotal); }
  d.medals = rec(r.medals) as SaveData['medals']; d.cups = rec(r.cups) as SaveData['cups'];
  if (typeof r.lastCar === 'string') d.lastCar = r.lastCar;
  if (typeof r.lastLivery === 'string') d.lastLivery = r.lastLivery;
  if (typeof r.playerName === 'string' && r.playerName.trim()) d.playerName = r.playerName.slice(0, 16);
  return d;
}

export function loadSave(): SaveData {
  try { for (const k of Object.keys(localStorage)) { const m = OLD_GHOST.exec(k); if (m && +(m[1] || 0) !== TIMES) localStorage.removeItem(k); } } catch { /* no storage */ }
  try { const s = localStorage.getItem(KEY); return s ? migrate(JSON.parse(s)) : fresh(); } catch { return fresh(); }
}
export function writeSave(d: SaveData): void {
  d.version = VERSION;
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage blocked or full */ }
}
/** One ghost per track and class. */
export function loadGhostData(track: string, diff: string): GhostData | null {
  try { const s = localStorage.getItem(`${GHOST}${track}:${diff}`); return s ? (JSON.parse(s) as GhostData) : null; } catch { return null; }
}
export function saveGhostData(track: string, diff: string, g: GhostData): void {
  try { localStorage.setItem(`${GHOST}${track}:${diff}`, JSON.stringify(g)); } catch { /* a missing ghost is not worth an error */ }
}
