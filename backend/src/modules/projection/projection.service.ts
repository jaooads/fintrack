import type { DataSource } from 'typeorm';

import { AppError } from '../../shared/errors/app-error';
import { addFinancialMonths, dateInMonth } from '../../shared/finance/financial-date';
import { InstallmentPurchase } from '../installments/entities/installment-purchase.entity';
import { RecurringService } from '../recurring/recurring.service';
import type { ProjectionQuery } from './projection.schemas';

export type ProjectionMonth = {
  month: string;
  expectedIncome: number;
  recurringExpenses: number;
  installments: number;
  totalCommitted: number;
  estimatedAvailable: number;
};

export type ProjectionInsight = {
  type: 'INSTALLMENT_ENDS';
  month: string;
  purchaseId: string;
  description: string;
  amountReleased: number;
};

export type FinancialProjection = {
  startMonth: string;
  endMonth: string;
  months: ProjectionMonth[];
  insights: ProjectionInsight[];
};

export class ProjectionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly recurringService = new RecurringService(dataSource),
  ) {}

  async calculate(userId: string, query: ProjectionQuery): Promise<FinancialProjection> {
    const projectedMonths = Array.from({ length: query.months }, (_, index) =>
      addFinancialMonths(query.startMonth, index),
    );
    const endMonth = projectedMonths.at(-1)!;
    const [schedule, purchases] = await Promise.all([
      this.recurringService.occurrences(userId, {
        startDate: `${query.startMonth}-01`,
        endDate: dateInMonth(endMonth, 31),
        projectionOnly: true,
      }),
      this.dataSource.getRepository(InstallmentPurchase).find({
        where: { userId },
        relations: { installments: true },
      }),
    ]);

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
        if (month < query.startMonth || month > endMonth) continue;
        installmentTotals.set(
          month,
          safeSum([installmentTotals.get(month) ?? 0, installment.amount]),
        );
      }
    }

    const months = projectedMonths.map((month) => {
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
      .flatMap((purchase): ProjectionInsight[] => {
        const unpaid = purchase.installments
          .filter((installment) => !installment.paidAt)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        const finalInstallment = unpaid.at(-1);
        if (!finalInstallment) return [];
        const month = finalInstallment.dueDate.slice(0, 7);
        if (month < query.startMonth || month > endMonth) return [];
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

    return { startMonth: query.startMonth, endMonth, months, insights };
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
        'O total projetado excede o limite suportado.',
      );
    }
  }
  return total;
}
