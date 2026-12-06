// WowSmart v5 — Fidelización tipo "Open Loyalty" para negocios pequeños.
// Puntos, niveles, premios, cupones (cumpleaños / "te extrañamos"), retos y racha.
// Activación opcional por empresa (apagado por defecto). Los puntos se otorgan SOLO
// cuando el dueño marca el pedido como Pagado o Entregado (anti-fraude).
import type express from 'express';
import { randomUUID } from 'crypto';
import {
  DEFAULT_SETTINGS, DEFAULT_PLANS, sanitizeTiers, tierInfo, planAllowsLoyalty, couponCheck,
  challengeProgress, orderCode, normPhone, validPhone, DELIVERED_STATUSES, monthKey,
} from './loyaltyCore';
import {
  applyPointsMem, claimChallengeMem, claimMarkerMem, confirmOrderMem,
  releaseOrderMem, reserveCouponMem, reserveRedemptionMem, type LedgerResult,
} from './loyaltyLedger';

export interface Store {
  sel(table: string, eq: Record<string, any>, opts?: { order?: string; desc?: boolean; limit?: number }): Promise<any[]>;
  ins(table: string, row: any): Promise<any>;
  upd(table: string, id: string, patch: any, key?: string): Promise<void>;
  del(table: string, id: string, companyId: string): Promise<void>;
}

export const memoryStore = (): Store & { data: Record<string, any[]> } => {
  const data: Record<string, any[]> = {};
  const T = (t: string) => (data[t] ||= []);
  const match = (r: any, eq: Record<string, any>) => Object.entries(eq).every(([k, v]) => r[k] === v);
  return {
    data,
    async sel(t, eq, o = {}) {
      let rows = T(t).filter(r => match(r, eq));
      if (o.order) rows = rows.slice().sort((a, b) => (a[o.order!] > b[o.order!] ? 1 : -1) * (o.desc ? -1 : 1));
      return o.limit ? rows.slice(0, o.limit) : rows;
    },
    async ins(t, row) {
      if (t === 'loyalty_transactions' && row.order_id && row.idempotency_key && T(t).some(r => r.idempotency_key === row.idempotency_key)) throw new Error('duplicate');
      if (t === 'loyalty_transactions' && row.order_id && T(t).some(r => r.order_id === row.order_id && r.reason === row.reason)) throw new Error('duplicate');
      if (t === 'loyalty_customers' && row.phone && T(t).some(r => r.company_id === row.company_id && r.phone === row.phone)) {
        throw new Error('duplicate key value violates unique constraint loyalty_customers_company_id_phone_key');
      }
      const r = { id: randomUUID(), created_at: new Date().toISOString(), ...row }; T(t).push(r); return r;
    },
    async upd(t, id, patch, key = 'id') { T(t).filter(r => r[key] === id).forEach(r => Object.assign(r, patch)); },
    async del(t, id, companyId) { data[t] = T(t).filter(r => !(r.id === id && r.company_id === companyId)); },
  };
};

export const supabaseStore = (w: any): Store => ({
  async sel(t, eq, o = {}) {
    let q = w.from(t).select('*');
    for (const [k, v] of Object.entries(eq)) q = q.eq(k, v);
    if (o.order) q = q.order(o.order, { ascending: !o.desc });
    q = q.limit(o.limit || 5000);
    const { data, error } = await q; if (error) throw new Error(error.message); return data || [];
  },
  async ins(t, row) { const { data, error } = await w.from(t).insert(row).select('*').single(); if (error) throw new Error(error.message); return data; },
  async upd(t, id, patch, key = 'id') { const { error } = await w.from(t).update(patch).eq(key, id); if (error) throw new Error(error.message); },
  async del(t, id, companyId) { const { error } = await w.from(t).delete().eq('id', id).eq('company_id', companyId); if (error) throw new Error(error.message); },
});

