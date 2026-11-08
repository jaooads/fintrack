import { describe, expect, it } from 'vitest';

import {
  generateInstallments,
  summarizePurchase,
} from '../src/modules/installments/installment.rules';
import { createPurchaseSchema } from '../src/modules/installments/installment.schemas';
import { InstallmentPurchase } from '../src/modules/installments/entities/installment-purchase.entity';
import { Installment } from '../src/modules/installments/entities/installment.entity';
import { financialToday } from '../src/shared/finance/financial-date';

describe('regras de parcelamentos', () => {
  it('distribui os centavos extras nas primeiras parcelas', () => {
    expect(generateInstallments(10_000, 3, '2026-01-10').map((item) => item.amount)).toEqual([
      3334, 3333, 3333,
    ]);
    expect(generateInstallments(10_001, 3, '2026-01-10').map((item) => item.amount)).toEqual([
      3334, 3334, 3333,
    ]);
  });

  it('preserva a soma exata e a diferença máxima de um centavo em até 360 parcelas', () => {
    for (const total of [360, 1_001, 100_000, 9_000_000_000_000]) {
      for (const count of [1, 2, 3, 12, 360]) {
        const amounts = generateInstallments(total, count, '2026-01-31').map((item) => item.amount);
        expect(amounts.reduce((sum, amount) => sum + amount, 0)).toBe(total);
        expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(1);
        expect(amounts.every((amount) => Number.isSafeInteger(amount) && amount > 0)).toBe(true);
      }
    }
  });

  it('mantém o dia original após fevereiro e atravessa anos bissextos', () => {
    expect(generateInstallments(400, 4, '2026-01-31').map((item) => item.dueDate)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(generateInstallments(300, 3, '2027-12-30').map((item) => item.dueDate)).toEqual([
      '2027-12-30',
      '2028-01-30',
      '2028-02-29',
    ]);
  });

  it('calcula pago, restante, próxima parcela e atraso sem depender de contadores salvos', () => {
    const purchase: InstallmentPurchase = Object.assign(new InstallmentPurchase(), {
      totalAmount: 10_000,
      installmentCount: 3,
      installments: generateInstallments(10_000, 3, '2026-01-31').map((item) =>
        Object.assign(new Installment(), item),
      ),
    });
    purchase.installments[0].paidAt = new Date('2026-01-31T15:00:00Z');
    const summary = summarizePurchase(purchase, '2026-03-01');
    expect(summary).toMatchObject({
      paidCount: 1,
      remainingCount: 2,
      paidAmount: 3334,
      remainingAmount: 6666,
      progressPercent: 33.33,
      status: 'OVERDUE',
      finalDueDate: '2026-03-31',
    });
    expect(summary.nextInstallment).toMatchObject({ number: 2, status: 'OVERDUE' });
    expect(summarizePurchase(purchase, '2026-02-28').nextInstallment?.status).toBe('PENDING');
    purchase.installments.forEach((item) => {
      item.paidAt = new Date();
    });
    expect(summarizePurchase(purchase)).toMatchObject({
      status: 'PAID',
      remainingAmount: 0,
      progressPercent: 100,
      nextInstallment: null,
    });
  });

  it('usa o dia de São Paulo em vez da virada UTC', () => {
    expect(financialToday(new Date('2026-10-20T01:30:00Z'))).toBe('2026-10-19');
    expect(financialToday(new Date('2026-10-20T03:00:00Z'))).toBe('2026-10-20');
  });

  it('rejeita parcelas de zero centavos, datas inválidas e cronogramas fora do limite', () => {
    const valid = {
      description: 'Curso',
      categoryId: '6c2fb899-4dfa-4cda-8ce3-98233b64a299',
      totalAmount: 100,
      installmentCount: 3,
      firstDueDate: '2026-01-31',
    };
    expect(createPurchaseSchema.parse(valid).paidInstallments).toBe(0);
    for (const override of [
      { totalAmount: 2 },
      { totalAmount: 39.9 },
      { installmentCount: 361 },
      { paidInstallments: -1 },
      { paidInstallments: 4 },
      { firstDueDate: '2026-02-30' },
      { firstDueDate: '9999-12-31' },
    ]) {
      expect(createPurchaseSchema.safeParse({ ...valid, ...override }).success).toBe(false);
    }
  });
});
