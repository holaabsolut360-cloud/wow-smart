# Auditoría Fase A — Google Wallet como extensión de la fidelización de WOW-SMART

Fecha de la revisión: 2026-12-05.
Alcance: solo lectura del repositorio `wow-smart` en `main`. No se modificó código de aplicación, no se ejecutaron migraciones, no se consultó la base de producción ni la consola de Google, y no se usaron credenciales.

Este documento distingue cinco estados:

| Estado | Significado en este informe |
| --- | --- |
| Implementado | El código existe y hace esa función cuando sus dependencias están presentes. |
| Implementado y probado | Hay una prueba automática en el repositorio que ejercita ese comportamiento. |
| Pendiente de configuración externa | El código ya lee la configuración, pero el valor vive fuera del repo (Google Cloud, Wallet Console o variables del servidor) y aquí no se pudo comprobar. |
| Pendiente de validación | El comportamiento depende del esquema real de Supabase o de la respuesta real de Google. Ninguno de los dos se consultó. |
| No implementado | No hay código, tabla ni prueba que lo haga. |

El identificador de inquilino en todo el código es `companies.id`, expuesto como `company_id`. No existe una columna `business_id`.

## Resumen

Google Wallet está escrito como una extensión del motor de puntos: la clase es por empresa, el objeto es por cliente de fidelización, el saldo del pase sale de `loyalty_customers.points` y Wallet no calcula puntos. Esa decisión de diseño sí está en el código.

Lo que no está es el suelo sobre el que esa extensión se apoya.

1. Ningún commit del repositorio crea las tablas de fidelización ni las de Wallet. El código nombra `v5.sql` y `v6.sql`, y esos archivos no existen en el historial de git. Si en Supabase se aplicaron a mano, este informe no puede verlas.
2. `addPoints()` no es una transacción. El anti-duplicado de una compra solo existe en el almacén en memoria de desarrollo. En Supabase no hay índice único en el código versionado, y la marca `loyalty_status = 'otorgado'` se escribe sin condición y sin comprobar el resultado.
3. El cupón de fidelización incrementa `used_count` al crear el pedido, antes de que el insert del pedido confirme, y no hay liberación si el pedido se cancela o el insert falla.
4. El canje anota el premio en el pedido sin reservar puntos. Varios pedidos pueden comprometer el mismo saldo.
5. Con las variables de Google definidas, el botón aparece para **todas** las empresas con el programa activo. No hay lista de un piloto.
6. No hay outbox, reintentos ni columnas de estado de emisión. El contador de “tarjetas” cuenta clics de “Agregar”, no pases guardados en Google.
7. Teléfono + código del último pedido es la única puerta de Mis Puntos y del enlace de Wallet. No es una sesión. El código viaja en el enlace de WhatsApp y en la query string.

Activar `GOOGLE_WALLET_ISSUER_ID` y `GOOGLE_WALLET_SA_JSON` en el servidor, hoy, publicaría el botón en todos los programas activos y sincronizaría un saldo que el propio motor puede perder o duplicar. La Fase B no debe cargar esas variables en producción hasta que existan el esquema, el arreglo de integridad y un interruptor de piloto.

## 1. Qué partes de Google Wallet ya existen

### Implementado

Emisión de clase y objeto, enlace firmado y actualización posterior viven en `server/wallet.ts`.

- Cliente REST `https://walletobjects.googleapis.com/walletobjects/v1` y OAuth JWT-bearer con alcance `https://www.googleapis.com/auth/wallet_object.issuer` (`server/wallet.ts` líneas 7 y 32–39).
- Firma RS256 con `crypto` de Node y la `private_key` de la cuenta de servicio (líneas 25–31). No hay SDK de Google.
- `LoyaltyClass` por empresa: id `{issuerId}.ws_{companyId}`, nombre del programa = nombre del negocio (máximo 40), emisor fijo `WowSmart`, color, logo HTTPS, `countryCode: 'PE'`, `reviewStatus: 'UNDER_REVIEW'`, hasta 10 `merchantLocations` (líneas 51–67).
- `LoyaltyObject` por cliente: id `{issuerId}.wsm_{customerId}`, estado siempre `ACTIVE`, puntos tomados de `cu.points`, nivel en `secondaryLoyaltyPoints`, QR con `member_code` (líneas 68–78).
- Upsert REST: GET y, si responde 404, POST; si existe, PATCH. En el PATCH de la clase se quita `reviewStatus` para no devolver una clase aprobada a revisión (líneas 80–86).
- Enlace “Save to Google Wallet”: JWT `typ: savetowallet` con la clase y el objeto completos, URL `https://pay.google.com/gp/v/save/{jwt}` (líneas 92–97). El id del objeto es determinista, así que repetir el enlace no inventa otro id en Google.
- Mensaje de clase con `TEXT_AND_NOTIFY` (líneas 98–104).
- Si faltan el issuer o una cuenta de servicio parseable, `enabled` queda en falso y el botón no se muestra (líneas 15–20). `WALLET_MOCK=1` solo fuera de producción registra llamadas en memoria y no llama a Google (líneas 4, 18, 42).
- Cableado en `server.ts` líneas 2778–2808: lee `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON` (base64 del JSON), `PUBLIC_BASE_URL` (si falta, `https://wow-smart.com`) y `WALLET_MOCK`.
- Ruta pública `POST /api/catalog/:slug/wallet` (`server/geo.ts` líneas 176–188): exige teléfono + código del último pedido, genera `member_code` si no hay, firma el enlace, inserta una fila en `wallet_passes` si no existía y responde `{ url, memberCode }`.
- Al cambiar puntos, `onPointsChange` busca `wallet_passes` y hace upsert del objeto (`server/geo.ts` líneas 43–51, invocado desde `server/loyalty.ts` líneas 63 y 91). Cubre compra, canje, premio de reto y ajuste manual, porque todos pasan por `addPoints()`.
- Botón “Agregar a Google Wallet” en Mis Puntos (`src/pages/MisPuntos.tsx` líneas 18–24 y 75–78). Solo se pinta si `GET /api/catalog/:slug/extras` devuelve `wallet: true` (`server/geo.ts` líneas 156–161).
- Panel del dueño, pestaña “Tiendas y ofertas cerca”: cuenta de filas `wallet_passes`, texto “Pendiente de activar” si Wallet está apagado, cupo de avisos y envío de oferta (`src/components/loyalty/GeoOffersTab.tsx` líneas 30–46; `server/geo.ts` líneas 80–88 y 119–141).
- Cupo de 3 avisos en 24 h, calculado en memoria sobre las fechas de envío (`server/geoCore.ts` líneas 28–29).

