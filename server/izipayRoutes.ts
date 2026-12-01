import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  IZIPAY_CONFIG_PATH,
  IZIPAY_CURRENCY,
  IZIPAY_IPN_PATH,
  IZIPAY_PAYMENTS_PATH,
  basicAuthHeader,
  billingMonths,
  buildCreatePaymentBody,
  computeSubscriptionAmount,
  decideIpn,
  isOrderId,
  newOrderId,
  readFormToken,
  resolvePlanName,
  toPublicIzipayConfig,
  type CardPaymentRecord,
  type IzipayConfig,
} from './izipayCore';

export type IzipayDeps = {
  config: IzipayConfig;
  annualDiscountPct?: number;
  fetchImpl?: typeof fetch;
  getPayer: (req: express.Request) => Promise<{
    userId: string;
    email: string;
    companyId: string | null;
    businessName: string;
  } | null>;
  insertPending: (record: CardPaymentRecord) => Promise<CardPaymentRecord>;
  findByOrderId: (orderId: string) => Promise<CardPaymentRecord | null>;
  claimPaid: (orderId: string, patch: { endsAt: string; uuid: string | null }) => Promise<{ claimed: boolean; payment: CardPaymentRecord | null }>;
  markUnpaid: (orderId: string) => Promise<void>;
  revertClaim: (orderId: string) => Promise<void>;
  activateCompany: (payment: CardPaymentRecord, endsAt: string) => Promise<void>;
  notifyPaid?: (payment: CardPaymentRecord) => Promise<void>;
};

const createLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de pago. Espera unos minutos o paga con Yape o Plin.' },
});

function publicPayment(record: CardPaymentRecord) {
  return {
    orderId: record.orderId,
    status: record.status,
    plan: record.plan,
    months: record.months,
    amount: record.amountSoles,
    currency: record.currency,
    endsAt: record.appliedEndsAt,
  };
}

