import { addFinancialMonths, safeSum } from '../../utils/financial-date';
import type { InstallmentPurchase } from '../installments/installment.types';
import type { OccurrenceSchedule } from '../recurring/recurring.types';
import type { FinancialProjection } from './finance.types';

export function projectedMonths(startMonth: string, months: number): string[] {
  return Array.from({ length: months }, (_, index) => addFinancialMonths(startMonth, index));
}

export function buildProjection(
  monthKeys: string[],
  schedule: OccurrenceSchedule,
  purchases: InstallmentPurchase[],
): FinancialProjection {
  const startMonth = monthKeys[0];
  const endMonth = monthKeys.at(-1)!;
  const occurrencesByMonth = new Map<string, typeof schedule.occurrences>();
  for (const occurrence of schedule.occurrences) {
    const month = occurrence.date.slice(0, 7);
    const current = occurrencesByMonth.get(month) ?? [];
    current.push(occurrence);
    occurrencesByMonth.set(month, current);
  }

  const installmentTotals = new Map<string, number>();
  for (const purchase of purchases) {
    for (const installment of purchase.installments) {
      if (installment.paidAt) continue;
      const month = installment.dueDate.slice(0, 7);
      if (month < startMonth || month > endMonth) continue;
      installmentTotals.set(
        month,
        safeSum([installmentTotals.get(month) ?? 0, installment.amount]),
      );
    }
  }

  const months = monthKeys.map((month) => {
    const occurrences = occurrencesByMonth.get(month) ?? [];
    const expectedIncome = safeSum(
      occurrences.filter((item) => item.type === 'INCOME').map((item) => item.amount),
    );
    const recurringExpenses = safeSum(
      occurrences.filter((item) => item.type === 'EXPENSE').map((item) => item.amount),
    );
    const installments = installmentTotals.get(month) ?? 0;
    const totalCommitted = safeSum([recurringExpenses, installments]);
    return {
      month,
      expectedIncome,
      recurringExpenses,
      installments,
      totalCommitted,
      estimatedAvailable: expectedIncome - totalCommitted,
    };
  });

  const insights = purchases
    .flatMap((purchase): FinancialProjection['insights'] => {
      const unpaid = purchase.installments
        .filter((installment) => !installment.paidAt)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const finalInstallment = unpaid.at(-1);
      if (!finalInstallment) return [];
      const month = finalInstallment.dueDate.slice(0, 7);
      if (month < startMonth || month > endMonth) return [];
      return [
        {
          type: 'INSTALLMENT_ENDS',
          month,
          purchaseId: purchase.id,
          description: purchase.description,
          amountReleased: finalInstallment.amount,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.month.localeCompare(b.month) ||
        a.description.localeCompare(b.description, 'pt-BR') ||
        a.purchaseId.localeCompare(b.purchaseId),
    );

  return { startMonth, endMonth, months, insights };
}
