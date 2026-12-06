// Motor de fidelización en memoria. La misma semántica vive en SQL
// (supabase/migrations/20261206000000_loyalty_b1_integrity.sql), que es
// la que corre en producción. Aquí solo se usa el modo sin Supabase
// (desarrollo / LOYALTY_MOCK). Un candado por almacén serializa las
// operaciones de un proceso; la concurrencia real se prueba contra Postgres.
import { randomUUID } from 'crypto';
import { pointsFor, tierInfo, couponCheck, type Tier } from './loyaltyCore';
import type { Store } from './loyalty';

export type LedgerKind =
  | 'applied' | 'duplicate' | 'insufficient' | 'not_found' | 'skipped'
  | 'exhausted' | 'invalid' | 'expired' | 'personal' | 'confirmed' | 'released' | 'error';

export type LedgerResult = {
  ok: boolean;
  kind: LedgerKind;
  duplicate?: boolean;
  applied?: number;
  points?: number;
  pointsGranted?: number;
  customerId?: string | null;
  companyId?: string | null;
  base?: number;
  transient?: boolean;
  redemptionConfirmed?: boolean;
  couponConfirmed?: boolean;
};

type Mem = Store & { data: Record<string, any[]> };
const rows = (s: Mem, t: string) => (s.data[t] ||= []);
const locks = new WeakMap<object, Promise<void>>();

function enqueue(store: Mem, row: { companyId: string; customerId?: string | null; orderId?: string | null; eventType: string; payload?: Record<string, unknown> }) {
  rows(store, 'loyalty_outbox').push({
    id: randomUUID(), company_id: row.companyId, customer_id: row.customerId || null, order_id: row.orderId || null,
    event_type: row.eventType, payload: row.payload || {}, status: 'pending', attempts: 0, created_at: new Date().toISOString(),
  });
}

export async function runLocked<T>(store: Mem, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(store) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const tail = prev.then(() => gate);
  locks.set(store, tail);
  await prev;
  const snap = structuredClone(store.data);
  try {
    return await fn();
  } catch (err) {
    store.data = snap;
    throw err;
  } finally {
    release();
  }
}

const dup = (points?: number, extra: Partial<LedgerResult> = {}): LedgerResult =>
  ({ ok: true, kind: 'duplicate', duplicate: true, points, ...extra });

function customerById(store: Mem, companyId: string, id: string) {
  return rows(store, 'loyalty_customers').find(c => c.id === id && c.company_id === companyId) || null;
}

export function customersByPhone(store: Mem, companyId: string, phone: string) {
  return rows(store, 'loyalty_customers')
    .filter(c => c.company_id === companyId && c.phone === phone)
    .slice()
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.id).localeCompare(String(b.id)));
}

function txByKey(store: Mem, key: string) {
  return rows(store, 'loyalty_transactions').find(t => t.idempotency_key === key) || null;
}

function sumLedger(store: Mem, customerId: string) {
  return rows(store, 'loyalty_transactions')
    .filter(t => t.customer_id === customerId)
    .reduce((s, t) => s + Number(t.delta || 0), 0);
}

export function orderPointsBase(
  order: { items?: any[] | null; subtotal?: number | null; discount?: number | null; total?: number | null },
  products: { id: string; price?: number | null; sale_price?: number | null }[],
) {
  const items = Array.isArray(order.items) ? order.items : [];
  let sub = 0;
  if (!items.length) {
    sub = Math.max(0, Number(order.subtotal ?? order.total ?? 0) || 0);
  } else {
    const byId = new Map(products.map(p => [String(p.id), p]));
    for (const item of items) {
      const qty = Math.max(0, Number(item?.qty) || 0);
      const prod = byId.get(String(item?.productId ?? ''));
      const raw = prod ? Number(prod.sale_price ?? prod.price ?? 0) : Number(item?.price ?? 0);
      sub += (Number.isFinite(raw) ? Math.max(0, raw) : 0) * qty;
    }
  }
  let discount = Number(order.discount ?? 0);
  if (!Number.isFinite(discount) || discount < 0) discount = 0;
  if (discount > sub) discount = sub;
  return sub - discount;
}

