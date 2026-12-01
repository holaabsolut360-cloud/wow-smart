// @vitest-environment node
import express from 'express';
import http from 'http';
import { describe, expect, it } from 'vitest';
import { checkoutPaymentMethods } from '../src/lib/checkoutPayment';
import { computeSubscriptionAmount, solesToCentimos, subscriptionEndsOn } from '../src/lib/subscriptionPricing';
import {
  claimPaidRecord,
  decideIpn,
  hmacSha256Hex,
  markUnpaidRecord,
  resolveIzipayConfig,
  toPublicIzipayConfig,
  type CardPaymentRecord,
} from './izipayCore';
import { mountIzipay, type IzipayDeps } from './izipayRoutes';

const KEYS = { password: 'pw-test-only', hmacKey: 'hmac-test-only' };

function samplePayment(overrides: Partial<CardPaymentRecord> = {}): CardPaymentRecord {
  return {
    id: 'pay-1',
    orderId: `ws${'a'.repeat(32)}`,
    userId: 'user-1',
    companyId: 'company-1',
    businessName: 'Bodega Lima',
    email: 'ana@example.com',
    plan: 'Emprendedor',
    months: 1,
    amountSoles: 17.7,
    currency: 'PEN',
    status: 'Pendiente',
    izipayUuid: null,
    appliedEndsAt: null,
    ...overrides,
  };
}

function signed(answer: unknown, keyName: 'password' | 'sha256_hmac' = 'password') {
  const krAnswer = JSON.stringify(answer);
  const key = keyName === 'password' ? KEYS.password : KEYS.hmacKey;
  return {
    'kr-answer': krAnswer,
    'kr-hash': hmacSha256Hex(krAnswer, key),
    'kr-hash-algorithm': 'sha256_hmac',
    'kr-hash-key': keyName,
  };
}

function paidAnswer(orderId: string, cents = 1770, status = 'PAID', currency = 'PEN') {
  return {
    orderStatus: status,
    orderDetails: { orderId, orderTotalAmount: cents, orderCurrency: currency, mode: 'TEST' },
    transactions: [{ uuid: 'tx-uuid-1', amount: cents, currency, status }],
  };
}

