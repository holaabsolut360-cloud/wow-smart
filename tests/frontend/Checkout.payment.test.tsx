import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('motion/react', () => {
  const Passthrough = ({ children, ...props }: any) => <div {...props}>{children}</div>;
  return {
    AnimatePresence: ({ children }: any) => <>{children}</>,
    motion: new Proxy({}, { get: () => Passthrough }),
  };
});

vi.mock('../../src/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null } })),
      getUser: vi.fn(async () => ({ data: { user: null } })),
    },
  },
}));

import Checkout from '../../src/pages/Checkout';

function renderCheckout() {
  return render(
    <MemoryRouter initialEntries={['/checkout/negocio']}>
      <Routes>
        <Route path="/checkout/:planId" element={<Checkout />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Checkout métodos de pago', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/api/izipay/config')) {
        return { ok: true, json: async () => ({ enabled: false, mode: 'TEST' }) };
      }
      return { ok: true, json: async () => ({ configured: false, whatsapp: '51901345791' }) };
    }));
  });

  it('oculta la tarjeta si Izipay no está configurado y deja Yape y Plin', async () => {
    renderCheckout();
    fireEvent.click(screen.getByRole('button', { name: /Continuar al pago/i }));
    expect(await screen.findByText('Yape')).toBeTruthy();
    expect(screen.getByText('Plin')).toBeTruthy();
    expect(screen.queryByText('Tarjeta de crédito o débito')).toBeNull();
    expect(screen.getByText(/Próximamente: pago con tarjeta/i)).toBeTruthy();
  });

  it('muestra la tarjeta cuando el servidor dice que Izipay está en modo TEST', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/api/izipay/config')) {
        return { ok: true, json: async () => ({ enabled: true, mode: 'TEST', publicKey: 'pub-test', scriptUrl: 'https://static.micuentaweb.pe/kr.js' }) };
      }
      return { ok: true, json: async () => ({ configured: true, companyName: 'Absolut360', accountNumber: '999111222', whatsapp: '51901345791' }) };
    }));
    renderCheckout();
    fireEvent.click(screen.getByRole('button', { name: /Continuar al pago/i }));
    expect(await screen.findByText('Tarjeta de crédito o débito')).toBeTruthy();
    expect(screen.getByText('Yape')).toBeTruthy();
    expect(screen.getByText('Plin')).toBeTruthy();
    expect(screen.queryByText(/Próximamente: pago con tarjeta/i)).toBeNull();
  });
});
