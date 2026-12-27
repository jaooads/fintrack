import { financialToday } from '../../utils/financial-date';
import type { Installment, InstallmentPurchase, PurchaseInput } from './installment.types';

export type PurchaseRow = Omit<PurchaseInput, 'paidInstallments'> &
  Pick<InstallmentPurchase, 'id' | 'category'> & {
    installments: Array<Omit<Installment, 'status'>>;
  };

export function summarizePurchase(
  purchase: PurchaseRow,
  today = financialToday(),
): InstallmentPurchase {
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
