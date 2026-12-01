import crypto from 'crypto';
import {
  billingMonths,
  computeSubscriptionAmount,
  resolvePlanName,
  solesToCentimos,
  subscriptionEndsOn,
} from '../src/lib/subscriptionPricing';

export {
  billingMonths,
  computeSubscriptionAmount,
  resolvePlanName,
  solesToCentimos,
  subscriptionEndsOn,
};

export const IZIPAY_CURRENCY = 'PEN';
export const IZIPAY_IPN_PATH = '/api/izipay/ipn';
export const IZIPAY_CONFIG_PATH = '/api/izipay/config';
export const IZIPAY_PAYMENTS_PATH = '/api/izipay/payments';
export const DEFAULT_CREATE_PAYMENT_URL = 'https://api.micuentaweb.pe/api-payment/V4/Charge/CreatePayment';
export const DEFAULT_SCRIPT_URL = 'https://static.micuentaweb.pe/static/js/krypton-client/V4.0/stable/kr-payment-form.min.js';

export type IzipayMode = 'TEST' | 'PRODUCTION';

export type IzipayConfig = {
  enabled: boolean;
  mode: IzipayMode;
  shopId: string;
  password: string;
  publicKey: string;
  hmacKey: string;
  createPaymentUrl: string;
  scriptUrl: string;
};

export type PublicIzipayConfig =
  | { enabled: false; mode: IzipayMode }
  | { enabled: true; mode: IzipayMode; publicKey: string; scriptUrl: string };

const httpsUrl = (value: string | undefined, fallback: string): string => {
  const raw = String(value || '').trim();
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return fallback;
    return url.toString();
  } catch {
    return fallback;
  }
};

export function resolveIzipayMode(raw: string | undefined): IzipayMode {
  return String(raw || '').trim().toUpperCase() === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';
}

export function resolveIzipayConfig(env: NodeJS.ProcessEnv = process.env): IzipayConfig {
  const mode = resolveIzipayMode(env.IZIPAY_MODE);
  const shopId = String(env.IZIPAY_SHOP_ID || '').trim();
  const password = String(env.IZIPAY_PASSWORD || '').trim();
  const publicKey = String(env.IZIPAY_PUBLIC_KEY || '').trim();
  const hmacKey = String(env.IZIPAY_HMAC_SHA256 || '').trim();
  const enabled = Boolean(shopId && password && publicKey && hmacKey);
  return {
    enabled,
    mode,
    shopId,
    password,
    publicKey,
    hmacKey,
    createPaymentUrl: httpsUrl(env.IZIPAY_API_URL, DEFAULT_CREATE_PAYMENT_URL),
    scriptUrl: httpsUrl(env.IZIPAY_SCRIPT_URL, DEFAULT_SCRIPT_URL),
  };
}

/** Lo que puede ver el navegador. Nunca incluye contraseña ni clave HMAC. */
export function toPublicIzipayConfig(cfg: IzipayConfig): PublicIzipayConfig {
  if (!cfg.enabled) return { enabled: false, mode: cfg.mode };
  return { enabled: true, mode: cfg.mode, publicKey: cfg.publicKey, scriptUrl: cfg.scriptUrl };
}

export type CardPaymentStatus = 'Pendiente' | 'Aprobado' | 'Rechazado';

export type CardPaymentRecord = {
  id: string;
  orderId: string;
  userId: string;
  companyId: string | null;
  businessName: string;
  email: string | null;
  plan: string;
  months: number;
  amountSoles: number;
  currency: typeof IZIPAY_CURRENCY;
  status: CardPaymentStatus;
  izipayUuid: string | null;
  appliedEndsAt: string | null;
};

export function newOrderId(): string {
  return `ws${crypto.randomBytes(16).toString('hex')}`;
}

export function isOrderId(value: string): boolean {
  return /^ws[a-f0-9]{32}$/.test(value);
}

export function cardPaymentReference(orderId: string, months = 1): string {
  return months === 12 ? `IZIPAY:${orderId}|12` : `IZIPAY:${orderId}`;
}

export function orderIdFromReference(ref: unknown): string | null {
  const match = /^IZIPAY:(ws[a-f0-9]{32})/.exec(String(ref || ''));
  return match ? match[1] : null;
}

