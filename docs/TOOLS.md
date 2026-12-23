# Tools

## Track authoring: `node tools/track.mjs <lint|png|json> <id>`
Works on `src/tracks/<id>/layout.ts` (must export `def`), registered or not. `lint` lists problems, jumps and lap estimates;
`png` draws an annotated map with height / curvature / speed / width charts into `shots/tracks/<id>.png`; `json` dumps dense frames for Blender
(world space, Y up; Blender is Z up, so `(x, y, z) → (x, -z, y)`).

Write layouts with `TrackPen` from `src/sim/trackbuild.ts` (see `src/tracks/proving/layout.ts` for every move: turns, gap, wall-ride, loop, tube).
Conventions fixed by `src/sim/track.ts`:
- `RampDef.at` is the **lip** (the foot is `len` metres earlier). Put the gap's `from` at the same value.
- `BoostPadDef.at`, `ItemRowDef.at` are centres. `track.features` has everything resolved to metres. Default pad 5 × 9 m.
- Node units are linear in metres between two nodes.
- The curve is low-passed (σ 11 m), so it passes within a few cm of each node. Always place scenery with `track.toWorld`, not from raw nodes.
- Good numbers at Pro (320 km/h, 89 m/s): flat-out sweeper R ≥ 130 m, drift corner R 60-110, hairpin R ≥ 42; twist < 3.7°/m; tubes w ≥ 44;
  loops r ≥ 45; crests with R < 330 m lift the car. With boosts and drifting the average is about 95 m/s, so 70-85 s a lap means 6.5-8 km.

## Screenshots: `node tools/shot.mjs`
Real game, headless Chrome with the GPU, own vite on a free port, HMR and file watching off. All options are at the top of the file. Examples:

```
node tools/shot.mjs --track proving --s 100,560,2700            # placed at these metres at race speed, AI driving
node tools/shot.mjs --track proving --at 5,20,40 --cam cine     # after n seconds of racing
node tools/shot.mjs --track proving --s 900 --ui 1 --perf 5     # with the HUD, then 5 s in real time: fps, GPU ms, calls, tris
node tools/shot.mjs --screen garage --keys "ArrowRight"         # menus
node tools/shot.mjs --track proving --s 900 --params "car=aurelle&livery=x&plain=1"
```

## URL parameters
| Parameter | Meaning |
| --- | --- |
| `track=<id>` | load this track's race directly (`mode`, `car`, `livery`, `diff=cadet\|pro\|apex`, `laps`, `seed` refine it) |
| `mode=single\|gp\|trial\|attract\|versus` | `attract` = AI race with cinematic cameras; `versus` = two players, split screen (`car2`, `livery2` for the second) |
| `skip=1` | no intro sweep, straight to the countdown |
| `demo=1` | AI drives the player's car |
| `cam=chase\|far\|hood\|cine\|top\|free:x,y,z,tx,ty,tz` | camera |
| `screen=<screen>` | open a menu screen after boot |
| `ui=0`, `mute=1`, `q=low\|medium\|high\|ultra` | no interface, no sound, fixed quality |
| `freeze=1` | world stands still until `__ag.advance` / `__ag.freeze(false)` |
| `plain=1` | stand-in boxes and renderer: tells you whether a problem is in the sim or in a visual module |
| `auto=1` | no auto-pause on blur, no adaptive quality (implied by most of the above) |

## `window.__ag`
`ready`, `app`, `race`, `engine`, `advance(seconds)` (deterministic fast-forward of sim, camera and VFX; visuals run for the last 3 s),
`freeze(bool)`, `at(s, speed?)` (all cars around `s` at race speed), `stats()`.

## Races without graphics: `npm run sim`
AI races on every registered track with lap times, spread, overtakes, wall hits, falls, stuck cars, items; then novice / average / no-drift / expert
time trials with medal suggestions. Exit code 1 if a check fails. `-- --track <id> --races 8 --class pro`, `-- --study`, `-- --feel --png`.
- `-- --human [--races 25]`: a person at the keyboard (`src/sim/human.ts`: beginner, decent, expert) against the field, per circuit: place, wins, winning margin, last-lap lead
  changes, rivals near, gaps from 1st to 8th. Fails when a target is missed. How rivals pace themselves is in `DIRECTOR` in `src/sim/race.ts`. Uses all processor cores.
  The `sloppy…` drivers in the same file copy a reviewer's scripted player who leans on the walls; `--par` and the medal check use them.