El saldo del pase es una copia del saldo de WOW-SMART. No hay lógica que sume puntos dentro de Wallet.

### Implementado y probado

Solo la aritmética del cupo de avisos (`server/geoCore.test.ts` líneas 18–21) y, del motor de puntos, las funciones puras de niveles, `pointsFor`, `couponCheck`, retos y planes (`server/loyaltyCore.test.ts`). No hay ningún test de `server/wallet.ts`, del JWT, del upsert, de `POST /wallet` ni de `onPointsChange`. `createWallet` acepta un `fetchFn` inyectable (`server/wallet.ts` línea 15) y ningún test lo usa.

### Pendiente de configuración externa

- `GOOGLE_WALLET_ISSUER_ID` y `GOOGLE_WALLET_SA_JSON` no aparecen en `.env.example`. El arranque de producción no las exige (`server.ts` líneas 21–26 exige solo `SUPABASE_URL` y `SUPABASE_ANON_KEY`). Sin ellas, Wallet queda apagado sin error visible.
- Un JSON de cuenta de servicio ilegible se traga en el `catch` y también deja Wallet apagado (`server/wallet.ts` líneas 16–20). No hay alerta.
- `PUBLIC_BASE_URL` define el `origins` del JWT y la URL de respaldo del logo. Su valor real en el servidor no se inspeccionó.
- La aprobación de la clase en Google Wallet Console no la hace el código. Toda clase nueva se inserta como `UNDER_REVIEW`.

### No implementado

- Outbox, cola de reintentos, idempotency-key persistida, última sincronización, último error, estado de emisión distinto del insert ciego en `wallet_passes`.
- Webhook o callback de Google que confirme que el usuario guardó o borró el pase.
- Suspensión del objeto (`state` está fijo en `ACTIVE`).
- Emisor por negocio. Hay un solo issuer, el de las variables de entorno. No hay columna `issuer_id`.
- Interruptor de piloto por empresa. `wallet.enabled` es global.
- Lectura del QR de la tarjeta en el POS o en el panel. El QR se escribe en el objeto y nadie lo consume.
- Sincronización al crear el cliente, al editar su nombre, al renombrar un nivel, al cambiar logo o color, o al suspender la suscripción del negocio. El logo y las tiendas solo reempujan la clase al guardar una tienda o al enviar una oferta (`server/geo.ts` líneas 41 y 97–101).
- `iat` en el JWT de “Save”. El token de acceso a la API sí lleva `iat` y `exp` (líneas 34–35); el JWT del enlace no (líneas 93–95). Queda pendiente de validar contra la API real si Google lo rechaza.
- El JWT de guardado vuelve a enviar `reviewStatus: 'UNDER_REVIEW'` en cada clic. El PATCH REST sí lo omite. Son dos caminos distintos y el del botón no protege una clase ya aprobada.

## 2. Qué partes funcionan realmente

“Funciona” aquí significa: el código hace esa llamada o ese cálculo sin depender de una tabla ausente del repo ni de Google.

| Pieza | Estado | Por qué |
| --- | --- | --- |
| Apagado seguro si faltan variables | Implementado | `enabled === false` oculta el botón. No se llamó a Google para ver el caso encendido. |
| Cálculo de puntos, nivel y cupón (funciones puras) | Implementado y probado | `server/loyaltyCore.ts` + `loyaltyCore.test.ts`. |
| Otorgar puntos solo al marcar Pagado o Entregado en un pedido de catálogo | Implementado, pendiente de validación en base real | `onOrderStatus` (`server/loyalty.ts` líneas 146–164) se llama desde `PUT /api/orders/:id/status` (`server.ts` líneas 3851–3865). El pedido público entra como `Nuevo` (`server.ts` líneas 3780–3783). |
| Enlace firmado, sin llamar a Google en el momento del clic | Implementado, pendiente de validación | La ruta firma y redirige. Google crea o actualiza el objeto cuando el usuario abre el enlace. Eso no se ejecutó. |
| Actualización del pase tras un cambio de puntos | Implementado, frágil | Es asíncrona, no se espera, y un fallo solo hace `console.warn` (`server/geo.ts` líneas 44–50). Si Google o la tabla fallan, el saldo del pase queda viejo para siempre, hasta el próximo cambio de puntos. |
| Avisos “cerca de tienda” y Web Push | Implementado en código, mismo bloqueo de esquema | Dependen de `store_locations`, `geo_offers`, `push_subscriptions` y `loyalty_campaign_sends`, ninguna en las migraciones. |
| Mock local `WALLET_MOCK=1` / `LOYALTY_MOCK=1` | Implementado | Solo si `NODE_ENV !== 'production'` (`server.ts` líneas 2730 y 2780). Datos de demostración en memoria, líneas 2813–2829. |

No hay evidencia en el repositorio de una prueba de extremo a extremo contra la API de Google, ni de una incorporación real en Android. Eso es pendiente de validación, no un éxito.

## 3. Qué partes están incompletas

### Integridad del motor, antes de copiar el saldo a Wallet

`addPoints()` (`server/loyalty.ts` líneas 84–93) hace dos escrituras separadas: inserta en `loyalty_transactions` y luego calcula el saldo nuevo a partir del objeto que ya tenía en memoria (`cust.points + delta`) y lo guarda. No es `UPDATE … SET points = points + delta`. Dos confirmaciones a la vez se pisan el saldo.

