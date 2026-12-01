export const CARD_METHOD = { id: 'tarjeta', label: 'Tarjeta de crédito o débito' } as const;

export const VOUCHER_METHODS = [
  { id: 'yape', label: 'Yape' },
  { id: 'plin', label: 'Plin' },
] as const;

export type CheckoutMethod = { id: string; label: string };

/** La tarjeta solo aparece si el servidor confirmó que Izipay está configurado. */
export function checkoutPaymentMethods(cardEnabled: boolean): CheckoutMethod[] {
  return cardEnabled ? [CARD_METHOD, ...VOUCHER_METHODS] : [...VOUCHER_METHODS];
}

export function isCardMethod(label: string): boolean {
  return label === CARD_METHOD.label;
}
