# Capa SEO en producción

Esta capa está delante del `server.cjs` que ya corre en `~/wowsmart`. No reemplaza ese archivo ni `dist/`. El HTML público sale de `seo-pages/`. El panel, el checkout, Izipay y los catálogos siguen en el servidor y el build que ya estaban.

`app.cjs` es la entrada de Passenger. Carga `.env` sin pisar variables que ya existan, intenta cargar `seo-layer.cjs` y después carga `server.cjs`. Si la capa no arranca, el error queda en el log (`[seo-layer] desactivada:`) y el servidor sigue.

## Qué intercepta

Con la carpeta `seo-pages/` presente y `SEO_LAYER` distinto de `off`:

- 301 de `www.wow-smart.com` a `https://wow-smart.com`, misma ruta y query.
- 301 de `/registro` y `/registrate` a `/auth?mode=register&trial=true`, conservando la query.
- 301 de `/login` y `/ingresar` a `/auth`, conservando la query.
- 301 de `/demo` a `/c/lux-1784674673216`, conservando la query.
- Las páginas públicas (portada, precios, funciones, rubros y las tres guías) se leen de `seo-pages/`. Su CSS está en `/seo-assets/seo-marketing-*.css`.
- `/robots.txt` y `/sitemap.xml`.
- En `/auth`, `/dashboard`, `/superadmin`, `/checkout` y `/c/:slug/mis-puntos` agrega `X-Robots-Tag: noindex` y deja responder al servidor de siempre.

`/api/*`, `/assets/*` y el resto pasan al `server.cjs`. Un error dentro de la capa también pasa la petición.

Si un `POST /api/onboarding` responde 2xx, la capa puede enviar `trial_activated` a GA4 (`G-0PTWGNZ7EH`) por Measurement Protocol. Hace falta `GA4_API_SECRET` en el entorno y la cookie `_ga`. Sin secreto o sin cookie no envía nada y el alta sigue. Con `id` en la respuesta, una vez por negocio.

## Apagarla

`SEO_LAYER=off` en el entorno, o quitar la carpeta `seo-pages/`. En ambos casos la capa no intercepta. Reiniciar Passenger (`tmp/restart.txt`) después de cambiar el entorno.

## Volver atrás

Desde el servidor, con el backup que dejó el alta:

```bash
bash deploy/revert-seo.sh
```

Restaura `app.cjs` desde `app.cjs.pre-seo-latest`, borra `seo-layer.cjs` y `seo-pages/`, y toca `tmp/restart.txt`. No toca `server.cjs` ni `dist/`.

`deploy/apply-seo.sh` solo vuelve a copiar la capa si `dist/index.html` sigue citando `index-nVYvMmVn-p1125e.js`.
