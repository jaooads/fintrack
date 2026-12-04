import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { AppProviders } from '../../app/providers';
import type { InstallmentPurchase } from './installment.types';

const category = {
  id: 'category-a',
  name: 'Eletrônicos',
  type: 'EXPENSE' as const,
  createdAt: '',
  updatedAt: '',
};
function purchaseFixture(): InstallmentPurchase {
  const installments = [1, 2, 3].map((number) => ({
    id: `part-${number}`,
    number,
    amount: number === 1 ? 3334 : 3333,
    dueDate: `2027-0${number}-28`,
    paidAt: null,
    status: 'PENDING' as const,
  }));
  return {
    id: 'purchase-a',
    description: 'Notebook',
    categoryId: category.id,
    category,
    totalAmount: 10_000,
    installmentCount: 3,
    firstDueDate: '2027-01-28',
    paymentMethod: 'DIRECT',
    installments,
    paidCount: 0,
    remainingCount: 3,
    paidAmount: 0,
    remainingAmount: 10_000,
    progressPercent: 0,
    nextInstallment: installments[0],
    finalDueDate: '2027-03-28',
    status: 'ACTIVE',
  };
}
function json(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => structuredClone(body) };
}
function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('fluxo de parcelamentos', () => {
  it('cadastra a compra, paga e reabre uma parcela com CSRF e feedback', async () => {
    const user = userEvent.setup();
    const fixture = purchaseFixture();
    const fetchMock = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/auth/session')
        return json({
          user: { id: 'a', name: 'Ana', email: 'ana@example.com' },
          csrfToken: 'csrf-a',
        });
      if (path === '/api/categories') return json({ categories: [category] });
      if (path === '/api/installment-purchases' && options?.method === 'POST')
        return json({ purchase: fixture }, 201);
      if (path === '/api/installment-purchases/purchase-a') return json({ purchase: fixture });
      if (path === '/api/installments/part-1/pay') {
        Object.assign(fixture.installments[0], { paidAt: '2026-10-19T15:00:00Z', status: 'PAID' });
        Object.assign(fixture, {
          paidCount: 1,
          remainingCount: 2,
          paidAmount: 3334,
          remainingAmount: 6666,
          progressPercent: 33.33,
          nextInstallment: fixture.installments[1],
        });
        return json({ purchase: fixture });
      }
      if (path === '/api/installments/part-1/reopen') {
        Object.assign(fixture, purchaseFixture());
        return json({ purchase: fixture });
      }
      throw new Error(`Requisição inesperada: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mount('/installments/new');
    await screen.findByRole('option', { name: 'Eletrônicos' });
    await user.type(screen.getByLabelText('Descrição'), 'Notebook');
    await user.selectOptions(screen.getByLabelText('Categoria'), category.id);
    await user.type(screen.getByLabelText('Valor total da compra'), '100,00');
    await user.clear(screen.getByLabelText('Quantidade de parcelas'));
    await user.type(screen.getByLabelText('Quantidade de parcelas'), '3');
    expect(screen.getByLabelText('Parcelas já pagas')).toHaveValue(0);
    await user.clear(screen.getByLabelText('Primeiro vencimento'));
    await user.type(screen.getByLabelText('Primeiro vencimento'), '2027-01-28');
    await user.click(screen.getByRole('button', { name: 'Salvar parcelamento' }));
    expect(await screen.findByRole('heading', { name: 'Notebook' })).toBeInTheDocument();
    const creation = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(JSON.parse(creation![1]!.body as string)).toMatchObject({
      totalAmount: 10_000,
      installmentCount: 3,
      paidInstallments: 0,
      paymentMethod: 'DIRECT',
    });
    expect(new Headers(creation![1]!.headers).get('x-csrf-token')).toBe('csrf-a');
    await user.click(screen.getAllByRole('button', { name: 'Marcar paga' })[0]);
    expect(await screen.findByRole('status')).toHaveTextContent('Parcela paga.');
    expect(screen.getByText('1 de 3 pagas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reabrir' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Parcela reaberta'));
    expect(screen.getByText('0 de 3 pagas')).toBeInTheDocument();
    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining('remover a despesa vinculada'),
    );
  });

  it('corrige uma compra paga para fatura enviando somente a forma de pagamento', async () => {
    const user = userEvent.setup();
    const fixture = purchaseFixture();
    Object.assign(fixture.installments[0], {
      paidAt: '2026-10-19T15:00:00Z',
      status: 'PAID',
    });
    Object.assign(fixture, {
      paidCount: 1,
      remainingCount: 2,
      paidAmount: 3334,
      remainingAmount: 6666,
    });
    const fetchMock = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/auth/session')
        return json({
          user: { id: 'a', name: 'Ana', email: 'ana@example.com' },
          csrfToken: 'csrf-a',
        });
      if (path === '/api/categories') return json({ categories: [category] });
      if (path === '/api/installment-purchases/purchase-a' && options?.method === 'PATCH') {
        fixture.paymentMethod = 'CREDIT_CARD';
        return json({ purchase: fixture });
      }
      if (path === '/api/installment-purchases/purchase-a') return json({ purchase: fixture });
      throw new Error(`Requisição inesperada: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    mount('/installments/purchase-a/edit');
    expect(await screen.findByLabelText('Descrição')).toBeDisabled();
    await user.selectOptions(
      screen.getByLabelText('Como as parcelas entram no saldo?'),
      'CREDIT_CARD',
    );
    await user.click(screen.getByRole('button', { name: 'Salvar parcelamento' }));

    await screen.findByRole('heading', { name: 'Notebook' });
    const update = fetchMock.mock.calls.find(([, options]) => options?.method === 'PATCH');
    expect(JSON.parse(update![1]!.body as string)).toEqual({ paymentMethod: 'CREDIT_CARD' });
  });

  it('orienta o primeiro cadastro quando não existem compras', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string) =>
        path === '/api/auth/session'
          ? json({ user: { id: 'a', name: 'Ana', email: 'ana@example.com' }, csrfToken: 'csrf-a' })
          : json({ purchases: [] }),
      ),
    );
    mount('/installments');
    expect(
      await screen.findByRole('heading', { name: 'Você ainda não possui parcelamentos' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Novo parcelamento' })).toHaveLength(2);
  });
});
