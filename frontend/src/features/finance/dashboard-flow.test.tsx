import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { AppProviders } from '../../app/providers';
import * as financeService from './finance.service';

vi.mock(import('../auth/auth.service'), async (importOriginal) => ({
  ...(await importOriginal()),
  getSession: async () => ({ user: { id: 'a', name: 'Ana', email: 'ana@example.com' } }),
  onSessionUserChange: () => () => {},
}));
vi.mock('./finance.service');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('dashboard financeiro', () => {
  it('mostra disponibilidade, composição, categorias e compromissos sem poluir a tela', async () => {
    vi.mocked(financeService.getDashboard).mockResolvedValue(dashboardFixture());
    vi.mocked(financeService.getProjection).mockResolvedValue(projectionFixture());

    render(
      <MemoryRouter initialEntries={['/dashboard?month=2026-10']}>
        <AppProviders>
          <App />
        </AppProviders>
      </MemoryRouter>,
    );

    await vi.waitFor(() => expect(financeService.getProjection).toHaveBeenCalledWith('2026-11', 6));
    expect(financeService.getDashboard).toHaveBeenCalledWith('2026-10');
    const summary = await screen.findByRole('region', { name: 'Resumo financeiro' });
    expect(screen.getByRole('heading', { name: 'Outubro de 2026' })).toBeInTheDocument();
    expect(within(summary).getByText('Disponível no mês')).toBeInTheDocument();
    expect(within(summary).getByText(/448,20/)).toBeInTheDocument();
    expect(screen.getByText('Para onde foi o dinheiro')).toBeInTheDocument();
    expect(screen.getByText('Investimentos')).toBeInTheDocument();
    expect(screen.getByText('Celular (1/10)')).toBeInTheDocument();
    expect(screen.getByText('Pendente')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.800,00')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Quando as contas vão aliviar?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Celular.*termina.*200,00 por mês/ })).toHaveAttribute(
      'href',
      '/installments/purchase-a',
    );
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

function projectionFixture() {
  const months = ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'].map(
    (month, index) => ({
      month,
      expectedIncome: 620_000,
      recurringExpenses: 107_200,
      installments: index < 2 ? 20_000 : 0,
      totalCommitted: index < 2 ? 127_200 : 107_200,
      estimatedAvailable: index < 2 ? 492_800 : 512_800,
    }),
  );
  return {
    startMonth: '2026-11',
    endMonth: '2027-04',
    months,
    insights: [
      {
        type: 'INSTALLMENT_ENDS' as const,
        month: '2026-12',
        purchaseId: 'purchase-a',
        description: 'Celular',
        amountReleased: 20_000,
      },
    ],
  };
}
