import { describe, expect, it } from 'vitest';
import { createLoyalty, memoryStore } from './loyalty';
import { ledgerMatchesBalance, orderPointsBase, applyPointsMem } from './loyaltyLedger';

const cid = '11111111-1111-4111-8111-111111111111';
const company = { id: cid, name: 'Pilot', slug: 'pilot', plan: 'Empresa', status: 'Activa' };

function harness(opts?: { failStatusOnce?: boolean }) {
  const store = memoryStore();
  const orders: any[] = [];
  let fail = !!opts?.failStatusOnce;
  const events: string[] = [];
  const loyalty = createLoyalty({
    store: () => store,
    allowedPlans: () => ['Empresa'],
    getOwner: async () => company,
    companyBySlug: async () => company,
    companyById: async () => company,
    getOrder: async (id) => orders.find(o => o.id === id) || null,
    setOrder: async (id, patch) => {
      if (fail) { fail = false; throw new Error('connection reset'); }
      const o = orders.find(x => x.id === id); if (o) Object.assign(o, patch);
    },
    track: async (_c, type) => { events.push(type); },
    lastOrderFor: async () => null,
    listProducts: async () => store.data.products || [],
  });
  return { store, orders, loyalty, events };
}

async function settings(store: ReturnType<typeof memoryStore>) {
  await store.ins('loyalty_settings', { company_id: cid, enabled: true, points_per_sol: 1, tiers: [{ name: 'Bronce', min: 0, benefitPct: 0 }, { name: 'Plata', min: 300, benefitPct: 10 }] });
}

function order(partial: any) {
  return { company_id: cid, status: 'Pagado', subtotal: 0, discount: 0, total: 0, items: [], loyalty_status: null, ...partial };
}

