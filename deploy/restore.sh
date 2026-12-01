#!/bin/sh
# Restaura server.cjs y el dist p1125e desde el respaldo tomado antes de Izipay.
# Sin --apply solo lista. No borra el respaldo.
set -eu
APP="${APP:-/home/utlgeleo/wowsmart}"
BACKUP="${BACKUP:-/home/utlgeleo/backups/wowsmart-pre-izipay-202611302051.tar.gz}"
APPLY=0
[ "${1:-}" = "--apply" ] && APPLY=1

die() { echo "restore.sh: $*" >&2; exit 1; }
[ -f "$BACKUP" ] || die "no está el respaldo $BACKUP"

echo "respaldo: $BACKUP"
tar -tzf "$BACKUP" | grep -E 'server\.cjs$|Checkout-tgzT-B32-p1125e\.js$|Dashboard-BmvQ0toG-p1125e\.js$|index-nVYvMmVn-p1125e\.js$|index\.html$|Catalog-.*p1125e\.js$' || true

if [ "$APPLY" != 1 ]; then
  echo "dry-run. Para extraer encima de $APP: restore.sh --apply"
  exit 0
fi

# El tar puede guardar rutas wowsmart/... o solo los archivos.
# Se extrae en un temporal y se copian las rutas conocidas.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
tar -xzf "$BACKUP" -C "$TMP"

found=0
# shellcheck disable=SC2044
for f in $(find "$TMP" -type f \( -name server.cjs -o -name 'Checkout-tgzT-B32-p1125e.js' -o -name 'Dashboard-BmvQ0toG-p1125e.js' -o -name 'index-nVYvMmVn-p1125e.js' -o -name index.html -o -name 'Catalog-*-p1125e.js' -o -name 'ws-polish-p1125e.css' \)); do
  base="$(basename "$f")"
  case "$base" in
    server.cjs) dest="$APP/server.cjs" ;;
    index.html) dest="$APP/dist/index.html" ;;
    *) dest="$APP/dist/assets/$base" ;;
  esac
  mkdir -p "$(dirname "$dest")"
  cp -a "$f" "$dest"
  echo "restaurado $dest"
  found=1
done
[ "$found" = 1 ] || die "el tar no trae server.cjs ni los assets p1125e esperados"
# El chunk nuevo de la tarjeta no existe en el respaldo: se quita para no dejar un import colgando.
rm -f "$APP/dist/assets/IzipayRenewal-p1125e.js"
echo "listo. Reinicia la app de Node para volver al server.cjs del respaldo."