export function mountIzipay(app: express.Express, deps: IzipayDeps) {
  const fetchImpl = deps.fetchImpl || fetch;
  const discount = deps.annualDiscountPct;

  app.get(IZIPAY_CONFIG_PATH, (_req, res) => {
    res.json(toPublicIzipayConfig(deps.config));
  });

  app.post(IZIPAY_PAYMENTS_PATH, createLimiter, async (req, res) => {
    if (!deps.config.enabled) {
      return res.status(503).json({
        error: 'El pago con tarjeta no está disponible en este momento. Puedes pagar con Yape o Plin.',
        code: 'CARD_DISABLED',
      });
    }
    try {
      const payer = await deps.getPayer(req);
      if (!payer?.userId) return res.status(401).json({ error: 'Ingresa a tu cuenta para pagar con tarjeta.' });
      if (!payer.email) return res.status(400).json({ error: 'Tu cuenta no tiene un correo. No podemos iniciar el pago con tarjeta.' });

      const plan = resolvePlanName(req.body?.plan);
      const months = billingMonths(req.body?.billing);
      if (!plan) return res.status(400).json({ error: 'Plan no reconocido' });
      if (!months) return res.status(400).json({ error: 'Elige mensual o anual.' });

      const amountSoles = computeSubscriptionAmount(plan, months, discount);
      if (amountSoles == null) return res.status(400).json({ error: 'Plan no reconocido' });

      const businessName = String(req.body?.businessName || payer.businessName || 'Tu Empresa').trim().slice(0, 80) || 'Tu Empresa';
      const orderId = newOrderId();
      const pending: CardPaymentRecord = {
        id: orderId,
        orderId,
        userId: payer.userId,
        companyId: payer.companyId,
        businessName,
        email: payer.email,
        plan,
        months,
        amountSoles,
        currency: IZIPAY_CURRENCY,
        status: 'Pendiente',
        izipayUuid: null,
        appliedEndsAt: null,
      };
      const stored = await deps.insertPending(pending);
      const body = buildCreatePaymentBody({
        amountSoles: stored.amountSoles,
        orderId: stored.orderId,
        email: payer.email,
        plan,
        months,
      });
      if (!body) return res.status(400).json({ error: 'No se pudo calcular el monto.' });

      let payload: unknown;
      try {
        const response = await fetchImpl(deps.config.createPaymentUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: basicAuthHeader(deps.config.shopId, deps.config.password),
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15000),
        });
        payload = await response.json().catch(() => null);
        if (!response.ok && !readFormToken(payload)) {
          console.error('[izipay] CreatePayment rechazado', response.status);
          return res.status(502).json({ error: 'No pudimos iniciar el pago con tarjeta. Intenta de nuevo o paga con Yape o Plin.' });
        }
      } catch (error) {
        console.error('[izipay] CreatePayment no respondió');
        return res.status(502).json({ error: 'No pudimos conectar con la pasarela de tarjeta. Intenta de nuevo o paga con Yape o Plin.' });
      }

      const formToken = readFormToken(payload);
      if (!formToken) {
        console.error('[izipay] CreatePayment sin formToken');
        return res.status(502).json({ error: 'La pasarela no entregó el formulario de pago. Intenta de nuevo o paga con Yape o Plin.' });
      }

      return res.json({
        formToken,
        publicKey: deps.config.publicKey,
        scriptUrl: deps.config.scriptUrl,
        orderId: stored.orderId,
        amount: stored.amountSoles,
        currency: IZIPAY_CURRENCY,
        plan,
        months,
        mode: deps.config.mode,
      });
    } catch (error) {
      console.error('[izipay] No se pudo crear el pago');
      return res.status(500).json({ error: 'No se pudo preparar el pago con tarjeta.' });
    }
  });

  app.get(`${IZIPAY_PAYMENTS_PATH}/:orderId`, async (req, res) => {
    const orderId = String(req.params.orderId || '');
    if (!isOrderId(orderId)) return res.status(404).json({ error: 'Pago no encontrado' });
    try {
      const payer = await deps.getPayer(req);
      if (!payer?.userId) return res.status(401).json({ error: 'Unauthorized' });
      const payment = await deps.findByOrderId(orderId);
      if (!payment || payment.userId !== payer.userId) return res.status(404).json({ error: 'Pago no encontrado' });
      return res.json(publicPayment(payment));
    } catch {
      return res.status(500).json({ error: 'No se pudo consultar el pago.' });
    }
  });

  // IPN: Izipay avisa aquí. No usa la sesión del navegador.
  // Configuración → Reglas de notificación → URL de notificación al final del pago.
  app.post(IZIPAY_IPN_PATH, async (req, res) => {
    const fields = (req.body || {}) as Record<string, unknown>;
    if (!fields['kr-answer']) return res.status(400).type('text/plain').send('No post data received');

    let stored: CardPaymentRecord | null = null;
    try {
      const preview = typeof fields['kr-answer'] === 'string' ? safeOrderId(fields['kr-answer']) : null;
      if (preview) stored = await deps.findByOrderId(preview);
    } catch (error) {
      console.error('[izipay] IPN no pudo leer el pedido');
      return res.status(500).type('text/plain').send('retry');
    }

    const decision = decideIpn({
      fields,
      keys: { password: deps.config.password, hmacKey: deps.config.hmacKey },
      stored,
      expectedMode: deps.config.mode,
    });

    if (decision.action === 'reject') {
      return res.status(decision.httpStatus).type('text/plain').send('Invalid signature');
    }

    try {
      if (decision.action === 'acknowledge') {
        if (decision.markUnpaid && decision.orderId) await deps.markUnpaid(decision.orderId);
        if (decision.reason !== 'already_applied') {
          console.info(`[izipay] IPN ${decision.reason} order=${decision.orderId || '-'} status=${decision.orderStatus || '-'}`);
        }
        return res.status(200).type('text/plain').send('OK');
      }

      const claim = await deps.claimPaid(decision.orderId, { endsAt: decision.endsAt, uuid: decision.uuid });
      if (!claim.claimed || !claim.payment) return res.status(200).type('text/plain').send('OK');
      const endsAt = claim.payment.appliedEndsAt || decision.endsAt;
      try {
        await deps.activateCompany(claim.payment, endsAt);
      } catch (error) {
        console.error('[izipay] No se pudo activar la suscripción; se reintenta el IPN');
        await deps.revertClaim(decision.orderId);
        return res.status(500).type('text/plain').send('retry');
      }
      console.info(`[izipay] PAID order=${decision.orderId} plan=${claim.payment.plan} hasta=${endsAt}`);
      if (deps.notifyPaid) {
        try { await deps.notifyPaid({ ...claim.payment, appliedEndsAt: endsAt }); } catch { /* el correo no bloquea el IPN */ }
      }
      return res.status(200).type('text/plain').send('OK');
    } catch (error) {
      console.error('[izipay] IPN falló');
      return res.status(500).type('text/plain').send('retry');
    }
  });
}

function safeOrderId(answer: string): string | null {
  try {
    const parsed = JSON.parse(answer);
    const orderId = String(parsed?.orderDetails?.orderId || '');
    return isOrderId(orderId) ? orderId : null;
  } catch {
    return null;
  }
}