describe('fidelización B1 en memoria', () => {
  it('recalcula la base con el precio del catálogo y recorta el descuento', () => {
    const base = orderPointsBase(
      { items: [{ productId: 'p1', qty: 2, price: 999 }], subtotal: 9999, discount: -5, total: 1 },
      [{ id: 'p1', price: 40, sale_price: 50 }],
    );
    expect(base).toBe(100);
  });

  it('dos confirmaciones del mismo pedido suman una vez y la segunda es duplicado', async () => {
    const { store, orders, loyalty, events } = harness();
    await settings(store);
    const id = 'o1';
    orders.push(order({ id, loyalty_phone: '987654321', items: [{ productId: 'p', qty: 1, price: 80 }], subtotal: 80, total: 80 }));
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 0, lifetime_points: 0, orders_count: 0 });
    const a = await loyalty.onOrderStatus(id, 'Pagado');
    const b = await loyalty.onOrderStatus(id, 'Entregado');
    const cust = store.data.loyalty_customers[0];
    expect(a?.points).toBe(80);
    expect(b?.points).toBe(0);
    expect(b?.duplicate).toBe(true);
    expect(cust.points).toBe(80);
    expect(orders[0].loyalty_status).toBe('otorgado');
    expect(orders[0].total).toBe(80);
    expect(store.data.loyalty_transactions.filter(t => t.reason === 'compra')).toHaveLength(1);
    expect(ledgerMatchesBalance(store, cust.id)).toBe(true);
    expect(events.filter(e => e === 'points_earned')).toHaveLength(1);
    expect(store.data.loyalty_outbox.every(e => e.status === 'pending')).toBe(true);
  });

  it('dos compras distintas del mismo cliente se acumulan', async () => {
    const { store, orders, loyalty } = harness();
    await settings(store);
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 0, lifetime_points: 0, orders_count: 0 });
    orders.push(order({ id: 'a', loyalty_phone: '987654321', items: [{ qty: 1, price: 40 }] }));
    orders.push(order({ id: 'b', loyalty_phone: '987654321', items: [{ qty: 1, price: 25 }] }));
    await loyalty.onOrderStatus('a', 'Pagado');
    await loyalty.onOrderStatus('b', 'Pagado');
    expect(store.data.loyalty_customers[0].points).toBe(65);
    expect(ledgerMatchesBalance(store, store.data.loyalty_customers[0].id)).toBe(true);
  });

  it('dos canjes no usan el mismo saldo; cancelar devuelve los puntos y no toca el total', async () => {
    const { store, orders, loyalty } = harness();
    await settings(store);
    const cust = await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 100, lifetime_points: 100, orders_count: 0 });
    const reward = await store.ins('loyalty_rewards', { company_id: cid, name: 'Premio', points_cost: 80, type: 'discount', value: 0, active: true });
    const body = { companyId: cid, customerPhone: '987654321', loyalty: { rewardId: reward.id } };
    const first = await loyalty.onPublicOrder(body, 'r1');
    const second = await loyalty.onPublicOrder(body, 'r2');
    expect(first.columns.reward_points).toBe(80);
    expect(second.columns.reward_id).toBeUndefined();
    expect(store.data.loyalty_customers[0].points).toBe(20);
    orders.push(order({ id: 'r1', loyalty_phone: '987654321', items: [{ qty: 1, price: 10 }], total: 10, subtotal: 10 }));
    await loyalty.onOrderStatus('r1', 'Cancelado');
    expect(store.data.loyalty_customers[0].points).toBe(100);
    expect(store.data.loyalty_redemptions[0].status).toBe('liberado');
    expect(orders[0].total).toBe(10);
    expect(orders[0].loyalty_status).toBeNull();
    expect(cust.points).toBe(100);
  });

  it('el cupón no se consume al crear el pedido; se confirma al cobrar y se libera al cancelar', async () => {
    const { store, orders, loyalty } = harness();
    await settings(store);
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 0, lifetime_points: 0, orders_count: 0 });
    const cp = await store.ins('loyalty_coupons', { company_id: cid, code: 'BIENVENIDO', discount_type: 'percentage', value: 10, usage_limit: 1, used_count: 0, reserved_count: 0, active: true, customer_id: null });
    await loyalty.onPublicOrder({ companyId: cid, customerPhone: '987654321', couponCode: 'BIENVENIDO' }, 'c1');
    expect(cp.used_count).toBe(0);
    expect(cp.reserved_count).toBe(1);
    await loyalty.releasePending('c1');
    expect(cp.used_count).toBe(0);
    expect(cp.reserved_count).toBe(0);
    await loyalty.onPublicOrder({ companyId: cid, customerPhone: '987654321', couponCode: 'BIENVENIDO' }, 'c2');
    orders.push(order({ id: 'c2', loyalty_phone: '987654321', items: [{ qty: 1, price: 30 }], total: 30, subtotal: 30, discount: 0 }));
    await loyalty.onOrderStatus('c2', 'Pagado');
    expect(cp.used_count).toBe(1);
    expect(cp.reserved_count).toBe(0);
    expect(store.data.loyalty_coupon_holds.find(h => h.order_id === 'c2').status).toBe('confirmado');
  });

  it('si falla el guardado del pedido, la reserva se suelta', async () => {
    const { store, loyalty } = harness();
    await settings(store);
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 50, lifetime_points: 50, orders_count: 0 });
    const reward = await store.ins('loyalty_rewards', { company_id: cid, name: 'Premio', points_cost: 40, active: true });
    const cp = await store.ins('loyalty_coupons', { company_id: cid, code: 'SOLO1', discount_type: 'fixed', value: 5, usage_limit: 1, used_count: 0, reserved_count: 0, active: true });
    await loyalty.onPublicOrder({ companyId: cid, customerPhone: '987654321', couponCode: 'SOLO1', loyalty: { rewardId: reward.id } }, 'fallo');
    expect(store.data.loyalty_customers[0].points).toBe(10);
    await loyalty.releasePending('fallo');
    expect(store.data.loyalty_customers[0].points).toBe(50);
    expect(cp.used_count).toBe(0);
    expect(cp.reserved_count).toBe(0);
  });

  it('un error de base antes de marcar otorgado no deja el pedido premiado y el reintento suma una vez', async () => {
    const { store, orders, loyalty } = harness({ failStatusOnce: true });
    await settings(store);
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 0, lifetime_points: 0, orders_count: 0 });
    orders.push(order({ id: 'retry', loyalty_phone: '987654321', items: [{ qty: 1, price: 15 }] }));
    const failed = await loyalty.onOrderStatus('retry', 'Pagado');
    expect(failed).toBeNull();
    expect(orders[0].loyalty_status).toBeNull();
    expect(store.data.loyalty_customers[0].points).toBe(0);
    const ok = await loyalty.onOrderStatus('retry', 'Pagado');
    expect(ok?.points).toBe(15);
    expect(orders[0].loyalty_status).toBe('otorgado');
    expect(store.data.loyalty_transactions.filter(t => t.reason === 'compra')).toHaveLength(1);
  });

  it('el ajuste negativo que cruza cero guarda el delta realmente aplicado', async () => {
    const { store, loyalty } = harness();
    await settings(store);
    const cust = await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 5, lifetime_points: 5, orders_count: 0 });
    const r = await applyPointsMem(store, { companyId: cid, customerId: cust.id, delta: -10, reason: 'ajuste:manual', mode: 'clamp', lifetime: false });
    expect(r.applied).toBe(-5);
    expect(cust.points).toBe(0);
    expect(store.data.loyalty_transactions[0].delta).toBe(-5);
    expect(5 + store.data.loyalty_transactions.reduce((s, t) => s + t.delta, 0)).toBe(0);
  });

  it('el cupón de cumpleaños se emite una sola vez', async () => {
    const { store, loyalty } = harness();
    const today = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
    await store.ins('loyalty_settings', {
      company_id: cid, enabled: true, points_per_sol: 1,
      tiers: [{ name: 'Bronce', min: 0, benefitPct: 0 }],
      birthday_coupon: { enabled: true, discountType: 'percentage', value: 10, validDays: 15 },
      winback: { enabled: false },
    });
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 0, lifetime_points: 0, birthday: today, birthday_coupon_year: null });
    await loyalty.runAutoCoupons();
    await loyalty.runAutoCoupons();
    expect(store.data.loyalty_coupons.filter(c => c.auto === 'cumpleanos')).toHaveLength(1);
    expect(store.data.loyalty_customers[0].birthday_coupon_year).toBe(today.slice(0, 4));
  });

  it('un código que solo existe en companies.coupons no reserva ni consume loyalty_coupons', async () => {
    const { store, loyalty } = harness();
    await settings(store);
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 0, lifetime_points: 0, orders_count: 0 });
    await loyalty.onPublicOrder({ companyId: cid, customerPhone: '987654321', couponCode: 'JSON10' }, 'json');
    expect(store.data.loyalty_coupon_holds || []).toHaveLength(0);
    expect(store.data.loyalty_coupons || []).toHaveLength(0);
  });

  it('el POS no acumula: sin loyalty_phone la confirmación no suma', async () => {
    const { store, orders, loyalty } = harness();
    await settings(store);
    await store.ins('loyalty_customers', { company_id: cid, phone: '987654321', points: 0, lifetime_points: 0, orders_count: 0 });
    orders.push(order({ id: 'pos', loyalty_phone: null, items: [{ qty: 1, price: 90 }], status: 'Pagado' }));
    expect(await loyalty.onOrderStatus('pos', 'Pagado')).toBeNull();
    expect(store.data.loyalty_customers[0].points).toBe(0);
  });
});