export async function applyPointsMem(store: Mem, args: {
  companyId: string; customerId: string; delta: number; reason: string;
  orderId?: string | null; idempotencyKey?: string | null;
  mode: 'strict' | 'clamp'; lifetime: boolean;
}): Promise<LedgerResult> {
  return runLocked(store, async () => {
    const key = args.idempotencyKey || null;
    if (key) {
      const prev = txByKey(store, key);
      if (prev) {
        const c = customerById(store, args.companyId, args.customerId);
        return dup(c?.points, { applied: Number(prev.delta || 0), customerId: args.customerId });
      }
    }
    if (!args.delta) return { ok: true, kind: 'applied', applied: 0, duplicate: false };
    const cust = customerById(store, args.companyId, args.customerId);
    if (!cust) return { ok: false, kind: 'not_found' };
    const balance = Number(cust.points || 0);
    let applied = args.delta;
    if (args.delta < 0) {
      if (args.mode === 'clamp') applied = Math.max(args.delta, -balance);
      else if (balance + args.delta < 0) return { ok: false, kind: 'insufficient', points: balance, applied: 0 };
    }
    if (!applied) return { ok: false, kind: 'insufficient', points: balance, applied: 0 };
    cust.points = balance + applied;
    if (args.lifetime && applied > 0) cust.lifetime_points = Number(cust.lifetime_points || 0) + applied;
    rows(store, 'loyalty_transactions').push({
      id: randomUUID(), created_at: new Date().toISOString(),
      company_id: args.companyId, customer_id: args.customerId,
      delta: applied, reason: args.reason, order_id: args.orderId || null, idempotency_key: key,
    });
    enqueue(store, { companyId: args.companyId, customerId: args.customerId, orderId: args.orderId, eventType: 'points_applied', payload: { reason: args.reason, delta: applied, points: cust.points } });
    return { ok: true, kind: 'applied', duplicate: false, applied, points: cust.points, customerId: cust.id };
  });
}

export async function reserveRedemptionMem(store: Mem, args: {
  companyId: string; customerId: string; orderId: string; rewardId: string; points: number;
}): Promise<LedgerResult> {
  return runLocked(store, async () => {
    const existing = rows(store, 'loyalty_redemptions').find(r => r.order_id === args.orderId);
    const cust = customerById(store, args.companyId, args.customerId);
    if (existing) {
      if (existing.status === 'liberado') return { ok: false, kind: 'invalid' };
      return dup(cust?.points, { customerId: args.customerId, applied: -Number(existing.points || 0) });
    }
    if (!cust) return { ok: false, kind: 'not_found' };
    const cost = Math.floor(Number(args.points) || 0);
    if (cost <= 0) return { ok: false, kind: 'invalid' };
    if (Number(cust.points || 0) < cost) return { ok: false, kind: 'insufficient', points: cust.points, applied: 0 };
    cust.points = Number(cust.points) - cost;
    rows(store, 'loyalty_redemptions').push({
      id: randomUUID(), company_id: args.companyId, customer_id: args.customerId, order_id: args.orderId,
      reward_id: args.rewardId, points: cost, status: 'reservado', created_at: new Date().toISOString(), confirmed_at: null,
    });
    rows(store, 'loyalty_transactions').push({
      id: randomUUID(), created_at: new Date().toISOString(), company_id: args.companyId, customer_id: args.customerId,
      delta: -cost, reason: 'reserva', order_id: args.orderId, idempotency_key: `reserva:${args.orderId}`,
    });
    enqueue(store, { companyId: args.companyId, customerId: args.customerId, orderId: args.orderId, eventType: 'redemption_reserved', payload: { points: cost, rewardId: args.rewardId, balance: cust.points } });
    return { ok: true, kind: 'applied', duplicate: false, applied: -cost, points: cust.points, customerId: cust.id };
  });
}

