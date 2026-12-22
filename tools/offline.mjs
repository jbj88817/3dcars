#!/usr/bin/env node
/**
 * The game as a folder that runs by double click, without a server: `npm run build:offline`.
 *   dist/offline/AFTERGLOW-GP/index.html, README.txt
 *   dist/offline/AFTERGLOW-GP/game/   one classic script, one style sheet (fonts inside), licences
 *   dist/offline/AFTERGLOW-GP/data/   every file of public/assets as a script with base64 in it, loaded when needed (src/core/assets.ts)
 *   dist/offline/AFTERGLOW-GP.zip     the same folder
 * A page at file:// may not load modules, fetch files or use pictures from files in WebGL. Classic scripts are allowed.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), HOME = join(ROOT, 'dist/offline'), NAME = 'AFTERGLOW-GP', OUT = join(HOME, NAME), ZIP = join(HOME, `${NAME}.zip`), mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name.startsWith('.') ? [] : e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)])).sort(), size = (list) => list.reduce((n, f) => n + statSync(f).size, 0);
const fail = (m) => { console.error(`offline build: ${m}`); process.exit(1); };
rmSync(OUT, { recursive: true, force: true }); rmSync(ZIP, { force: true }); mkdirSync(join(OUT, 'game'), { recursive: true });

// one classic script and one style sheet; fonts become part of them
await build({
  root: ROOT, mode: 'offline', logLevel: 'warn', publicDir: false,
  build: {
    outDir: join(OUT, 'game'), modulePreload: false, cssCodeSplit: false, assetsInlineLimit: (f) => /\.woff2$/.test(f), chunkSizeWarningLimit: 4000,
    rolldownOptions: { input: join(ROOT, 'src/main.ts'), checks: { emptyImportMeta: false }, output: { format: 'iife', name: 'AfterglowGP', codeSplitting: false, entryFileNames: 'game.js', assetFileNames: 'game[extname]' } },
  },
});
const made = files(join(OUT, 'game')).map((f) => relative(OUT, f).replaceAll('\\', '/')); if (made.join() !== 'game/game.css,game/game.js') fail(`unexpected files: ${made.join(', ')}`);
const js = readFileSync(join(OUT, 'game/game.js'), 'utf8'), css = readFileSync(join(OUT, 'game/game.css'), 'utf8');
if (/\bimport\s*\(|\bimport\.meta\b|^\s*(import|export)\s/m.test(js)) fail('the script still contains module code');
if (/url\((?!['"]?(data:|#))/.test(css)) fail('the style sheet still loads a file'); if (js.includes(ROOT) || css.includes(ROOT)) fail('a path of this computer is in the build');

// the page
const page = readFileSync(join(ROOT, 'index.html'), 'utf8'), tag = '<script type="module" src="/src/main.ts"></script>', text = 'The game files are missing next to this page. If you opened it inside the ZIP file: close it, right-click the ZIP file, choose Extract All, then open index.html in the new folder.';
if (!page.includes(tag)) fail('index.html has changed: script tag not found');
writeFileSync(join(OUT, 'index.html'), page.replace('</head>', '<link rel="stylesheet" href="game/game.css">\n</head>')
  .replace(tag, `<script>function agMissing() { document.getElementById('ui').innerHTML = '<div class="ag-fatal"><div><h1>Please unpack the game first.</h1><p>${text}</p></div></div>'; }</script>\n<script src="game/game.js" onerror="agMissing()"></script>`));

// the data
const src = join(ROOT, 'public/assets'), list = files(src), low = new Set();
for (const f of list) {
  const path = relative(src, f).replaceAll('\\', '/'), to = join(OUT, 'data', `${path}.js`);
  if (!/^[a-z0-9_./-]+$/i.test(path) || /(^|\/)(con|prn|aux|nul|com\d|lpt\d)(\.|\/|$)/i.test(path) || low.has(path.toLowerCase())) fail(`${path} is not a safe name on Windows`); low.add(path.toLowerCase());
  mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, `AG_FILE(${JSON.stringify(path)},"${readFileSync(f).toString('base64')}");\n`);
}

// words
const lic = (p) => readFileSync(join(ROOT, 'node_modules', p), 'utf8').trim(), line = `\n\n${'-'.repeat(80)}\n\n`, win = (s) => s.replace(/\r?\n/g, '\r\n');
writeFileSync(join(OUT, 'game/licenses.txt'), win(['AFTERGLOW GP contains the following free software and fonts.', `three.js\n\n${lic('three/LICENSE')}`, 'meshoptimizer (decoder)\n\nCopyright (C) 2016-2026, by Arseny Kapoulkine. Distributed under the terms of the MIT License (same text as above).',
  `Special Gothic, Special Gothic Expanded One, Special Gothic Condensed One\n\n${lic('@fontsource-variable/special-gothic/LICENSE')}`].join(line) + '\n'));
writeFileSync(join(OUT, 'README.txt'), win(`AFTERGLOW GP
============

HOW TO START
1. If this came as a ZIP file: right-click it and choose "Extract All".
   The game does not run from inside the ZIP file.
2. Open the new folder and double-click index.html.
3. If another browser opens: right-click index.html, "Open with",
   Google Chrome or Microsoft Edge.

Nothing gets installed. No internet needed. Keep all files together.
The very first start can take 10 seconds or more, with the logo standing
still: the graphics card prepares the pictures once. Please wait.
After that the game starts in about 2 seconds. The first start of each
circuit also takes a little longer than the next ones.

KEYBOARD
  W A S D or arrow keys   drive and steer
  Space or Shift          hold in a bend to drift, let go for a boost
  E or Enter              use item
  Q                       look back
  C                       change camera
  R                       back to the road
  Esc                     pause
You can change the keys in the settings.
If Windows asks about "Sticky Keys" when you tap Shift, choose No
and drift with Space.

GAMEPAD
Xbox and most other gamepads work. Connect it and press a button.
  Right / left trigger    accelerate / brake
  Left stick              steer
  A or right shoulder     drift
  X or left shoulder      use item
  B                       look back
  Y                       change camera
  Start                   pause

IF IT IS SLOW OR DOES NOT START
- Turn on hardware acceleration:
  Chrome: Settings, System, "Use graphics acceleration when available".
  Edge: Settings, System and performance, "Use graphics acceleration
  when available". Then restart the browser.
- Laptop with two graphics chips: Windows Settings, System, Display,
  Graphics. Add your browser and choose "High performance".
- In the game: Settings, choose a lower picture quality.
- Plug in the charger and close other games and videos.
- Update the driver of your graphics card.

YOUR PROGRESS
It is saved in the browser on this PC. It is gone if you clear the
browser data, and Chrome and Edge each keep their own.
Private windows forget it.
`));

// the zip: plain names, no Mac extras
execFileSync('zip', ['-r', '-X', '-q', '-9', ZIP, NAME, '-x', '*.DS_Store'], { cwd: HOME });
const all = files(OUT); console.log(`${relative(ROOT, OUT)}: ${all.length} files, ${mb(size(all))} (assets ${mb(size(list))} before packing)\n${relative(ROOT, ZIP)}: ${mb(statSync(ZIP).size)}`);
