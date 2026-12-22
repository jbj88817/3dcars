# Performance

Measured on 22 December 2026 on a MacBook Pro M1 Max, Chrome 159 (Metal), the real game with eight cars, interface and simulation.

**Budget for `high`:** a frame under 11 ms at 1920x1080 and under 16.6 ms at 2560x1440, main thread under 5 ms, under 450 draw calls, under 2.5M triangles,
no shader compiled and no frame over 25 ms during a race.

`frame` is the wall time of a whole frame with the graphics card kept busy, so it covers GPU and main thread. `cpu` is the main thread's share.

## Circuits, `high`, heaviest places

The places come from a scan of the lap (24 points), plus the ones with the newest scenery.

| Circuit, s | 1080p frame | cpu | calls | triangles | 1440p frame | cpu | calls | triangles |
|---|---|---|---|---|---|---|---|---|
| Shinkai 0 | 6.7 ms | 0.7 | 267 | 1.30M | 10.4 ms | 0.8 | 267 | 1.30M |
| Shinkai 458 | 6.6 | 0.7 | 294 | 1.46M | 10.3 | 0.7 | 294 | 1.44M |
| Shinkai 3670 (holograms) | 6.8 | 0.7 | 293 | 1.28M | 10.4 | 0.7 | 293 | 1.28M |
| Shinkai 7063 | 7.0 | 0.7 | 294 | 1.51M | 10.8 | 0.8 | 294 | 1.51M |
| Perihelion 3222 | 7.7 | 1.1 | 108 | 1.48M | 11.3 | 1.1 | 129 | 1.95M |
| Perihelion 4189 | 7.9 | 1.1 | 131 | **2.70M** | 11.5 | 1.2 | 131 | 2.09M |
| Perihelion 6767 | 7.7 | 1.0 | 111 | 2.14M | 11.1 | 1.1 | 132 | **2.83M** |
| Meridian 3154 | 9.5 | 3.0 | 176 | **2.61M** | 12.8 | 3.2 | 176 | **2.61M** |
| Meridian 4114 | 9.8 | 2.7 | 192 | **2.77M** | 13.1 | 3.0 | 192 | **2.77M** |
| Meridian 4525 | 10.1 | 2.8 | 156 | 2.21M | 13.5 | 3.1 | 156 | 2.21M |
| Meridian 4580 | 9.4 | 2.5 | 163 | 2.10M | 12.8 | 2.7 | 163 | 2.10M |
| Boreal 1278 | 8.6 | 0.9 | 157 | 1.71M | 13.0 | 0.8 | 141 | 1.72M |
| Boreal 1757 | 8.0 | 0.8 | 159 | 1.78M | 13.0 | 0.8 | 147 | 1.75M |
| Boreal 2875 | 7.4 | 0.9 | 161 | 1.97M | 11.5 | 0.9 | 158 | 1.88M |
| Boreal 5720 | 8.1 | 0.9 | 166 | 1.86M | 12.4 | 0.8 | 152 | 1.58M |

Every place is inside the time budget. Bold triangle counts are over 2.5M: they do not cost the frame rate here, but they leave less room for slower machines.
Calls and triangles at one place vary with the cascade and the cubemap faces drawn in that frame.

## Other scenes, `high`

24 moments over the first 20 seconds, for split screen the heaviest place of a scan. The title has the least room at 1440p: depth of field costs 1.4 ms there.

| Scene | 1080p middle / highest | cpu | calls | triangles | 1440p middle / highest |
|---|---|---|---|---|---|
| Garage | 4.9 / 5.0 ms | 0.6 | 66 | 0.73M | 7.2 / 7.2 ms |
| Title (on Meridian) | 8.6 / 10.9 ms | 2.9 | 187 | 2.24M | 12.3 / 15.7 ms |
| Podium (on Meridian) | 6.7 / 6.8 ms | 0.9 | 99 | 2.00M | 9.9 / 10.1 ms |
| Split screen, Meridian 4388 | 9.0 ms | 3.4 | 287 | **3.37M** | 10.0 ms |
| Split screen, Shinkai 0 | 6.4 ms | 1.7 | **507** | **2.82M** | 8.2 ms |

Split screen draws the scene twice and runs one tier down: someone who picks `high` gets `medium` for both halves, at up to 3.15 million pixels, which is
92 % of the full resolution at 1440p. Its calls and triangles are the sum of both halves.

## Other tiers, 1920x1080, heaviest place

| | low | medium | high | ultra |
|---|---|---|---|---|
| Meridian 4467 | 3.4 ms | 6.5 | 9.9 | 12.9 |
| Shinkai 7063 | 2.4 ms | 5.6 | 7.0 | 8.6 |

## Hitches

A whole race in real time in which all cars use every item all the time (`race.mjs`):

| Circuit | Shaders linked or compiled | 2560x1440 | 1920x1080 |
|---|---|---|---|
| Shinkai | 0 | 4,697 frames, none over 16.8 ms | 4,744 frames, none over 16.8 ms |
| Perihelion | 0 | 4,902 frames, none over 16.8 ms | 4,825 frames, none over 16.8 ms |
| Meridian | 0 | 4,411 frames, none over 16.8 ms | 4,275 frames, none over 16.8 ms |
| Boreal | 0 | 5,143 frames, none over 16.8 ms | 5,101 frames, none over 16.8 ms |

These are the undisturbed runs. Out of 25 or so, the others had 1 to 35 single frames of 33 ms (rarely 50 to 100), at other places every time and without a
shader compiled, while other work ran on the same machine: browser tests on the graphics card or simulations on all ten processor cores. The script marks slow
frames with `others: true` in that case; since it also watches the processor, no slow frame was left unmarked. A player with a busy machine will see such frames too.

The same check frame by frame, with every frame waiting for the graphics card (`--repeat`, fixed steps and random numbers): longest frame in three identical
races 12.4 ms on Shinkai, 13.3 ms on Perihelion, 14.2 ms on Boreal, 19.1 ms on Meridian.

## Measure again

```
node src/render/preview/trackperf.mjs --also shinkai:3670,meridian:4580,boreal:5720
node src/render/preview/trackperf.mjs --screens garage,title,podium
node src/render/preview/trackperf.mjs --tracks meridian,shinkai --params "mode=versus&demo=0"
node src/render/preview/race.mjs --size 2560x1440
node src/render/preview/race.mjs --repeat 3
```

- Other programs can only add time. `trackperf.mjs` therefore keeps sampling until five samples agree within 8 % of the fastest and prints how many did.
  A value marked `<` did not get there: it is an upper bound.
- `--parts 1` switches parts off one by one and shows what each saves.
- Do not use `stats().gpuMs` for this: it reads too high when the card is idle or shared.
