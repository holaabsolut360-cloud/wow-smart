-- WowSmart B1 — integridad del motor de fidelización.
-- ADITIVA: no borra tablas ni columnas, no reescribe saldos.
-- NO está aplicada a producción. Antes de aplicarla, correr
-- supabase/diagnostics/loyalty_b1_readonly.sql (solo SELECT).
--
-- Inventario de producción (Supabase, information_schema, sin filas de clientes),
-- diciembre 2026. Esta migración no vuelve a crear lo que ese inventario ya tiene.
--
-- Ya existe y NO se modifica:
--   * Tablas loyalty_*, wallet_passes, store_locations, geo_offers,
--     push_subscriptions, loyalty_campaign_sends.
--   * orders.order_code, loyalty_phone, loyalty_status, reward_id, reward_points.
--   * UNIQUE (company_id, phone) = loyalty_customers_company_id_phone_key.
--   * CHECK loyalty_customers_points_check (definición exacta pendiente de
--     pg_get_constraintdef; el código no deja points por debajo de cero).
--   * wallet_passes UNIQUE(customer_id). Sin cambios de Wallet en B1.
--
-- Añade solo lo que el inventario no tiene:
--   * loyalty_coupons.reserved_count
--   * loyalty_transactions.idempotency_key
--   * loyalty_redemptions y loyalty_coupon_holds (con UNIQUE de su order_id,
--     tablas nuevas, vacías)
--   * índice UNIQUE de idempotency_key (columna nueva, todo NULL al crearla)
--   * funciones de reserva, confirmación, liberación y acumulación
--
-- NO crea, a propósito:
--   * UNIQUE (company_id, phone): ya está.
--   * UNIQUE (company_id, code) de cupones: puede haber códigos repetidos.
--     El SELECT está en el diagnóstico. El índice queda en
--     supabase/diagnostics/loyalty_b1_unique_indexes_after_check.sql
--   * UNIQUE (order_code) y UNIQUE (order_id, reason): igual, solo después
--     de que esos SELECT devuelvan cero filas.
--   * Columna de outbox, estado de wallet, ni puntos reservados en el cliente.
--     El saldo disponible es loyalty_customers.points; la reserva lo baja.
--
-- CREATE TABLE IF NOT EXISTS no altera una tabla que ya existe. Los ADD COLUMN
-- IF NOT EXISTS de columnas que producción ya tiene son un no-op allí y sirven
-- para una base vacía de pruebas.
-- El POS no acumula: un pedido sin loyalty_phone no entra en loyalty_confirm_order.
-- Los cupones JSON de companies.coupons no tienen fila ni used_count; no se tocan.
-- Google Wallet no se activa.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Tablas. IF NOT EXISTS por si ya se crearon a mano.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.loyalty_settings (
  company_id uuid PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  points_per_sol numeric NOT NULL DEFAULT 1,
  tiers jsonb NOT NULL DEFAULT '[]'::jsonb,
  birthday_coupon jsonb NOT NULL DEFAULT '{}'::jsonb,
  winback jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.loyalty_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  phone text NOT NULL,
  name text,
  birthday date,
  points integer NOT NULL DEFAULT 0,
  lifetime_points integer NOT NULL DEFAULT 0,
  orders_count integer NOT NULL DEFAULT 0,
  last_purchase_at timestamptz,
  birthday_coupon_year text,
  winback_sent_at timestamptz,
  member_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- En producción esta restricción ya se llama loyalty_customers_company_id_phone_key.
  -- Aquí solo aplica si la tabla se está creando (base vacía). No se vuelve a añadir.
  UNIQUE (company_id, phone),
  CONSTRAINT loyalty_customers_points_check CHECK (points >= 0)
);