export async function reserveCouponMem(store: Mem, args: {
  companyId: string; couponId: string; orderId: string; customerId: string | null; now?: Date;
}): Promise<LedgerResult> {
  return runLocked(store, async () => {
    const holds = rows(store, 'loyalty_coupon_holds');
    const prev = holds.find(h => h.order_id === args.orderId);
    if (prev) {
      if (prev.status === 'liberado') return { ok: false, kind: 'invalid' };
      return dup(undefined, { kind: 'duplicate' });
    }
    const cp = rows(store, 'loyalty_coupons').find(c => c.id === args.couponId && c.company_id === args.companyId);
    if (!cp) return { ok: false, kind: 'not_found' };
    const virtual = { ...cp, used_count: Number(cp.used_count || 0) + Number(cp.reserved_count || 0) };
    const chk = couponCheck(virtual, { now: args.now, subtotal: 1, customerId: args.customerId });
    if (!chk.ok) {
      const kind: LedgerKind = /vencido/i.test(chk.reason || '') ? 'expired' : /personal/i.test(chk.reason || '') ? 'personal' : /agotado/i.test(chk.reason || '') ? 'exhausted' : 'invalid';
      return { ok: false, kind };
    }
    cp.reserved_count = Number(cp.reserved_count || 0) + 1;
    holds.push({
      id: randomUUID(), company_id: args.companyId, coupon_id: cp.id, order_id: args.orderId,
      customer_id: args.customerId, status: 'reservado', created_at: new Date().toISOString(), confirmed_at: null,
    });
    enqueue(store, { companyId: args.companyId, customerId: args.customerId, orderId: args.orderId, eventType: 'coupon_reserved', payload: { couponId: cp.id } });
    return { ok: true, kind: 'applied', duplicate: false };
  });
}

export async function releaseOrderMem(store: Mem, orderId: string): Promise<LedgerResult> {
  return runLocked(store, async () => {
    let changed = false;
    const red = rows(store, 'loyalty_redemptions').find(r => r.order_id === orderId);
    if (red && red.status === 'reservado') {
      const cust = customerById(store, red.company_id, red.customer_id);
      if (!cust) return { ok: false, kind: 'not_found' };
      const back = Number(red.points || 0);
      cust.points = Number(cust.points || 0) + back;
      red.status = 'liberado';
      red.updated_at = new Date().toISOString();
      if (!txByKey(store, `liberacion:${orderId}`)) {
        rows(store, 'loyalty_transactions').push({
          id: randomUUID(), created_at: new Date().toISOString(), company_id: red.company_id, customer_id: red.customer_id,
          delta: back, reason: 'liberacion_canje', order_id: orderId, idempotency_key: `liberacion:${orderId}`,
        });
      }
      enqueue(store, { companyId: red.company_id, customerId: red.customer_id, orderId, eventType: 'redemption_released', payload: { points: back } });
      changed = true;
    }
    const hold = rows(store, 'loyalty_coupon_holds').find(h => h.order_id === orderId);
    if (hold && hold.status === 'reservado') {
      const cp = rows(store, 'loyalty_coupons').find(c => c.id === hold.coupon_id);
      if (cp) cp.reserved_count = Math.max(0, Number(cp.reserved_count || 0) - 1);
      hold.status = 'liberado';
      hold.updated_at = new Date().toISOString();
      enqueue(store, { companyId: hold.company_id, customerId: hold.customer_id, orderId, eventType: 'coupon_released', payload: { couponId: hold.coupon_id } });
      changed = true;
    }
    return { ok: true, kind: changed ? 'released' : 'duplicate', duplicate: !changed };
  });
}