type CompanyInfo = { id: string; name: string; slug?: string; plan: string; status: string; currency?: string };
export interface Deps {
  store: () => Store | null;
  getOwner: (req: express.Request) => Promise<CompanyInfo | null>;
  companyBySlug: (slug: string) => Promise<CompanyInfo | null>;
  companyById: (id: string) => Promise<CompanyInfo | null>;
  getOrder: (id: string) => Promise<any | null>; // snake_case: id, company_id, total, subtotal, status, order_code, loyalty_phone, reward_id
  setOrder: (id: string, patch: any) => Promise<void>;
  track: (companyId: string, type: string) => Promise<void>;
  allowedPlans: () => string[];
  lastOrderFor: (companyId: string, phone: string) => Promise<any | null>;
  onPointsChange?: (companyId: string, customer: any) => void; // v6: actualiza el pase solo si Wallet está habilitado
  rpc?: (fn: string, args: Record<string, any>) => Promise<any>;
  listProducts?: (companyId: string) => Promise<{ id: string; price?: number | null; sale_price?: number | null }[]>;
}

const clean = (s: any, n = 80) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
const num = (v: any, d = 0, min = 0, max = 1e7) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const today = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
const addDays = (d: number) => new Date(Date.now() - 5 * 3600000 + d * 86400000).toISOString().slice(0, 10);
const genCode = (prefix: string) => `${prefix}${orderCode().slice(0, 5)}`;

