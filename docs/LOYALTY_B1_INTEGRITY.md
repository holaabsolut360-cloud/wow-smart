# Fase B1 — Integridad del motor de fidelización

Informe de la rama `cursor/loyalty-b1-integrity-eed5`. No activa Google Wallet. No se aplicó en Supabase. No se fusionó el PR #9 ni este cambio.

Leyenda: **Implementado**, **Implementado y probado**, **Pendiente de validación**, **No implementado**.

## Qué cambia el comportamiento, y qué no

El saldo sigue viviendo en `loyalty_customers.points`. Wallet no calcula puntos y no se llama.

| Regla | Estado |
| --- | --- |
| Los puntos de una compra se otorgan una sola vez, al pasar a Pagado o Entregado | Implementado y probado |
| `loyalty_status = 'otorgado'` se escribe al final de esa transacción, no antes | Implementado y probado |
| Un duplicado de la misma operación no es un error transitorio: la segunda llamada no suma | Implementado y probado |
| Un fallo (rollback o error antes de marcar el pedido) deja el saldo como estaba y permite reintentar | Implementado y probado |
| El canje reserva puntos al crear el pedido, confirma al cobrar y libera al cancelar | Implementado y probado |
| El importe del pedido (`total`, `subtotal`, `discount`) no se modifica | Implementado y probado |
| El cupón de fidelización no sube `used_count` al crear el pedido | Implementado y probado |
| El cupón se consume solo al confirmar y se devuelve si el pedido se cancela o no llega a guardarse | Implementado y probado |
| Dos operaciones a la vez sobre el mismo cliente no se pisan el saldo | Implementado y probado en Postgres 16.15 local |
| El POS no acumula puntos | Implementado y probado |
| La base de puntos usa el precio de catálogo cuando el producto existe | Implementado y probado |
| Cola `loyalty_outbox` en la misma transacción, estado `pending` | Implementado y probado |
| Un proceso que lea esa cola y llame a Google | No implementado |
| Credenciales o variables de Google Wallet | No se añadieron y no deben cargarse |
| `UNIQUE (company_id, phone)` | Ya existe y está validado (`loyalty_customers_company_id_phone_key`). No se vuelve a crear |
| Índices únicos de movimientos, cupones, `order_code`, retos y `wallet_passes.object_id` | Escritos en la migración posterior. El 2026-12-05 no había duplicados. Hay que repetir el SELECT antes de aplicarla |

## Inventario de producción que se respetó

Lectura que hizo el dueño sobre `information_schema` del proyecto Supabase, sin filas de clientes. Esta rama no volvió a consultar ese proyecto.

Ya existen y la migración no los recrea ni los rellena: `loyalty_settings`, `loyalty_customers`, `loyalty_transactions`, `loyalty_coupons`, `loyalty_rewards`, `loyalty_challenges`, `loyalty_challenge_completions`, `loyalty_campaign_sends`, `geo_offers`, `store_locations`, `push_subscriptions`, `wallet_passes`, y en `orders` las columnas `order_code`, `loyalty_phone`, `loyalty_status`, `reward_id`, `reward_points`.

`CREATE TABLE IF NOT EXISTS` no altera una tabla que ya está. Los `ADD COLUMN IF NOT EXISTS` de columnas que ya están son un no-op en producción y solo sirven en una base vacía de pruebas. No hay `UPDATE` de clientes ni de pedidos, ni backfill.

Lo único nuevo en tablas que ya existen:

- `loyalty_coupons.reserved_count` (entero, default 0). Cuenta reservas abiertas. `used_count` sigue siendo lo confirmado.
- `loyalty_transactions.idempotency_key` (texto, nullable). Índice único solo donde la clave no es null. Al crearla, todas las filas viejas quedan null y el índice no choca.

Tablas nuevas, vacías:

