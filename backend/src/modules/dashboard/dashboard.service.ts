import type { DataSource } from 'typeorm';

import { AppError } from '../../shared/errors/app-error';
import { dateInMonth, financialToday } from '../../shared/finance/financial-date';
import { InstallmentPurchase } from '../installments/entities/installment-purchase.entity';
import { RecurringService } from '../recurring/recurring.service';
import type { FinancialTransaction } from '../transactions/entities/financial-transaction.entity';
import { TransactionService } from '../transactions/transaction.service';

export type DashboardPayment = {
  key: string;
  resourceId: string;
  description: string;
  category: string;
  amount: number;
  date: string;
  source: 'MONTHLY' | 'INSTALLMENT';
  status: 'EXPECTED' | 'PENDING' | 'PAID' | 'OVERDUE';
};

export type DashboardSummary = {
  month: string;
  income: number;
  expense: number;
  balance: number;
  committed: number;
  invested: number;
  details: {
    monthlyIncome: number;
    registeredIncome: number;
    fixedExpenses: number;
    variableExpenses: number;
    installments: number;
  };
  categories: Array<{
    categoryId: string;
    name: string;
    amount: number;
    percentage: number;
  }>;
  payments: DashboardPayment[];
  installmentSummary: {
    activePurchases: number;
    overdueInstallments: number;
    remainingAmount: number;
    dueThisMonth: number;
    paidThisMonth: number;
  };
  recentTransactions: FinancialTransaction[];
};

