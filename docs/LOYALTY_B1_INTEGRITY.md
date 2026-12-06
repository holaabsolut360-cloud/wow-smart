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
| `UNIQUE (company_id, phone)` | Ya existe en producción (`loyalty_customers_company_id_phone_key`). Esta migración no lo añade sobre la tabla real |
| `UNIQUE` de código de cupón, `order_code` u `object_id` de Wallet | No implementado. Solo hay SELECT de diagnóstico |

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

`UNIQUE (company_id, phone)` aparece dentro del `CREATE TABLE` de `loyalty_customers` solo para una base que todavía no tiene esa tabla (las pruebas locales). En producción el `CREATE TABLE IF NOT EXISTS` no corre y la restricción que ya se llama `loyalty_customers_company_id_phone_key` no se toca.

No se propone ni se crea `UNIQUE` sobre `loyalty_coupons (company_id, code)`, `orders.order_code` ni `wallet_passes.object_id`. Las consultas para decidirlo después están en `supabase/diagnostics/loyalty_b1_readonly.sql`. El `CREATE INDEX` correspondiente está comentado en `supabase/diagnostics/loyalty_b1_unique_indexes_after_check.sql`, que no es una migración.

## Cómo queda cada operación

La versión que corre con Supabase son las funciones de `supabase/migrations/20261206000000_loyalty_b1_integrity.sql`. El modo sin Supabase (desarrollo) usa `server/loyaltyLedger.ts` con la misma semántica y un candado de proceso. La concurrencia real se probó contra las funciones SQL.

**Acumulación.** `loyalty_confirm_order` bloquea la fila del pedido. Si `loyalty_status` ya es `otorgado`, devuelve `duplicate` y no suma. Si no, bloquea al cliente (el más antiguo si hubiera más de uno; con el UNIQUE de teléfono hay uno), calcula los puntos y los aplica con `SET points = points + delta`. La marca `otorgado` es la última escritura. Si algo falla, Postgres revierte todo, incluida la marca.

La base es `loyalty_order_base`: si la línea trae un `productId` uuid de esa empresa, usa `COALESCE(sale_price, price)` del catálogo; si no, el precio de la línea. El descuento del pedido se recorta a `[0, subtotal]`. No se escribe de vuelta en `orders`. La fórmula de puntos es la de `pointsFor` (dos `floor`). El bono de nivel usa `lifetime_points` de antes de la compra.

Un delta negativo en modo `strict` (canje) se rechaza si no hay saldo, sin escribir. En modo `clamp` (ajuste manual) se aplica solo hasta dejar el saldo en cero y ese es el `delta` que se guarda. Así el movimiento explica el cambio. `loyalty_customers_points_check` no se recrea; el código no baja de cero. La definición exacta del CHECK queda **pendiente de validación** (`pg_get_constraintdef` en el diagnóstico).

**Canje.** Al pedir, `loyalty_reserve_redemption` bloquea al cliente y, si `points >= costo`, hace `points = points - costo` e inserta la reserva. Dos pedidos a la vez quedan en fila sobre esa fila: el segundo ve el saldo ya bajado. Al cobrar, la reserva pasa a `confirmado` sin volver a restar. Al cancelar, o si el insert del pedido falla, `loyalty_release_order` devuelve los puntos y marca `liberado`. Un canje ya confirmado no se revierte.

**Cupón de fidelización.** `loyalty_reserve_coupon` bloquea el cupón y sube `reserved_count` solo si `used_count + reserved_count < usage_limit` (y sigue vigente y, si es personal, es de ese cliente). `used_count` no se toca. Al confirmar: `used_count = used_count + 1` y `reserved_count = reserved_count - 1`, con el mismo tope. Al cancelar o al fallar el insert, baja `reserved_count` y la reserva queda `liberada`. El carrito, al validar, suma usados y reservados para no ofrecer un cupón ya apartado.

**Cupones JSON (`companies.coupons`).** Siguen igual: el catálogo los aplica en el navegador, no tienen `used_count` ni reserva, y este módulo no los lee. Un código que no está en `loyalty_coupons` no reserva nada. Pasarlos al mismo esquema de reserva es **no implementado** y queda como decisión pendiente.

**Idempotencia.** Clave `compra:{pedido}`, `reserva:{pedido}`, `liberacion:{pedido}`, `reto:{reto}:{cliente}:{periodo}`. Además, con el cliente bloqueado, se busca un movimiento con el mismo `order_id` y el mismo `reason` antes de insertar. El índice único `(order_id, reason)` no se crea hasta que el SELECT de duplicados devuelva cero filas. Mientras tanto el candado de la fila es la protección. El cumpleaños hace `UPDATE ... WHERE birthday_coupon_year IS DISTINCT FROM el año` y solo entonces inserta el cupón, en la misma transacción. “Te extrañamos” igual, con `winback_sent_at IS NULL`.

