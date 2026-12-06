-- WowSmart B1 — índices únicos posteriores.
-- ADITIVA. No borra nada y no reescribe filas.
-- NO está aplicada a producción.
--
-- Antes de ejecutarla, volver a correr supabase/diagnostics/loyalty_b1_readonly.sql.
-- El 2026-12-05 19:37 (Lima) esos SELECT devolvieron 0 grupos duplicados.
-- Esa cifra puede cambiar. Si cualquiera de las consultas 3 a 7 devuelve
-- filas, no aplicar el índice correspondiente.
--
-- No crea loyalty_customers_company_id_phone_key: ese UNIQUE (company_id, phone)
-- ya existe y está validado.

-- Consulta 3 en cero: mismo pedido y mismo motivo, una sola vez.
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_tx_order_reason_uidx
  ON public.loyalty_transactions (order_id, reason)
  WHERE order_id IS NOT NULL;

-- Consulta 4 en cero: un código de cupón por empresa.
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_coupons_company_code_uidx
  ON public.loyalty_coupons (company_id, code);

-- Consulta 5 en cero. Varios NULL siguen permitidos.
CREATE UNIQUE INDEX IF NOT EXISTS orders_order_code_uidx
  ON public.orders (order_code)
  WHERE order_code IS NOT NULL;

-- Consulta 6 en cero: un reto, un cliente, un periodo.
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_challenge_once_uidx
  ON public.loyalty_challenge_completions (challenge_id, customer_id, period);

-- Consulta 7 en cero.
-- wallet_passes ya tiene UNIQUE(customer_id). Este índice no lo sustituye
-- ni reescribe filas: object_id es NOT NULL y, con 0 duplicados, solo impide
-- que dos pases apunten al mismo objeto de Google. El id que genera el código
-- es determinista por cliente, así que no choca con el UNIQUE de customer_id.
CREATE UNIQUE INDEX IF NOT EXISTS wallet_passes_object_id_uidx
  ON public.wallet_passes (object_id);
