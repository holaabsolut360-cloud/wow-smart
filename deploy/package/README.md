# Capa SEO para el WowSmart que ya está en producción

Esto no reemplaza `server.cjs` ni `dist`. El sitio vivo sigue siendo el build `p1125e` (`index-nVYvMmVn-p1125e.js`) y el `server.cjs` que ya atiende Izipay. Esta capa solo se adelanta a algunas peticiones.

## Qué archivo va a dónde

En el servidor, dentro de `~/wowsmart/`:

| Archivo del paquete | Destino |
|---|---|
| `app.cjs` | `~/wowsmart/app.cjs` (reemplaza solo este archivo) |
| `seo-layer.cjs` | `~/wowsmart/seo-layer.cjs` (nuevo) |
| `seo-pages/` | `~/wowsmart/seo-pages/` (nuevo) |

No se copian ni se pisan:

- `~/wowsmart/server.cjs`
- `~/wowsmart/dist/` (incluido `index.html` y `assets/index-nVYvMmVn-p1125e.js`)

`apply-seo.sh` se niega a correr si `dist/index.html` ya no menciona `index-nVYvMmVn-p1125e.js`.

## Cómo aplicarlo

Desde esta carpeta, en el servidor (o con el paquete ya subido):

```bash
bash deploy/apply-seo.sh
```

El script:

1. Comprueba que el `index.html` vivo sigue siendo p1125e.
2. Copia `app.cjs` a `app.cjs.pre-seo-<fecha>` y anota la ruta en `app.cjs.pre-seo-latest`.
3. Copia `seo-layer.cjs` y `seo-pages/`.
4. Escribe el `app.cjs` nuevo, que carga `.env` sin pisar variables ya definidas, luego `seo-layer.cjs` y después `server.cjs`.
5. Toca `tmp/restart.txt` para que Passenger reinicie.

Para volver atrás:

```bash
bash deploy/revert-seo.sh
```

Eso restaura el `app.cjs` del backup, borra `seo-layer.cjs` y `seo-pages/`, y vuelve a tocar `tmp/restart.txt`.

## Qué atiende la capa

- 301 de `www.wow-smart.com` a `https://wow-smart.com` con la misma ruta y query.
- 301 de `/registro` y `/registrate` a `/auth?mode=register&trial=true`, conservando el resto de la query (UTM).
- 301 de `/login` y `/ingresar` a `/auth`, conservando la query.
- 301 de `/demo` a `/c/lux-1784674673216`, conservando la query.
- GET y HEAD de las páginas prerenderizadas, leídas de `seo-pages/` (no de `dist`).
- `/robots.txt` y `/sitemap.xml`.
- `/seo-assets/` (el CSS propio, nombre `seo-marketing-*.css`).
- En `/auth`, `/dashboard`, `/superadmin`, `/checkout` y `/c/:slug/mis-puntos` agrega `X-Robots-Tag: noindex` y deja que responda el server de siempre.
- Todo lo demás, incluido `/api/*` y `/assets/*`, pasa al server vivo.

Interruptor: `SEO_LAYER=off`, o borrar la carpeta `seo-pages/`. En esos casos la capa no intercepta nada. Un error interno tampoco corta la petición: sigue al server original.

Las páginas estáticas no cargan el JavaScript de la SPA. Los botones van a `/auth`, `/auth?mode=register&trial=true` (así el registro vivo muestra el formulario) o a `/checkout/...`. El CSS, el botón de WhatsApp y la etiqueta de GA4 `G-0PTWGNZ7EH` van en ese HTML. El clic en WhatsApp manda el evento `whatsapp_click`, igual que el mapa de eventos de la app. Al abrir la página se manda `page_view`.

## Portada y sesión iniciada

El bundle vivo (`index-nVYvMmVn-p1125e.js`) no redirige `/` al panel cuando ya hay sesión. La portada se queda y "Ingresar" va a `/auth`. `/dashboard` sigue siendo una ruta del SPA, protegida por la sesión de Supabase.

La portada estática hace lo mismo. Un script corto, solo en `/`, lee la clave `sb-bdpdwdcaocvnrtggctuw-auth-token` (la que usa el cliente de Supabase de producción, sin opciones especiales). Si hay un access token que no está vencido, cambia el enlace "Ingresar" a `/dashboard` y el texto a "Mi panel". No hace `location.replace`, porque la app viva tampoco lo hace. Quien escribe `/dashboard` directo sigue llegando al SPA.

## `trial_activated`

El formulario de alta sigue siendo el del bundle p1125e. No se recompila. Cuando un `POST /api/onboarding` responde 2xx, la capa lee el cuerpo, toma `id` si viene, y manda el evento a GA4 por Measurement Protocol.

- Medición: `G-0PTWGNZ7EH`.
- Secreto: variable de entorno `GA4_API_SECRET` en el servidor (en `.env` de `~/wowsmart`, que `app.cjs` carga sin pisar lo que ya esté definido). Si no está, no se envía nada y el alta sigue igual.
- `client_id`: las dos últimas partes de la cookie `_ga`. Si no hay cookie, no se envía.
- Una vez por `id` de negocio: se guarda solo el id en `~/wowsmart/tmp/seo-trial-activated-ids.json`. Si la respuesta no trae id, se envía una vez por esa respuesta.
- El secreto no se escribe en el repositorio ni en este paquete.

`GA4_MP_HOST` y `GA4_MP_PORT` solo sirven para la prueba local. En producción no hay que definirlos.

## Qué no cambia

Pagos Izipay, el checkout, el panel, los catálogos `/c/:slug`, el diseño p1125e y `server.cjs` siguen respondiendo ellos. El formulario de registro vivo no muestra el aviso "15 días gratis, sin tarjeta" de este PR: ese texto está en las páginas estáticas, no en el bundle que no tocamos.