export function buildCreatePaymentBody(input: {
  amountSoles: number;
  orderId: string;
  email: string;
  plan: string;
  months: number;
}): { amount: number; currency: typeof IZIPAY_CURRENCY; orderId: string; customer: { email: string; billingDetails: { country: string } }; metadata: Record<string, string> } | null {
  const amount = solesToCentimos(input.amountSoles);
  if (amount == null) return null;
  return {
    amount,
    currency: IZIPAY_CURRENCY,
    orderId: input.orderId,
    customer: {
      email: input.email,
      billingDetails: { country: 'PE' },
    },
    metadata: {
      product: 'wowsmart-subscription',
      plan: input.plan,
      months: String(input.months),
    },
  };
}

export function basicAuthHeader(shopId: string, password: string): string {
  return `Basic ${Buffer.from(`${shopId}:${password}`, 'utf8').toString('base64')}`;
}

export function readFormToken(payload: unknown): string | null {
  const body = payload as { status?: string; answer?: { formToken?: unknown } } | null;
  if (!body || body.status !== 'SUCCESS') return null;
  const token = body.answer?.formToken;
  return typeof token === 'string' && token.length >= 10 ? token : null;
}

export function hmacSha256Hex(message: string, key: string): string {
  return crypto.createHmac('sha256', key).update(message, 'utf8').digest('hex');
}