describe('Izipay suscripción WowSmart', () => {
  it('verifica kr-hash con la clave HMAC y con la contraseña del IPN', () => {
    const answer = { orderStatus: 'PAID', note: 'a/b' };
    const hmacFields = signed(answer, 'sha256_hmac');
    const passwordFields = signed(answer, 'password');
    expect(decideIpn({
      fields: hmacFields,
      keys: KEYS,
      stored: null,
      expectedMode: 'TEST',
    })).toMatchObject({ action: 'reject', httpStatus: 400, reason: 'missing_order' });
    expect(decideIpn({
      fields: passwordFields,
      keys: KEYS,
      stored: null,
      expectedMode: 'TEST',
    })).toMatchObject({ action: 'reject', httpStatus: 400, reason: 'missing_order' });

    const bad = { ...passwordFields, 'kr-hash': 'ab'.repeat(32) };
    expect(decideIpn({ fields: bad, keys: KEYS, stored: null, expectedMode: 'TEST' })).toMatchObject({ action: 'reject', reason: 'bad_hash' });
    const swapped = { ...passwordFields, 'kr-hash': hmacSha256Hex(passwordFields['kr-answer'], KEYS.hmacKey) };
    expect(decideIpn({ fields: swapped, keys: KEYS, stored: null, expectedMode: 'TEST' })).toMatchObject({ action: 'reject', reason: 'bad_hash' });
    expect(decideIpn({
      fields: { ...passwordFields, 'kr-hash-algorithm': 'sha1' },
      keys: KEYS,
      stored: null,
      expectedMode: 'TEST',
    })).toMatchObject({ action: 'reject', reason: 'unsupported_algorithm' });
  });

  it('PAID activa y UNPAID no', () => {
    const stored = samplePayment();
    const paid = decideIpn({
      fields: signed(paidAnswer(stored.orderId)),
      keys: KEYS,
      stored,
      expectedMode: 'TEST',
      now: new Date('2026-12-01T15:00:00Z'),
    });
    expect(paid.action).toBe('activate');
    if (paid.action === 'activate') {
      const now = new Date('2026-12-01T15:00:00Z');
      expect(paid.endsAt).toBe(subscriptionEndsOn(1, now));
      expect(paid.amountSoles).toBe(17.7);
      expect(paid.uuid).toBe('tx-uuid-1');
    }

    const unpaid = decideIpn({
      fields: signed(paidAnswer(stored.orderId, 1770, 'UNPAID')),
      keys: KEYS,
      stored,
      expectedMode: 'TEST',
    });
    expect(unpaid).toMatchObject({ action: 'acknowledge', reason: 'not_paid', markUnpaid: true });
    expect(markUnpaidRecord(stored).status).toBe('Rechazado');
    expect(markUnpaidRecord({ ...stored, status: 'Aprobado' }).status).toBe('Aprobado');
  });

  it('el mismo pedido no se aplica dos veces', () => {
    const stored = samplePayment();
    const first = claimPaidRecord(stored, '2027-01-01', 'tx-uuid-1');
    expect(first.claimed).toBe(true);
    expect(first.record.status).toBe('Aprobado');
    expect(first.record.appliedEndsAt).toBe('2027-01-01');
    const second = claimPaidRecord(first.record, '2028-01-01', 'tx-uuid-2');
    expect(second.claimed).toBe(false);
    expect(second.record.appliedEndsAt).toBe('2027-01-01');
    expect(second.record.izipayUuid).toBe('tx-uuid-1');

    const again = decideIpn({
      fields: signed(paidAnswer(stored.orderId)),
      keys: KEYS,
      stored: first.record,
      expectedMode: 'TEST',
    });
    expect(again).toMatchObject({ action: 'acknowledge', reason: 'already_applied' });
  });

  it('el monto y la moneda se calculan en el servidor, no se acepta el del cliente', () => {
    expect(computeSubscriptionAmount('Emprendedor', 1)).toBe(17.7);
    expect(computeSubscriptionAmount('emprendedor', 1)).toBe(17.7);
    expect(computeSubscriptionAmount('Negocio Pequeño', 1)).toBe(46.02);
    expect(computeSubscriptionAmount('Empresa', 1)).toBe(93.22);
    expect(computeSubscriptionAmount('Emprendedor', 12)).toBe(169.92);
    expect(computeSubscriptionAmount('Negocio Pequeño', 12)).toBe(441.79);
    expect(computeSubscriptionAmount('Empresa', 12)).toBe(894.91);
    expect(solesToCentimos(17.7)).toBe(1770);
    expect(solesToCentimos(46.02)).toBe(4602);
    expect(solesToCentimos(93.22)).toBe(9322);
    expect(computeSubscriptionAmount('Plan inventado', 1)).toBeNull();

    const stored = samplePayment();
    const cheap = decideIpn({
      fields: signed(paidAnswer(stored.orderId, 100)),
      keys: KEYS,
      stored,
      expectedMode: 'TEST',
    });
    expect(cheap).toMatchObject({ action: 'acknowledge', reason: 'amount_mismatch' });
    const usd = decideIpn({
      fields: signed(paidAnswer(stored.orderId, 1770, 'PAID', 'USD')),
      keys: KEYS,
      stored,
      expectedMode: 'TEST',
    });
    expect(usd).toMatchObject({ action: 'acknowledge', reason: 'currency_mismatch' });
    const live = decideIpn({
      fields: signed({ ...paidAnswer(stored.orderId), orderDetails: { ...paidAnswer(stored.orderId).orderDetails, mode: 'PRODUCTION' } }),
      keys: KEYS,
      stored,
      expectedMode: 'TEST',
    });
    expect(live).toMatchObject({ action: 'acknowledge', reason: 'mode_mismatch' });
  });

  it('sin variables de entorno la tarjeta queda oculta y el modo por defecto es TEST', () => {
    const missing = resolveIzipayConfig({});
    expect(missing.enabled).toBe(false);
    expect(missing.mode).toBe('TEST');
    expect(toPublicIzipayConfig(missing)).toEqual({ enabled: false, mode: 'TEST' });
    expect(checkoutPaymentMethods(false).map(method => method.id)).toEqual(['yape', 'plin']);

    const partial = resolveIzipayConfig({
      IZIPAY_SHOP_ID: 'shop',
      IZIPAY_PASSWORD: 'pw',
      IZIPAY_PUBLIC_KEY: 'pub',
    });
    expect(partial.enabled).toBe(false);
    expect(checkoutPaymentMethods(partial.enabled).some(method => method.id === 'tarjeta')).toBe(false);

    const ready = resolveIzipayConfig({
      IZIPAY_SHOP_ID: 'shop-test',
      IZIPAY_PASSWORD: 'pw-test-only',
      IZIPAY_PUBLIC_KEY: 'pub-test',
      IZIPAY_HMAC_SHA256: 'hmac-test-only',
    });
    expect(ready.enabled).toBe(true);
    expect(ready.mode).toBe('TEST');
    const pub = toPublicIzipayConfig(ready);
    expect(pub).toMatchObject({ enabled: true, mode: 'TEST', publicKey: 'pub-test' });
    expect(JSON.stringify(pub)).not.toContain('pw-test-only');
    expect(JSON.stringify(pub)).not.toContain('hmac-test-only');
    expect(checkoutPaymentMethods(true).map(method => method.id)).toEqual(['tarjeta', 'yape', 'plin']);

    expect(resolveIzipayConfig({ ...process.env, IZIPAY_MODE: 'PRODUCTION', IZIPAY_SHOP_ID: 's', IZIPAY_PASSWORD: 'p', IZIPAY_PUBLIC_KEY: 'k', IZIPAY_HMAC_SHA256: 'h' }).mode).toBe('PRODUCTION');
    expect(resolveIzipayConfig({ IZIPAY_MODE: 'live' }).mode).toBe('TEST');
  });
});

