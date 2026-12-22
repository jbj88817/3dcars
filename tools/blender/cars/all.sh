#!/bin/sh
# Rebuilds all six cars side by side. Extra arguments go to build.py (e.g. --fast).
cd "$(dirname "$0")/../../.." || exit 1
for c in ${CARS:-aurelle hadrian lancet basalto selkie shrike}; do .venv/bin/python tools/blender/cars/build.py $c "$@" > node_modules/.cache/afterglow-cars/$c.log 2>&1 & done; wait
for c in ${CARS:-aurelle hadrian lancet basalto selkie shrike}; do grep -E "lod[012]:|Error|error" node_modules/.cache/afterglow-cars/$c.log || tail -5 node_modules/.cache/afterglow-cars/$c.log; done
