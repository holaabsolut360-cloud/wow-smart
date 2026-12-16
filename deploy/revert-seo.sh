#!/bin/bash
# Vuelve al app.cjs anterior y quita la capa SEO. No toca server.cjs ni dist.
set -euo pipefail
ROOT=${WOWsmart_ROOT:-$HOME/wowsmart}
LATEST="$ROOT/app.cjs.pre-seo-latest"
if [ ! -f "$LATEST" ]; then
  echo "No hay $LATEST. No revierto a ciegas." >&2
  exit 1
fi
BACKUP=$(cat "$LATEST")
if [ ! -f "$BACKUP" ]; then
  echo "No existe el backup $BACKUP" >&2
  exit 1
fi
cp -a "$BACKUP" "$ROOT/app.cjs"
rm -f "$ROOT/seo-layer.cjs"
rm -rf "$ROOT/seo-pages"
mkdir -p "$ROOT/tmp"
touch "$ROOT/tmp/restart.txt"
echo "Restaurado $BACKUP"
echo "server.cjs y dist siguen igual."
