import { describe, expect, it } from 'vitest';

import { summarizePurchase } from '../installments/installment.rules';
import { buildSchedule } from '../recurring/recurring.rules';
import type { RecurringTransaction } from '../recurring/recurring.types';
import { buildDashboard } from './dashboard';
import type { FinancialTransaction } from './finance.types';
import { buildProjection, projectedMonths } from './projection';

const home = {
  id: 'home',
  name: 'Moradia',
  type: 'EXPENSE' as const,
  createdAt: '',
  updatedAt: '',
};
const salary = { ...home, id: 'salary', name: 'Salário', type: 'INCOME' as const };

function rule(input: Partial<RecurringTransaction>): RecurringTransaction {
  return {
    id: 'rule',
    description: 'Aluguel',
    categoryId: home.id,
    category: home,
    type: 'EXPENSE',
    amount: 100_000,
    dayOfMonth: 31,
    startDate: '2026-01-01',
    endDate: null,
    active: true,
    includeInProjection: true,
    createdAt: '',
    updatedAt: '',
    ...input,
  };
}

const rules = [
  rule({}),
  rule({ id: 'pay', category: salary, type: 'INCOME', amount: 500_000, dayOfMonth: 5 }),
  rule({ id: 'off', active: false }),
  rule({ id: 'hidden', amount: 700, dayOfMonth: 1, includeInProjection: false }),
];

const purchase = summarizePurchase(
  {
    id: 'phone',
    description: 'Celular',
    categoryId: home.id,
    category: home,
    totalAmount: 10_000,
    installmentCount: 3,
    firstDueDate: '2026-01-31',
    paymentMethod: 'DIRECT',
    // Fora de ordem de propósito: a API não garante a ordem das linhas aninhadas.
    installments: [
      { id: 'p3', number: 3, amount: 3333, dueDate: '2026-03-31', paidAt: null },
      { id: 'p1', number: 1, amount: 3334, dueDate: '2026-01-31', paidAt: '2026-02-10T12:00:00Z' },
      { id: 'p2', number: 2, amount: 3333, dueDate: '2026-02-28', paidAt: null },
    ],
  },
  '2026-03-01',
);

describe('regras financeiras', () => {
  it('ajusta o dia 31 aos meses menores e respeita vigência e projeção', () => {
    const period = { startDate: '2026-02-01', endDate: '2026-04-30', projectionOnly: true };
    const dates = buildSchedule([rule({ endDate: '2026-03-31' })], period).occurrences;
    expect(dates.map((item) => item.date)).toEqual(['2026-02-28', '2026-03-31']);
    const ids = buildSchedule(rules, period).occurrences.map((item) => item.recurringId);
    expect(new Set(ids)).toEqual(new Set(['rule', 'pay']));
  });

  it('resume a compra com parcelas pagas, atrasadas e próximas', () => {
    expect(purchase).toMatchObject({
      paidCount: 1,
      paidAmount: 3334,
      remainingAmount: 6666,
      progressPercent: 33.33,
      finalDueDate: '2026-03-31',
      status: 'OVERDUE',
    });
    expect(purchase.nextInstallment?.id).toBe('p2');
  });

  it('não conta duas vezes a despesa gerada por uma parcela paga', () => {
    const base = { categoryId: home.id, category: home, createdAt: '', updatedAt: '' };
    const transactions: FinancialTransaction[] = [
      {
        ...base,
        id: 't1',
        installmentId: null,
        description: 'Feira',
        type: 'EXPENSE',
        amount: 5000,
        date: '2026-02-03',
      },
      {
        ...base,
        id: 't2',
        installmentId: 'p1',
        description: 'Celular (1/3)',
        type: 'EXPENSE',
        amount: 3334,
        date: '2026-02-10',
      },
    ];
    const period = { startDate: '2026-02-01', endDate: '2026-02-28', projectionOnly: false };
    const summary = buildDashboard(
      '2026-02',
      buildSchedule(rules, period),
      transactions,
      [purchase],
      '2026-03-01',
    );
    expect(summary).toMatchObject({
      income: 500_000,
      // 100.700 fixas + 3.333 em aberto + 5.000 variáveis + 3.334 da parcela paga
      expense: 112_367,
      balance: 387_633,
      committed: 104_033,
      details: { variableExpenses: 5000, installments: 6667 },
      installmentSummary: { overdueInstallments: 1, remainingAmount: 6666 },
    });
    expect(summary.payments.map((item) => item.status)).toContain('OVERDUE');
    expect(summary.payments.map((item) => item.status)).toContain('PAID');
  });

  it('mostra a parcela do cartão como paga sem somá-la às despesas', () => {
    const card = { ...purchase, paymentMethod: 'CREDIT_CARD' as const };
    const period = { startDate: '2026-02-01', endDate: '2026-02-28', projectionOnly: false };
    const summary = buildDashboard('2026-02', buildSchedule([], period), [], [card], '2026-02-15');
    // Só a parcela 2, ainda em aberto; a parcela 1 já está na fatura.
    expect(summary.expense).toBe(3333);
    expect(summary.installmentSummary.paidThisMonth).toBe(3334);
    expect(summary.payments.map((item) => item.status)).toEqual(['PAID', 'PENDING']);
  });

  it('projeta os meses e avisa quando o parcelamento termina', () => {
    const period = { startDate: '2026-03-01', endDate: '2026-04-30', projectionOnly: true };
    const projection = buildProjection(
      projectedMonths('2026-03', 2),
      buildSchedule(rules, period),
      [purchase],
    );
    expect(projection.months.map((item) => item.estimatedAvailable)).toEqual([396_667, 400_000]);
    expect(projection.insights).toMatchObject([{ month: '2026-03', amountReleased: 3333 }]);
  });
});