CREATE TABLE IF NOT EXISTS public.loyalty_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  points_cost integer NOT NULL,
  type text NOT NULL DEFAULT 'discount',
  value numeric NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.loyalty_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  discount_type text NOT NULL,
  value numeric NOT NULL,
  expires_at date,
  usage_limit integer,
  used_count integer NOT NULL DEFAULT 0,
  reserved_count integer NOT NULL DEFAULT 0,
  auto text,
  customer_id uuid,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.loyalty_customers(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  reason text NOT NULL,
  order_id uuid,
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.loyalty_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL,
  target integer NOT NULL DEFAULT 1,
  reward_points integer NOT NULL DEFAULT 0,
  reward_coupon_value numeric,
  reward_coupon_type text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.loyalty_challenge_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES public.loyalty_challenges(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.loyalty_customers(id) ON DELETE CASCADE,
  period text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- order_id NO referencia orders: la reserva se crea antes de insertar el pedido.
CREATE TABLE IF NOT EXISTS public.loyalty_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.loyalty_customers(id) ON DELETE CASCADE,
  order_id uuid NOT NULL,
  reward_id uuid,
  points integer NOT NULL CHECK (points > 0),
  status text NOT NULL DEFAULT 'reservado' CHECK (status IN ('reservado', 'confirmado', 'liberado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  updated_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.loyalty_coupon_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  coupon_id uuid NOT NULL REFERENCES public.loyalty_coupons(id) ON DELETE CASCADE,
  order_id uuid NOT NULL,
  customer_id uuid,
  status text NOT NULL DEFAULT 'reservado' CHECK (status IN ('reservado', 'confirmado', 'liberado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  updated_at timestamptz
);

-- Cola para un futuro sincronizador de Google Wallet. Nadie la lee en B1.
-- No hay worker, no hay credenciales y no se llama a la API de Google.
-- El estado nace en 'pending' y este código no lo pasa a 'sent'.
CREATE TABLE IF NOT EXISTS public.loyalty_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id uuid,
  order_id uuid,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz
);

-- Columnas que una tabla creada a mano podría no tener.
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS birthday date;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS points integer NOT NULL DEFAULT 0;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS lifetime_points integer NOT NULL DEFAULT 0;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS orders_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS last_purchase_at timestamptz;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS birthday_coupon_year text;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS winback_sent_at timestamptz;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS member_code text;
ALTER TABLE public.loyalty_customers ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.loyalty_coupons ADD COLUMN IF NOT EXISTS used_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.loyalty_coupons ADD COLUMN IF NOT EXISTS reserved_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.loyalty_coupons ADD COLUMN IF NOT EXISTS auto text;
ALTER TABLE public.loyalty_coupons ADD COLUMN IF NOT EXISTS customer_id uuid;
ALTER TABLE public.loyalty_coupons ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

ALTER TABLE public.loyalty_transactions ADD COLUMN IF NOT EXISTS order_id uuid;
ALTER TABLE public.loyalty_transactions ADD COLUMN IF NOT EXISTS idempotency_key text;

-- En producción estas cinco columnas de orders ya existen. IF NOT EXISTS no las toca.
-- loyalty_coupon_id no se añade: la reserva vive en loyalty_coupon_holds.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_code text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS loyalty_phone text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS loyalty_status text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS reward_id uuid;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS reward_points integer;

-- El par (company_id, phone) ya está cubierto por loyalty_customers_company_id_phone_key.
-- No se crea otro índice encima.
CREATE INDEX IF NOT EXISTS loyalty_tx_customer_idx
  ON public.loyalty_transactions (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS loyalty_redemptions_customer_idx
  ON public.loyalty_redemptions (customer_id, status);
CREATE INDEX IF NOT EXISTS loyalty_coupon_holds_coupon_idx
  ON public.loyalty_coupon_holds (coupon_id, status);
CREATE INDEX IF NOT EXISTS loyalty_outbox_pending_idx
  ON public.loyalty_outbox (created_at)
  WHERE status = 'pending';

-- Columna nueva: todos los valores nacen NULL. Varios NULL caben en un UNIQUE
-- de Postgres; el predicado solo exige unicidad cuando la clave viene informada.
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_tx_idempotency_uidx
  ON public.loyalty_transactions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;
-- Tablas nuevas, sin filas previas.
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_redemptions_order_uidx
  ON public.loyalty_redemptions (order_id);
CREATE UNIQUE INDEX IF NOT EXISTS loyalty_coupon_holds_order_uidx
  ON public.loyalty_coupon_holds (order_id);
-- UNIQUE (order_id, reason), UNIQUE (company_id, code) y UNIQUE de retos
-- NO van aquí. Pueden chocar con datos ya cargados. Están en
-- supabase/diagnostics/loyalty_b1_unique_indexes_after_check.sql
-- junto al SELECT que hay que mirar antes. La idempotencia de B1, mientras
-- tanto, la sostiene el candado de fila (pedido y cliente), no ese índice.

-- ---------------------------------------------------------------------------
-- RLS: sin políticas para anon/authenticated (denegado por defecto).
-- La service role de Supabase atraviesa RLS. No se hace FORCE: el rol que
-- aplica la migración y la service role tienen que poder escribir.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.loyalty_b1_lockdown(p_table regclass)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', p_table);
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE format('REVOKE ALL ON TABLE %s FROM anon', p_table);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE format('REVOKE ALL ON TABLE %s FROM authenticated', p_table);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %s TO service_role', p_table);
  END IF;
END;
$$;

SELECT public.loyalty_b1_lockdown('public.loyalty_settings');
SELECT public.loyalty_b1_lockdown('public.loyalty_customers');
SELECT public.loyalty_b1_lockdown('public.loyalty_rewards');
SELECT public.loyalty_b1_lockdown('public.loyalty_coupons');
SELECT public.loyalty_b1_lockdown('public.loyalty_transactions');
SELECT public.loyalty_b1_lockdown('public.loyalty_challenges');
SELECT public.loyalty_b1_lockdown('public.loyalty_challenge_completions');
SELECT public.loyalty_b1_lockdown('public.loyalty_redemptions');
SELECT public.loyalty_b1_lockdown('public.loyalty_coupon_holds');
SELECT public.loyalty_b1_lockdown('public.loyalty_outbox');

REVOKE ALL ON FUNCTION public.loyalty_b1_lockdown(regclass) FROM PUBLIC;

-- Escribe un hecho en la cola, en la misma transacción que el saldo.
-- No contacta a Google.
CREATE OR REPLACE FUNCTION public.loyalty_outbox_enqueue(
  p_company_id uuid,
  p_customer_id uuid,
  p_order_id uuid,
  p_event_type text,
  p_payload jsonb
) RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.loyalty_outbox (company_id, customer_id, order_id, event_type, payload, status)
  VALUES (p_company_id, p_customer_id, p_order_id, p_event_type, COALESCE(p_payload, '{}'::jsonb), 'pending');
END;
$$;

-- ---------------------------------------------------------------------------
-- Base de puntos: precio de catálogo cuando el producto existe; si no, el
-- precio de la línea. El descuento del pedido se recorta a [0, subtotal]
-- y no se modifica el importe guardado en orders.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.loyalty_order_base(
  p_company_id uuid,
  p_items jsonb,
  p_subtotal numeric,
  p_discount numeric,
  p_total numeric
) RETURNS numeric
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_item jsonb;
  v_sum numeric := 0;
  v_lines integer := 0;
  v_pid text;
  v_qty numeric;
  v_price numeric;
  v_prod_price numeric;
  v_discount numeric;
  v_sub numeric;
BEGIN
  IF p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' THEN
    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
    LOOP
      v_lines := v_lines + 1;
      v_qty := COALESCE(NULLIF(v_item->>'qty', '')::numeric, 0);
      IF v_qty < 0 THEN v_qty := 0; END IF;
      v_pid := COALESCE(v_item->>'productId', v_item->>'product_id');
      v_prod_price := NULL;
      IF v_pid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        SELECT COALESCE(sale_price, price) INTO v_prod_price
        FROM public.products
        WHERE id = v_pid::uuid AND company_id = p_company_id;
      END IF;
      IF v_prod_price IS NULL THEN
        v_price := COALESCE(NULLIF(v_item->>'price', '')::numeric, 0);
      ELSE
        v_price := v_prod_price;
      END IF;
      IF v_price < 0 THEN v_price := 0; END IF;
      v_sum := v_sum + (v_price * v_qty);
    END LOOP;
  END IF;
  IF v_lines = 0 THEN
    v_sub := GREATEST(0, COALESCE(p_subtotal, p_total, 0));
  ELSE
    v_sub := GREATEST(0, v_sum);
  END IF;
  v_discount := COALESCE(p_discount, 0);
  IF v_discount < 0 THEN v_discount := 0; END IF;
  IF v_discount > v_sub THEN v_discount := v_sub; END IF;
  RETURN v_sub - v_discount;
END;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_tier_bonus(p_tiers jsonb, p_lifetime integer)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_bonus numeric := 0;
  v_best_min numeric := -1;
  v_min numeric;
  v_b numeric;
  v_tier jsonb;
BEGIN
  IF p_tiers IS NULL OR jsonb_typeof(p_tiers) <> 'array' THEN
    RETURN 0;
  END IF;
  FOR v_tier IN SELECT value FROM jsonb_array_elements(p_tiers)
  LOOP
    v_min := COALESCE(NULLIF(v_tier->>'min', '')::numeric, 0);
    v_b := COALESCE(NULLIF(v_tier->>'benefitPct', '')::numeric, 0);
    IF p_lifetime >= v_min AND v_min >= v_best_min THEN
      v_best_min := v_min;
      v_bonus := v_b;
    END IF;
  END LOOP;
  IF v_bonus < 0 THEN v_bonus := 0; END IF;
  IF v_bonus > 50 THEN v_bonus := 50; END IF;
  RETURN v_bonus;
END;
$$;

-- mode: 'strict' rechaza el delta que cruzaría cero (canje).
--       'clamp' aplica solo hasta dejar el saldo en cero y guarda ESE delta
--       (ajuste manual). lifetime=true solo en compras, retos y ajustes positivos.
CREATE OR REPLACE FUNCTION public.loyalty_apply_points(
  p_company_id uuid,
  p_customer_id uuid,
  p_delta integer,
  p_reason text,
  p_order_id uuid,
  p_idempotency_key text,
  p_mode text,
  p_lifetime boolean
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_points integer;
  v_applied integer;
  v_prev_delta integer;
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    SELECT delta INTO v_prev_delta FROM public.loyalty_transactions WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      SELECT points INTO v_points FROM public.loyalty_customers WHERE id = p_customer_id;
      RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true, 'applied', v_prev_delta, 'points', v_points, 'customerId', p_customer_id);
    END IF;
  END IF;
  IF p_delta = 0 THEN
    RETURN jsonb_build_object('ok', true, 'kind', 'applied', 'duplicate', false, 'applied', 0);
  END IF;

  SELECT points INTO v_points
  FROM public.loyalty_customers
  WHERE id = p_customer_id AND company_id = p_company_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'not_found');
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT delta INTO v_prev_delta FROM public.loyalty_transactions WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true, 'applied', v_prev_delta, 'points', v_points, 'customerId', p_customer_id);
    END IF;
  END IF;
  -- Misma operación de negocio (mismo pedido y mismo motivo), con el cliente ya bloqueado.
  -- Cubre el hueco hasta que exista el UNIQUE (order_id, reason), que no se crea
  -- hasta pasar el diagnóstico de duplicados.
  IF p_order_id IS NOT NULL THEN
    SELECT delta INTO v_prev_delta
    FROM public.loyalty_transactions
    WHERE order_id = p_order_id AND reason = p_reason
    LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true, 'applied', v_prev_delta, 'points', v_points, 'customerId', p_customer_id);
    END IF;
  END IF;

  v_points := COALESCE(v_points, 0);
  IF p_delta >= 0 THEN
    v_applied := p_delta;
  ELSIF p_mode = 'clamp' THEN
    v_applied := GREATEST(p_delta, -v_points);
  ELSE
    IF v_points + p_delta < 0 THEN
      RETURN jsonb_build_object('ok', false, 'kind', 'insufficient', 'points', v_points, 'applied', 0);
    END IF;
    v_applied := p_delta;
  END IF;
  IF v_applied = 0 THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'insufficient', 'points', v_points, 'applied', 0);
  END IF;

  UPDATE public.loyalty_customers
  SET points = points + v_applied,
      lifetime_points = lifetime_points + CASE WHEN p_lifetime AND v_applied > 0 THEN v_applied ELSE 0 END
  WHERE id = p_customer_id;

  INSERT INTO public.loyalty_transactions (company_id, customer_id, delta, reason, order_id, idempotency_key)
  VALUES (p_company_id, p_customer_id, v_applied, p_reason, p_order_id, p_idempotency_key);

  PERFORM public.loyalty_outbox_enqueue(
    p_company_id, p_customer_id, p_order_id, 'points_applied',
    jsonb_build_object('reason', p_reason, 'delta', v_applied, 'points', v_points + v_applied)
  );

  RETURN jsonb_build_object('ok', true, 'kind', 'applied', 'duplicate', false, 'applied', v_applied, 'points', v_points + v_applied, 'customerId', p_customer_id);
EXCEPTION
  WHEN unique_violation THEN
    SELECT points INTO v_points FROM public.loyalty_customers WHERE id = p_customer_id;
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true, 'points', v_points, 'customerId', p_customer_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_reserve_redemption(
  p_company_id uuid,
  p_customer_id uuid,
  p_order_id uuid,
  p_reward_id uuid,
  p_points integer
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_points integer;
  v_status text;
BEGIN
  SELECT status INTO v_status FROM public.loyalty_redemptions WHERE order_id = p_order_id;
  IF FOUND THEN
    IF v_status = 'liberado' THEN
      RETURN jsonb_build_object('ok', false, 'kind', 'invalid');
    END IF;
    SELECT points INTO v_points FROM public.loyalty_customers WHERE id = p_customer_id;
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true, 'points', v_points);
  END IF;
  IF p_points IS NULL OR p_points <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'invalid');
  END IF;

  SELECT points INTO v_points
  FROM public.loyalty_customers
  WHERE id = p_customer_id AND company_id = p_company_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'not_found');
  END IF;
  IF COALESCE(v_points, 0) < p_points THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'insufficient', 'points', v_points, 'applied', 0);
  END IF;

  UPDATE public.loyalty_customers SET points = points - p_points WHERE id = p_customer_id;
  INSERT INTO public.loyalty_redemptions (company_id, customer_id, order_id, reward_id, points, status)
  VALUES (p_company_id, p_customer_id, p_order_id, p_reward_id, p_points, 'reservado');
  INSERT INTO public.loyalty_transactions (company_id, customer_id, delta, reason, order_id, idempotency_key)
  VALUES (p_company_id, p_customer_id, -p_points, 'reserva', p_order_id, 'reserva:' || p_order_id::text);

  PERFORM public.loyalty_outbox_enqueue(
    p_company_id, p_customer_id, p_order_id, 'redemption_reserved',
    jsonb_build_object('points', p_points, 'rewardId', p_reward_id, 'balance', v_points - p_points)
  );

  RETURN jsonb_build_object('ok', true, 'kind', 'applied', 'duplicate', false, 'applied', -p_points, 'points', v_points - p_points, 'customerId', p_customer_id);
