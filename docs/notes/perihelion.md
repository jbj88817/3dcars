# Perihelion, driving notes
Drives well: 81 s laps at Pro, 5.2 s per lap won by drifting, the most lead changes on Cadet.

1. **`sail` jump: landings of 42 m/s (Pro) and 51 m/s (Apex) downwards** (lint warns too, s 4880 and 4974). Flight is 2.4-2.7 s and cars come down past the end of the slope. Give the landing
   more fall (slope -0.1 → -0.2 over 160 m instead of 80 m) or lower the ramp from h 2.6 to 1.8. Apex cars also touch the right wall at s 5200 while still settling (7 per race).
2. **Rock entry (s 4100): 7 hits at Pro, 14 at Apex, up to 44 m/s, all on the inside right.** `turn(44, 88)` follows a 40 m straight out of the wide ribbon with `ease 0.7`, so it tightens at once inside the tunnel mouth.
   R 110 or `ease: 0.5` would do it; opening the road to 23 m there helps too.
3. `t2x` / `loopIn` (s 2600, 2800): 6 hits each at Pro, on the left, in the tube transition and the hard left after it. `hardA` (R 70, ease 0.6) comes 45 m after the tube opens. 80 m would let the pack sort itself out.
4. s 3800 (hardBx exit): the only place with falls, 0.4 per race at Pro and 1.1 at Apex. Fair, keep it.
5. Avenue island (s 6800): the right-hand lane beyond the island is 6.5 m; the line goes left. Fine as the risky lane if the boost is there.
6. Medals are too generous. Suggested at Pro, three laps: `medals: [224, 228, 236, 247]`.