**POS.** `POST /api/orders` con sesión no llama a `onPublicOrder`. Un pedido sin `loyalty_phone` hace que `loyalty_confirm_order` responda `skipped`.

**Cancelar.** El panel de pedidos ofrece el estado Cancelado. Si el `CHECK` de `orders.status` en producción no lo incluye, el update falla y no se libera nada. Eso está **pendiente de validación**. La API ya libera reservas cuando el estado llega a `Cancelado`.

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

## Variables de entorno

No se añade ninguna variable obligatoria y no se pone ningún secreto.

Deben seguir definidas como ya lo están en el servidor, sin copiar valores a este repositorio: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

Deben seguir **sin** valor en el servidor hasta una fase posterior, con decisión explícita: `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON`, `WALLET_MOCK`.

No se tocó `render.yaml`, el `Dockerfile` ni la configuración de hosting. `wow-smart.com` apunta al servidor de BanaHosting/cPanel (66.225.221.70, detrás de Cloudflare). Cuál proceso Node atiende ese dominio sigue **pendiente de validación**. No se asume que Render sea producción.

## Pruebas ejecutadas

Entorno: PostgreSQL 16.15 local en esta máquina (`localhost`, base efímera `loyalty_b1_test`, creada y borrada por el test). No es Supabase. No se usó la service role ni ninguna credencial de Google.

Comando: `./node_modules/.bin/vitest run`

Resultado real: **9 archivos, 45 pruebas, todas pasaron** (3.82 s). De ellas:

- `server/loyaltyCore.test.ts`: 5 pasaron (sin cambios de fórmula).
- `server/loyaltyB1.test.ts`: 11 pasaron. Cubren precio de catálogo, doble confirmación, dos compras, dos canjes y cancelación, cupón sin consumo al crear / confirmación / liberación, fallo de insert, reintento tras error antes de `otorgado`, delta que cruza cero, cumpleaños una sola vez, cupón JSON que no reserva, y POS que no suma.
- `server/loyaltyConcurrency.test.ts`: 10 pasaron contra Postgres 16.15. Cubren anon sin permiso de lectura, dos `loyalty_confirm_order` a la vez sobre el mismo pedido (100 puntos, una sola fila `compra`, total del pedido intacto), dos pedidos distintos a la vez (el saldo queda en la suma), dos reservas del saldo completo a la vez (una `applied` y otra `insufficient`) y la liberación, cupón con límite 1 (reserva, agotado para el segundo, liberación, nueva reserva), confirmación que pasa `used_count` a 1, `ROLLBACK` que no deja `otorgado` y reintento que suma 7 una sola vez, dos `loyalty_claim_birthday` a la vez (un cupón), cola toda en `pending`, y ajuste de −10 sobre 4 puntos que guarda delta −4.
- El resto de la suite del repo (4 archivos) también pasó.

No se pudo probar, y no se inventa el resultado: la migración sobre el proyecto Supabase real, el `CHECK` exacto de puntos contra datos de producción, ni si el estado `Cancelado` está permitido por el `CHECK` de `orders.status`.

## Archivos

- `supabase/migrations/20261206000000_loyalty_b1_integrity.sql` — migración aditiva completa.
- `supabase/diagnostics/loyalty_b1_readonly.sql` — SELECT de solo lectura.
- `supabase/diagnostics/loyalty_b1_unique_indexes_after_check.sql` — índices comentados, no se aplican solos.
- `server/loyaltyLedger.ts` — misma semántica en memoria.
- `server/loyalty.ts` — deja de sumar en dos pasos y de consumir el cupón al crear el pedido.
- `server.ts` — el id del pedido existe antes de reservar; si el insert falla, se libera.
- `server/loyaltyB1.test.ts`, `server/loyaltyConcurrency.test.ts`.
- `src/components/dashboard/OrdersTab.tsx` — opción Cancelado.
- Este documento.

## Decisiones pendientes

1. Correr los SELECT y revisar si hay duplicados antes de descomentar índices.
2. Confirmar el texto de `loyalty_customers_points_check`.
3. Confirmar si `orders.status` acepta `Cancelado`.
4. Decidir más adelante si los cupones JSON entran al mismo esquema de reserva.
5. No revertir puntos de compra ya otorgados cuando se cancela un pedido que ya estaba Pagado. Hoy solo se liberan reservas. Cambiar eso es otra decisión.
6. El piloto Absolut360 sigue sin `company_id` confirmado. No hace falta para B1.
7. Dónde corre el proceso Node de wow-smart.com, cuando se vaya a desplegar. Este PR no despliega.

## Confirmación

No se consultó ni se modificó el Supabase de producción. No se ejecutó esta migración allí. No se usaron credenciales de Google. No se activó Wallet. No se cambió hosting. No se fusionó el PR #9 ni este PR.
