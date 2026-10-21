import { describe, expect, it } from 'vitest';

import type { FinancialTransaction } from '../finance/finance.types';
import type { InstallmentPurchase } from '../installments/installment.types';
import type { OccurrenceSchedule } from './recurring.types';
import { buildMonthlyPlan } from './monthly-plan';

const category = {
  id: 'category-a',
  name: 'Casa',
  type: 'EXPENSE' as const,
  createdAt: '',
  updatedAt: '',
};

describe('planejamento mensal', () => {
  it('separa renda, fixas, variáveis e parcelas sem contar a parcela duas vezes', () => {
    const schedule: OccurrenceSchedule = {
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      projectionOnly: false,
      expectedIncome: 300_000,
      expectedExpense: 100_000,
      expectedBalance: 200_000,
      occurrences: [
        {
          key: 'salary',
          recurringId: 'salary',
          description: 'Salário',
          type: 'INCOME',
          amount: 300_000,
          date: '2026-10-05',
          category: { ...category, type: 'INCOME' },
          includeInProjection: true,
        },
        {
          key: 'rent',
          recurringId: 'rent',
          description: 'Aluguel',
          type: 'EXPENSE',
          amount: 100_000,
          date: '2026-10-10',
          category,
          includeInProjection: true,
        },
      ],
    };
    const transactions = [
      transaction('extra', 'INCOME', 20_000, null),
      transaction('market', 'EXPENSE', 15_000, null),
      transaction('paid-installment', 'EXPENSE', 25_000, 'installment-a'),
    ];
    const purchases = [purchase('2026-10-20', 25_000), purchase('2026-11-20', 99_000)];

    const result = buildMonthlyPlan('2026-10', schedule, transactions, purchases);

    expect(result.income).toBe(320_000);
    expect(result.fixed).toBe(100_000);
    expect(result.variable).toBe(15_000);
    expect(result.installmentTotal).toBe(25_000);
    expect(result.expenses).toBe(140_000);
    expect(result.available).toBe(180_000);
    expect(result.variableExpenses.map((item) => item.id)).toEqual(['market']);
    expect(result.installments).toHaveLength(1);
  });
});

function transaction(
  id: string,
  type: FinancialTransaction['type'],
  amount: number,
  installmentId: string | null,
): FinancialTransaction {
  return {
    id,
    installmentId,
    categoryId: category.id,
    description: id,
    type,
    amount,
    date: '2026-10-15',
    category: { ...category, type },
    createdAt: '',
    updatedAt: '',
  };
}

function purchase(dueDate: string, amount: number): InstallmentPurchase {
  return {
    id: dueDate,
    categoryId: category.id,
    category,
    description: 'Notebook',
    totalAmount: amount,
    installmentCount: 1,
    firstDueDate: dueDate,
    installments: [{ id: dueDate, number: 1, amount, dueDate, paidAt: null, status: 'PENDING' }],
    paidCount: 0,
    remainingCount: 1,
    paidAmount: 0,
    remainingAmount: amount,
    progressPercent: 0,
    nextInstallment: null,
    finalDueDate: dueDate,
    status: 'ACTIVE',
  };
}