- `loyalty_redemptions` — un canje por `order_id`, estados `reservado`, `confirmado`, `liberado`.
- `loyalty_coupon_holds` — un cupón por `order_id`, los mismos estados. `order_id` no es llave foránea a `orders` porque la reserva ocurre antes de que el insert del pedido confirme.
- `loyalty_outbox` — eventos `pending` para un futuro sincronizador. Nadie los consume.

`UNIQUE (company_id, phone)` aparece dentro del `CREATE TABLE` de `loyalty_customers` solo para una base que todavía no tiene esa tabla (las pruebas locales). En producción el `CREATE TABLE IF NOT EXISTS` no corre. El dueño confirmó el 2026-12-05 19:37 (Lima) que `loyalty_customers_company_id_phone_key` es `UNIQUE (company_id, phone)` y está validado. No se crea otro índice de teléfono.

Los otros UNIQUE, que antes estaban solo comentados, pasan a `supabase/migrations/20261206000100_loyalty_b1_unique_indexes.sql`. Esa migración es posterior y también aditiva. El mismo día, los SELECT de duplicados devolvieron 0 grupos en teléfono, `(order_id, reason)`, `(company_id, code)`, `order_code`, retos y `object_id`. Hay que volver a correrlos justo antes de aplicarla, porque los datos pueden cambiar. `wallet_passes.object_id` entra en esa migración: la columna es `NOT NULL`, no había duplicados, y el índice no sustituye el `UNIQUE (customer_id)` que ya tiene la tabla ni reescribe filas. Solo impide dos pases con el mismo id de objeto de Google.

## Cómo queda cada operación

La versión que corre con Supabase son las funciones de `supabase/migrations/20261206000000_loyalty_b1_integrity.sql`. El modo sin Supabase (desarrollo) usa `server/loyaltyLedger.ts` con la misma semántica y un candado de proceso. La concurrencia real se probó contra las funciones SQL.

**Acumulación.** `loyalty_confirm_order` bloquea la fila del pedido. Si `loyalty_status` ya es `otorgado`, devuelve `duplicate` y no suma. Si no, bloquea al cliente (el más antiguo si hubiera más de uno; con el UNIQUE de teléfono hay uno), calcula los puntos y los aplica con `SET points = points + delta`. La marca `otorgado` es la última escritura. Si algo falla, Postgres revierte todo, incluida la marca.

La base es `loyalty_order_base`: si la línea trae un `productId` uuid de esa empresa, usa `COALESCE(sale_price, price)` del catálogo; si no, el precio de la línea. El descuento del pedido se recorta a `[0, subtotal]`. No se escribe de vuelta en `orders`. La fórmula de puntos es la de `pointsFor` (dos `floor`). El bono de nivel usa `lifetime_points` de antes de la compra.

Un delta negativo en modo `strict` (canje) se rechaza si no hay saldo, sin escribir. En modo `clamp` (ajuste manual) se aplica solo hasta dejar el saldo en cero y ese es el `delta` que se guarda. Así el movimiento explica el cambio. El 2026-12-05 el dueño leyó `loyalty_customers_points_check` como `CHECK (points >= 0)`. El código no baja de cero, así que no choca con ese CHECK. No se recrea la restricción.

**Canje.** Al pedir, `loyalty_reserve_redemption` bloquea al cliente y, si `points >= costo`, hace `points = points - costo` e inserta la reserva. Dos pedidos a la vez quedan en fila sobre esa fila: el segundo ve el saldo ya bajado. Al cobrar, la reserva pasa a `confirmado` sin volver a restar. Al cancelar, o si el insert del pedido falla, `loyalty_release_order` devuelve los puntos y marca `liberado`. Un canje ya confirmado no se revierte.

**Cupón de fidelización.** `loyalty_reserve_coupon` bloquea el cupón y sube `reserved_count` solo si `used_count + reserved_count < usage_limit` (y sigue vigente y, si es personal, es de ese cliente). `used_count` no se toca. Al confirmar: `used_count = used_count + 1` y `reserved_count = reserved_count - 1`, con el mismo tope. Al cancelar o al fallar el insert, baja `reserved_count` y la reserva queda `liberada`. El carrito, al validar, suma usados y reservados para no ofrecer un cupón ya apartado.

