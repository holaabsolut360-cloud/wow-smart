#!/bin/sh
# Copia el paquete de Izipay encima de la instalación en cPanel.
# No reinicia Node. No borra Catalog ni el resto de p1125e.
# Se niega a correr si el server.cjs vivo no es el bundle v6-11
# o si dist no es el build p1125e.
set -eu
APP="${APP:-/home/utlgeleo/wowsmart}"
EXPECTED="6aa0c005233bff0826882a8701c7c9bc5a295b7e863e9b7fdefaf9ca4cdc536b"
HERE="$(CDPATH= cd -- "$(dirname "$0")" && pwd)"

die() { echo "apply.sh: $*" >&2; exit 1; }

[ -f "$APP/server.cjs" ] || die "no está $APP/server.cjs"
LIVE="$(sha256sum "$APP/server.cjs" | awk '{print $1}')"
[ "$LIVE" = "$EXPECTED" ] || die "server.cjs vivo es $LIVE, se esperaba $EXPECTED. No se cambió nada."

INDEX_JS="$APP/dist/assets/index-nVYvMmVn-p1125e.js"
CHECKOUT="$APP/dist/assets/Checkout-tgzT-B32-p1125e.js"
DASHBOARD="$APP/dist/assets/Dashboard-BmvQ0toG-p1125e.js"
CATALOG="$(ls "$APP/dist/assets"/Catalog-*-p1125e.js 2>/dev/null | head -n 1 || true)"
[ -f "$INDEX_JS" ] || die "dist no tiene index-nVYvMmVn-p1125e.js"
[ -f "$CHECKOUT" ] || die "dist no tiene Checkout-tgzT-B32-p1125e.js"
[ -f "$DASHBOARD" ] || die "dist no tiene Dashboard-BmvQ0toG-p1125e.js"
[ -n "$CATALOG" ] || die "dist no tiene el Catalog p1125e. No es el frontend en vivo."
grep -q "Checkout-tgzT-B32-p1125e.js" "$INDEX_JS" || die "el index p1125e no apunta al Checkout conocido"
grep -q "p1125e" "$APP/dist/index.html" || die "index.html no es el de p1125e"

for f in server.cjs dist/assets/Checkout-tgzT-B32-p1125e.js dist/assets/Dashboard-BmvQ0toG-p1125e.js dist/assets/IzipayRenewal-p1125e.js; do
  [ -f "$HERE/$f" ] || die "falta el archivo del paquete: $f"
done

STAMP="$(date +%Y%m%d%H%M%S)"
BACKUP_DIR="$APP/../wowsmart-pre-apply-$STAMP"
mkdir -p "$BACKUP_DIR/dist/assets"
cp -a "$APP/server.cjs" "$BACKUP_DIR/server.cjs"
cp -a "$CHECKOUT" "$DASHBOARD" "$BACKUP_DIR/dist/assets/"
echo "copia de seguridad local: $BACKUP_DIR"

cp -a "$HERE/server.cjs" "$APP/server.cjs"
cp -a "$HERE/dist/assets/Checkout-tgzT-B32-p1125e.js" "$CHECKOUT"
cp -a "$HERE/dist/assets/Dashboard-BmvQ0toG-p1125e.js" "$DASHBOARD"
cp -a "$HERE/dist/assets/IzipayRenewal-p1125e.js" "$APP/dist/assets/IzipayRenewal-p1125e.js"

echo "listo. No reinicié Node. Catalog y el resto de p1125e no se tocaron."
echo "Reinicia la app en cPanel cuando quieras cargar el server.cjs nuevo."
echo "Para volver atrás: deploy/restore.sh --apply"