describe('IPN HTTP', () => {
  function memoryDeps(configEnabled = true): { deps: IzipayDeps; payments: Map<string, CardPaymentRecord>; activations: string[]; calls: any[] } {
    const payments = new Map<string, CardPaymentRecord>();
    const activations: string[] = [];
    const calls: any[] = [];
    const deps: IzipayDeps = {
      config: resolveIzipayConfig({
        IZIPAY_MODE: 'TEST',
        IZIPAY_SHOP_ID: configEnabled ? 'shop-test' : '',
        IZIPAY_PASSWORD: configEnabled ? KEYS.password : '',
        IZIPAY_PUBLIC_KEY: configEnabled ? 'pub-test' : '',
        IZIPAY_HMAC_SHA256: configEnabled ? KEYS.hmacKey : '',
      }),
      getPayer: async () => ({ userId: 'user-1', email: 'ana@example.com', companyId: 'company-1', businessName: 'Bodega Lima' }),
      insertPending: async record => {
        payments.set(record.orderId, record);
        return record;
      },
      findByOrderId: async orderId => payments.get(orderId) || null,
      claimPaid: async (orderId, patch) => {
        const row = payments.get(orderId);
        if (!row) return { claimed: false, payment: null };
        const next = claimPaidRecord(row, patch.endsAt, patch.uuid);
        payments.set(orderId, next.record);
        return { claimed: next.claimed, payment: next.record };
      },
      markUnpaid: async orderId => {
        const row = payments.get(orderId);
        if (row) payments.set(orderId, markUnpaidRecord(row));
      },
      revertClaim: async orderId => {
        const row = payments.get(orderId);
        if (row) payments.set(orderId, { ...row, status: 'Pendiente', appliedEndsAt: null, izipayUuid: null });
      },
      activateCompany: async payment => { activations.push(`${payment.orderId}:${payment.appliedEndsAt}`); },
      fetchImpl: async (url, init) => {
        calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null, auth: (init?.headers as any)?.Authorization });
        return new Response(JSON.stringify({ status: 'SUCCESS', answer: { formToken: 'form-token-test-123456' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    };
    return { deps, payments, activations, calls };
  }

  async function withApp(deps: IzipayDeps, run: (base: string) => Promise<void>) {
    const app = express();
    app.use(express.json());
    app.use(express.urlencoded({ extended: false }));
    mountIzipay(app, deps);
    const server = await new Promise<http.Server>(resolve => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    try {
      await run(`http://127.0.0.1:${port}`);
    } finally {
      await new Promise(resolve => server.close(() => resolve(null)));
    }
  }

  it('crea el formToken con el monto del servidor y el IPN activa una sola vez', async () => {
    const ctx = memoryDeps();
    await withApp(ctx.deps, async base => {
      const created = await fetch(`${base}/api/izipay/payments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ plan: 'Emprendedor', billing: 'mensual', amount: 1, currency: 'USD' }),
      });
      expect(created.status).toBe(200);
      const body = await created.json();
      expect(body.amount).toBe(17.7);
      expect(body.currency).toBe('PEN');
      expect(body.mode).toBe('TEST');
      expect(body.publicKey).toBe('pub-test');
      expect(body.formToken).toBe('form-token-test-123456');
      expect(JSON.stringify(body)).not.toContain(KEYS.password);
      expect(ctx.calls[0].body).toMatchObject({ amount: 1770, currency: 'PEN', orderId: body.orderId });
      expect(ctx.calls[0].body.amount).not.toBe(100);
      const auth = Buffer.from(String(ctx.calls[0].auth).replace(/^Basic /, ''), 'base64').toString('utf8');
      expect(auth).toBe(`shop-test:${KEYS.password}`);

      const answer = paidAnswer(body.orderId);
      const fields = signed(answer, 'password');
      const postIpn = () => fetch(`${base}/api/izipay/ipn`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields),
      });
      const first = await postIpn();
      const second = await postIpn();
      expect(first.status).toBe(200);
      expect(await first.text()).toBe('OK');
      expect(second.status).toBe(200);
      expect(ctx.activations).toHaveLength(1);
      expect(ctx.payments.get(body.orderId)?.status).toBe('Aprobado');

      const status = await fetch(`${base}/api/izipay/payments/${body.orderId}`);
      const view = await status.json();
      expect(view.status).toBe('Aprobado');
      expect(view.amount).toBe(17.7);
    });
  });

  it('UNPAID firmado no activa, y sin llaves el alta de tarjeta responde que no está disponible', async () => {
    const ctx = memoryDeps();
    await withApp(ctx.deps, async base => {
      const created = await fetch(`${base}/api/izipay/payments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ plan: 'Negocio Pequeño', billing: 'mensual' }),
      });
      const body = await created.json();
      expect(ctx.calls.at(-1).body.amount).toBe(4602);
      const unpaid = await fetch(`${base}/api/izipay/ipn`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(signed(paidAnswer(body.orderId, 4602, 'UNPAID'), 'password')),
      });
      expect(unpaid.status).toBe(200);
      expect(ctx.activations).toHaveLength(0);
      expect(ctx.payments.get(body.orderId)?.status).toBe('Rechazado');

      const forged = await fetch(`${base}/api/izipay/ipn`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ ...signed(paidAnswer(body.orderId, 4602, 'PAID')), 'kr-hash': '00'.repeat(32) }),
      });
      expect(forged.status).toBe(401);
      expect(ctx.activations).toHaveLength(0);
    });

    const hidden = memoryDeps(false);
    await withApp(hidden.deps, async base => {
      const config = await fetch(`${base}/api/izipay/config`);
      expect(await config.json()).toEqual({ enabled: false, mode: 'TEST' });
      const blocked = await fetch(`${base}/api/izipay/payments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ plan: 'Empresa', billing: 'mensual', amount: 1 }),
      });
      expect(blocked.status).toBe(503);
      expect(hidden.calls).toHaveLength(0);
      expect(checkoutPaymentMethods(false).some(method => method.id === 'tarjeta')).toBe(false);
    });
  });
});