export class DashboardService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly transactionService = new TransactionService(dataSource),
    private readonly recurringService = new RecurringService(dataSource),
  ) {}

  async getMonthlySummary(userId: string, requestedMonth?: string): Promise<DashboardSummary> {
    const month = requestedMonth ?? financialToday().slice(0, 7);
    const startDate = `${month}-01`;
    const endDate = dateInMonth(month, 31);
    const [schedule, transactions, purchases] = await Promise.all([
      this.recurringService.occurrences(userId, {
        startDate,
        endDate,
        projectionOnly: false,
      }),
      this.transactionService.list(userId, { month }),
      this.dataSource.getRepository(InstallmentPurchase).find({
        where: { userId },
        relations: { category: true, installments: true },
      }),
    ]);

    const registeredIncome = safeSum(
      transactions.filter((item) => item.type === 'INCOME').map((item) => item.amount),
    );
    const variableTransactions = transactions.filter(
      (item) => item.type === 'EXPENSE' && item.installmentId === null,
    );
    const installmentTransactions = transactions.filter(
      (item) => item.type === 'EXPENSE' && item.installmentId !== null,
    );
    const variableExpenses = safeSum(variableTransactions.map((item) => item.amount));
    const monthlyIncome = schedule.expectedIncome;
    const fixedExpenses = schedule.expectedExpense;
    const dueInstallments = purchases.flatMap((purchase) =>
      purchase.installments
        .filter((installment) => installment.dueDate.startsWith(`${month}-`))
        .map((installment) => ({ installment, purchase })),
    );
    const unpaidDueInstallments = dueInstallments.filter(({ installment }) => !installment.paidAt);
    const unpaidDueTotal = safeSum(
      unpaidDueInstallments.map(({ installment }) => installment.amount),
    );
    const installmentPayments = safeSum(installmentTransactions.map((item) => item.amount));
    const paidCardInstallments = purchases.flatMap((purchase) =>
      purchase.paymentMethod === 'CREDIT_CARD'
        ? purchase.installments
            .filter(
              (installment) =>
                installment.paidAt && financialToday(installment.paidAt).startsWith(`${month}-`),
            )
            .map((installment) => ({
              installment,
              purchase,
              paymentDate: financialToday(installment.paidAt!),
            }))
        : [],
    );
    const installmentTotal = safeSum([unpaidDueTotal, installmentPayments]);
    const income = safeSum([monthlyIncome, registeredIncome]);
    const committed = safeSum([fixedExpenses, unpaidDueTotal]);
    const expense = safeSum([committed, variableExpenses, installmentPayments]);
    const balance = income - expense;

    const categoryTotals = new Map<string, { categoryId: string; name: string; amount: number }>();
    const addCategory = (categoryId: string, name: string, amount: number) => {
      const current = categoryTotals.get(categoryId);
      categoryTotals.set(categoryId, {
        categoryId,
        name,
        amount: safeSum([current?.amount ?? 0, amount]),
      });
    };
    for (const item of schedule.occurrences) {
      if (item.type === 'EXPENSE') addCategory(item.category.id, item.category.name, item.amount);
    }
    for (const item of variableTransactions) {
      addCategory(item.category.id, item.category.name, item.amount);
    }
    for (const item of installmentTransactions) {
      addCategory(item.category.id, item.category.name, item.amount);
    }
    for (const { installment, purchase } of unpaidDueInstallments) {
      addCategory(purchase.category.id, purchase.category.name, installment.amount);
    }
    const categories = [...categoryTotals.values()]
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pt-BR'))
      .map((item) => ({
        ...item,
        percentage: expense === 0 ? 0 : Math.round((item.amount / expense) * 10_000) / 100,
      }));
    const invested = safeSum(
      categories
        .filter((item) => item.name.toLocaleLowerCase('pt-BR') === 'investimentos')
        .map((item) => item.amount),
    );

    const today = financialToday();
    const installmentOwners = new Map(
      purchases.flatMap((purchase) =>
        purchase.installments.map((installment) => [installment.id, { installment, purchase }]),
      ),
    );
    const payments: DashboardPayment[] = [
      ...schedule.occurrences
        .filter((item) => item.type === 'EXPENSE')
        .map((item) => ({
          key: item.key,
          resourceId: item.recurringId,
          description: item.description,
          category: item.category.name,
          amount: item.amount,
          date: item.date,
          source: 'MONTHLY' as const,
          status: 'EXPECTED' as const,
        })),
      ...unpaidDueInstallments.map(({ installment, purchase }) => ({
        key: installment.id,
        resourceId: purchase.id,
        description: `${purchase.description} (${installment.number}/${purchase.installmentCount})`,
        category: purchase.category.name,
        amount: installment.amount,
        date: installment.dueDate,
        source: 'INSTALLMENT' as const,
        status: installment.dueDate < today ? ('OVERDUE' as const) : ('PENDING' as const),
      })),
      ...installmentTransactions.map((transaction) => {
        const owner = installmentOwners.get(transaction.installmentId!);
        return {
          key: transaction.id,
          resourceId: owner?.purchase.id ?? '',
          description: transaction.description,
          category: transaction.category.name,
          amount: transaction.amount,
          date: transaction.date,
          source: 'INSTALLMENT' as const,
          status: 'PAID' as const,
        };
      }),
      ...paidCardInstallments.map(({ installment, purchase, paymentDate }) => ({
        key: installment.id,
        resourceId: purchase.id,
        description: `${purchase.description} (${installment.number}/${purchase.installmentCount})`,
        category: purchase.category.name,
        amount: installment.amount,
        date: paymentDate,
        source: 'INSTALLMENT' as const,
        status: 'PAID' as const,
      })),
    ]
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.description.localeCompare(b.description, 'pt-BR') ||
          a.key.localeCompare(b.key),
      )
      .slice(0, 8);

    const unpaidInstallments = purchases.flatMap((purchase) =>
      purchase.installments.filter((installment) => !installment.paidAt),
    );
    const installmentSummary = {
      activePurchases: purchases.filter((purchase) =>
        purchase.installments.some((installment) => !installment.paidAt),
      ).length,
      overdueInstallments: unpaidInstallments.filter((installment) => installment.dueDate < today)
        .length,
      remainingAmount: safeSum(unpaidInstallments.map((installment) => installment.amount)),
      dueThisMonth: safeSum(dueInstallments.map(({ installment }) => installment.amount)),
      paidThisMonth: safeSum([
        installmentPayments,
        ...paidCardInstallments.map(({ installment }) => installment.amount),
      ]),
    };

    return {
      month,
      income,
      expense,
      balance,
      committed,
      invested,
      details: {
        monthlyIncome,
        registeredIncome,
        fixedExpenses,
        variableExpenses,
        installments: installmentTotal,
      },
      categories,
      payments,
      installmentSummary,
      recentTransactions: transactions.slice(0, 5),
    };
  }
}

function safeSum(values: number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
    if (!Number.isSafeInteger(total)) {
      throw new AppError(
        422,
        'TOTAL_EXCEEDS_SAFE_RANGE',
        'O total do mês excede o limite suportado.',
      );
    }
  }
  return total;
}