export async function confirmOrderMem(store: Mem, args: {
  order: any;
  tiers: Tier[];
  pointsPerSol: number;
  enabled: boolean;
  products: { id: string; price?: number | null; sale_price?: number | null }[];
  setStatus: () => Promise<void> | void;
}): Promise<LedgerResult> {
  return runLocked(store, async () => {
    const o = args.order;
    if (!o) return { ok: false, kind: 'not_found' };
    if (o.loyalty_status === 'otorgado') {
      const cust = o.loyalty_phone ? customersByPhone(store, o.company_id, o.loyalty_phone)[0] : null;
      return dup(cust?.points, { customerId: cust?.id || null, companyId: o.company_id, pointsGranted: 0 });
    }
    if (!args.enabled || !o.loyalty_phone) return { ok: true, kind: 'skipped' };
    const cust = customersByPhone(store, o.company_id, o.loyalty_phone)[0];
    if (!cust) return { ok: false, kind: 'not_found' };
    const base = orderPointsBase(o, args.products);
    const bonus = tierInfo(Number(cust.lifetime_points || 0), args.tiers).tier.benefitPct;
    const pts = pointsFor(base, args.pointsPerSol, bonus);
    if (pts > 0 && !txByKey(store, `compra:${o.id}`)) {
      cust.points = Number(cust.points || 0) + pts;
      cust.lifetime_points = Number(cust.lifetime_points || 0) + pts;
      rows(store, 'loyalty_transactions').push({
        id: randomUUID(), created_at: new Date().toISOString(), company_id: o.company_id, customer_id: cust.id,
        delta: pts, reason: 'compra', order_id: o.id, idempotency_key: `compra:${o.id}`,
      });
      enqueue(store, { companyId: o.company_id, customerId: cust.id, orderId: o.id, eventType: 'points_applied', payload: { reason: 'compra', delta: pts, points: cust.points } });
    }
    const red = rows(store, 'loyalty_redemptions').find(r => r.order_id === o.id);
    if (red && red.status === 'reservado') {
      red.status = 'confirmado';
      red.confirmed_at = new Date().toISOString();
      enqueue(store, { companyId: o.company_id, customerId: cust.id, orderId: o.id, eventType: 'redemption_confirmed', payload: { redemptionId: red.id } });
    }
    let couponConfirmed = false;
    const hold = rows(store, 'loyalty_coupon_holds').find(h => h.order_id === o.id);
    if (hold && hold.status === 'reservado') {
      const cp = rows(store, 'loyalty_coupons').find(c => c.id === hold.coupon_id);
      if (!cp) throw Object.assign(new Error('coupon_confirm_failed'), { transient: false });
      const limit = cp.usage_limit == null ? null : Number(cp.usage_limit);
      if (limit != null && Number(cp.used_count || 0) >= limit) {
        throw Object.assign(new Error('coupon_confirm_failed'), { transient: false });
      }
      if (Number(cp.reserved_count || 0) <= 0) throw Object.assign(new Error('coupon_confirm_failed'), { transient: false });
      cp.used_count = Number(cp.used_count || 0) + 1;
      cp.reserved_count = Number(cp.reserved_count || 0) - 1;
      hold.status = 'confirmado';
      hold.confirmed_at = new Date().toISOString();
      couponConfirmed = true;
      enqueue(store, { companyId: o.company_id, customerId: cust.id, orderId: o.id, eventType: 'coupon_confirmed', payload: { couponId: cp.id } });
    }
    cust.orders_count = Number(cust.orders_count || 0) + 1;
    cust.last_purchase_at = new Date().toISOString();
    cust.winback_sent_at = null;
    // El estado del pedido se marca al final. Si setStatus lanza, el candado
    // restaura clientes, movimientos, reservas y cupones.
    await args.setStatus();
    o.loyalty_status = 'otorgado';
    return {
      ok: true, kind: 'confirmed', duplicate: false, applied: pts, pointsGranted: pts,
      points: cust.points, customerId: cust.id, companyId: o.company_id, base,
      redemptionConfirmed: rows(store, 'loyalty_redemptions').some(r => r.order_id === o.id && r.status === 'confirmado'),
      couponConfirmed,
    };
  });
}