export function createLoyalty(deps: Deps) {
  const S = () => { const s = deps.store(); if (!s) throw Object.assign(new Error('Fidelización no disponible'), { status: 503 }); return s; };

  const settingsOf = async (companyId: string) => {
    const [row] = await S().sel('loyalty_settings', { company_id: companyId });
    return row ? { ...DEFAULT_SETTINGS, ...row, tiers: sanitizeTiers(row.tiers) } : { ...DEFAULT_SETTINGS, company_id: companyId, _new: true };
  };
  const access = (c: CompanyInfo) => planAllowsLoyalty(c.plan, c.status, deps.allowedPlans());

  const findCustomer = async (companyId: string, phone: string) =>
    (await S().sel('loyalty_customers', { company_id: companyId, phone }))[0] || null;

  const issueCoupon = async (companyId: string, customerId: string | null, auto: string, kind: string, value: number, validDays: number, prefix: string) =>
    S().ins('loyalty_coupons', { company_id: companyId, code: genCode(prefix), discount_type: kind === 'fixed' ? 'fixed' : 'percentage', value,
      expires_at: addDays(validDays), usage_limit: 1, used_count: 0, reserved_count: 0, auto, customer_id: customerId, active: true });

  const mem = () => deps.store() as (Store & { data: Record<string, any[]> }) | null;
  const asResult = (data: any): LedgerResult => {
    if (!data || typeof data !== 'object') return { ok: false, kind: 'error' };
    return {
      ok: data.ok === true, kind: data.kind || (data.ok ? 'applied' : 'error'),
      duplicate: data.duplicate === true,
      applied: data.applied == null ? undefined : Number(data.applied),
      points: data.points == null ? undefined : Number(data.points),
      pointsGranted: data.pointsGranted == null ? undefined : Number(data.pointsGranted),
      customerId: data.customerId ?? null, companyId: data.companyId ?? null,
      base: data.base == null ? undefined : Number(data.base),
      redemptionConfirmed: data.redemptionConfirmed === true, couponConfirmed: data.couponConfirmed === true,
    };
  };
  const rpc = async (fn: string, args: Record<string, any>): Promise<LedgerResult> => {
    try { return asResult(await deps.rpc!(fn, args)); }
    catch (e: any) {
      const msg = String(e?.message || e?.code || '');
      const missing = /does not exist|schema cache|Could not find the function|PGRST202/i.test(msg);
      const transient = /deadlock|serialization|timeout|ECONN|connection|40P01|40001/i.test(msg);
      return { ok: false, kind: 'error', transient: transient && !missing };
    }
  };
  const notify = (companyId: string, customerId: string | null | undefined, points?: number) => {
    if (!customerId) return;
    const s = mem();
    const cust = s?.data?.loyalty_customers?.find((c: any) => c.id === customerId) || { id: customerId, points };
    try { deps.onPointsChange?.(companyId, { ...cust, points: points ?? cust.points }); } catch { /* Wallet apagado o sin pase */ }
  };

  const applyPoints = async (companyId: string, cust: any, delta: number, reason: string, orderId: string | null, mode: 'strict' | 'clamp', lifetime: boolean, key: string | null = null) => {
    if (deps.rpc) {
      const r = await rpc('loyalty_apply_points', {
        p_company_id: companyId, p_customer_id: cust.id, p_delta: delta, p_reason: reason,
        p_order_id: orderId, p_idempotency_key: key, p_mode: mode, p_lifetime: lifetime,
      });
      if (r.ok) notify(companyId, cust.id, r.points);
      return r;
    }
    const s = mem(); if (!s) return { ok: false, kind: 'error' } as LedgerResult;
    const r = await applyPointsMem(s, { companyId, customerId: cust.id, delta, reason, orderId, idempotencyKey: key, mode, lifetime });
    if (r.ok && !r.duplicate) notify(companyId, cust.id, r.points);
    return r;
  };

  // Cupones JSON de companies.coupons: el catálogo los aplica en el navegador.
  // No tienen used_count ni reserva. Este módulo solo reserva filas de loyalty_coupons.
  const onPublicOrder = async (body: any, orderId?: string) => {
    const out: any = { columns: {}, info: null, reserved: false, orderId: orderId || null };
    try {
      const companyId = String(body.companyId || '');
      const c = await deps.companyById(companyId); if (!c) return out;
      const st = await settingsOf(companyId);
      const code = orderCode();
      out.columns.order_code = code;
      if (!st.enabled || !access(c)) return out;
      const phone = normPhone(body.customerPhone);
      if (!validPhone(phone)) return out;
      out.columns.loyalty_phone = phone;
      const oid = orderId || randomUUID();
      out.orderId = oid;
      let cust = await findCustomer(companyId, phone);
      let joined = false;
      if (!cust) {
        try {
          cust = await S().ins('loyalty_customers', { company_id: companyId, phone, name: clean(body.customerName, 60),
            birthday: /^\d{4}-\d{2}-\d{2}$/.test(String(body.loyalty?.birthday || '')) ? body.loyalty.birthday : null,
            points: 0, lifetime_points: 0, orders_count: 0, last_purchase_at: null });
          joined = true; await deps.track(companyId, 'loyalty_join');
        } catch (e: any) {
          if (!/unique|duplicate|phone_key/i.test(String(e?.message || ''))) throw e;
          cust = await findCustomer(companyId, phone);
        }
      } else if (body.loyalty?.birthday && !cust.birthday && /^\d{4}-\d{2}-\d{2}$/.test(body.loyalty.birthday)) {
        await S().upd('loyalty_customers', cust.id, { birthday: body.loyalty.birthday });
      }
      if (!cust) return out;
      const cc = clean(body.couponCode, 30).toUpperCase();
      if (cc) {
        const cp = (await S().sel('loyalty_coupons', { company_id: companyId, code: cc }))[0];
        if (cp) {
          const reserved = deps.rpc
            ? await rpc('loyalty_reserve_coupon', { p_company_id: companyId, p_coupon_id: cp.id, p_order_id: oid, p_customer_id: cust.id })
            : await reserveCouponMem(mem()!, { companyId, couponId: cp.id, orderId: oid, customerId: cust.id });
          if (reserved.ok) out.reserved = true;
        }
      }
      if (body.loyalty?.rewardId) {
        const rw = (await S().sel('loyalty_rewards', { company_id: companyId, id: String(body.loyalty.rewardId) }))[0];
        if (rw && rw.active !== false) {
          const reserved = deps.rpc
            ? await rpc('loyalty_reserve_redemption', { p_company_id: companyId, p_customer_id: cust.id, p_order_id: oid, p_reward_id: rw.id, p_points: Math.floor(Number(rw.points_cost) || 0) })
            : await reserveRedemptionMem(mem()!, { companyId, customerId: cust.id, orderId: oid, rewardId: rw.id, points: Math.floor(Number(rw.points_cost) || 0) });
          if (reserved.ok) {
            out.columns.reward_id = rw.id;
            out.columns.reward_points = rw.points_cost;
            out.reserved = true;
            if (reserved.points != null) cust = { ...cust, points: reserved.points };
            notify(companyId, cust.id, reserved.points);
          }
        }
      }
      out.info = { orderCode: code, joined, points: cust.points };
    } catch { /* sin tablas: el pedido sigue */ }
    return out;
  };

  const releasePending = async (orderId: string) => {
    if (!orderId) return { ok: false, kind: 'not_found' } as LedgerResult;
    if (deps.rpc) return rpc('loyalty_release_order', { p_order_id: orderId });
    const s = mem(); if (!s) return { ok: false, kind: 'error' } as LedgerResult;
    return releaseOrderMem(s, orderId);
  };

  const settleChallenges = async (companyId: string, customerId: string) => {
    const dates = (await S().sel('loyalty_transactions', { company_id: companyId, customer_id: customerId, reason: 'compra' })).map((t: any) => t.created_at);
    const chs = (await S().sel('loyalty_challenges', { company_id: companyId })).filter((x: any) => x.active !== false);
    const done: string[] = [];
    for (const ch of chs) {
      const p = challengeProgress(ch, dates);
      if (!p.done) continue;
      const claimed = deps.rpc
        ? await rpc('loyalty_claim_challenge', { p_company_id: companyId, p_challenge_id: ch.id, p_customer_id: customerId, p_period: p.period, p_reward_points: Math.floor(Number(ch.reward_points) || 0), p_reason: `reto:${ch.name}`.slice(0, 60) })
        : await claimChallengeMem(mem()!, { companyId, challengeId: ch.id, customerId, period: p.period, rewardPoints: Math.floor(Number(ch.reward_points) || 0), reason: `reto:${ch.name}` });
      if (!claimed.ok || claimed.duplicate) continue;
      if (ch.reward_coupon_value) await issueCoupon(companyId, customerId, 'reto', ch.reward_coupon_type, num(ch.reward_coupon_value), 30, 'RETO');
      await deps.track(companyId, 'challenge_completed');
      done.push(ch.name);
    }
    return done;
  };

  const onOrderStatus = async (orderId: string, status: string) => {
    try {
      if (status === 'Cancelado') {
        const r = await releasePending(orderId);
        return r.ok ? { points: 0, challenges: [], released: true } : null;
      }
      if (!DELIVERED_STATUSES.includes(status)) return null;
      let result: LedgerResult;
      if (deps.rpc) result = await rpc('loyalty_confirm_order', { p_order_id: orderId });
      else {
        const o = await deps.getOrder(orderId);
        if (!o) return null;
        const st = await settingsOf(o.company_id);
        const c = await deps.companyById(o.company_id);
        if (!c || !access(c)) return null;
        const products = deps.listProducts ? await deps.listProducts(o.company_id) : [];
        const s = mem(); if (!s) return null;
        result = await confirmOrderMem(s, {
          order: o, tiers: st.tiers, pointsPerSol: Number(st.points_per_sol) || 0, enabled: st.enabled === true, products,
          setStatus: () => deps.setOrder(orderId, { loyalty_status: 'otorgado' }),
        });
      }
      if (!result.ok || result.kind === 'skipped' || result.kind === 'not_found' || result.kind === 'error') return null;
      if (result.customerId) notify(String(result.companyId || ''), result.customerId, result.points);
      const challenges = result.customerId && result.companyId ? await settleChallenges(result.companyId, result.customerId) : [];
      if (!result.duplicate && result.pointsGranted) await deps.track(String(result.companyId), 'points_earned');
      if (!result.duplicate && result.redemptionConfirmed) await deps.track(String(result.companyId), 'reward_redeemed');
      if (!result.duplicate && result.couponConfirmed) await deps.track(String(result.companyId), 'coupon_applied');
      return { points: result.duplicate ? 0 : (result.pointsGranted || 0), challenges, duplicate: !!result.duplicate, released: false };
    } catch { return null; }
  };

  const runAutoCoupons = async () => {
    const s = deps.store(); if (!s) return;
    try {
      const all = (await s.sel('loyalty_settings', { enabled: true }));
      const year = today().slice(0, 4);
      const mmdd = today().slice(5);
      for (const st0 of all) {
        const st = { ...DEFAULT_SETTINGS, ...st0, tiers: sanitizeTiers(st0.tiers) };
        const c = await deps.companyById(st.company_id); if (!c || !access(c)) continue;
        const custs = await s.sel('loyalty_customers', { company_id: st.company_id });
        for (const cu of custs) {
          const bc = st.birthday_coupon || {};
          if (bc.enabled && cu.birthday && String(cu.birthday).slice(5, 10) === mmdd) {
            const code = genCode('CUMPLE');
            if (deps.rpc) await rpc('loyalty_claim_birthday', { p_company_id: st.company_id, p_customer_id: cu.id, p_year: year, p_code: code, p_discount_type: bc.discountType, p_value: num(bc.value, 10), p_valid_days: num(bc.validDays, 15, 1, 90) });
            else await claimMarkerMem(mem()!, { customerId: cu.id, companyId: st.company_id, field: 'birthday_coupon_year', value: year, coupon: { code, discountType: bc.discountType, value: num(bc.value, 10), validDays: num(bc.validDays, 15, 1, 90), auto: 'cumpleanos' } });
          }
          const wb = st.winback || {};
          if (wb.enabled && cu.last_purchase_at && !cu.winback_sent_at && Date.now() - new Date(cu.last_purchase_at).getTime() > num(wb.days, 30, 7, 365) * 86400000) {
            const code = genCode('VUELVE');
            if (deps.rpc) await rpc('loyalty_claim_winback', { p_company_id: st.company_id, p_customer_id: cu.id, p_days: num(wb.days, 30, 7, 365), p_code: code, p_discount_type: wb.discountType, p_value: num(wb.value, 10), p_valid_days: num(wb.validDays, 10, 1, 90) });
            else await claimMarkerMem(mem()!, { customerId: cu.id, companyId: st.company_id, field: 'winback_sent_at', value: new Date().toISOString(), coupon: { code, discountType: wb.discountType, value: num(wb.value, 10), validDays: num(wb.validDays, 10, 1, 90), auto: 'te_extranamos' } });
          }
        }
      }
    } catch { /* tablas aún no creadas */ }
  };

  // v6: valida teléfono + código del último pedido (misma regla que "Mi tarjeta")
  const verifyCustomer = async (c: CompanyInfo, phone: string, code: string) => {
    const st = await settingsOf(c.id);
    if (!st.enabled || !access(c)) return null;
    const cust = await findCustomer(c.id, phone);
    const lastOrder = cust ? await deps.lastOrderFor(c.id, phone) : null;
    if (!cust || !lastOrder || String(lastOrder.order_code || '').toUpperCase() !== code) return null;
    return { cust, st, tier: tierInfo(cust.lifetime_points || 0, st.tiers).tier };
  };

  // Vista pública de la tarjeta del cliente (requiere teléfono + código del último pedido)
  const cardFor = async (c: CompanyInfo, phone: string, code: string) => {
    const st = await settingsOf(c.id);
    if (!st.enabled || !access(c)) return { status: 404, body: { error: 'Esta tienda no tiene programa de puntos' } };
    const cust = await findCustomer(c.id, phone);
    const lastOrder = cust ? await deps.lastOrderFor(c.id, phone) : null;
    if (!cust || !lastOrder || String(lastOrder.order_code || '').toUpperCase() !== code) return { status: 403, body: { error: 'Número o código de pedido incorrecto. Revisa el código de tu último pedido.' } };
    const ti = tierInfo(cust.lifetime_points || 0, st.tiers);
    const [rewards, coupons, chs] = await Promise.all([
      S().sel('loyalty_rewards', { company_id: c.id }), S().sel('loyalty_coupons', { company_id: c.id }), S().sel('loyalty_challenges', { company_id: c.id }),
    ]);
    const dates = await deliveredDates(c.id, cust.id);
    const myCoupons = coupons.filter((x: any) => x.active !== false && (x.customer_id === cust.id || (!x.customer_id && !x.auto)) && couponCheck(x, { subtotal: 100, customerId: cust.id }).ok);
    return { status: 200, body: {
      company: { name: c.name, slug: c.slug },
      customer: { name: cust.name, points: cust.points, lifetime: cust.lifetime_points, lastPurchaseAt: cust.last_purchase_at },
      tier: ti.tier, nextTier: ti.next, progress: ti.progress, toNext: ti.toNext, tiers: st.tiers, pointsPerSol: st.points_per_sol,
      rewards: rewards.filter((r: any) => r.active !== false).map((r: any) => ({ id: r.id, name: r.name, pointsCost: r.points_cost, type: r.type, value: r.value, canRedeem: cust.points >= r.points_cost })),
      coupons: myCoupons.map((x: any) => ({ code: x.code, discountType: x.discount_type, value: x.value, expiresAt: x.expires_at, personal: Boolean(x.customer_id) })),
      challenges: chs.filter((x: any) => x.active !== false).map((x: any) => ({ id: x.id, name: x.name, kind: x.kind, rewardPoints: x.reward_points, ...challengeProgress(x, dates) })),
    } };
  };

  const register = (app: express.Express, rateLimit: any) => {
    const wrap = (fn: (req: express.Request, res: express.Response) => Promise<any>) => async (req: express.Request, res: express.Response) => {
      try { await fn(req, res); } catch (e: any) {
        const m = String(e?.message || '');
        if (/relation|does not exist|schema cache/i.test(m)) return res.status(503).json({ error: 'Falta actualizar la base (v5.sql)' });
        res.status(e?.status || 500).json({ error: e?.status ? m : 'No se pudo completar la operación' });
      }
    };
    const owner = async (req: express.Request, res: express.Response) => {
      const c = await deps.getOwner(req); if (!c) { res.status(401).json({ error: 'Unauthorized' }); return null; } return c;
    };
    const ownerWrite = async (req: express.Request, res: express.Response) => {
      const c = await owner(req, res); if (!c) return null;
      if (!access(c)) { res.status(402).json({ error: 'La fidelización está disponible en los planes Negocio Pequeño y Empresa.', upsell: true }); return null; }
      return c;
    };

    app.get('/api/fidelizacion', wrap(async (req, res) => {
      const c = await owner(req, res); if (!c) return;
      const st = await settingsOf(c.id);
      const allowed = access(c);
      if (!allowed) return res.json({ allowed: false, plans: deps.allowedPlans(), settings: st, preview: true });
      const [customers, rewards, coupons, challenges, txs] = await Promise.all([
        S().sel('loyalty_customers', { company_id: c.id }, { order: 'points', desc: true }),
        S().sel('loyalty_rewards', { company_id: c.id }, { order: 'points_cost' }),
        S().sel('loyalty_coupons', { company_id: c.id }, { order: 'created_at', desc: true, limit: 300 }),
        S().sel('loyalty_challenges', { company_id: c.id }),
        S().sel('loyalty_transactions', { company_id: c.id }, { order: 'created_at', desc: true, limit: 2000 }),
      ]);
      const month = monthKey(new Date().toISOString());
      res.json({ allowed: true, plans: deps.allowedPlans(), settings: st, rewards, coupons, challenges,
        customers: customers.map((cu: any) => ({ ...cu, tier: tierInfo(cu.lifetime_points || 0, st.tiers).tier.name })),
        stats: {
          members: customers.length,
          pointsIssuedMonth: txs.filter((t: any) => t.delta > 0 && t.reason !== 'liberacion_canje' && monthKey(t.created_at) === month).reduce((s: number, t: any) => s + t.delta, 0),
          redemptionsMonth: txs.filter((t: any) => t.reason === 'canje' && monthKey(t.created_at) === month).length
            + (await S().sel('loyalty_redemptions', { company_id: c.id }).catch(() => [])).filter((r: any) => r.status === 'confirmado' && monthKey(r.confirmed_at || r.created_at) === month).length,
          pointsOutstanding: customers.reduce((s: number, cu: any) => s + (cu.points || 0), 0),
        },
        publicPath: c.slug ? `/c/${c.slug}/mis-puntos` : null,
      });
    }));

    app.put('/api/fidelizacion/ajustes', wrap(async (req, res) => {
      const c = await ownerWrite(req, res); if (!c) return;
      const b = req.body || {};
      const row = {
        company_id: c.id, enabled: b.enabled === true, points_per_sol: num(b.pointsPerSol ?? b.points_per_sol, 1, 0, 100),
        tiers: sanitizeTiers(b.tiers),
        birthday_coupon: { enabled: Boolean(b.birthdayCoupon?.enabled), discountType: b.birthdayCoupon?.discountType === 'fixed' ? 'fixed' : 'percentage', value: num(b.birthdayCoupon?.value, 10, 0, 1000), validDays: num(b.birthdayCoupon?.validDays, 15, 1, 90) },
        winback: { enabled: Boolean(b.winback?.enabled), days: num(b.winback?.days, 30, 7, 365), discountType: b.winback?.discountType === 'fixed' ? 'fixed' : 'percentage', value: num(b.winback?.value, 10, 0, 1000), validDays: num(b.winback?.validDays, 10, 1, 90) },
        updated_at: new Date().toISOString(),
      };
      const cur = await S().sel('loyalty_settings', { company_id: c.id });
      if (cur.length) await S().upd('loyalty_settings', c.id, row, 'company_id'); else await S().ins('loyalty_settings', row);
      res.json({ ok: true, settings: row });
    }));

    const crud = (path: string, table: string, build: (b: any) => any) => {
      app.post(`/api/fidelizacion/${path}`, wrap(async (req, res) => {
        const c = await ownerWrite(req, res); if (!c) return;
        const row = build(req.body || {}); if (row.error) return res.status(400).json(row);
        res.json(await S().ins(table, { ...row, company_id: c.id }));
      }));
      app.put(`/api/fidelizacion/${path}/:id`, wrap(async (req, res) => {
        const c = await ownerWrite(req, res); if (!c) return;
        const [cur] = await S().sel(table, { id: req.params.id, company_id: c.id }); if (!cur) return res.status(404).json({ error: 'No encontrado' });
        await S().upd(table, cur.id, { active: req.body?.active !== false }); res.json({ ok: true });
      }));
      app.delete(`/api/fidelizacion/${path}/:id`, wrap(async (req, res) => {
        const c = await ownerWrite(req, res); if (!c) return;
        await S().del(table, req.params.id, c.id); res.json({ ok: true });
      }));
    };
    crud('premios', 'loyalty_rewards', b => {
      const name = clean(b.name, 60); const cost = Math.floor(num(b.pointsCost, 0, 1, 1e6));
      if (!name || !cost) return { error: 'Completa el nombre y los puntos' };
      return { name, points_cost: cost, type: b.type === 'product' ? 'product' : 'discount', value: num(b.value, 0, 0, 1e5), active: true };
    });
    crud('cupones', 'loyalty_coupons', b => {
      const code = clean(b.code, 20).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!code || !num(b.value)) return { error: 'Completa el código y el valor' };
      return { code, discount_type: b.discountType === 'fixed' ? 'fixed' : 'percentage', value: num(b.value, 0, 0, b.discountType === 'fixed' ? 1e5 : 100),
        expires_at: /^\d{4}-\d{2}-\d{2}$/.test(String(b.expiresAt || '')) ? b.expiresAt : null,
        usage_limit: b.usageLimit ? Math.floor(num(b.usageLimit, 0, 1, 1e6)) : null, used_count: 0, reserved_count: 0, auto: null, customer_id: null, active: true };
    });
    crud('retos', 'loyalty_challenges', b => {
      const name = clean(b.name, 60); if (!name) return { error: 'Ponle un nombre al reto' };
      return { name, kind: b.kind === 'streak_weeks' ? 'streak_weeks' : 'orders_month', target: Math.floor(num(b.target, 3, 1, 52)),
        reward_points: Math.floor(num(b.rewardPoints, 0, 0, 1e5)), reward_coupon_value: b.rewardCouponValue ? num(b.rewardCouponValue, 0, 0, 1000) : null,
        reward_coupon_type: b.rewardCouponType === 'fixed' ? 'fixed' : 'percentage', active: true };
    });

    app.post('/api/fidelizacion/clientes/:id/ajuste', wrap(async (req, res) => {
      const c = await ownerWrite(req, res); if (!c) return;
      const [cu] = await S().sel('loyalty_customers', { id: req.params.id, company_id: c.id }); if (!cu) return res.status(404).json({ error: 'Cliente no encontrado' });
      const delta = Math.trunc(num(req.body?.delta, 0, -1e6, 1e6)); if (!delta) return res.status(400).json({ error: 'Indica los puntos' });
      const after = await applyPoints(c.id, cu, delta, `ajuste:${clean(req.body?.reason, 50) || 'manual'}`, null, 'clamp', delta > 0);
      if (!after.ok) return res.status(400).json({ error: after.kind === 'insufficient' ? 'No hay puntos suficientes' : 'No se pudo ajustar' });
      if ((after.applied || 0) > 0) await deps.track(c.id, 'points_earned');
      res.json({ ok: true, points: after.points, applied: after.applied });
    }));

    const cardLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
    // Público: info mínima del programa para el carrito
    app.get('/api/catalog/:slug/fidelizacion', wrap(async (req, res) => {
      const c = await deps.companyBySlug(String(req.params.slug)); if (!c) return res.status(404).json({ enabled: false });
      const st = await settingsOf(c.id);
      if (!st.enabled || !access(c)) return res.json({ enabled: false });
      const rewards = (await S().sel('loyalty_rewards', { company_id: c.id })).filter((r: any) => r.active !== false);
      res.json({ enabled: true, pointsPerSol: st.points_per_sol, tiers: st.tiers, rewards: rewards.map((r: any) => ({ id: r.id, name: r.name, pointsCost: r.points_cost, type: r.type, value: r.value })) });
    }));
    app.post('/api/catalog/:slug/mis-puntos', cardLimiter, wrap(async (req, res) => {
      const c = await deps.companyBySlug(String(req.params.slug)); if (!c) return res.status(404).json({ error: 'Tienda no encontrada' });
      const phone = normPhone(req.body?.phone); const code = clean(req.body?.code, 12).toUpperCase();
      if (!validPhone(phone) || code.length < 4) return res.status(400).json({ error: 'Ingresa tu WhatsApp y el código de tu último pedido' });
      const r = await cardFor(c, phone, code); res.status(r.status).json(r.body);
    }));
    // Público: valida un cupón de fidelización en el carrito
    app.post('/api/catalog/:slug/cupon', cardLimiter, wrap(async (req, res) => {
      const c = await deps.companyBySlug(String(req.params.slug)); if (!c) return res.status(404).json({ ok: false });
      const st = await settingsOf(c.id); if (!st.enabled || !access(c)) return res.json({ ok: false, reason: 'Cupón no válido' });
      const code = clean(req.body?.code, 30).toUpperCase();
      const cp = (await S().sel('loyalty_coupons', { company_id: c.id, code }))[0];
      const phone = normPhone(req.body?.phone);
      const cust = cp?.customer_id && validPhone(phone) ? await findCustomer(c.id, phone) : null;
      const chk = couponCheck(cp ? { ...cp, used_count: Number(cp.used_count || 0) + Number(cp.reserved_count || 0) } : cp, { subtotal: num(req.body?.subtotal), customerId: cust?.id || null });
      if (!chk.ok) return res.json(chk);
      res.json({ ok: true, coupon: { code: cp.code, discountType: cp.discount_type, discountValue: cp.value, loyalty: true } });
    }));
  };

  return { register, onPublicOrder, onOrderStatus, releasePending, runAutoCoupons, settingsOf, access, verifyCustomer, findCustomer };
}
export { DEFAULT_PLANS };
