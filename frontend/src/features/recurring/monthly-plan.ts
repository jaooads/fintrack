import type { FinancialTransaction } from '../finance/finance.types';
import type { Installment, InstallmentPurchase } from '../installments/installment.types';
import type { OccurrenceSchedule, RecurringOccurrence } from './recurring.types';

export type PlannedInstallment = Installment & {
  purchaseId: string;
  purchaseDescription: string;
  categoryName: string;
};

export type MonthlyPlan = {
  monthlyIncome: RecurringOccurrence[];
  extraIncome: FinancialTransaction[];
  fixedExpenses: RecurringOccurrence[];
  variableExpenses: FinancialTransaction[];
  installments: PlannedInstallment[];
  income: number;
  fixed: number;
  variable: number;
  installmentTotal: number;
  expenses: number;
  available: number;
};

export function buildMonthlyPlan(
  month: string,
  schedule: OccurrenceSchedule,
  transactions: FinancialTransaction[],
  purchases: InstallmentPurchase[],
): MonthlyPlan {
  const monthlyIncome = schedule.occurrences.filter((item) => item.type === 'INCOME');
  const fixedExpenses = schedule.occurrences.filter((item) => item.type === 'EXPENSE');
  const extraIncome = transactions.filter((item) => item.type === 'INCOME');
  const variableExpenses = transactions.filter(
    (item) => item.type === 'EXPENSE' && item.installmentId === null,
  );
  const installments = purchases.flatMap((purchase) =>
    purchase.installments
      .filter(
        (installment) =>
          installment.dueDate.startsWith(`${month}-`) &&
          (purchase.paymentMethod === 'DIRECT' || !installment.paidAt),
      )
      .map((installment) => ({
        ...installment,
        purchaseId: purchase.id,
        purchaseDescription: purchase.description,
        categoryName: purchase.category.name,
      })),
  );

  const income = sum(monthlyIncome) + sum(extraIncome);
  const fixed = sum(fixedExpenses);
  const variable = sum(variableExpenses);
  const installmentTotal = sum(installments);
  const expenses = fixed + variable + installmentTotal;

  return {
    monthlyIncome,
    extraIncome,
    fixedExpenses,
    variableExpenses,
    installments,
    income,
    fixed,
    variable,
    installmentTotal,
    expenses,
    available: income - expenses,
  };
}

function sum(items: { amount: number }[]): number {
  return items.reduce((total, item) => total + item.amount, 0);
}
