# AFTERGLOW GP: design and working agreement

A 3D futuristic racing game that runs in the browser. The bar: someone opens it, says "wait, this is a *web page*?",
then plays five more races because it feels great. Judged on screenshots, on motion, and with a controller in hand.

Year 2189. Street-legal physics was repealed. Cars still have wheels, but in **grav-lock** sections (loops, walls, tubes)
the wheels fold flat into glowing rotors and the car sticks to any surface. Tyres burn light into the road: that is the
**afterglow**, and it is the drift mechanic, the brand and the visual signature.

## Pillars
1. **Feel first.** 5 minutes to learn, familiar (Mario Kart drift/items + F-Zero speed), instantly responsive.
2. **Every frame is a poster.** Strong composition, few colours used on purpose, real light behaviour, readable at speed.
3. **Finished, not a demo.** Menus, modes, saves, settings, gamepad, sound, results, transitions. No dead ends, no placeholder.

## Tech
- TypeScript, Vite, three.js r188 `WebGLRenderer` (WebGL2), custom GLSL. No game engine, no CDN, no runtime network requests.
- Models: built by Python scripts in `tools/blender/` with `.venv/bin/python` (it has `bpy` 5.0.1, Cycles on Metal for baking and
  preview renders). Exported to `public/assets/*.glb`. No downloaded third-party assets; fonts via `@fontsource*` npm (OFL) are OK.
- No Google-able IP: no real car brands, no characters or names from existing games.
- Targets: 60 fps at 1440p on Apple M1 Max / RTX 2060 class on `high`. Budget on `high` at 1920x1080: GPU < 11 ms,
  CPU < 5 ms, < 450 draw calls, < 2.5 M triangles, zero per-frame allocations in hot paths, no shader-compile hitch mid-race
  (precompile with `renderer.compileAsync` behind the loading screen). Load under 6 s on localhost.

## Coordinate system
World: metres, Y up, right-handed. Cars point along **-Z** in their own local space (three.js forward), +X right, wheels touch y=0.
All racing happens in **track space**: `s` metres along the centreline (wraps at `length`), `x` metres to the right of centre
(arc length across the surface), `h` metres above the surface. The sim integrates in track space, so loops, walls and tubes
cannot break it. World transforms are derived.
Cross-section curvature `curl` (1/m): at lateral `x`, `P = C + R*sin(curl*x)/curl + U*(1-cos(curl*x))/curl`.
`curl>0` half-pipe, `width*curl = 2π` a full tube (x wraps), `curl<0` riding on the outside of a pipe.

## Gameplay
- 8 racers. 3 laps, about 70-100 s a lap at Pro. Speed classes: Cadet / Pro / Apex.
- Controls: keyboard (WASD/arrows, Shift or Space drift+hop, E/Enter item, Q look back, C camera, R respawn, Esc pause) and gamepad
  (RT/LT, stick, RB or A drift, X/LB item, Y camera, B look back, Start pause; rumble). Touch controls when there is no keyboard.
- **Drift = Afterglow.** Hold drift while steering: hop, then slide. Charge goes through three tiers with colour and sound
  (1 ice-white, 2 amber, 3 magenta-hot). Release for a mini-turbo of 0.7 / 1.3 / 2.1 s. Counter-steer widens or tightens the line.
- Boost pads, ramps with **air tricks** (tap drift + a direction in the air → boost on landing), slipstream (sit behind a car to charge,
  then a slingshot), rocket start (throttle timing on the countdown).
- **Photons**: glowing pickups along racing lines, up to 10, each +0.6% top speed; lose 3 when hit.
- **Items** from prism gates, weighted by rank: `surge` (boost), `surge3` (three), `missile` (homing pulse), `mine` (arc mine dropped behind),
  `aegis` (shield 8 s, blocks one hit), `emp` (shockwave down the track slowing those ahead), `comet` (last-place autopilot fireball).
  All readable at a glance, with incoming-missile warnings and a counter (drop a mine / shield).
- AI: 7 rivals with names, personalities (aggressive, clean, item-hoarder...), different lines, real drifting and boosting, mild rubber band.
  They make mistakes. They must never look like they are on rails or stack in one line.
- Modes: **Grand Prix** (all tracks, points, podium), **Single Race**, **Time Trial** (ghost of your best, bronze/silver/gold/author medals),
  and **Photo mode** from pause (free camera, FOV, focus, exposure, filters, hide HUD, save PNG). Attract mode behind the title (AI race).
