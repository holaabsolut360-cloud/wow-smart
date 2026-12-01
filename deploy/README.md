# Despliegue de Izipay sin rehacer el dist p1125e

No se hace merge y no se toca el servidor desde aquí. Este directorio documenta cómo armar el paquete. Los binarios quedan en los artefactos del agente (`izipay-deploy/`), no en git.

## server.cjs

Comando de producción (sin `--packages=external`). El stub es `deploy/vite-stub.mjs`. `npx esbuild` en este repo resuelve esbuild **0.25.12** (el del lockfile).

```sh
npx esbuild server.ts \
  --bundle \
  --platform=node \
  --target=node22 \
  --format=cjs \
  --alias:vite=./deploy/vite-stub.mjs \
  --define:import.meta.env={} \
  --outfile=server.cjs
```

O: `sh deploy/build-server.sh /ruta/server.cjs`.

### Hash del bundle vivo

El archivo en cPanel `/home/utlgeleo/wowsmart/server.cjs` es `6aa0c005233bff0826882a8701c7c9bc5a295b7e863e9b7fdefaf9ca4cdc536b`.

Reconstruí `df31cd0` con ese comando, el `node_modules` de `npm ci` de este lockfile, esbuild 0.21.5 hasta 0.28.2, con y sin `npm prune --omit=dev`, y con varios textos de stub. **Ninguno dio `6aa0c005…`.** El mismo código fuente sí pesa 205698 bytes; eso es `server.ts`, no el bundle (el bundle pesa unos 3.2 MB).

La diferencia está fuera de git: el `vite-stub` exacto que se usó en cPanel y/o el árbol de `node_modules` de esa máquina. El paquete nuevo se construyó con el comando de arriba. `apply.sh` no lo copia si el `server.cjs` vivo no es `6aa0c005…`.

El bundle de esta rama (esbuild 0.25.12, stub de este directorio) es:

`d67c214545838b0f6af88f2a54d979cb97f498df06e988419c9aeb49ef40797d`

Incluye `https://static.micuentaweb.pe`, `https://api.micuentaweb.pe` y `https://secure.micuentaweb.pe`. `IZIPAY_MODE` distinto de `PRODUCTION` queda en `TEST`. No trae `.env` ni llaves.

Se puede dejar junto al `dist` vivo: solo reemplaza `server.cjs`. Node 22, arranque por `app.cjs` (no hace falta cambiar `app.cjs` ni `package.json` si `app.cjs` ya hace `require("./server.cjs")`).

## Frontend

Un `vite build` nuevo **no** conserva p1125e. Esos archivos no están en git (pulido de catálogo del 25 nov 2026). El overlay no corre Vite.

Se reemplazan solo:

- `dist/assets/Checkout-tgzT-B32-p1125e.js`
- `dist/assets/Dashboard-BmvQ0toG-p1125e.js` (el bloque «Renovar en un clic» sigue; encima se inserta la tarjeta)
- `dist/assets/IzipayRenewal-p1125e.js` (archivo nuevo)

No se cambia `index.html`. Catalog, `index-nVYvMmVn-p1125e.js`, `ws-polish-p1125e.css` y el resto de chunks quedan igual. Checkout y la renovación importan React, motion y Supabase de esos chunks vivos.

Regenerar el overlay (hace falta una copia del Dashboard en vivo en `/tmp/live-dist/assets`):

```sh
node deploy/build-overlay.mjs /ruta/dist/assets
```

## Aplicar y volver atrás

En el servidor, con el paquete descomprimido:

```sh
sh apply.sh
sh restore.sh          # solo lista
sh restore.sh --apply  # extrae /home/utlgeleo/backups/wowsmart-pre-izipay-202611302051.tar.gz
```

`apply.sh` no reinicia Node. Después hay que reiniciar la app en cPanel para que cargue el `server.cjs` nuevo.

Los assets bajo `/assets` salen con caché immutable de un año. Quien ya tenga `Checkout-tgzT-B32-p1125e.js` o el Dashboard en caché puede seguir viendo la pantalla vieja hasta que venza. Un visitante nuevo recibe los archivos nuevos. No renombré los chunks para no tocar `index.html`.

## Qué no cambia

Yape y Plin siguen con voucher. La tarjeta se esconde si faltan llaves. El plan pasa a Activa solo con IPN firmado y `orderStatus=PAID`. El monto en PEN lo calcula el servidor. El mismo `orderId` no extiende dos veces.