EXCEPTION
  WHEN unique_violation THEN
    SELECT points INTO v_points FROM public.loyalty_customers WHERE id = p_customer_id;
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true, 'points', v_points);
END;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_reserve_coupon(
  p_company_id uuid,
  p_coupon_id uuid,
  p_order_id uuid,
  p_customer_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_coupon public.loyalty_coupons%ROWTYPE;
  v_status text;
  v_exp date;
BEGIN
  SELECT status INTO v_status FROM public.loyalty_coupon_holds WHERE order_id = p_order_id;
  IF FOUND THEN
    IF v_status = 'liberado' THEN
      RETURN jsonb_build_object('ok', false, 'kind', 'invalid');
    END IF;
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true);
  END IF;

  SELECT * INTO v_coupon
  FROM public.loyalty_coupons
  WHERE id = p_coupon_id AND company_id = p_company_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'not_found');
  END IF;
  IF v_coupon.active IS FALSE THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'invalid');
  END IF;
  IF v_coupon.customer_id IS NOT NULL AND v_coupon.customer_id IS DISTINCT FROM p_customer_id THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'personal');
  END IF;
  BEGIN
    v_exp := NULLIF(v_coupon.expires_at::text, '')::date;
  EXCEPTION WHEN others THEN
    v_exp := NULL;
  END;
  IF v_exp IS NOT NULL AND (v_exp + time '23:59:59') AT TIME ZONE 'America/Lima' < now() THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'expired');
  END IF;
  IF v_coupon.usage_limit IS NOT NULL
     AND COALESCE(v_coupon.used_count, 0) + COALESCE(v_coupon.reserved_count, 0) >= v_coupon.usage_limit THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'exhausted');
  END IF;

  UPDATE public.loyalty_coupons
  SET reserved_count = COALESCE(reserved_count, 0) + 1
  WHERE id = v_coupon.id;
  INSERT INTO public.loyalty_coupon_holds (company_id, coupon_id, order_id, customer_id, status)
  VALUES (p_company_id, v_coupon.id, p_order_id, p_customer_id, 'reservado');
  PERFORM public.loyalty_outbox_enqueue(
    p_company_id, p_customer_id, p_order_id, 'coupon_reserved',
    jsonb_build_object('couponId', v_coupon.id)
  );
  RETURN jsonb_build_object('ok', true, 'kind', 'applied', 'duplicate', false);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true);