El almacén en memoria rechaza un segundo movimiento con el mismo `order_id` y el mismo `reason` (`server/loyalty.ts` líneas 30–32). El almacén Supabase inserta y, si Postgres devuelve error, lo convierte en excepción (líneas 39–47). No añade ninguna condición de unicidad. Esa unicidad no está en ninguna migración versionada.

`onOrderStatus` escribe `loyalty_status = 'otorgado'` antes de sumar puntos (líneas 154–159) para intentar no premiar dos veces. Esa escritura:

- no lleva filtro `WHERE loyalty_status IS DISTINCT FROM 'otorgado'`;
- no mira si el `UPDATE` cambió una fila;
- `setOrder` en Supabase ni siquiera lee el error (`server.ts` líneas 2762–2764).

Si `addPoints` falla por cualquier motivo (red, columna, permiso, duplicado), el `catch` devuelve `null` y el pedido queda marcado como premiado (línea 159). Un reintento posterior ve `otorgado` y no vuelve a sumar: se pierden los puntos. El comentario dice “duplicado”; el código trata igual un duplicado y un fallo transitorio.

Si la columna `loyalty_status` no existe, el `UPDATE` falla en silencio, `getOrder` no ve la marca y cada cambio de estado a Pagado o Entregado vuelve a sumar. Ese escenario es posible precisamente porque el esquema está partido entre “tablas de lealtad” y “columnas del pedido”, y este repo no contiene ninguna de las dos.

El canje (`server/loyalty.ts` líneas 132–138 y 162–164):

- en el pedido solo guarda `reward_id` y `reward_points` si en ese instante `cust.points >= cost`. No descuenta ni reserva;
- al confirmar, suma primero los puntos de la compra y después descuenta, otra vez con `addPoints` no atómico;
- si el descuento falla, el `catch` vacío deja la compra premiada y el premio sin cobrar;
- no hay tope de un canje por pedido más allá del truco en memoria (`order_id` + `reason`). Dos pedidos abiertos del mismo cliente pueden comprometer el mismo saldo;
- el total del pedido no cambia. El catálogo solo escribe una línea de WhatsApp “sujeto a verificación” (`src/pages/Catalog.tsx` líneas 333–334). El descuento del premio no está aplicado al cobro.

El cupón de fidelización (`server/loyalty.ts` líneas 125–131) sube `used_count` dentro de `onPublicOrder`, y `onPublicOrder` corre **antes** del `INSERT` del pedido (`server.ts` líneas 3795–3804). Consecuencias directas del código:

- si el insert falla, o si el servidor reintenta el insert quitando las columnas de lealtad porque “falta v5.sql” (líneas 3799–3803), el uso ya se consumió;
- no hay estado reservado / confirmado / liberado;
- `PUT` de estado no mira cupones. Cancelar un pedido no devuelve el uso;
- el incremento es lectura-suma-escritura del valor que ya estaba en memoria. Dos pedidos simultáneos pueden dejar `used_count` por debajo de los usos reales, o ambos pueden pasar `couponCheck` antes de que cualquiera escriba.

La base del puntaje es `subtotal - discount` enviado por el navegador, o `total` si esa resta no es positiva (líneas 157–158). El servidor no recalcula contra el precio del producto.

El POS no entra al motor. `POST /api/orders` solo llama a `onPublicOrder` cuando la petición no trae usuario (`server.ts` línea 3778 y 3795). El POS manda el token y crea la venta ya en `Pagado` (`src/components/PosSystem.tsx` líneas 154–174). `onOrderStatus` no se llama en el `POST`. Una venta de mostrador no crea cliente de lealtad, no pone `loyalty_phone` y no suma puntos. Cambiar el estado después tampoco suma, porque `loyalty_phone` sigue vacío (`server/loyalty.ts` línea 150).

No hay campo de suspensión del cliente de lealtad. La suspensión de la suscripción del negocio bloquea al dueño en el panel (`server.ts` líneas 1115–1121) y no toca los objetos de Wallet.

Retos, cumpleaños y “te extrañamos” también son comprobar-y-luego-insertar, sin unicidad versionada (`server/loyalty.ts` líneas 169–177 y 193–204). El job corre en cada proceso cada 6 horas (líneas 2809–2811) sin candado. Dos instancias pueden emitir el cupón de cumpleaños dos veces.

`findCustomer` se queda con la primera fila (`server/loyalty.ts` líneas 81–82). Nada en el repo impide dos filas con el mismo teléfono en la misma empresa. Los puntos se partirían y cada fila tendría su propio objeto de Wallet, porque el id del objeto usa el UUID del cliente, no el teléfono.

### Wallet, encima de ese motor

- La fila de `wallet_passes` se inserta al generar el enlace, no cuando Google confirma el guardado (`server/geo.ts` líneas 185–186). El número del panel es un conteo de clics.
- El insert es “si no hay filas, inserta”. Dos clics simultáneos crean dos filas. No hay `UNIQUE` en el repo.
- `member_code` es `WS` + 8 hex aleatorios (`server/geo.ts` líneas 36–39), sin unicidad. El QR de la tarjeta muestra ese código y no hay endpoint que lo reciba.
- `onPointsChange` no recorre una bandeja. Un 409, un 429 o un corte de red se pierden.
- El id de mensaje de Google es `` `m${Date.now()}` `` (`server/wallet.ts` línea 101). Reintentar el mismo aviso no es idempotente.
- El cupo de 3 avisos es por empresa, contando filas de `loyalty_campaign_sends`, no por pase. Para un mensaje de clase es una aproximación razonable y la cuenta está probada; si el insert de la fila falla después de que Google aceptó el mensaje, el cupo local no se entera (`server/geo.ts` líneas 126–133).
- Google no instala un pase en el teléfono del cliente sin que la persona abra el enlace. “Sincronizar al crear el cliente” no puede significar meter la tarjeta en su Wallet. Hoy ni siquiera se prepara el objeto en ese momento.

### Autenticación de Mis Puntos

`verifyCustomer` y `cardFor` comparan el teléfono normalizado con el `order_code` del último pedido (`server/loyalty.ts` líneas 210–226). El código tiene 6 caracteres de un alfabeto de 32 (`loyaltyCore.ts` líneas 83–87). Las rutas cuelgan de `/api/catalog` y el middleware las deja pasar sin sesión (`server.ts` líneas 1003–1014).