function timingSafeEqualText(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length === 0 || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

/**
 * Firma kr-answer con la clave que indica kr-hash-key.
 * IPN de Izipay (servidor a servidor): kr-hash-key = "password" → IZIPAY_PASSWORD.
 * Retorno del navegador: kr-hash-key = "sha256_hmac" → IZIPAY_HMAC_SHA256.
 * La activación no usa el retorno del navegador; solo el IPN.
 */
export function keyForKrHash(
  hashKey: unknown,
  keys: { password: string; hmacKey: string },
): string | null {
  const name = String(hashKey || '').trim().toLowerCase();
  if (name === 'password') return keys.password || null;
  if (name === 'sha256_hmac' || name === 'hmac-sha256' || name === 'hmac_sha256') return keys.hmacKey || null;
  return null;
}

export function verifyKrHash(
  fields: Record<string, unknown>,
  keys: { password: string; hmacKey: string },
): { ok: true } | { ok: false; reason: 'unsupported_algorithm' | 'missing_answer' | 'unknown_key' | 'bad_hash' } {
  const algorithm = String(fields['kr-hash-algorithm'] || '').trim().toLowerCase();
  if (algorithm !== 'sha256_hmac') return { ok: false, reason: 'unsupported_algorithm' };
  const answer = fields['kr-answer'];
  if (typeof answer !== 'string' || answer.length === 0) return { ok: false, reason: 'missing_answer' };
  const key = keyForKrHash(fields['kr-hash-key'], keys);
  if (!key) return { ok: false, reason: 'unknown_key' };
  const expected = hmacSha256Hex(answer, key);
  const received = String(fields['kr-hash'] || '').trim().toLowerCase();
  if (!timingSafeEqualText(expected, received)) return { ok: false, reason: 'bad_hash' };
  return { ok: true };
}

export type IpnDecision =
  | { action: 'reject'; httpStatus: 400 | 401; reason: string }
  | { action: 'acknowledge'; reason: 'unknown_order' | 'already_applied' | 'not_paid' | 'currency_mismatch' | 'amount_mismatch' | 'mode_mismatch'; orderId?: string; orderStatus?: string; markUnpaid?: boolean }
  | { action: 'activate'; orderId: string; uuid: string | null; endsAt: string; plan: string; months: number; amountSoles: number };

function readMode(answer: any): string {
  return String(answer?.orderDetails?.mode || answer?.mode || '').trim().toUpperCase();
}

function readAmount(answer: any): number {
  const raw = answer?.orderDetails?.orderTotalAmount ?? answer?.orderDetails?.orderEffectiveAmount;
  return Number(raw);
}

export function decideIpn(input: {
  fields: Record<string, unknown>;
  keys: { password: string; hmacKey: string };
  stored: CardPaymentRecord | null;
  expectedMode: IzipayMode;
  now?: Date;
}): IpnDecision {
  const verified = verifyKrHash(input.fields, input.keys);
  if (!verified.ok) return { action: 'reject', httpStatus: 401, reason: verified.reason };

  let answer: any;
  try {
    answer = JSON.parse(String(input.fields['kr-answer']));
  } catch {
    return { action: 'reject', httpStatus: 400, reason: 'bad_json' };
  }

  const orderStatus = String(answer?.orderStatus || '');
  const orderId = String(answer?.orderDetails?.orderId || '');
  const currency = String(answer?.orderDetails?.orderCurrency || answer?.orderDetails?.currency || '');
  const uuid = answer?.transactions?.[0]?.uuid ? String(answer.transactions[0].uuid) : null;
  if (!orderId) return { action: 'reject', httpStatus: 400, reason: 'missing_order' };

  if (!input.stored || input.stored.orderId !== orderId) {
    return { action: 'acknowledge', reason: 'unknown_order', orderStatus, orderId };
  }

  if (input.stored.status === 'Aprobado') {
    return { action: 'acknowledge', reason: 'already_applied', orderStatus, orderId };
  }

  if (orderStatus !== 'PAID') {
    return {
      action: 'acknowledge',
      reason: 'not_paid',
      orderStatus,
      orderId,
      markUnpaid: orderStatus === 'UNPAID',
    };
  }

  const expectedCents = solesToCentimos(input.stored.amountSoles);
  const paidCents = readAmount(answer);
  const txAmount = answer?.transactions?.[0]?.amount;
  const txCurrency = answer?.transactions?.[0]?.currency;
  const amountOk = expectedCents != null
    && paidCents === expectedCents
    && (txAmount == null || Number(txAmount) === expectedCents);
  const currencyOk = currency === IZIPAY_CURRENCY && (txCurrency == null || String(txCurrency) === IZIPAY_CURRENCY);
  if (!currencyOk) return { action: 'acknowledge', reason: 'currency_mismatch', orderStatus, orderId };
  if (!amountOk) return { action: 'acknowledge', reason: 'amount_mismatch', orderStatus, orderId };

  const mode = readMode(answer);
  if (mode && mode !== input.expectedMode) {
    return { action: 'acknowledge', reason: 'mode_mismatch', orderStatus, orderId };
  }

  return {
    action: 'activate',
    orderId,
    uuid,
    endsAt: subscriptionEndsOn(input.stored.months === 12 ? 12 : 1, input.now),
    plan: input.stored.plan,
    months: input.stored.months === 12 ? 12 : 1,
    amountSoles: input.stored.amountSoles,
  };
}

/** Solo el primer PAID cambia el registro. Un segundo aviso del mismo pedido no extiende. */
export function claimPaidRecord(
  record: CardPaymentRecord,
  endsAt: string,
  uuid: string | null,
): { record: CardPaymentRecord; claimed: boolean } {
  if (record.status === 'Aprobado') return { record, claimed: false };
  return {
    claimed: true,
    record: {
      ...record,
      status: 'Aprobado',
      appliedEndsAt: record.appliedEndsAt || endsAt,
      izipayUuid: record.izipayUuid || uuid,
    },
  };
}

export function markUnpaidRecord(record: CardPaymentRecord): CardPaymentRecord {
  if (record.status === 'Aprobado') return record;
  return { ...record, status: 'Rechazado' };
}

export function revertClaimRecord(record: CardPaymentRecord): CardPaymentRecord {
  if (record.status !== 'Aprobado') return record;
  return { ...record, status: 'Pendiente', appliedEndsAt: null, izipayUuid: null };
}

export type CompanySubscriptionPatch = {
  plan: string;
  subscriptionStatus: 'Activa';
  subscriptionEndsAt: string;
};

export function companyPatchFromCardPayment(
  payment: Pick<CardPaymentRecord, 'plan' | 'months' | 'appliedEndsAt'>,
  now = new Date(),
): CompanySubscriptionPatch {
  return {
    plan: payment.plan,
    subscriptionStatus: 'Activa',
    subscriptionEndsAt: payment.appliedEndsAt || subscriptionEndsOn(payment.months === 12 ? 12 : 1, now),
  };
}
