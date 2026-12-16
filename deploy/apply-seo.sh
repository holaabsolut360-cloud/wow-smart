#!/bin/bash
# Copia la capa SEO junto al server.cjs vivo. No toca server.cjs ni dist.
set -euo pipefail
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
if [ -f "$SCRIPT_DIR/seo-layer.cjs" ]; then
  PKG=$SCRIPT_DIR
else
  PKG=$(cd "$SCRIPT_DIR/.." && pwd)
fi
ROOT=${WOWsmart_ROOT:-$HOME/wowsmart}
INDEX="$ROOT/dist/index.html"
if [ ! -f "$INDEX" ] || ! grep -q 'index-nVYvMmVn-p1125e.js' "$INDEX"; then
  echo "Rechazado: $INDEX no es el build vivo p1125e (index-nVYvMmVn-p1125e.js)." >&2
  exit 1
fi
for need in "$PKG/app.cjs" "$PKG/seo-layer.cjs" "$PKG/seo-pages/manifest.json"; do
  if [ ! -f "$need" ]; then
    echo "Falta $need" >&2
    exit 1
  fi
done
node --check "$PKG/seo-layer.cjs"
node --check "$PKG/app.cjs"
STAMP=$(date +%Y%m%d%H%M%S)
cp -a "$ROOT/app.cjs" "$ROOT/app.cjs.pre-seo-$STAMP"
printf '%s\n' "$ROOT/app.cjs.pre-seo-$STAMP" > "$ROOT/app.cjs.pre-seo-latest"
cp -a "$PKG/seo-layer.cjs" "$ROOT/seo-layer.cjs"
rm -rf "$ROOT/seo-pages"
cp -a "$PKG/seo-pages" "$ROOT/seo-pages"
cp -a "$PKG/app.cjs" "$ROOT/app.cjs"
mkdir -p "$ROOT/tmp"
touch "$ROOT/tmp/restart.txt"
echo "Capa SEO aplicada. Backup: $ROOT/app.cjs.pre-seo-$STAMP"
echo "server.cjs y dist no se modificaron."