- Progression: stars and medals unlock paint finishes and cars; everything saved in localStorage.

## Tracks: four looks that could not be confused in a thumbnail
Avoid the generic purple-and-cyan synthwave look everywhere.
1. **MERIDIAN BAY** golden hour, tropical sea city. Ivory ribbed architecture, sail towers of glass, hanging gardens, turquoise water with sun glitter,
   a huge low sun, sculpted clouds, airships, yachts. Set-pieces: harbour jump, helix round a tower, a glass tunnel under the sea with whales and coral.
   Palette: amber, coral, ivory, deep teal.
2. **SHINKAI-9** rain, 2 a.m., stacked megacity. Wet black asphalt mirroring everything, steam, lantern market, elevated trains, building-sized
   holograms (koi, a dancer made of light, original glyph signage), a wall-ride up the face of a skyscraper, dive back into the canyon.
   Palette: ink blue, sodium orange, jade, one crimson accent.
3. **PERIHELION** orbital circuit around a white-gold star, a banded crimson gas giant with rings filling half the sky. Loop, corkscrew, tube, hard-light
   hexagon road, solar sails, spinning docking ring, asteroid run. Palette: black, white-gold, ember red, thin electric blue.
4. **BOREAL RIFT** polar dawn in a glacier canyon. Walls of translucent blue ice with light inside them, rose and peach sky with a pale aurora, an ice cave with light shafts, a frozen waterfall,
   a geothermal station with warm lamps and steam, blown snow. Palette: ice blue, chalk white, rose dawn, small warm lamps.
Each track module exports layout + environment + look (light, fog, grade, weather) + road style.

## Rendering direction
HDR pipeline: opaque → AO → screen-space reflections on wet/glossy surfaces → fog/volumetrics → transparent + VFX → motion blur → bloom →
lens (flare, streaks, dirt/rain drops, slight CA) → grade + tonemap → AA/sharpen. Opaque alpha channel of the HDR target carries reflectivity for SSR.
Car paint: clear coat, flake, live-updated reflection cubemap so city lights slide over the body. Contact shadow under every car, always.
Speed must be *felt*: FOV, camera lag, motion blur, near-field objects rushing by, wind streaks, light trails, camera shake at top speed.
Exposure discipline: neon has hue at its core instead of clipping to white, blacks are not crushed, bloom supports light instead of fogging the picture.

## UI direction
Motorsport broadcast graphics meets luxury watch: confident type, thin rules, generous space, precise motion. HTML/CSS/SVG overlay (plus canvas minimap).
Not Orbitron, not neon-outlined boxes, no emoji. Everything reachable by keyboard, gamepad and mouse, with clear focus states.

## Code ownership (stay in your lane)
| Area | Paths |
| --- | --- |
| contracts | `src/core/types.ts` (change only additively; say so in your report) |
| sim + app | `src/main.ts`, `src/core/*`, `src/sim/*`, `src/app/*`, `tools/shot.mjs`, `vite.config.ts`, `index.html` |
| render + vfx + road | `src/render/*` |
| cars | `src/cars/*`, `tools/blender/cars/*`, `public/assets/cars/*` |
| ui | `src/ui/*` |
| audio | `src/audio/*` |
| tracks | `src/tracks/<id>/*`, `tools/blender/<id>/*`, `public/assets/<id>/*` |

## Working rules for every agent
- Several agents share this working tree **at the same time**. Edit only paths you own. If you need a change elsewhere, make the smallest
  additive change or describe it in your report. Never `git add -A`, `git stash`, `git checkout`, `git reset` or reformat others' files.
  Commit your own paths with `git add <paths> && git commit -m "..." -- <paths>` (retry if the index is locked). Never push.
- Keep the tree compiling: `npx tsc --noEmit` clean for your files before each commit.
- **Look at your work.** Anything visual must be checked with real screenshots you open with the Read tool (`tools/shot.mjs`, or your own
  Playwright script using `channel:'chrome'`, headless, `--use-angle=metal --enable-gpu --ignore-gpu-blocklist`). Use your own port
  (`npx vite --port <yours> --strictPort`) and kill your servers when done. Put images in `shots/<your-area>/` (git-ignored).
  Do not use the shared Playwright MCP browser. Be your own harshest art director: compare with a current AAA racer, list what looks cheap, fix it, repeat.
- Do not install anything outside this folder. Do not start your own subagents.
- Final report: under 250 words. What exists, what you verified and how, known problems, anything other owners must do.
