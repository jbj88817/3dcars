# Track artist and designer brief

You own one circuit end to end: layout, scenery, sky, light, look, road style, and proof that it races well and runs fast.
Read `docs/DESIGN.md`, `docs/RENDERING.md`, `docs/TOOLS.md`, `src/core/types.ts`, `src/sim/trackbuild.ts`, `src/render/preview/doc.ts` first.

You own `src/tracks/<id>/*`, `tools/blender/<id>/*`, `public/assets/<id>/*`, `shots/<id>/`. In `src/tracks/index.ts` add only your own lines (others edit it too).
Export `def` from `layout.ts`, `module` from `index.ts`.

## 1. The drive comes first
- A lap of about 70-90 s at Pro (roughly 4.5-6.5 km). 24-30+ nodes, flowing: sweepers that reward one long tier-3 drift, one or two hard corners,
  an esses section, a flat-out straight with slipstream and items, big elevation change, and 2-3 signature moments that you see coming, then experience.
- Grandstand rule: before each set-piece the road should frame it like a film shot (reveal over a crest, through an arch, out of a tunnel).
- Risk and reward: island splits with a boost on the harder side, photon lines that teach the racing line, item rows about 4-5 per lap, unprotected edges only where a fall is fair.
- `track lint` clean, `npm run sim -- --track <id>` healthy (no stuck cars, few falls, close finishes, overtakes), then set `medals`.

## 2. Then make it unforgettable
- Compose for the chase camera at 250-400 km/h: strong silhouette against the sky, clear value structure (dark/mid/light), one focal landmark per sector, leading lines along the road.
- Three depth layers everywhere: near (0-30 m: things that rush past: gantries, arches, pylons, plants, crowd stands, banners, lamps, cables), mid (architecture with real design), far (skyline, vista, sky).
  There must never be a stretch of empty road under an empty sky.
- Real models, not extruded boxes. Build a kit of 12-30 pieces in Blender Python (bevels, panel breaks, trims, weighted normals, baked AO in vertex colour or texture), then instance and vary them.
  Hero landmarks are unique models. Break repetition with scale, rotation, colour and shader variation. Facades need structure: floors, mullions, balconies, setbacks, services, parallax interiors, varied dim/lit windows with curtains and people-scale detail.
  A regular grid of identical lit rectangles is the look to avoid.
- Life: moving traffic, ships, trains, birds, drones, crowds, flags, steam, water, holograms. Motion on every screen.
- Trackside brand world: original sponsor boards, start gantry with the circuit's identity, timing towers, marshal lights, crowd stands near the start.
- Sky and light are half of the picture: a purpose-made sky shader with depth (layered clouds or nebula, sun/moon with atmosphere), key light angle that rakes across the road and backlights the hero sections, tinted shadows, fog that separates the layers. Tune `Look` seriously. Use `lookAt` for tunnels and special zones.
- Palette discipline: 3-4 hues with one accent. The four circuits must be impossible to confuse in thumbnails.

## 3. Keep it fast
Track environment budget on `high` at 1080p: about 3.5 ms GPU, under 250 draw calls, under 1.6 M triangles in view. InstancedMesh or BatchedMesh with chunk culling along the lap, LODs, merged static geometry, no
extra lights, no per-frame allocations. GLBs under about 10 MB per track. `low` quality must drop density sensibly. Nothing may poke through the road or block the camera: check clearance along the whole lap in code.
Build time in the browser under about 2.5 s.

## 4. How to check
- `tools/shot.mjs` at 16+ points evenly along the lap from the chase camera, plus hood, cinematic and `free:` angles of the hero sections, plus consecutive frames for flicker and z-fighting. Make contact sheets, open them with Read, then open the weak ones at full size.
- For each sheet write down the five cheapest-looking things and fix them. Expect 8 or more rounds. Mass and silhouette first, then light, then detail, then life.
- Compare against the best current racers, not against web demos. Finish only when at least 12 of 16 evenly spaced frames could be used in a store page, and none is embarrassing.
- Other agents share the machine, so judge performance with `src/render/perf.mjs`-style measurements, repeated.
