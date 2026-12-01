#!/bin/sh
# Bundle de producción de server.ts. No incluye .env ni secretos.
# No usa --packages=external: node_modules queda dentro del archivo.
# Mismo comando que cPanel, con el vite-stub de este directorio.
set -eu
cd "$(dirname "$0")/.."
STUB="./deploy/vite-stub.mjs"
OUT="${1:-server.cjs}"
npx esbuild server.ts \
  --bundle \
  --platform=node \
  --target=node22 \
  --format=cjs \
  --alias:vite="$STUB" \
  --define:import.meta.env={} \
  --outfile="$OUT"
echo "sha256 $(sha256sum "$OUT" | awk '{print $1}')"
echo "bytes $(wc -c < "$OUT" | tr -d ' ')"