Hay límite por IP: 20 peticiones / 10 minutos en Mis Puntos y en el canje de cupón (`server/loyalty.ts` línea 344) y 30 / 10 minutos en Wallet, push y “cerca” (`server/geo.ts` línea 77). Son contadores en memoria del proceso (`express-rate-limit` sin almacén compartido). No hay límite por teléfono. `trust proxy` está en 1 salto porque el comentario de producción habla de LiteSpeed/cPanel (`server.ts` líneas 228–231).

El catálogo mete teléfono y código en el enlace de WhatsApp (`src/pages/Catalog.tsx` líneas 376–380). Mis Puntos lee `?tel` y `?codigo` y no los quita de la barra de direcciones (`src/pages/MisPuntos.tsx` líneas 26–30). Al pulsar el botón, el navegador navega a `pay.google.com` desde esa URL (`líneas 21–23`). Quien tenga el enlace ve puntos, premios, cupones personales y puede generar el pase.

Esto no alcanza para colgar un pase de Wallet. Hace falta un segundo factor (OTP al WhatsApp de ese número, o un enlace de un solo uso) y, después, una sesión httpOnly acotada a esa empresa y ese cliente. Mientras tanto, el botón debe seguir oculto en producción.

## 4. Qué tablas y migraciones existen

### Migraciones presentes en `main`

| Archivo | Qué hace respecto a lealtad y Wallet |
| --- | --- |
| `supabase/migrations/20240101000000_initial_schema.sql` | `companies`, `customers` (CRM), `orders`, productos, RLS por `company_id` / `user_id`. `orders` no tiene `order_code`, `loyalty_phone`, `loyalty_status`, `reward_id` ni `reward_points`. El estado permitido es Pendiente, Pagado, Enviado, Entregado, Cancelado (líneas 111–132). No incluye `Nuevo`. |
| `supabase/migrations/20260717000000_production_hardening.sql` | Proveedores, órdenes de compra, lotes, y vuelve a dejar `SELECT` público de `companies` y `products` e `INSERT` público de `orders` con `WITH CHECK (true)` (líneas 153–166). |
| `supabase/migrations/20260717001000_allow_company_onboarding_insert.sql` | Insert y update de la propia empresa. |
| `supabase/migrations/20261019000000_v4_loyalty_metrics.sql` | Referidos entre **empresas**, `referral_code`, resumen semanal, `frequent_opt_in`. No es el programa de puntos. El comentario de la línea 2 nombra un proyecto de Supabase. Esta auditoría no se conectó a ese proyecto. |
| `supabase/migrations/20261116000000_companies_subscription_status_check.sql` | Ajusta el `CHECK` de `subscription_status`. El propio archivo dice que ese `CHECK` se había creado fuera de las migraciones del repo. |

`git log -S` sobre `*.sql` no encuentra `loyalty_customers`, `loyalty_settings`, `loyalty_coupons`, `wallet_passes`, `store_locations`, `geo_offers`, `push_subscriptions`, `member_code`, `order_code` ni `loyalty_phone` en ningún commit. Los commits `2a12ce8` (v5) y `e90aa59` (v6) añadieron TypeScript, no SQL.

El código espera, y degrada con HTTP 503 “Falta actualizar la base (v5.sql / v6.sql)” si Postgres responde que no existe la relación o la columna (`server/loyalty.ts` líneas 247–248, `server/geo.ts` líneas 67–68, `server.ts` líneas 3799–3800). El panel de superadmin dice lo mismo si `loyalty_settings` no se puede leer (`src/components/superadmin/PlatformMetrics.tsx` línea 53; `server.ts` líneas 2954–2966).

`v3.sql` (estado `Nuevo` del pedido) y las vistas `companies_public` / `products_public` tampoco están en el repo. El servidor las usa (`server.ts` líneas 3004–3018). El esquema de producción y el esquema versionado no son el mismo artefacto. **Pendiente de validación:** alguien con acceso de solo lectura a Supabase tiene que comparar el catálogo real contra esta lista. Esta auditoría no lo hizo.

### Tablas que el código usa y el repo no crea

Columnas inferidas solo de los `insert`/`update` del código. Donde el código no escribe una columna, esa columna no existe en el código.

| Tabla | Columnas que el código escribe o filtra | Restricciones en el repo |
| --- | --- | --- |
| `loyalty_settings` | `company_id`, `enabled`, `points_per_sol`, `tiers` (json), `birthday_coupon`, `winback`, `updated_at` | Ninguna. El update usa `company_id` como clave (`server/loyalty.ts` línea 296). |
| `loyalty_customers` | `company_id`, `phone`, `name`, `birthday`, `points`, `lifetime_points`, `orders_count`, `last_purchase_at`, `birthday_coupon_year`, `winback_sent_at`, `member_code` | Ninguna. Hace falta `UNIQUE (company_id, phone)` y `UNIQUE (member_code)`. |
| `loyalty_rewards` | `company_id`, `name`, `points_cost`, `type`, `value`, `active` | Ninguna. |
| `loyalty_coupons` | `company_id`, `code`, `discount_type`, `value`, `expires_at`, `usage_limit`, `used_count`, `auto`, `customer_id`, `active` | Ninguna. Hace falta `UNIQUE (company_id, code)`. |
| `loyalty_challenges` | `company_id`, `name`, `kind`, `target`, `reward_points`, `reward_coupon_value`, `reward_coupon_type`, `active` | Ninguna. |
| `loyalty_challenge_completions` | `company_id`, `challenge_id`, `customer_id`, `period` | Ninguna. Hace falta unicidad de ese trío. |
| `loyalty_transactions` | `company_id`, `customer_id`, `delta`, `reason`, `order_id` | Ninguna. Hace falta unicidad parcial de `(order_id, reason)` cuando `order_id` no es nulo. El ajuste manual no lleva `order_id`. |
| `wallet_passes` | `company_id`, `customer_id`, `object_id` | Ninguna. No se escribe class id, estado, fecha de emisión, última sync ni error. Hace falta `UNIQUE (customer_id)` y `UNIQUE (object_id)`. |
| `store_locations` | `company_id`, `name`, `address`, `lat`, `lng`, `radius_m`, `active` | Ninguna. |
| `geo_offers` | `company_id`, `title`, `body`, `coupon_code`, `store_id`, `starts_at`, `ends_at`, `radius_m`, `active`, `sent_at` | Ninguna. |
| `push_subscriptions` | `company_id`, `endpoint`, `p256dh`, `auth`, `customer_id` | Ninguna. |
| `loyalty_campaign_sends` | `company_id`, `offer_id`, `channel` | Ninguna. El `sel` ordena por `created_at`. |
| `orders` (columnas extra) | `order_code`, `loyalty_phone`, `loyalty_status`, `reward_id`, `reward_points`, `frequent_opt_in` | `frequent_opt_in` sí está en la migración v4. El resto no está en ninguna migración. |
| `catalog_events` | `company_id`, `type` | El índice de v4 supone que la tabla ya existía. Su `CREATE TABLE` no está en el repo. |

