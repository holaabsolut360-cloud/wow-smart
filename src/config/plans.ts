// Precios públicos de WowSmart. Deben coincidir con SUBSCRIPTION_PLAN_PRICES
// en server.ts y con PLAN_DETAILS en src/pages/Checkout.tsx.
// El monto que se cobra lo recalcula el servidor; esto solo alimenta la
// tabla de precios y los datos estructurados.
export const IGV_RATE = 0.18;
export const ANNUAL_DISCOUNT_PCT = 20;

export const PLAN_MONTHLY_PRICES = {
  Emprendedor: 15,
  'Negocio Pequeño': 39,
  Empresa: 79,
} as const;

export const withIgv = (monthly: number) => Math.round(monthly * (1 + IGV_RATE) * 100) / 100;
