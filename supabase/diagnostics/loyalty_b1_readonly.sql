-- Solo lectura. No modifica datos.
-- Volver a correr en el SQL Editor ANTES de aplicar
-- 20261206000100_loyalty_b1_unique_indexes.sql.
-- El 2026-12-05 19:37 (hora de Lima) las consultas de duplicados devolvieron
-- 0 grupos. Esa cifra puede cambiar. Si alguna devuelve filas, no crear ese índice.
-- La migración principal (20261206000000) no depende de estos resultados.

-- 1) El UNIQUE de teléfono ya existe. Confirmar que está validado y sin duplicados.
SELECT conname, convalidated, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE conname = 'loyalty_customers_company_id_phone_key';

SELECT company_id, phone, count(*) AS filas
FROM public.loyalty_customers
GROUP BY company_id, phone
HAVING count(*) > 1;

-- 2) Definición real del CHECK de puntos (no se recrea).
SELECT conname, convalidated, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE conname = 'loyalty_customers_points_check';

-- 3) Duplicados de (order_id, reason) en movimientos. Tiene que dar 0 filas
--    antes de crear loyalty_tx_order_reason_uidx.
SELECT order_id, reason, count(*) AS filas
FROM public.loyalty_transactions
WHERE order_id IS NOT NULL
GROUP BY order_id, reason
HAVING count(*) > 1;

-- 4) Códigos de cupón repetidos en la misma empresa. Tiene que dar 0 filas
--    antes de crear loyalty_coupons_company_code_uidx.
--    B1 NO crea este índice en la migración principal.
SELECT company_id, code, count(*) AS filas
FROM public.loyalty_coupons
GROUP BY company_id, code
HAVING count(*) > 1;

-- 5) order_code repetido. Tiene que dar 0 filas antes de un UNIQUE.
--    B1 NO crea este índice.
SELECT order_code, count(*) AS filas
FROM public.orders
WHERE order_code IS NOT NULL
GROUP BY order_code
HAVING count(*) > 1;

-- 6) Mismo reto cobrado dos veces al mismo cliente en el mismo periodo.
SELECT challenge_id, customer_id, period, count(*) AS filas
FROM public.loyalty_challenge_completions
GROUP BY challenge_id, customer_id, period
HAVING count(*) > 1;

-- 7) object_id de Wallet repetido. B1 NO crea este índice ni toca la tabla.
SELECT object_id, count(*) AS filas
FROM public.wallet_passes
GROUP BY object_id
HAVING count(*) > 1;