export async function claimMarkerMem(store: Mem, args: {
  customerId: string; companyId: string; field: 'birthday_coupon_year' | 'winback_sent_at'; value: string;
  coupon: { code: string; discountType: string; value: number; validDays: number; auto: string };
}): Promise<LedgerResult> {
  return runLocked(store, async () => {
    const cust = rows(store, 'loyalty_customers').find(c => c.id === args.customerId && c.company_id === args.companyId);
    if (!cust) return { ok: false, kind: 'not_found' };
    if (args.field === 'birthday_coupon_year') {
      if (String(cust.birthday_coupon_year || '') === args.value) return dup();
      cust.birthday_coupon_year = args.value;
    } else if (cust.winback_sent_at) {
      return dup();
    } else {
      cust.winback_sent_at = args.value;
    }
    const expires = new Date(Date.now() - 5 * 3600000 + args.coupon.validDays * 86400000).toISOString().slice(0, 10);
    rows(store, 'loyalty_coupons').push({
      id: randomUUID(), created_at: new Date().toISOString(), company_id: args.companyId, code: args.coupon.code,
      discount_type: args.coupon.discountType === 'fixed' ? 'fixed' : 'percentage', value: args.coupon.value,
      expires_at: expires, usage_limit: 1, used_count: 0, reserved_count: 0, auto: args.coupon.auto,
      customer_id: args.customerId, active: true,
    });
    enqueue(store, { companyId: args.companyId, customerId: args.customerId, eventType: args.field === 'birthday_coupon_year' ? 'birthday_coupon' : 'winback_coupon', payload: { code: args.coupon.code } });
    return { ok: true, kind: 'applied', duplicate: false };
  });
}

export async function claimChallengeMem(store: Mem, args: {
  companyId: string; challengeId: string; customerId: string; period: string; rewardPoints: number; reason: string;
}): Promise<LedgerResult> {
  return runLocked(store, async () => {
    const cust = customerById(store, args.companyId, args.customerId);
    if (!cust) return { ok: false, kind: 'not_found' };
    const prev = rows(store, 'loyalty_challenge_completions').find(r => r.challenge_id === args.challengeId && r.customer_id === args.customerId && r.period === args.period);
    if (prev) return dup(cust.points);
    rows(store, 'loyalty_challenge_completions').push({
      id: randomUUID(), company_id: args.companyId, challenge_id: args.challengeId, customer_id: args.customerId, period: args.period, created_at: new Date().toISOString(),
    });
    const pts = Math.max(0, Math.floor(args.rewardPoints || 0));
    if (pts > 0) {
      const key = `reto:${args.challengeId}:${args.customerId}:${args.period}`;
      if (!txByKey(store, key)) {
        cust.points = Number(cust.points || 0) + pts;
        cust.lifetime_points = Number(cust.lifetime_points || 0) + pts;
        rows(store, 'loyalty_transactions').push({
          id: randomUUID(), created_at: new Date().toISOString(), company_id: args.companyId, customer_id: args.customerId,
          delta: pts, reason: args.reason.slice(0, 60), order_id: null, idempotency_key: key,
        });
        enqueue(store, { companyId: args.companyId, customerId: args.customerId, eventType: 'points_applied', payload: { reason: args.reason, delta: pts, points: cust.points } });
      }
    }
    return { ok: true, kind: 'applied', duplicate: false, points: cust.points, customerId: cust.id };
  });
}

export function ledgerMatchesBalance(store: Mem, customerId: string) {
  const cust = rows(store, 'loyalty_customers').find(c => c.id === customerId);
  if (!cust) return false;
  return sumLedger(store, customerId) === Number(cust.points || 0);
}