**Cupones JSON (`companies.coupons`).** Siguen igual: el catálogo los aplica en el navegador, no tienen `used_count` ni reserva, y este módulo no los lee. Un código que no está en `loyalty_coupons` no reserva nada. Pasarlos al mismo esquema de reserva es **no implementado** y queda como decisión pendiente.

**Idempotencia.** Clave `compra:{pedido}`, `reserva:{pedido}`, `liberacion:{pedido}`, `reto:{reto}:{cliente}:{periodo}`. Además, con el cliente bloqueado, se busca un movimiento con el mismo `order_id` y el mismo `reason` antes de insertar. El índice único de ese par está en la migración posterior, no en la principal. El cumpleaños hace `UPDATE ... WHERE birthday_coupon_year IS DISTINCT FROM el año` y solo entonces inserta el cupón, en la misma transacción. “Te extrañamos” igual, con `winback_sent_at IS NULL`.

**POS.** `POST /api/orders` con sesión no llama a `onPublicOrder`. Un pedido sin `loyalty_phone` hace que `loyalty_confirm_order` responda `skipped`.

**Cancelar.** El `CHECK` de producción `orders_status_check` acepta `Nuevo`, `Pendiente`, `Pago por Verificar`, `Pagado`, `Enviado`, `Entregado` y `Cancelado`. El panel ofrece esos valores salvo `Pago por Verificar`, que el servidor ya puede guardar al crear un pedido con comprobante. La liberación usa exactamente `Cancelado`. Los puntos de compra se otorgan solo con `Pagado` o `Entregado` (`DELIVERED_STATUSES` en `server/loyaltyCore.ts` y el mismo par en `loyalty_confirm_order`). Hoy en producción los pedidos están solo en Pagado o Entregado, y `orders.loyalty_status` está todo en NULL: el programa todavía no se usó.

**Hueco que sigue.** El estado comercial (Pagado) lo escribe la ruta con el cliente del dueño, y los puntos los escribe la función con la service role, en una segunda transacción. Si el proceso muere en medio, el pedido puede quedar Pagado sin `otorgado`. Repetir el cambio de estado completa los puntos sin duplicar, porque la marca no se puso. Unir las dos escrituras en una sola transacción obligaría a mover el update de estado a la service role. No se hizo.

## Cola para Wallet, sin activarla

`loyalty_outbox` guarda `company_id`, `customer_id`, `order_id`, `event_type`, `payload` (ids, delta, saldo; no el teléfono), `status`, `attempts`, `last_error`. Cada reserva, confirmación, liberación y movimiento de puntos inserta una fila `pending` en la misma transacción.

No hay worker, no hay cron nuevo, no se lee `GOOGLE_WALLET_ISSUER_ID` ni `GOOGLE_WALLET_SA_JSON`, y no se llama a `walletobjects.googleapis.com`. El gancho que ya existía (`onPointsChange`) sigue ahí y no hace nada si Wallet está apagado, que es el caso mientras esas variables no existan.

## Consultas SELECT previas

Archivo: `supabase/diagnostics/loyalty_b1_readonly.sql`. Hay que correrlas en el SQL Editor antes de aplicar la migración, y otra vez antes de descomentar cualquier índice del archivo de diagnóstico.

1. Confirmar `loyalty_customers_company_id_phone_key` y que no haya dos filas con el mismo teléfono en la misma empresa.
2. Ver la definición de `loyalty_customers_points_check`.
3. Duplicados de `(order_id, reason)` en `loyalty_transactions`.
4. Duplicados de `(company_id, code)` en `loyalty_coupons`.
5. Duplicados de `orders.order_code`.
6. Duplicados de `(challenge_id, customer_id, period)`.
7. Duplicados de `wallet_passes.object_id`. No se crea índice.

