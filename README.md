# WowSmart

Aplicacion SaaS para catalogo digital, punto de venta, gestion comercial y pagos de suscripcion.

## Requisitos

- Node.js 20+
- Cuenta y proyecto en Supabase
- Variables de entorno configuradas

## Configuracion local

1. Instala dependencias:

```bash
npm install
```

2. Copia `.env.example` a `.env` y completa los valores.

3. Ejecuta el servidor de desarrollo:

```bash
npm run dev
```

La app queda disponible en `http://localhost:3000`.

## Produccion

En produccion estas variables son obligatorias:

- `NODE_ENV=production`
- `USE_SUPABASE_DB=true`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `SUPERADMIN_EMAIL`
- `SUPERADMIN_PASSWORD`
- `SUPERADMIN_SESSION_SECRET`

## Pago con tarjeta (Izipay)

La suscripción de WowSmart puede cobrarse con tarjeta además de Yape/Plin. Si faltan las variables, la opción de tarjeta no se muestra.

- `IZIPAY_MODE` — `TEST` (valor por defecto) o `PRODUCTION`. Sin esta variable no se cobra en vivo.
- `IZIPAY_SHOP_ID` — usuario de la API REST (Back Office → Claves de API REST).
- `IZIPAY_PASSWORD` — contraseña de test o de producción. Firma el IPN cuando `kr-hash-key` es `password`.
- `IZIPAY_PUBLIC_KEY` — clave pública. El servidor se la pasa al navegador; no va en el build.
- `IZIPAY_HMAC_SHA256` — clave HMAC-SHA-256. Firma el retorno del navegador (`kr-hash-key=sha256_hmac`).
- `IZIPAY_API_URL` y `IZIPAY_SCRIPT_URL` — opcionales. Por defecto son los de `api.micuentaweb.pe` y `static.micuentaweb.pe`.

En el Back Office: Configuración → Reglas de notificación → URL de notificación al final del pago.

La URL es `https://wow-smart.com/api/izipay/ipn` (o el dominio de `PUBLIC_BASE_URL` + `/api/izipay/ipn`).

El plan se activa solo cuando esa notificación trae `orderStatus=PAID` y la firma es válida. Hay que correr `supabase/migrations/20261201000000_izipay_subscription_payments.sql` en el SQL Editor.

Build:

```bash
npm run build
```

Start:

```bash
npm start
```

## Supabase

Antes de activar `USE_SUPABASE_DB=true`, ejecuta en el SQL Editor de Supabase:

1. `supabase/migrations/20240101000000_initial_schema.sql`
2. `supabase/migrations/20260717000000_production_hardening.sql`

La segunda migracion corrige politicas RLS recursivas comunes en `profiles`, agrega columnas usadas por la app y prepara tablas auxiliares.

## Seguridad

- Las credenciales de SuperAdmin se validan en el servidor y no deben usar prefijo `VITE_`.
- El servidor falla al iniciar en produccion si faltan variables criticas.
- `SUPERADMIN_SESSION_SECRET` debe ser un valor largo, aleatorio y privado.
- Correos salientes por SMTP (`MAIL_SMTP_*` o, si faltan, `SMTP_*`); si no hay SMTP, el envio queda simulado.

## Verificacion

```bash
npm run lint
npm run build
```