`customers` (CRM, migración inicial líneas 95–103) y `loyalty_customers` no tienen llave foránea entre sí. El teléfono es la única relación, y solo en la aplicación.

RLS: las tablas de lealtad y Wallet no tienen políticas en el repo porque no tienen `CREATE TABLE`. El servidor las lee y escribe con la service role (`server.ts` líneas 2741 y 2784, `supabaseStore`), que atraviesa RLS. RLS sigue haciendo falta para que la anon key del navegador (`VITE_SUPABASE_ANON_KEY`) no pueda leer puntos ni pases si esas tablas están en `public` sin RLS. En Supabase, una tabla `public` nueva queda concedida a `anon` y `authenticated`. Sin `ENABLE ROW LEVEL SECURITY`, la anon key las abre. Eso es pendiente de validación en el proyecto real y es un bloqueo antes de crear las tablas.

No hay outbox. No hay tabla de emisores.

### Dos “fidelizaciones” que no hay que mezclar

- `LoyaltyPanel` (`src/components/dashboard/LoyaltyPanel.tsx`) y `/api/loyalty/me` son el programa de referidos entre negocios (v4).
- `LoyaltyProgramTab` y `/api/fidelizacion` son los puntos del cliente final (v5).
- `companies.coupons` (JSON de la empresa, migración inicial línea 35) es otro sistema de cupones. El catálogo lo mira primero y no pasa por `used_count` (`src/pages/Catalog.tsx` líneas 275–280).

## 5. Errores técnicos que hay que corregir

Ordenados por el daño que hacen si Wallet empieza a reflejar el saldo.

1. **Saldo no atómico y doble premio.** Sustituir `addPoints()` por una función SQL en una transacción: bloqueo de la fila del cliente, movimiento y saldo en la misma sentencia, `INSERT` del movimiento con unicidad `(order_id, reason)`, y la marca `loyalty_status` con `UPDATE … WHERE loyalty_status IS DISTINCT FROM 'otorgado' RETURNING`. Si el movimiento falla, la marca no puede quedar puesta. El camino Supabase y el camino en memoria tienen que compartir esa regla. Hoy solo el camino en memoria tiene una parte.
2. **Canje sin reserva.** Al pedir el premio, reservar los puntos (`points` bajan, una fila de reserva queda ligada al pedido). Al confirmar, convertir la reserva en canje. Al cancelar o al fallar el insert, liberarla. Rechazar una segunda reserva si el saldo libre no alcanza. El descuento del premio, si se va a honrar, tiene que salir del precio en el servidor, no solo del texto de WhatsApp.
3. **Cupón consumido antes de confirmar.** `used_count` no debe subir en `onPublicOrder`. Reservar, confirmar al pasar a Pagado o Entregado, liberar al cancelar o si el insert del pedido falla. El incremento tiene que ser `UPDATE … SET used_count = used_count + 1 WHERE used_count < usage_limit`.
4. **POS fuera del motor.** Definir con el dueño si una venta de mostrador suma puntos. Si sí, el `POST` autenticado tiene que pasar por el mismo camino que el catálogo, con el teléfono del cliente CRM, y la venta que ya nace en `Pagado` tiene que disparar el otorgamiento una sola vez.
5. **Unicidad de cliente.** `UNIQUE (company_id, phone)` antes de emitir ningún objeto. El id de Wallet no debe cambiar si se corrige un duplicado.
6. **Esquema versionado.** Una migración nueva, aditiva, con las tablas de la sección 4, FKs a `companies` y `loyalty_customers`, RLS activado y políticas que no den acceso a `anon` (escritura solo service role). Incluir en `wallet_passes`: `class_id`, `object_id`, `status` (`pending`, `save_link_issued`, `saved`, `sync_failed`, `suspended`), `issued_at`, `save_link_issued_at`, `last_synced_at`, `last_error`, `attempts`. `UNIQUE (customer_id)`, `UNIQUE (object_id)`.
7. **JWT de guardado.** Añadir `iat`. No reenviar `reviewStatus: 'UNDER_REVIEW'` si la clase ya existe. Tratar 409 del POST como “ya existe” y seguir con PATCH. No insertar `wallet_passes` como si el usuario ya hubiera guardado el pase.
8. **Outbox.** Después de confirmar la transacción de puntos, insertar un evento en la misma transacción. Un worker reintenta el upsert con tope y guarda el error. `onPointsChange` en segundo plano, con el error tragado, no sirve para producción.
9. **Piloto.** Una allowlist (`WALLET_PILOT_COMPANY_IDS` o una columna) leída en `extras` y en `POST /wallet`. Sin eso, las dos variables de Google encienden el botón para todo negocio con el programa activo.
10. **Emisor futuro.** Guardar en la fila de la clase el `issuer_id` con el que se creó. El id `{issuer}.ws_{companyId}` no se puede cambiar después del primer guardado sin dejar pases huérfanos. El piloto usa el issuer único de las variables; la columna evita reescribir los ids el día que haya un issuer por negocio.
11. **Job de cupones automáticos** sin candado entre procesos, y el de cumpleaños marca el año antes de emitir el cupón (`server/loyalty.ts` líneas 195–197). Si el insert falla, ese cliente no recibe el cupón ese año.
12. **Ledger distinto del saldo.** Un delta negativo que dejaría el saldo bajo cero guarda el delta completo y el saldo en 0 (`server/loyalty.ts` línea 87). La suma de movimientos deja de coincidir con `points`.

