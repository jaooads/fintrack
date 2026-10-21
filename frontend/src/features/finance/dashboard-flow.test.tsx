import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { AppProviders } from '../../app/providers';

function json(body: unknown) {
  return { ok: true, status: 200, json: async () => structuredClone(body) };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('dashboard financeiro', () => {
  it('mostra disponibilidade, composição, categorias e compromissos sem poluir a tela', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path === '/api/auth/session') {
        return json({
          user: { id: 'user-a', name: 'Ana', email: 'ana@example.com' },
          csrfToken: 'csrf-a',
        });
      }
      if (path === '/api/dashboard?month=2026-10') return json(dashboardFixture());
      throw new Error(`Requisição inesperada: ${path}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/dashboard?month=2026-10']}>
        <AppProviders>
          <App />
        </AppProviders>
      </MemoryRouter>,
    );

    const summary = await screen.findByRole('region', { name: 'Resumo financeiro' });
    expect(screen.getByRole('heading', { name: 'Outubro de 2026' })).toBeInTheDocument();
    expect(within(summary).getByText('Disponível no mês')).toBeInTheDocument();
    expect(within(summary).getByText(/448,20/)).toBeInTheDocument();
    expect(screen.getByText('Para onde foi o dinheiro')).toBeInTheDocument();
    expect(screen.getByText('Investimentos')).toBeInTheDocument();
    expect(screen.getByText('Celular (1/10)')).toBeInTheDocument();
    expect(screen.getByText('Pendente')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.800,00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver detalhes do planejamento/ })).toHaveAttribute(
      'href',
      '/planning?month=2026-10',
    );
  });
});

function dashboardFixture() {
  const category = {
    id: 'salary-category',
    name: 'Salário',
    type: 'INCOME' as const,
    createdAt: '',
    updatedAt: '',
  };
  return {
    month: '2026-10',
    income: 450_000,
    expense: 405_180,
    balance: 44_820,
    committed: 239_200,
    invested: 141_400,
    details: {
      monthlyIncome: 0,
      registeredIncome: 450_000,
      fixedExpenses: 219_200,
      variableExpenses: 165_980,
      installments: 20_000,
    },
    categories: [
      { categoryId: 'investments', name: 'Investimentos', amount: 141_400, percentage: 34.9 },
      { categoryId: 'home', name: 'Moradia', amount: 100_000, percentage: 24.68 },
    ],
    payments: [
      {
        key: 'installment-a',
        resourceId: 'purchase-a',
        description: 'Celular (1/10)',
        category: 'Cartão',
        amount: 20_000,
        date: '2026-10-19',
        source: 'INSTALLMENT' as const,
        status: 'PENDING' as const,
      },
    ],
    installmentSummary: {
      activePurchases: 1,
      overdueInstallments: 0,
      remainingAmount: 180_000,
      dueThisMonth: 20_000,
      paidThisMonth: 0,
    },
    recentTransactions: [
      {
        id: 'salary-a',
        installmentId: null,
        categoryId: category.id,
        description: 'Salário',
        type: 'INCOME' as const,
        amount: 450_000,
        date: '2026-10-19',
        category,
        createdAt: '',
        updatedAt: '',
      },
    ],
  };
}
