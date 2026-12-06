-- NO forma parte de las migraciones que se aplican solas.
-- NO ejecutar hasta que loyalty_b1_readonly.sql devuelva CERO filas
-- en las consultas 3, 4, 5 y 6. La 7 (object_id) no se indexa aquí.
-- Si alguna devuelve filas, no crear ese índice y no fusionar duplicados
-- de forma automática.

-- Consulta 3 en cero:
-- CREATE UNIQUE INDEX IF NOT EXISTS loyalty_tx_order_reason_uidx
--   ON public.loyalty_transactions (order_id, reason)
--   WHERE order_id IS NOT NULL;

-- Consulta 4 en cero:
-- CREATE UNIQUE INDEX IF NOT EXISTS loyalty_coupons_company_code_uidx
--   ON public.loyalty_coupons (company_id, code);

-- Consulta 5 en cero. No es necesaria para B1.
-- CREATE UNIQUE INDEX IF NOT EXISTS orders_order_code_uidx
--   ON public.orders (order_code)
--   WHERE order_code IS NOT NULL;

-- Consulta 6 en cero:
-- CREATE UNIQUE INDEX IF NOT EXISTS loyalty_challenge_once_uidx
--   ON public.loyalty_challenge_completions (challenge_id, customer_id, period);

-- Consulta 7 (wallet_passes.object_id): no crear índice en B1.