## 6. Qué falta en Google Cloud

No hay proyecto de GCP, ni id de issuer, ni cuenta de servicio en el repositorio. Lo que sigue es lo que este código necesita. No es un inventario de la consola real de Absolut360.

1. Un proyecto de Google Cloud dedicado a Wallet, con facturación activa si la consola la pide para habilitar la API. No reutilizar a ciegas un proyecto personal.
2. Habilitar **Google Wallet API** (`walletobjects.googleapis.com`).
3. Una cuenta de servicio en ese proyecto.
4. Una clave JSON de esa cuenta. El código no admite Workload Identity: exige el JSON, en base64 estándar (no base64url), en `GOOGLE_WALLET_SA_JSON`, y lee `client_email` y `private_key` (`server/wallet.ts` líneas 16–20 y 35).
5. La cuenta de servicio tiene que estar autorizada en el emisor de Wallet (paso 7). El rol de IAM del proyecto no sustituye ese vínculo.
6. OAuth no usa un client id de pantalla. El servidor firma un JWT con alcance `wallet_object.issuer` y lo cambia en `https://oauth2.googleapis.com/token`.
7. No poner la clave en el build de Vite. El código ya la lee solo en el servidor. No lleva prefijo `VITE_`. Hay que mantenerlo así.

## 7. Qué falta en Google Wallet Console

Tampoco se abrió la consola. Pasos que el dueño tiene que hacer, en este orden, y **sin pulsar Publicar**:

