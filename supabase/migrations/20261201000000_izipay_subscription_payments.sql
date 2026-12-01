-- WowSmart · pago de la suscripción de la plataforma con tarjeta (Izipay).
-- No es el cobro de las tiendas a sus clientes.
-- Aditivo e idempotente. Los pagos con Yape/Plin no cambian.
-- Ejecutar en Supabase > SQL Editor antes de cobrar con tarjeta en producción.

ALTER TABLE public.subscription_payments ADD COLUMN IF NOT EXISTS izipay_order_id text;
ALTER TABLE public.subscription_payments ADD COLUMN IF NOT EXISTS izipay_uuid text;
ALTER TABLE public.subscription_payments ADD COLUMN IF NOT EXISTS currency text DEFAULT 'PEN';
ALTER TABLE public.subscription_payments ADD COLUMN IF NOT EXISTS applied_ends_at date;

CREATE UNIQUE INDEX IF NOT EXISTS subscription_payments_izipay_order_id_uidx
  ON public.subscription_payments (izipay_order_id)
  WHERE izipay_order_id IS NOT NULL;

COMMENT ON COLUMN public.subscription_payments.izipay_order_id IS
  'orderId enviado a Izipay CreatePayment. El IPN activa la suscripción una sola vez por este valor.';
COMMENT ON COLUMN public.subscription_payments.izipay_uuid IS
  'uuid de la transacción Izipay que quedó PAID.';
COMMENT ON COLUMN public.subscription_payments.applied_ends_at IS
  'Fecha de fin de suscripción aplicada al confirmar el pago. Un reintento del IPN no la recalcula.';