Si la 1 devuelve filas, no se fusionan solas. Plan manual, sin ejecutar aquí: elegir la fila más antigua como sobreviviente, mover movimientos, reservas y cupones a ese `id`, recalcular `points` como saldo de apertura más la suma de `delta`, y borrar la duplicada en una transacción revisada a mano. Con el UNIQUE ya validado, lo esperado es cero filas.

## Literales que ya coinciden con los CHECK de producción

Lectura del dueño el 2026-12-05 19:37 (Lima), solo definiciones y conteos. El código usa esos textos tal cual:

| CHECK de producción | Valores | Dónde los usa B1 |
| --- | --- | --- |
| `orders_status_check` | Nuevo, Pendiente, Pago por Verificar, Pagado, Enviado, Entregado, Cancelado | Otorga puntos solo con `Pagado` y `Entregado`. Libera reservas solo con `Cancelado`. El panel lista Nuevo, Pendiente, Pagado, Enviado, Entregado y Cancelado |
| `orders_type_check` | online, pos | B1 no escribe `type`. El POS no entra a `onPublicOrder` |
| `orders_payment_method_check` | efectivo, tarjeta, transferencia, yape, plin, mixto, credito, vale | B1 no escribe el medio de pago |
| `loyalty_rewards_type_check` | discount, product | El alta de premios guarda `discount` o `product` |
| `loyalty_coupons_discount_type_check` | percentage, fixed | Cupones automáticos y manuales guardan uno de esos dos |
| `loyalty_coupons_auto_check` | NULL, cumpleanos, te_extranamos, reto | Cumpleaños, “te extrañamos” y el premio de un reto usan exactamente esas tres palabras, sin acento |
| `loyalty_customers_points_check` | `points >= 0` | Ningún camino deja el saldo negativo |

Ese día los pedidos existentes estaban solo en Pagado o Entregado, y `loyalty_status` estaba todo en NULL.

## Consultas SELECT y lo que devolvieron

Archivo: `supabase/diagnostics/loyalty_b1_readonly.sql`. Hay que volver a correrlo antes de la migración de índices.

El 2026-12-05 19:37 (Lima), en el proyecto de producción, solo conteos:

- 0 grupos duplicados en `loyalty_customers (company_id, phone)`.
- 0 en `loyalty_transactions (order_id, reason)` con `order_id` no nulo.
- 0 en `loyalty_coupons (company_id, code)`.
- 0 en `orders.order_code` no nulo.
- 0 en `loyalty_challenge_completions (challenge_id, customer_id, period)`.
- 0 en `wallet_passes.object_id`.
- `loyalty_customers_company_id_phone_key` validado.
- `loyalty_customers_points_check` = `CHECK (points >= 0)`.

Si el día de aplicar la segunda migración alguno de esos conteos deja de ser cero, no se crea ese índice y no se fusionan filas solas. Plan manual, sin ejecutar aquí: elegir la fila más antigua, mover movimientos y reservas a ese `id`, recalcular `points` como saldo de apertura más la suma de `delta`, y borrar la duplicada en una transacción revisada a mano.

## Variables de entorno

No se añade ninguna variable obligatoria y no se pone ningún secreto.

