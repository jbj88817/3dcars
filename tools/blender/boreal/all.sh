#!/bin/bash
# Rebuilds the whole world from the layout. Usage: tools/blender/boreal/all.sh [voxel size, default 1.5]
set -e; cd "$(dirname "$0")"; P=../../../.venv/bin/python
mkdir -p ../../../node_modules/.cache/boreal; (cd ../../.. && node tools/track.mjs json boreal node_modules/.cache/boreal/track.json --step 2)
[ -f ../../../node_modules/.cache/boreal/outer.npy ] || $P mountains.py
$P world.py; $P ice.py "${1:-1.5}"; $P terrain.py
