import {
  cardPaymentReference,
  companyPatchFromCardPayment,
  orderIdFromReference,
  type CardPaymentRecord,
  type CompanySubscriptionPatch,
} from './izipayCore';

type DbResult<T> = { data: T | null; error: { message?: string } | null };

const missingColumn = (error: { message?: string } | null | undefined, column: string) =>
  new RegExp(column, 'i').test(error?.message || '');

export function mapPaymentRow(row: any): CardPaymentRecord | null {
  if (!row) return null;
  const orderId = String(row.izipay_order_id || orderIdFromReference(row.reference) || '');
  if (!orderId) return null;
  const months = Number(row.period_months) === 12 || /\|12$/.test(String(row.reference || '')) ? 12 : 1;
  const status = row.status === 'Aprobado' || row.status === 'Rechazado' ? row.status : 'Pendiente';
  return {
    id: String(row.id),
    orderId,
    userId: String(row.user_id || ''),
    companyId: row.company_id ? String(row.company_id) : null,
    businessName: String(row.business_name || ''),
    email: row.email ? String(row.email) : null,
    plan: String(row.plan || ''),
    months,
    amountSoles: Number(row.amount),
    currency: 'PEN',
    status,
    izipayUuid: row.izipay_uuid ? String(row.izipay_uuid) : null,
    appliedEndsAt: row.applied_ends_at ? String(row.applied_ends_at).slice(0, 10) : null,
  };
}

async function findRaw(client: any, orderId: string): Promise<DbResult<any>> {
  const byOrder = await client.from('subscription_payments').select('*').eq('izipay_order_id', orderId).maybeSingle();
  if (!byOrder.error) return byOrder;
  if (!missingColumn(byOrder.error, 'izipay_order_id')) return byOrder;
  const exact = await client.from('subscription_payments').select('*').eq('reference', cardPaymentReference(orderId)).maybeSingle();
  if (exact.data || exact.error) return exact;
  return client.from('subscription_payments').select('*').eq('reference', cardPaymentReference(orderId, 12)).maybeSingle();
}

export async function dbFindCardPayment(client: any, orderId: string): Promise<CardPaymentRecord | null> {
  const { data, error } = await findRaw(client, orderId);
  if (error) throw new Error(error.message || 'No se pudo leer el pago');
  return mapPaymentRow(data);
}

export async function dbInsertCardPayment(client: any, record: CardPaymentRecord): Promise<CardPaymentRecord> {
  const full: Record<string, unknown> = {
    user_id: record.userId,
    company_id: record.companyId,
    business_name: record.businessName,
    email: record.email,
    plan: record.plan,
    amount: record.amountSoles,
    payment_method: 'Tarjeta',
    reference: cardPaymentReference(record.orderId, record.months),
    status: 'Pendiente',
    period_months: record.months,
    izipay_order_id: record.orderId,
    currency: 'PEN',
  };
  let result = await client.from('subscription_payments').insert(full).select('*').single();
  if (result.error && /izipay_order_id|currency/i.test(result.error.message || '')) {
    const slim = { ...full };
    delete slim.izipay_order_id;
    delete slim.currency;
    result = await client.from('subscription_payments').insert(slim).select('*').single();
  }
  if (result.error && /period_months/i.test(result.error.message || '')) {
    const slim = { ...full };
    delete slim.period_months;
    delete slim.izipay_order_id;
    delete slim.currency;
    result = await client.from('subscription_payments').insert(slim).select('*').single();
  }
  if (result.error) throw new Error(result.error.message || 'No se pudo registrar el pago');
  return mapPaymentRow(result.data) || record;
}

async function updateByOrder(client: any, orderId: string, patch: Record<string, unknown>, statuses: string[]) {
  let result = await client
    .from('subscription_payments')
    .update(patch)
    .eq('izipay_order_id', orderId)
    .in('status', statuses)
    .select('*');
  if (result.error && /izipay_order_id|izipay_uuid|applied_ends_at/i.test(result.error.message || '')) {
    const slim = { ...patch };
    delete slim.izipay_uuid;
    delete slim.applied_ends_at;
    const refMonthly = await client
      .from('subscription_payments')
      .update(slim)
      .eq('reference', cardPaymentReference(orderId))
      .in('status', statuses)
      .select('*');
    if (refMonthly.data?.length) return refMonthly;
    return client
      .from('subscription_payments')
      .update(slim)
      .eq('reference', cardPaymentReference(orderId, 12))
      .in('status', statuses)
      .select('*');
  }
  return result;
}

