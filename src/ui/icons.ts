import type { ItemId } from '../core/types';

/** Solid shapes on a coloured disc, like road signs: colour reads in peripheral vision, silhouette confirms it. */
export const ITEMS: Record<ItemId, { name: string; color: string; art: string }> = {
  surge: {
    name: 'Surge', color: '#ffb43c',
    art: '<path d="M32 6L55 32H42.5V40H21.5V32H9Z"/><path d="M21.5 44.5h21v5h-21zM21.5 54h21v3.5h-21z"/>',
  },
  surge3: {
    name: 'Triple Surge', color: '#ff8a2b',
    art: '<path d="M32 4L46 21H39V37H25V21H18Z"/><path d="M15 27L28 43H21.5V59H8.5V43H2Z"/><path d="M49 27L62 43H55.5V59H42.5V43H36Z"/>',
  },
  missile: {
    name: 'Missile', color: '#ff5340',
    art: '<g transform="rotate(45 32 32)"><path fill-rule="evenodd" d="M32 0C40 8 42.5 17 42.5 27V45H21.5V27C21.5 17 24 8 32 0ZM32 17.5a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z"/><path d="M18 31L8 45V54L18 48ZM46 31L56 45V54L46 48ZM25 49H39L32 64Z"/></g>',
  },
  mine: {
    name: 'Arc Mine', color: '#b9e04a',
    art: '<path fill-rule="evenodd" d="M32 13a19 19 0 1 0 0 38a19 19 0 1 0 0-38ZM25 20.5a13 13 0 0 0-4.5 7l4 1.2a9 9 0 0 1 3-4.7Z"/><g stroke="currentColor" stroke-width="8" stroke-linecap="round"><path d="M32 32V5M32 32V59M32 32L8.6 18.5M32 32L55.4 45.5M32 32L8.6 45.5M32 32L55.4 18.5"/></g>',
  },
  aegis: {
    name: 'Aegis', color: '#62ccff',
    art: '<path fill-rule="evenodd" d="M32 4L55 12V31C55 46 45 55 32 60.5C19 55 9 46 9 31V12ZM32 13V50.5C41 46 46.5 40 46.5 31V18Z"/>',
  },
  emp: {
    name: 'Shockwave', color: '#bb95ff',
    art: '<path d="M37 5L19 35H30L26 59L45 27H34Z"/><g fill="none" stroke="currentColor" stroke-width="6"><path d="M13.5 14A26 26 0 0 0 13.5 50M50.5 14A26 26 0 0 1 50.5 50"/></g>',
  },
  comet: {
    name: 'Comet', color: '#fff0c9',
    art: '<path fill-rule="evenodd" d="M10.5 33L36 8L32.5 20.5L60 4L43.5 31.5L56 28L31 53.5A14.8 14.8 0 1 1 10.5 33ZM21 36a7 7 0 1 0 0 14a7 7 0 1 0 0-14Z"/>',
  },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export const itemDisc = (id: ItemId) => `<span class="disc" style="--c:${ITEMS[id].color}"><svg viewBox="-2 -2 68 68" fill="currentColor" aria-hidden="true">${ITEMS[id].art}</svg></span>`;

/** The silhouette alone, in the colour of the text around it. */
export const itemMark = (id: ItemId) => `<svg viewBox="-2 -2 68 68" fill="currentColor" aria-hidden="true">${ITEMS[id].art}</svg>`;

const svg = (vb: string, body: string, cls: string) => `<svg class="ic ${cls}" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
export const STAR = svg('0 0 24 24', '<path d="M12 1.8L15 9.2L22.8 9.7L16.8 14.8L18.7 22.4L12 18.2L5.3 22.4L7.2 14.8L1.2 9.7L9 9.2Z"/>', 'star');
export const LOCK = svg('0 0 24 24', '<path fill-rule="evenodd" d="M6 10V7.5a6 6 0 0 1 12 0V10h2.5v12h-17V10ZM9 10h6V7.5a3 3 0 0 0-6 0Z"/>', 'lock');
export const CHEV = (d: 'l' | 'r' | 'u' | 'd') => svg('0 0 24 24', `<path transform="rotate(${{ r: 0, d: 90, l: 180, u: 270 }[d]} 12 12)" d="M7 2.5h5.5L20 12l-7.5 9.5H7L14.5 12Z"/>`, 'chev');
export const UTURN = svg('0 0 48 48', '<path d="M10 44V20a13 13 0 0 1 26 0v8h8L32 43 20 28h8v-8a5 5 0 0 0-10 0v24Z"/>', 'uturn');
export const PHOTON = svg('0 0 24 24', '<path d="M12 1l3.2 7.8L23 12l-7.8 3.2L12 23l-3.2-7.8L1 12l7.8-3.2Z"/>', 'photon');

const MEDAL = ['', 'Bronze', 'Silver', 'Gold', 'Author'] as const;
export const medalName = (m: number) => MEDAL[m] ?? '';
/** Medals are drawn as watch crowns: a knurled ring, filled when earned. */
export function medalSVG(level: number, cls = ''): string {
  let d = '';
  const N = 20;
  for (let i = 0; i < N * 2; i++) { const a = (i / (N * 2)) * Math.PI * 2, r = i % 2 ? 21.5 : 23.5; d += `${i ? 'L' : 'M'}${(24 + r * Math.cos(a)).toFixed(1)},${(24 + r * Math.sin(a)).toFixed(1)}`; }
  return `<svg class="medal m${level} ${cls}" viewBox="0 0 48 48" role="img" aria-label="${level ? medalName(level) + ' medal' : 'No medal'}"><path class="mr" d="${d}Z"/><circle class="mi" cx="24" cy="24" r="16.5"/>${level === 4 ? '<path class="ms" d="M24 13.5l3 7.3 7.8.5-6 5 1.9 7.6-6.7-4.2-6.7 4.2 1.9-7.6-6-5 7.8-.5Z"/>' : level ? `<path class="ms" d="${['', 'M17 27.5h14v4H17z', 'M17 22.5h14v4H17zM17 29.5h14v4H17z', 'M17 17.5h14v4H17zM17 24.5h14v4H17zM17 31.5h14v3H17z'][level]}"/>` : ''}</svg>`;
}
