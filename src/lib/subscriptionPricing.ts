// Precios oficiales de la suscripción WowSmart (plataforma, no la tienda del
// negocio). El servidor cobra estos montos; el checkout solo los muestra.
// Emprendedor S/ 15, Negocio Pequeño S/ 39, Empresa S/ 79, IGV 18%.
// Anual: 12 meses con 20% de descuento de fidelidad, más IGV.

export const IGV_RATE = 0.18;
export const DEFAULT_ANNUAL_DISCOUNT_PCT = 20;

export const SUBSCRIPTION_PLANS = [
  { id: 'emprendedor', name: 'Emprendedor', monthly: 15 },
  { id: 'negocio', name: 'Negocio Pequeño', monthly: 39 },
  { id: 'empresa', name: 'Empresa', monthly: 79 },
] as const;

export const SUBSCRIPTION_PLAN_PRICES: Record<string, number> = Object.fromEntries(
  SUBSCRIPTION_PLANS.map(plan => [plan.name, plan.monthly]),
);

export function annualDiscountFromEnv(raw: string | undefined): number {
  const n = Number(raw ?? DEFAULT_ANNUAL_DISCOUNT_PCT);
  if (!Number.isFinite(n)) return DEFAULT_ANNUAL_DISCOUNT_PCT;
  return Math.min(50, Math.max(0, n));
}

export function resolvePlanName(input: unknown): string | null {
  const value = String(input || '').trim();
  if (!value) return null;
  const byName = SUBSCRIPTION_PLANS.find(plan => plan.name.toLowerCase() === value.toLowerCase());
  if (byName) return byName.name;
  const byId = SUBSCRIPTION_PLANS.find(plan => plan.id === value.toLowerCase());
  return byId ? byId.name : null;
}

export function billingMonths(billing: unknown): 1 | 12 | null {
  if (billing == null || billing === '' || billing === 'mensual') return 1;
  if (billing === 'anual') return 12;
  return null;
}

/** Misma fecha que la aprobación manual: hoy + 30 días, o + 1 año si es anual. */
export function subscriptionEndsOn(months: number, now = new Date()): string {
  const vencimiento = new Date(now.getTime());
  if (months === 12) vencimiento.setFullYear(vencimiento.getFullYear() + 1);
  else vencimiento.setDate(vencimiento.getDate() + 30);
  return vencimiento.toISOString().split('T')[0];
}

export function computeSubscriptionAmount(
  planName: string,
  months = 1,
  annualDiscountPct = DEFAULT_ANNUAL_DISCOUNT_PCT,
): number | null {
  const canonical = resolvePlanName(planName);
  if (!canonical) return null;
  const monthly = SUBSCRIPTION_PLAN_PRICES[canonical];
  if (monthly === undefined) return null;
  const safeMonths = months === 12 ? 12 : 1;
  const discount = Math.min(50, Math.max(0, annualDiscountPct));
  const basePrice = safeMonths === 12
    ? Math.round(monthly * 12 * (1 - discount / 100) * 100) / 100
    : monthly;
  const igv = Math.round(basePrice * IGV_RATE * 100) / 100;
  return Math.round((basePrice + igv) * 100) / 100;
}

/** Soles con 2 decimales → céntimos que pide Izipay (entero). */
export function solesToCentimos(amount: number): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cents = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}