export async function dbClaimCardPayment(
  client: any,
  orderId: string,
  patch: { endsAt: string; uuid: string | null },
): Promise<{ claimed: boolean; payment: CardPaymentRecord | null }> {
  const result = await updateByOrder(client, orderId, {
    status: 'Aprobado',
    reviewed_at: new Date().toISOString(),
    izipay_uuid: patch.uuid,
    applied_ends_at: patch.endsAt,
  }, ['Pendiente', 'Rechazado']);
  if (result.error) throw new Error(result.error.message || 'No se pudo confirmar el pago');
  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  if (!row) return { claimed: false, payment: await dbFindCardPayment(client, orderId) };
  return { claimed: true, payment: mapPaymentRow(row) };
}

export async function dbMarkCardUnpaid(client: any, orderId: string): Promise<void> {
  const result = await updateByOrder(client, orderId, {
    status: 'Rechazado',
    reviewed_at: new Date().toISOString(),
  }, ['Pendiente']);
  if (result.error) throw new Error(result.error.message || 'No se pudo marcar el pago');
}

export async function dbRevertCardClaim(client: any, orderId: string): Promise<void> {
  const result = await updateByOrder(client, orderId, {
    status: 'Pendiente',
    reviewed_at: null,
    izipay_uuid: null,
    applied_ends_at: null,
  }, ['Aprobado']);
  if (result.error && /izipay_uuid|applied_ends_at/i.test(result.error.message || '')) {
    const retry = await updateByOrder(client, orderId, { status: 'Pendiente', reviewed_at: null }, ['Aprobado']);
    if (retry.error) throw new Error(retry.error.message || 'No se pudo revertir el pago');
    return;
  }
  if (result.error) throw new Error(result.error.message || 'No se pudo revertir el pago');
}

export async function dbActivateCompany(
  client: any,
  payment: CardPaymentRecord,
  endsAt: string,
): Promise<string | null> {
  let companyId = payment.companyId;
  if (!companyId && payment.userId) {
    const { data, error } = await client
      .from('companies')
      .select('id')
      .eq('user_id', payment.userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message || 'No se pudo buscar la empresa');
    companyId = data?.id ? String(data.id) : null;
  }
  if (!companyId) return null;

  const { error } = await client
    .from('companies')
    .update({
      plan: payment.plan,
      subscription_status: 'Activa',
      subscription_ends_at: endsAt,
    })
    .eq('id', companyId);
  if (error) throw new Error(error.message || 'No se pudo activar la suscripción');

  if (!payment.companyId) {
    await client.from('subscription_payments').update({ company_id: companyId }).eq('id', payment.id);
  }
  try {
    await client
      .from('referrals')
      .update({ status: 'calificado', qualified_at: new Date().toISOString() })
      .eq('referred_company_id', companyId)
      .eq('status', 'pendiente');
  } catch {
    // La tabla de referidos puede no existir todavía.
  }
  return companyId;
}

export async function dbAttachUnlinkedCardPayment(
  client: any,
  userId: string,
  companyId: string,
): Promise<CompanySubscriptionPatch | null> {
  const { data, error } = await client
    .from('subscription_payments')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'Aprobado')
    .eq('payment_method', 'Tarjeta')
    .is('company_id', null)
    .order('reviewed_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const payment = mapPaymentRow(data);
  if (!payment) return null;
  const patch = companyPatchFromCardPayment(payment);
  const updated = await client
    .from('companies')
    .update({
      plan: patch.plan,
      subscription_status: patch.subscriptionStatus,
      subscription_ends_at: patch.subscriptionEndsAt,
    })
    .eq('id', companyId);
  if (updated.error) return null;
  await client.from('subscription_payments').update({ company_id: companyId }).eq('id', payment.id);
  return patch;
}
