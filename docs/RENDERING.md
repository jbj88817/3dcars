# Rendering

How to make things that sit correctly in the AFTERGLOW GP picture. Written for track, car and app authors. Code: `src/render`.
Everything is linear HDR until the final grade. Never tonemap, fog or colour-correct opaque materials yourself.

## The frame

1. Shadows (up to 3 cascades), 0.5-3 faces of the reflection cubemap around the player.
2. Opaque objects, then the sky, into an HDR target. **Alpha is reflectivity, not opacity.**
3. AO + light shafts, screen-space reflections (SSR), then **fog** for everything opaque and the sky.
4. Transparent objects. They fog themselves (automatic for built-in materials).
5. TAA, depth of field, motion blur, bloom, lens, grade.

## Built-in materials (start here)

`MeshStandardMaterial` / `MeshPhysicalMaterial` work as they are: shadows, reflections, fog and effect lights are patched in.

| I want | Do |
|---|---|
| A matte or normal surface | nothing |
| Live screen reflections (wet ground, polished floor, water) | `mat.defines = { STANDARD: '', AG_SSR: '' }`, roughness < 0.5 |
| A fixed reflectivity | `mat.defines = { STANDARD: '', AG_GLOSS: '0.7' }` (a number or GLSL expression) |
| Glow | `emissive` + `emissiveIntensity`, see ranges below |
| No fog on a transparent material | `defines.AG_NO_FOG = ''` |

`MeshPhysicalMaterial` also needs `PHYSICAL: ''` when you replace `defines`. Do not set `scene.environment`, `scene.fog`, `toneMapping`
or add shadow-casting lights: the engine owns the sun, hemisphere light, environment map and fog, all driven by `Look`.
Extra point lights cost every material; use emissive surfaces and bloom instead.

## Alpha = gloss

Opaque alpha: `0` no SSR, `0..1` gloss, `1..2` animated water with gloss `a - 1`.
SSR **replaces** the cubemap reflection the material already added, so both must agree. In a custom shader always use this pair:

```glsl
c += agEnvRadiance(reflect(-V, N), agGlossToRough(gloss)) * agMirror(gloss, dot(N, V));
gl_FragColor = vec4(c, gloss);
```

Convert roughness with `agRoughToGloss(rough)`. Any other curve gives dark holes around reflected lights. Typical gloss: polished stone 0.4,
wet asphalt 0.66, puddle or glass 0.95.

## Emissive ranges

Linear values before exposure (looks use about 0.9-1.1). Bloom starts around the look's `bloom.threshold`.

| Value | Reads as |
|---|---|
| 0.3-0.8 | lit panel, dim window |
| 1-2 | window, sign face: coloured, little bloom |
| 3-6 | neon tube, light line: clear halo |
| 8-20 | small lamp, thruster core |
| 30+ | tiny and brief only (sparks, flashes) |

**Large areas must stay under about 1.5**: a 16 x 5 m curtain at 1.4 already tints the whole picture. Big and bright is what makes everything
look like mush. Keep saturated colours saturated: raise intensity, do not add white.

## Shader chunks

Use with `#include <...>` in any `ShaderMaterial`. The per-frame data (`agTime`, `agSunDir`, `agCarPos`, ...) is one uniform block and binds itself.

| Chunk | Gives | Uniforms to pass from `ctx.shared` |
|---|---|---|
| `ag_common` | `agTime.x` seconds, `agRes`, `agWeather`, `agNoise`, `agFbm`, `agHash*`, `agLine` (anti-aliased line), `agAmbient(N)`, `agFxDiffuse(P,N,wrap)`, `agFog`, `agApplyFog`, `agApplyFogAdd`, gloss helpers | none |
| `ag_env` | `agEnvRadiance(dir, rough)`, `agEnvIrradiance(N)` | `agEnv`, `agEnvLod` |
| `ag_sun` | `agSunShadow(P, N)` 0..1 (includes `ag_common`) | `agShadow0`, `agShadow1`, `agShadow2` |
| `ag_soft` | `agSoft(metres)` soft intersection, `agSceneZ()` | `agSceneDepth`, `agProjZ` |

Pass the shared uniform **objects by reference** (`agEnv: shared.agEnv`), never copies of their values. Also shared: `agSceneColor`
(refraction), `agNoiseTex`, `agAsphalt`, `agRipple` (tiling detail maps).

**Complete working examples: `src/render/preview/doc.ts`** (an instanced lit facade and a soft light curtain). Copy from there.

## Transparent and additive

Use `PREMULT` from `src/render`: `new ShaderMaterial({ ...PREMULT, ... })` and write `vec4(light * a, cover)`.
`cover` 0 = pure light, 1 = hides what is behind. It is also the TAA hint, so **fast-moving light needs cover > 0** or it ghosts.

- Fog in the shader: `agApplyFog` for surfaces, `* agFog(P).a` for light.
- `AdditiveBlending` works on built-in materials (fog handled), but washes out on bright skies; prefer `PREMULT`.
- Transparent things are not in SSR, AO or shadows, and are blurred like the background behind them.
- Avoid large overlapping layers. Prefer alpha-tested opaque for foliage and fences.

**Ghost cars:** `makeHologram(visual.group, color)` from `src/render` converts a whole car. Add the object to the `setMovers` list too, or motion
blur smears it. Anything else that keeps pace with the camera needs the same: only the 8 movers have their own motion vectors.