- `-- --pace`, then `-- --par [--track <id>]`: measure how fast rivals are at each effort (`PACE`) and which finishing time the best of them should plan for (`PAR`), both in `src/sim/pace.ts`.
  Run them after every change of handling, items, cars or layout: without it the wrong driver wins.
- `-- --rules`: launch by throttle timing, cost of a hit, full throttle without steering, what drifting is worth, corners where tier 3 is reached; per circuit and class.
- Medals: bronze a first evening, silver somebody who plays racing games (or a fast driver who leans on the walls), gold the best clean run, author the scripted expert. After a change to a circuit or the handling, set the
  suggested `medals` in the layouts and raise `TIMES` in `src/app/save.ts`, which drops old best times and ghosts.

## The real game, driven like a person: `node tools/drive.mjs --track boreal --shots`
The same driver at the real keyboard of the real page, in real time (a race takes four minutes). Prints the same measures as `--human`, pictures go to `shots/drive`.

## Is the car in the picture? `node tools/camera.mjs`
Races one lap with every car, without a browser, and prints where the player's car sits on screen per kind of road (loop, tube, hairpin, landing …) and how
often it is cropped or leaves the middle half of the width (a drift must not slide it under the speedometer). `--track <id>`, `--cam far`, `--diff apex`, `--verbose` (worst moments). Run it when a layout has tight loops, tubes or crests.

## Garbage per frame: `node tools/alloc.mjs`
Runs the real game with AI at the wheel and prints KB per frame by file and function, collected objects included. `--track`, `--frames 600`, `--warm 60`
(seconds before measuring: short warm-ups report numbers up to four times higher, because cold code boxes its numbers).

## Playing it by machine: `npm run e2e`
- `node tools/e2e.mjs [--shots] [--mode single|trial|gp]` goes title → menu → garage → circuit → race → pause → photo → finish → results → menu with real key
  presses. A small bot drives by keyboard for 25 s; the last 260 m of the race are reached by moving the car, not by driving all laps.
- `node tools/e2e-devices.mjs [--shots] [--only touch]` covers gamepad (dead zone, rumble, unplugging), touch, blur, quality switching, settings after a reload,
  photo capture, window shapes from 16:10 to 21:9, leaving a race by accident (Ctrl W, Alt Left), key remapping, the countdown after a pause, a full time trial and its ghost, a whole championship with the same eight names from grid to podium, old and broken
  saves and missing WebGL. Pictures land in `shots/e2e` and `shots/devices`.
- `e2e.mjs` also fails when the page loads again, crashes or loses its graphics. Vite's own client reloads a page when the test server's socket drops; the suites give it a dummy socket, and a build has no such client.

## The offline build: `npm run build:offline`, `npm run e2e:offline`
- `tools/offline.mjs` writes `dist/offline/AFTERGLOW-GP/` and the ZIP: one classic script, styles with the fonts inside, and every asset as `data/<path>.js` with base64 in it. `src/core/assets.ts` adds those scripts on demand, because
  browsers refuse `fetch` and module scripts on `file://`. The audio worklet comes from a `data:` address there. Only this script touches `dist/offline`; `npm run build` leaves other folders in `dist` alone.
- `node tools/e2e-offline.mjs [--browser msedge] [--shots] [--compare <web build>]` unpacks the ZIP into a folder with an awkward name and plays from there: title, garage, every circuit with sound, a Grand Prix to the podium, saves after a
  reload and a restart, no network, no data file unused. `--compare` adds the load times of a web build.
- `e2e.mjs` and `e2e-devices.mjs` take `--url file:///…/index.html` to play any finished build.
- Those load times are with the shaders already compiled. The very first start on a computer takes about 10 s (measured by making every shader unique), and the picture stands still meanwhile.

## Contracts worth knowing
- `VehicleState.quat` already contains road surface, ramp slope, air attitude, trick spins and hit spins. `roll`, `pitch`, `heave` are only the body on its
  suspension: roll > 0 leans right, pitch > 0 nose up, heave > 0 up (metres).
- Modules load one by one with stand-ins (`src/app/modules.ts`), and a visual part that throws five times in a row is switched off: read the console.
