# AFTERGLOW GP

A 3D futuristic racing game that runs in the browser: six cars, four circuits, single race, time trial, Grand Prix and two players on one screen. Keyboard, gamepad or touch.

## Play without installing anything

`npm run build:offline` makes `dist/offline/AFTERGLOW-GP.zip`. Copy it to any PC, unpack it and double-click `index.html` (Chrome or Edge). The `README.txt` inside is for the player: controls, gamepad, what to do when it is slow.

## Work on it

Needs Node 22 or newer and Google Chrome (the tests drive the real browser).

```
npm install
npm run dev             # development server, prints the address
npm run build           # web build in dist/, needs a web server; npm run preview shows it
npm run build:offline   # folder and ZIP in dist/offline/, runs from the file system
```

## Test it

```
npm run check                                # types
npm run sim                                  # thousands of races without graphics: balance, rules, medals
npm run e2e                                  # the real game, driven by keyboard, gamepad and touch
npm run build:offline && npm run e2e:offline # unpacks the ZIP and opens it from the file system
```

`docs/TOOLS.md` explains every tool, the URL parameters (`?track=boreal&q=low&skip=1`) and the test handle `window.__ag`.

## Where things are

| Path | What |
| --- | --- |
| `src/main.ts`, `src/app` | start, game flow, saves, garage and podium stages |
| `src/sim` | driving, rivals, items, rules; no graphics, always the same result for the same seed |
| `src/render` | the picture: engine, sky, effects, cameras |
| `src/cars`, `src/tracks` | car models and paints; the four circuits, one folder each |
| `src/audio`, `src/ui` | sound and music; menus and race display |
| `src/core` | shared types, settings, and `assets.ts`, the only place that loads files |
| `public/assets` | models, music, textures, all made for this game |
| `tools` | builds, tests, screenshots; `tools/blender` and `tools/audio` make the assets |
| `docs` | design, rendering, performance, tools, track notes |

Load files only through `src/core/assets.ts`: `fetch` does not work when the game is opened from the file system.
