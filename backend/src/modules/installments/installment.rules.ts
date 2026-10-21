import { financialToday, monthlyDueDate } from '../../shared/finance/financial-date';
import type { InstallmentPurchase } from './entities/installment-purchase.entity';

export function generateInstallments(totalAmount: number, count: number, firstDueDate: string) {
  const baseAmount = Math.floor(totalAmount / count);
  const extraCents = totalAmount % count;
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    amount: baseAmount + (index < extraCents ? 1 : 0),
    dueDate: monthlyDueDate(firstDueDate, index),
    paidAt: null,
  }));
}

export function summarizePurchase(purchase: InstallmentPurchase, today = financialToday()) {
  const installments = [...purchase.installments]
    .sort((a, b) => a.number - b.number)
    .map((installment) => ({
      ...installment,
      status: installment.paidAt
        ? ('PAID' as const)
        : installment.dueDate < today
          ? ('OVERDUE' as const)
          : ('PENDING' as const),
    }));
  const paid = installments.filter((installment) => installment.paidAt);
  const remaining = installments.filter((installment) => !installment.paidAt);
  const paidAmount = paid.reduce((sum, installment) => sum + installment.amount, 0);
  return {
    ...purchase,
    installments,
    paidCount: paid.length,
    remainingCount: remaining.length,
    paidAmount,
    remainingAmount: purchase.totalAmount - paidAmount,
    progressPercent: Math.round((paid.length / purchase.installmentCount) * 10000) / 100,
    nextInstallment: remaining[0] ?? null,
    finalDueDate: installments.at(-1)!.dueDate,
    status:
      remaining.length === 0
        ? ('PAID' as const)
        : remaining.some((item) => item.status === 'OVERDUE')
          ? ('OVERDUE' as const)
          : ('ACTIVE' as const),
  };
}