END;
$$;

-- Libera SOLO reservas. Un canje o un cupón ya confirmado no se revierte.
-- Tampoco quita puntos de compra ya otorgados.
CREATE OR REPLACE FUNCTION public.loyalty_release_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_red public.loyalty_redemptions%ROWTYPE;
  v_hold public.loyalty_coupon_holds%ROWTYPE;
  v_changed boolean := false;
BEGIN
  -- Mismo orden de candados que loyalty_confirm_order: pedido, cliente, cupón.
  PERFORM 1 FROM public.orders WHERE id = p_order_id FOR UPDATE;

  SELECT * INTO v_red FROM public.loyalty_redemptions WHERE order_id = p_order_id FOR UPDATE;
  IF FOUND AND v_red.status = 'reservado' THEN
    PERFORM 1 FROM public.loyalty_customers WHERE id = v_red.customer_id FOR UPDATE;
    UPDATE public.loyalty_customers
    SET points = points + v_red.points
    WHERE id = v_red.customer_id;
    UPDATE public.loyalty_redemptions
    SET status = 'liberado', updated_at = now()
    WHERE id = v_red.id;
    INSERT INTO public.loyalty_transactions (company_id, customer_id, delta, reason, order_id, idempotency_key)
    VALUES (v_red.company_id, v_red.customer_id, v_red.points, 'liberacion_canje', p_order_id, 'liberacion:' || p_order_id::text);
    PERFORM public.loyalty_outbox_enqueue(
      v_red.company_id, v_red.customer_id, p_order_id, 'redemption_released',
      jsonb_build_object('points', v_red.points)
    );
    v_changed := true;
  END IF;

  SELECT * INTO v_hold FROM public.loyalty_coupon_holds WHERE order_id = p_order_id FOR UPDATE;
  IF FOUND AND v_hold.status = 'reservado' THEN
    UPDATE public.loyalty_coupons
    SET reserved_count = GREATEST(COALESCE(reserved_count, 0) - 1, 0)
    WHERE id = v_hold.coupon_id;
    UPDATE public.loyalty_coupon_holds
    SET status = 'liberado', updated_at = now()
    WHERE id = v_hold.id;
    PERFORM public.loyalty_outbox_enqueue(
      v_hold.company_id, v_hold.customer_id, p_order_id, 'coupon_released',
      jsonb_build_object('couponId', v_hold.coupon_id)
    );
    v_changed := true;
  END IF;

  RETURN jsonb_build_object('ok', true, 'kind', CASE WHEN v_changed THEN 'released' ELSE 'duplicate' END, 'duplicate', NOT v_changed);
