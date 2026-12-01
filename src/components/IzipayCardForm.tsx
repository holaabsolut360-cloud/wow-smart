import React, { useEffect, useRef, useState } from 'react';
import { apiClient } from '../services/api';

type StartResponse = {
  formToken: string;
  publicKey: string;
  scriptUrl: string;
  orderId: string;
  amount: number;
  currency: string;
  plan: string;
  months: number;
  mode: 'TEST' | 'PRODUCTION';
};

type PaymentView = {
  orderId: string;
  status: 'Pendiente' | 'Aprobado' | 'Rechazado';
  plan: string;
  amount: number;
  endsAt?: string | null;
};

export type IzipayResult = {
  status: 'Aprobado' | 'pendiente' | 'Rechazado';
  orderId: string;
  plan?: string;
  amount?: number;
  endsAt?: string | null;
};

let krLoader: Promise<void> | null = null;

function loadKr(scriptUrl: string, publicKey: string) {
  if (typeof window !== 'undefined' && (window as any).KR?.setFormConfig) return Promise.resolve();
  if (krLoader) return krLoader;
  krLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.setAttribute('kr-public-key', publicKey);
    script.setAttribute('kr-language', 'es-ES');
    script.onload = () => resolve();
    script.onerror = () => {
      krLoader = null;
      reject(new Error('script'));
    };
    document.head.appendChild(script);
  });
  return krLoader;
}

async function waitForKr() {
  for (let i = 0; i < 30; i += 1) {
    const KR = (window as any).KR;
    if (KR?.setFormConfig) return KR;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('form');
}

async function pollUntilSettled(orderId: string): Promise<PaymentView | null> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const row = await apiClient.get(`/api/izipay/payments/${orderId}`) as PaymentView;
    if (row.status === 'Aprobado' || row.status === 'Rechazado') return row;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  return null;
}

export function IzipayCardForm({
  plan,
  billing,
  businessName,
  onResult,
}: {
  plan: string;
  billing: 'mensual' | 'anual';
  businessName?: string;
  onResult: (result: IzipayResult) => void;
}) {
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<'loading' | 'form' | 'confirming'>('loading');
  const [payment, setPayment] = useState<StartResponse | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const polling = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setError('');
    setPhase('loading');
    setPayment(null);
    apiClient.post('/api/izipay/payments', { plan, billing, businessName })
      .then((data: StartResponse) => {
        if (cancelled) return;
        setPayment(data);
        setPhase('form');
      })
      .catch((err: any) => {
        if (cancelled) return;
        const message = String(err?.message || '');
        setError(message.includes('API error') ? message.replace(/^API error \d+:\s*/, '') : 'No se pudo iniciar el pago con tarjeta.');
        setPhase('loading');
      });
    return () => { cancelled = true; };
  }, [plan, billing, businessName, attempt]);

  useEffect(() => {
    if (!payment || phase !== 'form') return;
    let cancelled = false;
    const formId = 'izipay-embedded-form';
    loadKr(payment.scriptUrl, payment.publicKey)
      .then(async () => {
        if (cancelled) return;
        const KR = await waitForKr();
        const ready = await KR.setFormConfig({ formToken: payment.formToken, 'kr-language': 'es-ES' });
        const api = ready?.KR || KR;
        api.onSubmit(() => {
          if (polling.current) return false;
          polling.current = true;
          setPhase('confirming');
          pollUntilSettled(payment.orderId)
            .then(row => {
              if (cancelled) return;
              if (row?.status === 'Aprobado') {
                onResultRef.current({ status: 'Aprobado', orderId: payment.orderId, plan: row.plan, amount: row.amount, endsAt: row.endsAt });
              } else if (row?.status === 'Rechazado') {
                onResultRef.current({ status: 'Rechazado', orderId: payment.orderId });
              } else {
                onResultRef.current({ status: 'pendiente', orderId: payment.orderId, amount: payment.amount, plan: payment.plan });
              }
            })
            .catch(() => {
              if (!cancelled) onResultRef.current({ status: 'pendiente', orderId: payment.orderId, amount: payment.amount, plan: payment.plan });
            });
          return false;
        });
        if (typeof api.addForm === 'function') await api.addForm(`#${formId}`);
      })
      .catch(() => {
        if (!cancelled) setError('No se pudo abrir el formulario de tarjeta. Intenta de nuevo o paga con Yape o Plin.');
      });
    return () => {
      cancelled = true;
      const node = document.getElementById(formId);
      if (node) node.innerHTML = '';
    };
  }, [payment, phase]);

  const soles = payment ? payment.amount.toFixed(2) : '';

  return (
    <div className="space-y-3" data-testid="izipay-card-form">
      {payment?.mode === 'TEST' && (
        <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
          Modo de prueba: no se hace un cobro real. Usa una tarjeta de prueba de Izipay.
        </p>
      )}
      {payment && (
        <p className="text-sm text-slate-600 text-center">
          Vas a pagar <b>S/ {soles}</b> ({payment.months === 12 ? '12 meses' : '1 mes'}, IGV incluido) con tarjeta.
        </p>
      )}
      {error && (
        <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          {error}
          <button type="button" onClick={() => setAttempt(n => n + 1)} className="block mt-2 font-bold text-rose-800 underline">
            Intentar de nuevo
          </button>
        </div>
      )}
      {phase === 'loading' && !error && (
        <p className="text-sm text-slate-500 text-center">Preparando el pago seguro…</p>
      )}
      {phase === 'confirming' && (
        <p className="text-sm font-semibold text-indigo-700 text-center">Confirmando tu pago con Izipay… No cierres esta ventana.</p>
      )}
      <div id="izipay-embedded-form" className="kr-embedded min-h-[280px] w-full" aria-label="Pago con tarjeta" />
      <p className="text-[11px] text-slate-400 text-center leading-relaxed">
        Los datos de tu tarjeta los recibe Izipay. WowSmart no los guarda. El plan se activa solo cuando el pago queda confirmado.
      </p>
    </div>
  );
}
