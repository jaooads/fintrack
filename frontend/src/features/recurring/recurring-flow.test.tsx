import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { AppProviders } from '../../app/providers';
import type { RecurringTransaction } from './recurring.types';

const expense = {
  id: 'expense-a',
  name: 'Assinaturas',
  type: 'EXPENSE' as const,
  createdAt: '',
  updatedAt: '',
};
const income = { ...expense, id: 'income-a', name: 'Salário', type: 'INCOME' as const };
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
function session() {
  return json({ user: { id: 'a', name: 'Ana', email: 'ana@example.com' }, csrfToken: 'csrf-a' });
}
function fixture(): RecurringTransaction {
  return {
    id: 'recurring-a',
    description: 'Internet',
    categoryId: expense.id,
    category: expense,
    type: 'EXPENSE',
    amount: 9990,
    dayOfMonth: 31,
    startDate: '2026-01-01',
    endDate: null,
    active: true,
    includeInProjection: true,
    createdAt: '',
    updatedAt: '',
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('planejamento mensal', () => {
  it('cadastra em centavos, mostra a conta fixa e recalcula ao pausar', async () => {
    const user = userEvent.setup();
    let saved: RecurringTransaction | null = null;
    const fetchMock = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/auth/session') return session();
      if (path === '/api/categories') return json({ categories: [expense, income] });
      if (path === '/api/recurring-transactions' && options?.method === 'POST') {
        saved = { ...fixture(), ...JSON.parse(options.body as string) };
        return json({ recurringTransaction: saved }, 201);
      }
      if (path === '/api/recurring-transactions')
        return json({ recurringTransactions: saved ? [saved] : [] });
      if (path.startsWith('/api/transactions?')) return json({ transactions: [] });
      if (path === '/api/installment-purchases') return json({ purchases: [] });
      if (path === '/api/recurring-transactions/recurring-a' && options?.method === 'PATCH') {
        saved = { ...saved!, ...JSON.parse(options.body as string) };
        return json({ recurringTransaction: saved });
      }
      if (path.startsWith('/api/recurring-transactions/occurrences?')) {
        const month = new URL(path, 'http://localhost').searchParams.get('month')!;
        return json({
          startDate: `${month}-01`,
          endDate: `${month}-28`,
          projectionOnly: false,
          expectedIncome: 0,
          expectedExpense: saved?.active ? 9990 : 0,
          expectedBalance: saved?.active ? -9990 : 0,
          occurrences: saved?.active
            ? [
                {
                  key: `${saved.id}:${month}-28`,
                  recurringId: saved.id,
                  description: saved.description,
                  category: expense,
                  type: 'EXPENSE',
                  amount: 9990,
                  date: `${month}-28`,
                  includeInProjection: true,
                },
              ]
            : [],
        });
      }
      throw new Error(`Requisição inesperada: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    mount('/planning/new');
    await screen.findByRole('option', { name: 'Assinaturas' });
    await user.type(screen.getByLabelText('Descrição'), 'Internet');
    await user.selectOptions(screen.getByLabelText('Categoria'), expense.id);
    await user.type(screen.getByLabelText('Valor por mês'), '99,90');
    await user.clear(screen.getByLabelText('Dia do mês'));
    await user.type(screen.getByLabelText('Dia do mês'), '31');
    await user.clear(screen.getByLabelText('Começar em'));
    await user.type(screen.getByLabelText('Começar em'), '2026-01-01');
    await user.click(screen.getByRole('button', { name: 'Salvar item mensal' }));
    expect(await screen.findByRole('heading', { name: 'Planejamento' })).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST');
    expect(JSON.parse(call![1]!.body as string)).toMatchObject({
      amount: 9990,
      dayOfMonth: 31,
      endDate: null,
      active: true,
      includeInProjection: true,
    });
    expect(new Headers(call![1]!.headers).get('x-csrf-token')).toBe('csrf-a');
    await user.click(screen.getByText('Gerenciar itens mensais'));
    await user.click(await screen.findByRole('button', { name: 'Pausar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Item mensal pausado');
    expect(screen.getByText('Nenhuma despesa fixa neste mês.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ativar' })).toBeInTheDocument();
  });

  it('edita tipo e categoria, remove término e preserva as configurações internas', async () => {
    const user = userEvent.setup();
    const current = { ...fixture(), endDate: '2026-12-31', includeInProjection: false };
    const fetchMock = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/auth/session') return session();
      if (path === '/api/categories') return json({ categories: [expense, income] });
      if (path === '/api/recurring-transactions/recurring-a')
        return json({ recurringTransaction: current });
      if (path === '/api/recurring-transactions') return json({ recurringTransactions: [current] });
      if (path.startsWith('/api/transactions?')) return json({ transactions: [] });
      if (path === '/api/installment-purchases') return json({ purchases: [] });
      if (path.includes('/occurrences?'))
        return json({ expectedIncome: 0, expectedExpense: 0, expectedBalance: 0, occurrences: [] });
      throw new Error(`Requisição inesperada: ${path} ${options?.method}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    mount('/planning/recurring-a/edit');
    await screen.findByDisplayValue('Internet');
    await screen.findByRole('option', { name: 'Assinaturas' });
    await user.selectOptions(screen.getByLabelText('Este item é'), 'INCOME');
    expect(screen.getByLabelText('Categoria')).toHaveValue('');
    await user.selectOptions(screen.getByLabelText('Categoria'), income.id);
    await user.clear(screen.getByLabelText('Repetir até (opcional)'));
    await user.click(screen.getByRole('button', { name: 'Salvar item mensal' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'PATCH')).toBe(true),
    );
    const call = fetchMock.mock.calls.find(([, options]) => options?.method === 'PATCH');
    expect(JSON.parse(call![1]!.body as string)).toMatchObject({
      type: 'INCOME',
      categoryId: income.id,
      endDate: null,
      includeInProjection: false,
    });
  });

  it('pede confirmação antes de excluir e invalida a lista após exclusão', async () => {
    const user = userEvent.setup();
    let deleted = false;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const fetchMock = vi.fn(async (path: string, options?: RequestInit) => {
      if (path === '/api/auth/session') return session();
      if (path === '/api/recurring-transactions/recurring-a' && options?.method === 'DELETE') {
        deleted = true;
        return json(null, 204);
      }
      if (path === '/api/recurring-transactions')
        return json({ recurringTransactions: deleted ? [] : [fixture()] });
      if (path.startsWith('/api/transactions?')) return json({ transactions: [] });
      if (path === '/api/installment-purchases') return json({ purchases: [] });
      if (path.includes('/occurrences?'))
        return json({ expectedIncome: 0, expectedExpense: 0, expectedBalance: 0, occurrences: [] });
      throw new Error(`Requisição inesperada: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    mount('/planning');
    await user.click(await screen.findByText('Gerenciar itens mensais'));
    await user.click(await screen.findByRole('button', { name: 'Excluir' }));
    expect(deleted).toBe(false);
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText('Você ainda não possui itens mensais.')).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Excluir o item mensal'));
  });
});
