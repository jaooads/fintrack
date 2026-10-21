import { z } from 'zod';

import {
  dateInMonth,
  financialDateSchema,
  financialToday,
} from '../../shared/finance/financial-date';
import { CATEGORY_TYPES } from '../categories/entities/category.entity';

const recurringFields = {
  description: z.string().trim().min(2, 'Informe a descrição.').max(120),
  categoryId: z.uuid('Categoria inválida.'),
  type: z.enum(CATEGORY_TYPES),
  amount: z.number().int().positive().max(9_000_000_000_000),
  dayOfMonth: z.number().int().min(1).max(31),
  startDate: financialDateSchema,
  endDate: financialDateSchema.nullable(),
  active: z.boolean(),
  includeInProjection: z.boolean(),
};

export const createRecurringSchema = z
  .object({
    ...recurringFields,
    endDate: recurringFields.endDate.default(null),
    active: recurringFields.active.default(true),
    includeInProjection: recurringFields.includeInProjection.default(true),
  })
  .strict()
  .refine((value) => value.endDate === null || value.endDate >= value.startDate, {
    path: ['endDate'],
    message: 'A data final deve ser igual ou posterior à inicial.',
  });

export const updateRecurringSchema = z
  .object(recurringFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Informe ao menos um campo.');
export const recurringParamsSchema = z.object({ id: z.uuid('Recorrência inválida.') });

const monthSchema = z
  .string()
  .regex(/^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/, 'Informe um mês válido entre 1900 e 9999.');
export const occurrenceQuerySchema = z
  .object({
    month: monthSchema.optional(),
    startDate: financialDateSchema.optional(),
    endDate: financialDateSchema.optional(),
    projectionOnly: z.enum(['true', 'false']).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.month && (value.startDate || value.endDate)) {
      context.addIssue({
        code: 'custom',
        path: ['month'],
        message: 'Escolha um mês ou um período, sem combinar os filtros.',
      });
    }
    if (Boolean(value.startDate) !== Boolean(value.endDate)) {
      context.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'Informe as duas datas do período.',
      });
    }
    if (value.startDate && value.endDate) {
      if (value.startDate > value.endDate) {
        context.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'A data final deve ser igual ou posterior à inicial.',
        });
      }
      if (monthIndex(value.endDate) - monthIndex(value.startDate) >= 24) {
        context.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'Consulte no máximo 24 meses por vez.',
        });
      }
    }
  })
  .transform((value) => {
    const month = value.month ?? financialToday().slice(0, 7);
    return {
      startDate: value.startDate ?? `${month}-01`,
      endDate: value.endDate ?? dateInMonth(month, 31),
      projectionOnly: value.projectionOnly === 'true',
    };
  });

function monthIndex(value: string): number {
  const [year, month] = value.split('-').map(Number);
  return year * 12 + month - 1;
}

export type CreateRecurringInput = z.infer<typeof createRecurringSchema>;
export type UpdateRecurringInput = z.infer<typeof updateRecurringSchema>;
export type OccurrenceQuery = z.infer<typeof occurrenceQuerySchema>;
