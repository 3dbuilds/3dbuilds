#!/bin/sh
# Compress a place's GLB files in place with meshopt (geometry quantised and packed), and write simplified
# *.lod.glb versions of the heavy models for the mid and low graphics tiers.
# It needs gltf-transform, which is not part of the template: npm install --no-save @gltf-transform/cli (free, MIT). Written for macOS.
# Run after tools/blender/build_*.py, which always writes uncompressed files.
#   tools/compress-place.sh game/public/places/<your place>
set -e
DIR="$1"
BIN="$(cd "$(dirname "$0")/.." && pwd)/node_modules/.bin/gltf-transform"
rm -f "$DIR"/*.lod.glb
for f in "$DIR"/*.glb; do
  # props.glb holds the sources for instancing; the game reads their raw geometry, so it stays unquantised
  case "$f" in *props.glb|*character.glb) continue ;; esac
  before=$(stat -f %z "$f")
  case "$f" in
    *terrain.glb|*arch.glb|*cliffs.glb|*backdrop.glb)
      lod="${f%.glb}.lod.glb"
      "$BIN" simplify "$f" "$f.s.glb" --ratio 0.22 --error 0.004 > /dev/null
      "$BIN" meshopt "$f.s.glb" "$lod" --level medium > /dev/null
      rm "$f.s.glb"
      echo "$(basename "$lod"): $(stat -f %z "$lod") bytes" ;;
  esac
  "$BIN" meshopt "$f" "$f.tmp.glb" --level medium > /dev/null
  mv "$f.tmp.glb" "$f"
  echo "$(basename "$f"): $before -> $(stat -f %z "$f") bytes"
done

# web copies the game reads (gzip glb, packed heights): see tools/place/pack.py
"${PYTHON:-python3}" "$(dirname "$0")/place/pack.py" "$DIR"    # needs numpy