En el `.env` del servidor (permisos 0600, no se lee ni se copia) siguen los nombres que la app ya usa: `NODE_ENV`, `PORT`, `USE_SUPABASE_DB`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`, `SUPERADMIN_SESSION_SECRET`, `PUBLIC_BASE_URL`, `PUBLIC_SITE_URL`, y si están configurados `MAIL_SMTP_HOST`, `MAIL_SMTP_USER`, `MAIL_SMTP_PASS`, `MAIL_SMTP_PORT`.

Deben seguir vacías o ausentes: `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON`, `WALLET_MOCK`.

No se tocó `render.yaml`, el `Dockerfile` ni la configuración de hosting. Render no es producción.

## Despliegue en BanaHosting/Passenger

Plan propuesto. No se ejecutó.

wow-smart.com lo sirve CloudLinux Passenger en BanaHosting, detrás de Cloudflare. La raíz de la aplicación es `/home/utlgeleo/wowsmart`. El `.htaccess` de `/home/utlgeleo/wow-smart.com/` apunta `PassengerAppRoot` a esa carpeta, `PassengerStartupFile` a `app.cjs` y Node 22 del virtualenv `nodevenv/wowsmart/22`. En la raíz hay `app.cjs`, `server.cjs` (bundle de unos 3,2 MB del 2026-12-01), `dist/`, copias `dist.bak-*`, `package.json` y `.env`. No hay `node_modules`. El despliegue es subir el bundle, no un `git pull`.

Orden, cuando el dueño lo pida:

1. Respaldo en el servidor, sin borrar lo actual: copiar `server.cjs`, `dist/` y `.env` a un directorio fechado (el mismo criterio que `dist.bak-*`). No imprimir el `.env`.
2. Volver a correr `supabase/diagnostics/loyalty_b1_readonly.sql`.
3. En el SQL Editor, primero `20261206000000_loyalty_b1_integrity.sql` y después `20261206000100_loyalty_b1_unique_indexes.sql`. Si un índice falla por duplicados nuevos, detenerse ahí. No hay `UPDATE` de saldos.
4. Construir el bundle de forma que **incluya** las dependencias. `npm run build` hoy usa esbuild con `--packages=external`: ese `dist/server.cjs` hace `require` de paquetes y en esta raíz no hay `node_modules`. Subirlo así repite el `Cannot find module @supabase/supabase-js` que ya apareció 8 veces al inicio de `stderr.log`. El archivo que se suba tiene que ser autónomo, del estilo del `server.cjs` de 3,2 MB que ya está ahí.
5. Subir el bundle como `server.cjs` y el `dist/` del front. No reemplazar `.env`. Comprobar que `GOOGLE_WALLET_ISSUER_ID` y `GOOGLE_WALLET_SA_JSON` siguen vacías.
6. Reiniciar Passenger con `touch tmp/restart.txt` dentro de `/home/utlgeleo/wowsmart`.
7. Verificar: el sitio abre, un dueño entra al panel, Fidelización carga, un pedido de prueba no duplica puntos al marcarlo dos veces Pagado, y `stderr.log` no muestra `Cannot find module`.
8. Rollback de código: devolver el `server.cjs` y el `dist/` del respaldo y volver a tocar `tmp/restart.txt`. Las tablas y columnas nuevas pueden quedarse: el bundle anterior no las usa. No dropearlas en el rollback.

Lo que ya muestra `stderr.log` de esa raíz (Passenger / LiteSpeed `lsnode`), y cómo entra en este plan:

- 8 veces `Cannot find module @supabase/supabase-js` en `server.cjs:25`, al principio del log. Es antiguo. El paso 4 existe para no repetirlo.
- 26 veces `authNotify scan fetch failed` con `UND_ERR_CONNECT_TIMEOUT` hacia Supabase, en `GoTrueAdminApi.listUsers`, desde el timer de `authNotify`. No lo introduce B1. Un timeout de red no debe bloquear el despliegue, pero hay que mirar si sigue después del reinicio.
- 1 vez `ValidationError` de `express-rate-limit` por `X-Forwarded-For` con `trust proxy` en false. El código de esta rama ya hace `app.set('trust proxy', 1)` en `server.ts`. El bundle del 2026-12-01 es anterior a ese arreglo. Cloudflare y LiteSpeed son dos saltos; si después de subir el bundle el aviso vuelve, el siguiente ajuste es confiar en dos saltos, no volver a false.
- 472 veces `lsnode: no request in 300 seconds, exit`. Es el comportamiento normal: sin tráfico el proceso se duerme y Passenger lo despierta con la siguiente petición. Cualquier `setInterval` dentro del proceso, incluido el job de cupones de cumpleaños que ya existe y un futuro lector de `loyalty_outbox`, no corre mientras la app duerme. Para la fase B2 el procesador de la cola no puede ser un timer del proceso. Tiene que ser un cron de cPanel que llame un endpoint, o el propio cron del panel, y ese endpoint debe ser idempotente.

## Pruebas ejecutadas

Entorno: PostgreSQL 16.15 local (`localhost`, base efímera `loyalty_b1_test`, creada y borrada por el test). No es Supabase. No se usó la service role ni ninguna credencial de Google.

Comando de esta revisión: `./node_modules/.bin/vitest run`, el 2026-12-06.

Resultado real: **9 archivos, 45 pruebas, todas pasaron** (4,24 s). La suite de Postgres aplicó las dos migraciones, la de integridad y la de índices, sobre la base local `loyalty_b1_test`, y comprobó que los cinco índices nuevos existen.

- `server/loyaltyCore.test.ts`: 5 pasaron.
- `server/loyaltyB1.test.ts`: 11 pasaron. Precio de catálogo, doble confirmación, dos compras, dos canjes y cancelación, cupón sin consumo al crear / confirmación / liberación, fallo de insert, reintento tras error antes de `otorgado`, delta que cruza cero, cumpleaños una sola vez, cupón JSON que no reserva, y POS que no suma.
- `server/loyaltyConcurrency.test.ts`: 10 pasaron contra PostgreSQL 16.15. Anon sin lectura, dos confirmaciones a la vez (100 puntos, una sola fila `compra`, total intacto), dos pedidos distintos a la vez, dos reservas del saldo completo (una `applied` y otra `insufficient`) y la liberación, cupón de límite 1, `ROLLBACK` sin `otorgado` y reintento de 7 puntos una sola vez, dos cumpleaños a la vez (un cupón), cola toda en `pending`, y ajuste de −10 sobre 4 puntos que guarda delta −4.
- Los otros 6 archivos de la suite también pasaron.

No se aplicó ninguna de las dos migraciones en el Supabase de producción.

## Archivos

- `supabase/migrations/20261206000000_loyalty_b1_integrity.sql` — tablas, columnas y funciones.
- `supabase/migrations/20261206000100_loyalty_b1_unique_indexes.sql` — índices únicos posteriores. No incluye el de teléfono.
- `supabase/diagnostics/loyalty_b1_readonly.sql` — SELECT de solo lectura.
- `supabase/diagnostics/loyalty_b1_unique_indexes_after_check.sql` — aviso de que los índices ya no viven aquí.
- `server/loyaltyLedger.ts`, `server/loyalty.ts`, `server.ts`.
- `server/loyaltyB1.test.ts`, `server/loyaltyConcurrency.test.ts`.
- `src/components/dashboard/OrdersTab.tsx` — opción Cancelado, valor que el CHECK ya acepta.
- Este documento.

## Riesgos y decisiones que siguen abiertas

1. Repetir los SELECT el día de aplicar la segunda migración. El cero del 2026-12-05 no queda congelado.
2. Los cupones JSON de `companies.coupons` siguen sin reserva.
3. Cancelar un pedido que ya está Pagado y con puntos otorgados no revierte la compra. Solo libera reservas que sigan abiertas.
4. El estado Pagado y el otorgamiento de puntos son dos transacciones. Un reintento no duplica.
5. El piloto Absolut360 sigue sin `company_id` confirmado. No hace falta para B1.
6. El bundle que se suba tiene que traer las dependencias. Si no, Passenger no arranca.
7. Para B2, la cola `loyalty_outbox` no se procesa sola en este hosting: el proceso se apaga a los 300 segundos sin peticiones. Hace falta un cron o un endpoint, no un `setInterval`.
8. El timer de `authNotify` ya sufre timeouts hacia Supabase y además se detiene cuando Passenger duerme el proceso.

## Confirmación

No se modificó el Supabase de producción ni se ejecutó allí ninguna migración. No se desplegó nada en BanaHosting. No se leyeron valores del `.env`. No se usaron credenciales de Google. No se activó Wallet. No se fusionó el PR #10 ni el PR #9.
