#!/usr/bin/env bash
# Convert the official Les 3 Vallées piste map PDF into the image the map viewer uses.
# Usage: scripts/convert-piste-map.sh path/to/plan-3-vallees-pdf.pdf [dpi]
# Needs poppler-utils (pdftoppm, pdfinfo) and ImageMagick or cwebp is optional.
# Then update src/data/piste-map.json (image, width, height) as printed below.
set -euo pipefail
pdf="${1:?usage: $0 plan-3-vallees-pdf.pdf [dpi]}"
dpi="${2:-200}"
out_dir="public/maps"
base="$out_dir/plan-3-vallees"
mkdir -p "$out_dir"
pdfinfo "$pdf" | grep -E 'Pages|Page size' || true
pdftoppm -f 1 -l 1 -r "$dpi" -jpeg -jpegopt quality=85 -singlefile "$pdf" "$base"
size=$(identify -format '%w %h' "$base.jpg" 2>/dev/null || python3 -c "from PIL import Image;im=Image.open('$base.jpg');print(*im.size)")
read -r w h <<<"$size"
echo "Wrote $base.jpg (${w}x${h}, $(du -h "$base.jpg" | cut -f1))"
echo "Now set in src/data/piste-map.json:"
echo "  \"image\": \"/maps/plan-3-vallees.jpg\", \"width\": $w, \"height\": $h"
echo "Check the map's publishing permission before deploying publicly."