END;
$$;

-- Otorga puntos, confirma reserva y cupón, y SOLO ENTONCES marca loyalty_status.
-- Si algo falla, la función entera revierte y el pedido no queda 'otorgado'.
CREATE OR REPLACE FUNCTION public.loyalty_confirm_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_cust_id uuid;
  v_points integer;
  v_lifetime integer;
  v_base numeric;
  v_pps numeric;
  v_bonus numeric;
  v_tiers jsonb;
  v_enabled boolean;
  v_raw integer;
  v_pts integer;
  v_applied jsonb;
  v_red_id uuid;
  v_hold_id uuid;
  v_coupon_id uuid;
  v_limit integer;
  v_used integer;
  v_reserved integer;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'not_found');
  END IF;
  IF v_order.loyalty_status = 'otorgado' THEN
    SELECT id INTO v_cust_id
    FROM public.loyalty_customers
    WHERE company_id = v_order.company_id AND phone = v_order.loyalty_phone
    ORDER BY created_at ASC NULLS LAST, id ASC
    LIMIT 1;
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true, 'pointsGranted', 0, 'customerId', v_cust_id, 'companyId', v_order.company_id);
  END IF;
  IF v_order.status NOT IN ('Pagado', 'Entregado') OR v_order.loyalty_phone IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'kind', 'skipped');
  END IF;

  SELECT COALESCE(enabled, false), COALESCE(points_per_sol, 1), tiers
  INTO v_enabled, v_pps, v_tiers
  FROM public.loyalty_settings WHERE company_id = v_order.company_id;
  IF NOT COALESCE(v_enabled, false) THEN
    RETURN jsonb_build_object('ok', true, 'kind', 'skipped');
  END IF;

  SELECT id, points, lifetime_points INTO v_cust_id, v_points, v_lifetime
  FROM public.loyalty_customers
  WHERE company_id = v_order.company_id AND phone = v_order.loyalty_phone
  ORDER BY created_at ASC NULLS LAST, id ASC
  LIMIT 1
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'not_found');
  END IF;

  v_base := public.loyalty_order_base(v_order.company_id, v_order.items, v_order.subtotal, v_order.discount, v_order.total);
  v_bonus := public.loyalty_tier_bonus(v_tiers, COALESCE(v_lifetime, 0));
  -- Misma fórmula que pointsFor() en server/loyaltyCore.ts: dos floor.
  v_raw := floor(GREATEST(0, v_base) * GREATEST(0, v_pps));
  v_pts := floor(v_raw * (1 + GREATEST(0, v_bonus) / 100.0));

  IF v_pts > 0 THEN
    v_applied := public.loyalty_apply_points(
      v_order.company_id, v_cust_id, v_pts, 'compra', p_order_id,
      'compra:' || p_order_id::text, 'strict', true
    );
    IF COALESCE((v_applied->>'ok')::boolean, false) IS NOT TRUE
       AND COALESCE((v_applied->>'duplicate')::boolean, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'loyalty_confirm_points %', v_applied->>'kind';
    END IF;
  END IF;

  SELECT id INTO v_red_id FROM public.loyalty_redemptions WHERE order_id = p_order_id AND status = 'reservado' FOR UPDATE;
  IF FOUND THEN
    UPDATE public.loyalty_redemptions
    SET status = 'confirmado', confirmed_at = now(), updated_at = now()
    WHERE id = v_red_id;
    PERFORM public.loyalty_outbox_enqueue(
      v_order.company_id, v_cust_id, p_order_id, 'redemption_confirmed',
      jsonb_build_object('redemptionId', v_red_id)
    );
  END IF;

  SELECT id, coupon_id INTO v_hold_id, v_coupon_id
  FROM public.loyalty_coupon_holds WHERE order_id = p_order_id AND status = 'reservado' FOR UPDATE;
  IF FOUND THEN
    SELECT usage_limit, used_count, reserved_count INTO v_limit, v_used, v_reserved
    FROM public.loyalty_coupons WHERE id = v_coupon_id FOR UPDATE;
    IF v_reserved IS NULL OR v_reserved <= 0 OR (v_limit IS NOT NULL AND COALESCE(v_used, 0) >= v_limit) THEN
      RAISE EXCEPTION 'coupon_confirm_failed';
    END IF;
    UPDATE public.loyalty_coupons
    SET used_count = COALESCE(used_count, 0) + 1,
        reserved_count = COALESCE(reserved_count, 0) - 1
    WHERE id = v_coupon_id
      AND COALESCE(reserved_count, 0) > 0
      AND (usage_limit IS NULL OR COALESCE(used_count, 0) < usage_limit);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'coupon_confirm_failed';
    END IF;
    UPDATE public.loyalty_coupon_holds
    SET status = 'confirmado', confirmed_at = now(), updated_at = now()
    WHERE id = v_hold_id;
    PERFORM public.loyalty_outbox_enqueue(
      v_order.company_id, v_cust_id, p_order_id, 'coupon_confirmed',
      jsonb_build_object('couponId', v_coupon_id)
    );
  END IF;

  UPDATE public.loyalty_customers
  SET orders_count = COALESCE(orders_count, 0) + 1,
      last_purchase_at = now(),
      winback_sent_at = NULL
  WHERE id = v_cust_id;

  -- Última escritura de la transacción. Si algo de arriba lanzó, no se llega aquí.
  UPDATE public.orders
  SET loyalty_status = 'otorgado'
  WHERE id = p_order_id AND loyalty_status IS DISTINCT FROM 'otorgado';

  SELECT points INTO v_points FROM public.loyalty_customers WHERE id = v_cust_id;
  RETURN jsonb_build_object(
    'ok', true, 'kind', 'confirmed', 'duplicate', false,
    'pointsGranted', v_pts, 'points', v_points, 'base', v_base,
    'customerId', v_cust_id, 'companyId', v_order.company_id,
    'redemptionConfirmed', v_red_id IS NOT NULL,
    'couponConfirmed', v_hold_id IS NOT NULL
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_claim_challenge(
  p_company_id uuid,
  p_challenge_id uuid,
  p_customer_id uuid,
  p_period text,
  p_reward_points integer,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_applied jsonb;
BEGIN
  -- Candado del cliente: dos workers no insertan el mismo reto.
  -- No usa ON CONFLICT porque el UNIQUE (challenge_id, customer_id, period)
  -- todavía no se crea (hay que mirar duplicados antes).
  PERFORM 1 FROM public.loyalty_customers
  WHERE id = p_customer_id AND company_id = p_company_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'kind', 'not_found');
  END IF;
  SELECT id INTO v_id FROM public.loyalty_challenge_completions
  WHERE challenge_id = p_challenge_id AND customer_id = p_customer_id AND period = p_period;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true);
  END IF;
  INSERT INTO public.loyalty_challenge_completions (company_id, challenge_id, customer_id, period)
  VALUES (p_company_id, p_challenge_id, p_customer_id, p_period)
  RETURNING id INTO v_id;
  IF COALESCE(p_reward_points, 0) > 0 THEN
    v_applied := public.loyalty_apply_points(
      p_company_id, p_customer_id, p_reward_points, left(COALESCE(p_reason, 'reto'), 60), NULL,
      'reto:' || p_challenge_id::text || ':' || p_customer_id::text || ':' || p_period,
      'strict', true
    );
    IF COALESCE((v_applied->>'ok')::boolean, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'challenge_points_failed';
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'kind', 'applied', 'duplicate', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_claim_birthday(
  p_company_id uuid,
  p_customer_id uuid,
  p_year text,
  p_code text,
  p_discount_type text,
  p_value numeric,
  p_valid_days integer
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  UPDATE public.loyalty_customers
  SET birthday_coupon_year = p_year
  WHERE id = p_customer_id AND company_id = p_company_id
    AND birthday_coupon_year IS DISTINCT FROM p_year
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true);
  END IF;
  INSERT INTO public.loyalty_coupons (
    company_id, code, discount_type, value, expires_at, usage_limit, used_count, reserved_count, auto, customer_id, active
  ) VALUES (
    p_company_id, p_code, CASE WHEN p_discount_type = 'fixed' THEN 'fixed' ELSE 'percentage' END,
    COALESCE(p_value, 0), (now() AT TIME ZONE 'America/Lima')::date + GREATEST(1, COALESCE(p_valid_days, 15)),
    1, 0, 0, 'cumpleanos', p_customer_id, true
  );
  RETURN jsonb_build_object('ok', true, 'kind', 'applied', 'duplicate', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_claim_winback(
  p_company_id uuid,
  p_customer_id uuid,
  p_days integer,
  p_code text,
  p_discount_type text,
  p_value numeric,
  p_valid_days integer
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  UPDATE public.loyalty_customers
  SET winback_sent_at = now()
  WHERE id = p_customer_id AND company_id = p_company_id
    AND winback_sent_at IS NULL
    AND last_purchase_at IS NOT NULL
    AND last_purchase_at < now() - make_interval(days => GREATEST(7, LEAST(COALESCE(p_days, 30), 365)))
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'kind', 'duplicate', 'duplicate', true);
  END IF;
  INSERT INTO public.loyalty_coupons (
    company_id, code, discount_type, value, expires_at, usage_limit, used_count, reserved_count, auto, customer_id, active
  ) VALUES (
    p_company_id, p_code, CASE WHEN p_discount_type = 'fixed' THEN 'fixed' ELSE 'percentage' END,
    COALESCE(p_value, 0), (now() AT TIME ZONE 'America/Lima')::date + GREATEST(1, COALESCE(p_valid_days, 10)),
    1, 0, 0, 'te_extranamos', p_customer_id, true
  );
  RETURN jsonb_build_object('ok', true, 'kind', 'applied', 'duplicate', false);
END;
$$;

DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'loyalty_order_base(uuid, jsonb, numeric, numeric, numeric)',
    'loyalty_tier_bonus(jsonb, integer)',
    'loyalty_apply_points(uuid, uuid, integer, text, uuid, text, text, boolean)',
    'loyalty_reserve_redemption(uuid, uuid, uuid, uuid, integer)',
    'loyalty_reserve_coupon(uuid, uuid, uuid, uuid)',
    'loyalty_release_order(uuid)',
    'loyalty_confirm_order(uuid)',
    'loyalty_claim_challenge(uuid, uuid, uuid, text, integer, text)',
    'loyalty_claim_birthday(uuid, uuid, text, text, text, numeric, integer)',
    'loyalty_claim_winback(uuid, uuid, integer, text, text, numeric, integer)',
    'loyalty_outbox_enqueue(uuid, uuid, uuid, text, jsonb)'
  ]
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', fn);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', fn);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM anon', fn);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM authenticated', fn);
    END IF;
  END LOOP;
END;
$$;
