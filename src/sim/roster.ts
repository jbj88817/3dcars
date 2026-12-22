/** The field: twelve original racers and how they drive. */
export interface Personality {
  /** 0..1 how close to the limit in corners. */ pace: number;
  /** 0..1 how precisely they hold their line. */ precision: number;
  /** 0..1 contact and dive-bombs. */ aggression: number;
  /** 0..1 how much they drift for boosts. */ drift: number;
  /** 0..1 how long they keep items for the right moment. */ hoard: number;
  /** Preferred lateral side, -1..1. */ side: number;
  /** Mistakes per minute at Pro. */ mistakes: number;
  /** 0..1 how often they cover the inside when somebody comes from behind. */ defend: number;
  /** 0..1 patience in the slipstream: wait for the full tow, then pull out. */ draft: number;
  /** Extra commitment towards the end of the race (first lap: a little less). */ late: number;
}
export interface Racer { name: string; code: string; trait: string; ai: Personality }

export const ROSTER: Racer[] = [
  { name: 'Ines Valcourt', code: 'VAL', trait: 'Textbook lines, never flustered', ai: { pace: 0.97, precision: 0.95, aggression: 0.25, drift: 0.7, hoard: 0.6, side: 0.1, mistakes: 0.4, defend: 0.35, draft: 0.6, late: 0.3 } },
  { name: 'Teo Marrakesh', code: 'TEO', trait: 'Drifts everything, including the pit lane', ai: { pace: 0.94, precision: 0.7, aggression: 0.5, drift: 1, hoard: 0.2, side: -0.4, mistakes: 1.1, defend: 0.2, draft: 0.3, late: 0 } },
  { name: 'Oda Lindqvist', code: 'ODA', trait: 'Hoards items for the last lap', ai: { pace: 0.93, precision: 0.88, aggression: 0.3, drift: 0.55, hoard: 1, side: 0.35, mistakes: 0.5, defend: 0.3, draft: 0.6, late: 0.6 } },
  { name: 'Bruno Kestrel', code: 'KES', trait: 'Has never once checked the mirrors', ai: { pace: 0.96, precision: 0.72, aggression: 1, drift: 0.5, hoard: 0.15, side: 0.2, mistakes: 1.2, defend: 0.05, draft: 0.15, late: 0 } },
  { name: 'Mika Tanabe', code: 'TAN', trait: 'Lives in the slipstream', ai: { pace: 0.95, precision: 0.9, aggression: 0.55, drift: 0.8, hoard: 0.4, side: -0.1, mistakes: 0.6, defend: 0.25, draft: 1, late: 0.2 } },
  { name: 'Zuri Adeyemi', code: 'ZUR', trait: 'Fastest hands on the grid', ai: { pace: 1, precision: 0.85, aggression: 0.6, drift: 0.9, hoard: 0.3, side: 0.5, mistakes: 0.9, defend: 0.4, draft: 0.5, late: 0.2 } },
  { name: 'Lazlo Fenn', code: 'FEN', trait: 'Defends like a locked door', ai: { pace: 0.92, precision: 0.82, aggression: 0.75, drift: 0.45, hoard: 0.7, side: -0.55, mistakes: 0.7, defend: 1, draft: 0.4, late: 0.1 } },
  { name: 'Priya Solano', code: 'SOL', trait: 'Trades paint, sends flowers', ai: { pace: 0.94, precision: 0.76, aggression: 0.85, drift: 0.7, hoard: 0.25, side: 0.6, mistakes: 1, defend: 0.55, draft: 0.4, late: 0.1 } },
  { name: 'Cato Winterbourne', code: 'WIN', trait: 'Slow start, terrifying finish', ai: { pace: 0.95, precision: 0.92, aggression: 0.4, drift: 0.6, hoard: 0.8, side: -0.3, mistakes: 0.4, defend: 0.3, draft: 0.7, late: 1 } },
  { name: 'Yara Quill', code: 'QUI', trait: 'Never takes the same line twice', ai: { pace: 0.93, precision: 0.6, aggression: 0.45, drift: 0.85, hoard: 0.35, side: 0, mistakes: 1.3, defend: 0.25, draft: 0.45, late: 0.2 } },
  { name: 'Dante Okafor', code: 'OKA', trait: 'Heavy foot, heavier car', ai: { pace: 0.96, precision: 0.8, aggression: 0.8, drift: 0.35, hoard: 0.45, side: -0.7, mistakes: 0.8, defend: 0.7, draft: 0.55, late: 0.1 } },
  { name: 'Suri Halloran', code: 'HAL', trait: 'Rookie of the year, three years running', ai: { pace: 0.92, precision: 0.78, aggression: 0.35, drift: 0.75, hoard: 0.5, side: 0.75, mistakes: 1, defend: 0.3, draft: 0.5, late: 0.4 } },
];
