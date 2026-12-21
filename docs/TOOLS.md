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
  loops r ≥ 45; crests with R < 330 m lift the car. A lap of 5.5-7 km takes 65-80 s.