1. Entrar a [Google Pay & Wallet Console](https://pay.google.com/business/console) con la cuenta de Google que será dueña del emisor de WOW-SMART.
2. Crear el perfil de emisor (negocio emisor: WOW-SMART / Absolut360, país coherente con Perú). Aceptar las condiciones del emisor.
3. Copiar el **Issuer ID** numérico. Ese valor es `GOOGLE_WALLET_ISSUER_ID`. Un solo issuer para el piloto.
4. En el emisor, agregar el `client_email` de la cuenta de servicio creada en Cloud, con permiso para crear clases y objetos.
5. Confirmar el origen web exacto. El JWT envía un solo origen: `PUBLIC_BASE_URL` sin barra final (`server/wallet.ts` línea 94 y `server.ts` línea 2782). Tiene que ser el origen público real, por ejemplo `https://wow-smart.com`. Si el sitio también responde en `www`, hay que decidir uno y redirigir el otro. Un origen que no coincida hace que Google rechace el guardado.
6. Comprobar que `https://{PUBLIC_BASE_URL}/icon.png` responde por HTTPS. Si el logo del negocio no es una URL `https://`, el código usa ese icono (`server/wallet.ts` líneas 49 y 58; el archivo está en `public/icon.png`).
7. No crear la clase a mano si el API la va a crear. El id que el código usa es `{ISSUER_ID}.ws_{companyUUID}`. Crear otra clase en la consola con otro id no la enlaza.
8. Cuando el primer `ensureClass` o el primer guardado cree la clase, quedará en revisión (`UNDER_REVIEW`). En la consola, agregar las cuentas de Google de prueba del piloto. Solo esas cuentas pueden guardar un pase no publicado.
9. No solicitar el acceso de publicación ni pasar la clase a `APPROVED` hasta el final de la Fase G, y solo con una decisión explícita. Publicar es una acción de consola; el código no la hace, pero el JWT sigue mandando `UNDER_REVIEW` en cada enlace y eso hay que corregirlo antes de publicar (sección 5.7).
10. No configurar una callback URL todavía. El servidor no tiene endpoint que la reciba. Una URL apuntando a producción solo generaría tráfico sin efecto.

## 8. Cuánto trabajo es completar la integración

Sin calendario. El tamaño es el de los componentes y el riesgo de tocar saldo.

| Fase | Tamaño | Qué falta de verdad | Riesgo si se hace aislada |
| --- | --- | --- | --- |
| A. Auditoría | Hecha | Este documento. | Ninguno: no cambia código. |
| Integridad del motor (no estaba nombrada y bloquea al resto) | Medio-alto. Una función SQL y `server/loyalty.ts`. El contrato público de las rutas puede quedar igual. | Transacción de puntos, unicidad, reserva de canje, reserva de cupón, POS si el dueño lo quiere, pruebas de concurrencia. | Es el cambio que toca dinero de puntos. Hay que hacerlo con la feature de Wallet apagada. |
| B. Configuración Google | Pequeño y externo. Casi no hay código. | Proyecto, API, cuenta de servicio, issuer, orígenes, cuentas de prueba. Documentar las variables en `.env.example`. Avisar en el log si el JSON no parsea. | Alto si las variables se cargan en el servidor de producción antes del interruptor de piloto y del esquema: el botón se enciende para todos (`server/geo.ts` líneas 156–161) y el clic responde 503 si falta la tabla. |
| C. Emisión idempotente | Medio. `server/wallet.ts`, `server/geo.ts` y la migración. La forma general ya está. | Esquema, `iat`, no reenviar `UNDER_REVIEW` en el JWT, 409 como éxito, fila de pase con estado real, allowlist de piloto, `issuer_id` guardado. | Medio. Ids mal elegidos ahora no se pueden migrar después sin abandonar pases. |
| D. Sincronización por eventos | Alto. Tabla outbox, worker, estados, y enganchar cada evento después del commit. | Hoy solo hay un efecto secundario al pasar por `addPoints`, sin reintento. Falta alta de cliente (preparar, no instalar), cambio de datos, cambio de nivel aunque no cambien los puntos, suspensión, beneficio, y el fallo de Google. | Alto si se sincroniza el saldo antes de corregir la integridad: Wallet mostraría el saldo dañado con mucha fidelidad. |
| E. Botón y panel | Medio en UI. El botón ya está. | Panel de tarjetas por cliente: estado, último error, último sync, reintento. El contador actual no sirve como indicador de pases reales. Separar “enlace emitido” de “guardado en Google” exige el callback o una consulta REST; hoy no hay ninguno de los dos. | Bajo si el botón sigue detrás de la allowlist. |
| F. Pruebas | Medio. El punto de inyección `fetchFn` ya existe y no se usa. | Emisión, enlace, acumulación, canje, doble clic, Google caído, dos empresas, credenciales fuera del cliente, cambio de nivel. Android real es una prueba manual del dueño con una cuenta de la consola, no de CI. | Bajo. No hace falta la API real en CI. |
| G. Despliegue sin publicar | Pequeño y operativo. | Variables solo en el host, migración aplicada por el dueño en SQL Editor (la app no corre migraciones sola; el README líneas 56–62 pide ejecutarlas a mano), clase en revisión, solo cuentas de prueba, allowlist de un negocio. | El riesgo es operativo: publicar la clase o pegar el JSON en el repo. |

## 9. Qué archivos hay que modificar o crear

Ninguno de estos cambios forma parte de esta fase. Lista para las fases siguientes.

Crear:

- `supabase/migrations/…_v5_loyalty_program.sql` — tablas de puntos, columnas de `orders`, unicidad, FKs, función de otorgamiento, RLS sin acceso `anon`.
- `supabase/migrations/…_v6_wallet.sql` — `wallet_passes` con estado, tiendas, ofertas, push, envíos, outbox, `issuer_id` por clase.
- `server/wallet.test.ts` — JWT, upsert, 404/409/5xx, mock de `fetchFn`.
- `server/loyalty.integrity.test.ts` — doble confirmación, cupón no consumido si el pedido no se inserta, dos canjes concurrentes, liberación al cancelar.
- `docs` de operación solo si el dueño la pide; `.env.example` sí debe listar los nombres, vacíos.

Modificar:

- `server/loyalty.ts` — dejar de hacer saldo y `used_count` en la aplicación; llamar a la función SQL; enganchar el outbox en la misma transacción; liberar reservas al cancelar.
- `server/wallet.ts` — `iat`, `reviewStatus` condicional, 409, no incluir la clave en ningún log.
- `server/geo.ts` — allowlist de piloto; no contar un clic como pase guardado; estados de error.
- `server.ts` — leer la allowlist; no habilitar el efecto de puntos hacia Wallet si el piloto no incluye esa empresa; POS, cuando se decida; log de arranque si el JSON de la cuenta de servicio está presente pero no parsea. El endpoint `GET /api/dev/wallet-calls` (línea 2808) ya está limitado a mock fuera de producción: dejarlo así.
- `.env.example` — nombres `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON`, `PUBLIC_BASE_URL`, `WALLET_PILOT_COMPANY_IDS`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Sin valores.
- `src/pages/MisPuntos.tsx` — quitar `tel` y `codigo` de la URL en cuanto se lean; no navegar a Google desde una URL que todavía los lleva (política `Referrer-Policy: no-referrer` en esa navegación, como mínimo).
- `src/components/dashboard/LoyaltyProgramTab.tsx` y `GeoOffersTab.tsx` — la pestaña de tarjetas. Hoy el único indicador está en `GeoOffersTab.tsx` líneas 43–46.
- `src/components/PosSystem.tsx` y `POST /api/orders` — solo si el POS debe sumar puntos.
- `README.md` — la sección Supabase (líneas 56–62) no menciona v5 ni v6. Actualizarla cuando esas migraciones existan de verdad.

No hace falta un segundo módulo de puntos. Wallet debe seguir leyendo `loyalty_customers.points`.

## 10. Plan de menor riesgo

1. Dejar las variables de Google **sin definir** en el servidor de producción. El botón permanece oculto. No crear la clave JSON hasta el paso 6.
2. Corregir integridad (puntos, canje, cupón, unicidad de teléfono) con Wallet todavía apagado. Pruebas de concurrencia contra una base local, nunca contra producción.
3. Agregar la migración al repo y revisarla. El dueño la aplica en el SQL Editor del proyecto que ya usa la app, en una transacción, después de un `SELECT` de solo lectura que diga si esas tablas ya existen. Si ya existen, la migración tiene que ser aditiva (`IF NOT EXISTS`) y no reescribir saldos. RLS activado en el mismo paso.
4. Comprobar con ese `SELECT` que `anon` no puede leer `loyalty_customers` ni `wallet_passes`.
5. Añadir la allowlist de un solo `company_id` y el `issuer_id` persistido. Seguir sin credenciales: el botón sigue oculto.
6. Recién ahí, Fase B en la consola, con cuentas de prueba, sin publicar. Cargar las variables solo en el entorno de ese servidor, base64 del JSON, borrar el archivo local. Reiniciar y comprobar que un negocio que no está en la allowlist no recibe `wallet: true`.
7. Outbox y reintentos. Simular HTTP 500 y 409 con `fetchFn`. El saldo de prueba se mueve solo en el negocio piloto.
8. El dueño, con un Android de prueba agregado en la consola, guarda el pase, acumula, canjea y cambia de nivel. Eso es la parte manual de la Fase F. CI no la reemplaza.
9. Panel de tarjetas con el estado real (enlace emitido / error / última sync). “Guardado” solo cuando haya una lectura a Google o un callback; hasta entonces la UI debe decir “enlace emitido”.
10. OTP o sesión de Mis Puntos antes de ofrecer el botón a clientes reales del piloto. Hasta ese cambio, el piloto se limita a teléfonos de prueba del dueño.
11. Publicar la clase en la consola es una decisión posterior, explícita, fuera de este plan. El código no debe hacerlo solo.

## Riesgos de seguridad encontrados

No se encontró una clave privada, un JSON de cuenta de servicio, un `.env` ni un token de Supabase dentro de los archivos versionados. `.gitignore` ignora `.env*` salvo `.env.example`. La búsqueda de `BEGIN PRIVATE`, `private_key` como valor y de claves `AKIA` no devolvió secretos. `private_key` aparece solo como nombre de campo leído en runtime (`server/wallet.ts` líneas 20 y 29).

Riesgos que sí están en el código:

1. **Mis Puntos no autentica a la persona.** Teléfono + código de pedido, código dentro del mensaje de WhatsApp y de la query string, y a continuación una navegación a Google que puede enviar esa URL como referrer. Cualquiera con el enlace ve el saldo, los cupones personales y obtiene un JWT de guardado. El JWT es un portador: quien abre el enlace intenta guardar el pase en su propia cuenta de Google. `multipleDevicesAndHoldersAllowedStatus` está en `ONE_USER_ALL_DEVICES` (`server/wallet.ts` línea 63).
2. **Service role para todas las lecturas públicas de lealtad.** Un error de filtro en esas rutas lee otra empresa con privilegios de administrador de la base. RLS no protege este camino. RLS sí protege el camino directo con la anon key, y hoy no está versionado.
3. **`SELECT` público de `companies` y `products`, e `INSERT` público de `orders` con `WITH CHECK (true)`.** Siguen en `20260717000000_production_hardening.sql` líneas 153–166. El catálogo intenta usar vistas `*_public` que no están en el repo. Si la política de la tabla base sigue siendo `USING (true)`, la anon key lee las columnas de la tabla, incluidas las de pago. Pendiente de validación en el proyecto real. El insert público es el que permite quemar cupones y crear clientes de lealtad sin sesión.
4. **El cupón público distingue “no válido”, “vencido”, “agotado” y “este cupón es personal”** (`server/loyaltyCore.ts` líneas 52–57, devuelto por `server/loyalty.ts` líneas 360–369). Es un oráculo para probar códigos.
5. **Límites de tasa en memoria y solo por IP.** Se reinician con el proceso, no se comparten entre instancias y no distinguen teléfonos. El espacio del código de pedido (32^6) hace poco útil una fuerza bruta ciega; el problema real es el enlace ya revelado, no el diccionario.
6. **Credenciales de Wallet bien colocadas en el diseño y fáciles de filtrar en la operación.** No van al cliente. Un JSON mal pegado en el repo, en un ticket o en el log de Render/cPanel las hace públicas. El parseo fallido es silencioso, lo que invita a “probar poniendo el JSON en claro” para ver qué pasa.
7. **`GET /api/dev/wallet-calls`** devuelve los cuerpos enviados a Google, con nombre y puntos, si `WALLET_MOCK=1` y no es producción (`server.ts` línea 2808). El guard es el correcto. No hay que ampliarlo.
8. **Dos empresas no se cruzan en los ids de Wallet** mientras el issuer sea uno y el id lleve el UUID del cliente y de la empresa. Eso es diseño, no una prueba. Sin `UNIQUE` ni RLS, el aislamiento depende de que cada consulta acierte el `company_id`.
9. **Correo de contacto por defecto de VAPID** `mailto:hola.absolut360@gmail.com` si falta `VAPID_SUBJECT` (`server/geo.ts` línea 32). No es una clave. Conviene fijar la variable a propósito.
10. El comentario de `supabase/migrations/20261019000000_v4_loyalty_metrics.sql` línea 2 identifica el proyecto de Supabase donde se pidió ejecutar esa migración. No es una clave. Sirve para que el dueño confirme que Fase B y las migraciones futuras van a **ese** proyecto y no a otro. Esta auditoría no lo consultó.

## Qué se necesita del dueño para la Fase B

Sin estos datos no se debe crear la clave ni escribir variables en el servidor.

1. Confirmación de qué proyecto de Supabase es el de producción y un `SELECT` de solo lectura (lo puede correr él) que diga si ya existen `loyalty_settings`, `loyalty_customers`, `loyalty_transactions`, `loyalty_coupons`, `wallet_passes` y las columnas `orders.order_code`, `orders.loyalty_phone`, `orders.loyalty_status`. Pegar solo nombres de tabla y de columna, nunca filas de clientes.
2. El negocio piloto: nombre, `slug` y `company_id`. Uno solo.
3. La cuenta de Google que será dueña del emisor, y si ya existe un issuer. Si existe, el Issuer ID (es un identificador, no una clave; puede enviarlo). La clave JSON no se envía por chat: se carga en el panel de variables del hosting y se borra el archivo.
4. El origen público exacto (con o sin `www`) que debe ir en `PUBLIC_BASE_URL`.
5. Dónde corre el proceso de Node hoy. El repo se contradice y no se verificó en vivo: `server.ts` líneas 228–229 dicen LiteSpeed/cPanel; `.github/workflows/tests.yml` líneas 1–4 dicen que el despliegue es Render y que el workflow no lo toca; hay `Dockerfile`; el SMTP se comenta como Banahosting (`server.ts` línea 29); el dominio por defecto es `https://wow-smart.com`. Hace falta el nombre del servicio donde se pegarán las variables.
6. Decisión de producto, por escrito: ¿el POS suma puntos? ¿el canje descuenta dinero del pedido o solo se anota? ¿un pedido cancelado devuelve el cupón? Las tres respuestas cambian la función SQL. El default seguro, si no hay respuesta, es: el POS no suma hasta que se pida; el canje reserva puntos y no altera el total; el cupón solo se consume al confirmar y se libera al cancelar.
7. Decisión de acceso a Mis Puntos: OTP por WhatsApp antes del botón de Wallet. Sin esa decisión, el piloto se queda en teléfonos de prueba y el botón no se ofrece a clientes reales.
8. Un logo cuadrado en HTTPS, o la aceptación de usar `/icon.png` mientras la clase esté en revisión.
9. Dos o tres cuentas de Gmail que se agregarán como usuarios de prueba en la consola. No hace falta el teléfono de clientes reales.

Cuando eso esté, la Fase B es configuración. El primer cambio de código que debe acompañarla, y no después, es la allowlist de un negocio y el aviso de arranque si el JSON no parsea. Las variables en producción vienen después del esquema y de la integridad del saldo.
