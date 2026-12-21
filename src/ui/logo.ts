/**
 * AFTERGLOW GP wordmark.
 * The idea: the O is a wheel. It has rolled in from the left along the baseline of the word, and the road it
 * covered is still glowing: white-hot and thick at the contact patch, thin and cold back at the A.
 * The W sits on road nobody has driven yet, so there is no light under it.
 */
const GLYPHS: Record<string, [width: number, path: string]> = {
  A: [130, 'M48,0H82L130,100H100.5L91,79H39L29.5,100H0ZM65,20.5L47.5,60H82.5Z'],
  F: [102, 'M0,0H102V21H26.5V42H93V62.5H26.5V100H0Z'],
  T: [114, 'M0,0H114V21H70.25V100H43.75V21H0Z'],
  E: [104, 'M0,0H102V20.5H26.5V40H96V60H26.5V79.5H104V100H0Z'],
  R: [121, 'M0,0H82C106,0 118,12 118,33.5C118,50 110.5,60 96.5,64L121,100H90.5L69,66.5H26.5V100H0ZM26.5,21V46.5H78.5C87,46.5 91,42.3 91,33.7C91,25.2 87,21 78.5,21Z'],
  G: [125, 'M124,34H97C94.5,24 85,19 65,19C38,19 27.5,28.5 27.5,50C27.5,71.5 38,81 65,81C85,81 96,76 98,66H63V47.5H125V100H104L102.5,88.5C94,97.5 80,101.5 60,101.5C20,101.5 0,84 0,50C0,16 20,-1.5 63,-1.5C101,-1.5 120,10 124,34Z'],
  L: [94, ''], // built below: its foot is cut to clear the tyre
  W: [178, 'M0,0H28.5L52,67L75,0H103L126,67L149.5,0H178L141.5,100H110.5L89,37L67.5,100H36.5Z'],
  P: [118, 'M0,0H82C106,0 118,12 118,34.5C118,57 106,69 82,69H26.5V100H0ZM26.5,21V48H78.5C87,48 91,43.5 91,34.5C91,25.5 87,21 78.5,21Z'],
};
/** Space after each letter of AFTERGL, tuned by eye. */
const SPACE = [5, 6, 10, 10, 6, 11, 0];
const LINE_Y = 113;
const R_OUT = 60, R_IN = 33, CLEAR = 66;

let uid = 0;

/** Layout constants, also used to drive the boot animation. */
export const WORDMARK = (() => {
  let x = 0;
  const letters = [...'AFTERGL'].map((c, i) => { const at = x; x += GLYPHS[c][0] + SPACE[i]; return { c, x: at }; });
  const cy = LINE_Y - R_OUT, ox = x + 43;
  // The foot of the L ends on a circle concentric with the wheel.
  const lx = letters[6].x, dx = (y: number) => ox - lx - Math.sqrt(CLEAR ** 2 - (y - cy) ** 2);
  GLYPHS.L[1] = `M0,0H26.5V79H${dx(79).toFixed(2)}A${CLEAR},${CLEAR} 0 0 0 ${dx(100).toFixed(2)},100H0Z`;
  const wx = ox + R_OUT + 5, gx = wx + GLYPHS.W[0] + 13, k = 0.4;
  const px = gx + (GLYPHS.G[0] + 10) * k;
  return { letters, ox, cy, r: R_OUT, wx, gx, px, k, viewW: Math.ceil(px + GLYPHS.P[0] * k), viewH: 136, top: -10 };
})();

function ring(cx: number, cy: number, r: number, ri: number): string {
  const c = (q: number) => `M${cx - q},${cy}A${q},${q} 0 1 0 ${cx + q},${cy}A${q},${q} 0 1 0 ${cx - q},${cy}Z`;
  return c(r) + c(ri);
}

/** Light on the road: a sliver that thickens towards the tyre, climbs it a little, and dies just past the contact patch. */
function trail(x0: number, cx: number, cy: number, r: number, t: number): string {
  const q = r * 1.07, a = 0.66, ax = cx - q * Math.sin(a), ay = cy + q * Math.cos(a), b = cy + r, ex = cx + r * 0.1;
  return `M${x0},${b + t - 0.6}Q${cx - r * 1.3},${(b + t * 0.55).toFixed(2)} ${ax.toFixed(2)},${ay.toFixed(2)}A${q},${q} 0 0 0 ${ex.toFixed(2)},${(cy + Math.sqrt(q * q - (r * 0.1) ** 2)).toFixed(2)}L${cx + r * 0.46},${b + t}H${x0}Z`;
}

/** Full wordmark. Colours come from CSS: currentColor for the letters, --accent and --hot for the light. */
export function wordmarkSVG(cls = ''): string {
  const id = `wm${uid++}`, W = WORDMARK;
  return `<svg class="wordmark ${cls}" viewBox="0 ${W.top} ${W.viewW} ${W.viewH}" role="img" aria-label="Afterglow GP" fill="currentColor">
<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="${W.ox + 10}" y1="0" y2="0"><stop offset="0" stop-color="var(--accent)" stop-opacity="0"/><stop offset=".3" stop-color="var(--accent)" stop-opacity=".6"/><stop offset=".8" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--hot)"/></linearGradient></defs>
<g class="wm-letters" fill-rule="evenodd">${W.letters.map((l, i) => `<g transform="translate(${l.x} 0)"><path class="wm-l" style="--i:${i}" d="${GLYPHS[l.c][1]}"/></g>`).join('')}<g transform="translate(${W.wx} 0)"><path class="wm-l" style="--i:8" d="${GLYPHS.W[1]}"/></g></g>
<path class="wm-trail" d="${trail(0, W.ox, W.cy, R_OUT, 11)}" fill="url(#${id})"/>
<g class="wm-wheel"><path fill-rule="evenodd" d="${ring(W.ox, W.cy, R_OUT, R_IN)}"/></g>
<g class="wm-gp" fill="var(--accent)" fill-rule="evenodd"><path transform="translate(${W.gx} 0) scale(${W.k})" d="${GLYPHS.G[1]}"/><path transform="translate(${W.px} 0) scale(${W.k})" d="${GLYPHS.P[1]}"/></g>
</svg>`;
}

/** Symbol on its own: the wheel and what it left behind. */
export function markSVG(cls = ''): string {
  return `<svg class="mark ${cls}" viewBox="0 0 150 98" aria-hidden="true"><path d="${trail(0, 104, 44, 44, 9)}" fill="var(--accent)"/><path fill-rule="evenodd" d="${ring(104, 44, 44, 23.5)}" fill="currentColor"/></svg>`;
}

export const faviconSVG = (accent = '#ffb35c') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="13" fill="#0d0f12"/><path d="${trail(4, 39, 28, 20, 6)}" fill="${accent}"/><path fill-rule="evenodd" d="${ring(39, 28, 20, 10.5)}" fill="#f6f1e7"/></svg>`;

export function installFavicon(accent?: string): void {
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
  link.type = 'image/svg+xml';
  link.href = 'data:image/svg+xml,' + encodeURIComponent(faviconSVG(accent));
}