## Sky

Pass one object to `engine.setSky` (the app does it with your `TrackEnvironment.sky`). It is drawn last, centred on the camera and forced to the far
plane, so its size does not matter. It is also what reflections see. The engine fogs it: leave the horizon clean. Sun disc: 20-60.

## Layers

`object.layers.set(n)`: 0 everything, 1 main view only, 2 reflections only, 3 shadows only. Put small props and particles on 1 to keep
the cubemap cheap. A simple proxy on 2 or 3 can stand in for a heavy building.

## Looks

`Look` is the whole mood: sun, ambient, fog, exposure, bloom, grade, SSR, weather. `setLook` fades smoothly, so `lookAt(s, out)` may switch
at tunnel mouths: write into `out`, allocate nothing. In tunnels set `weather.kind = 'none'`, lower the sun and raise `exposure` a little.
Night effects (underglow, head lights, calmer trails) follow the key light: full below about 0.5, off above 1.7. Light roads: `RoadStyle.base` near `#c2b8a6`; pure white clips.

## Light on the cars

Car paint and tech materials (`AG_CAR_RIG` in `src/cars/materials.ts`) get a camera-side key, a soft box highlight and a rim in the shader, no real
lights. It only fills what the place leaves dark, follows the exposure and leans towards the sky colour. `Look.carLight` scales it (default 1, 0 = off,
the garage uses 0). Values: `Engine.rig`. The car the view follows gets the full rig, others `rig.rival`.

## Several views (split screen)

```ts
engine.setViews([{ x, y, w, h, focus: carA.group }, { x, y, w, h, focus: carB.group }]); // canvas pixels, origin bottom left; null = one view again
engine.resize(W, H, 1);
engine.useView(0); engine.setLook(lookA); engine.render(camA, fxA, dt, time);
engine.useView(1); engine.setLook(lookB); engine.render(camB, fxB, dt, time); engine.useView(0);
```

Each view keeps its own look, history and reflections; `focus` is the car that gets the light rig and must stay sharp in motion blur.
Call `resetView()` after a camera cut. Working example: `src/app/duo.ts`.

## Effects near the camera

Glows, rings, hot smoke and debris fade before they fill the picture, puffs between camera and player turn thin, and a blast close to the camera is
smaller. Keep that rule for new effects: **the road ahead stays readable**. The wide glow has a memory of 0.09 s, so posts passing in front of the sun
do not make the picture blink. Rain drops on the lens stay out of the middle for the same reason: they would bend the player's car and the road.

## Performance

`high`, 1920x1080, M1 Max: GPU < 11 ms, CPU < 5 ms, < 450 draw calls, < 2.5M triangles.
Measured on the real tracks: see [PERF.md](PERF.md).
**Plan for at most 3.5 ms and 250 calls for an environment.**

- Repeat with `InstancedMesh` or `BatchedMesh`, split into chunks of 100-300 m so they can be culled. Call `computeBoundingSphere()`.
- Every shadow caster is drawn once per cascade, and everything on layer 0 again in the cubemap. Turn `castShadow` off for small or distant things.
- Create all materials and objects before `warmup`, also hidden ones: it draws everything in the scene once, whatever `visible` says. A material first
  seen mid-race compiles mid-race. Never toggle `defines`, light counts, `castShadow` or `material.side`. Check with `race.mjs`.
- Allocate nothing in `update()`.
- `stats().gpuMs` reads too high when the GPU is idle (it clocks down) or shared. Nothing decides on it: resolution and quality follow the time between
  frames. Compare with `trackperf.mjs`.

## Tools

Start `npx vite --config src/render/preview/vite.config.ts` (port 5341) and open `/src/render/preview.html?look=night&s=640&live=1`.
URL options are listed at the top of `preview/main.ts`. All scripts are in `src/render/preview/`:

| Script | Use |
|---|---|
| `shot.mjs out.png "look=day&s=560"` | screenshot, `--batch file.json` for many |
| `trackperf.mjs --tracks shinkai --parts 1` | whole-frame cost at the heaviest places of the real tracks; `--also shinkai:3670` adds places, `--screens garage,title,podium` measures the other scenes, `--params "mode=versus&demo=0"` split screen |
| `race.mjs --tracks shinkai` | a real race with every item in use: late shaders, slow frames and whether another program was on the GPU just then; `--repeat 3` compares identical races step by step |
| `signs.mjs --shots shots/render/signs` | do the red chevron boards point into the bend? Reads the pixels of every board; a track with its own signs sets `boards: false` in its `RoadStyle` |
| `perf.mjs "look=night&s=640" 1920 1080` | frame time and what each part costs, in the preview |
| `hitch.mjs` | shaders compiled after warmup, slow frames |
| `alloc.mjs` | garbage per frame by file and function |
| `nan.mjs` | NaN and black-frame check, all tiers and looks |
| `stab.mjs x,y,w,h base` | shimmer in 8 consecutive `cam=pan` frames; always compare with TAA off |

`&debug=ssr|ssr0|ao|gloss|normal|vel|bloom|hdr|opaque|reactive` shows a buffer (`ssr` shows absolute differences, not brightness).
`&doc=1` shows the example materials.
