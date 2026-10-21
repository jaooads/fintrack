import { z } from 'zod';

import { addFinancialMonths, financialToday } from '../../shared/finance/financial-date';

const monthSchema = z
  .string()
  .regex(/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/, 'Informe um mês válido entre 1900 e 9999.');

export const projectionQuerySchema = z
  .object({
    startMonth: monthSchema.optional(),
    months: z.coerce
      .number({ error: 'Informe uma quantidade de meses válida.' })
      .int()
      .min(1)
      .max(24)
      .default(6),
  })
  .strict()
  .superRefine((value, context) => {
    const startMonth = value.startMonth ?? addFinancialMonths(financialToday().slice(0, 7), 1);
    const [year, month] = startMonth.split('-').map(Number);
    const finalMonthIndex = year * 12 + month - 1 + value.months - 1;
    if (finalMonthIndex > 9999 * 12 + 11) {
      context.addIssue({
        code: 'custom',
        path: ['months'],
        message: 'O período projetado deve terminar até dezembro de 9999.',
      });
    }
  })
  .transform((value) => ({
    startMonth: value.startMonth ?? addFinancialMonths(financialToday().slice(0, 7), 1),
    months: value.months,
  }));

export type ProjectionQuery = z.infer<typeof projectionQuerySchema>;
