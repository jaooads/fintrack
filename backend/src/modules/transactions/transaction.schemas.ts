import { z } from 'zod';

import { TRANSACTION_TYPES } from './entities/financial-transaction.entity';

const descriptionSchema = z
  .string()
  .trim()
  .min(2, 'A descrição deve possuir pelo menos 2 caracteres.')
  .max(120, 'A descrição deve possuir no máximo 120 caracteres.');

const amountSchema = z
  .number({ error: 'Informe um valor válido em centavos.' })
  .int('O valor deve ser um número inteiro de centavos.')
  .positive('O valor deve ser maior que zero.')
  .max(9_000_000_000_000, 'O valor informado é muito alto.');

const financialDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data no formato AAAA-MM-DD.')
  .refine(isValidFinancialDate, 'Informe uma data válida.');

export const createTransactionSchema = z
  .object({
    categoryId: z.uuid('Categoria inválida.'),
    description: descriptionSchema,
    type: z.enum(TRANSACTION_TYPES, { error: 'Informe um tipo de lançamento válido.' }),
    amount: amountSchema,
    date: financialDateSchema,
  })
  .strict();

export const updateTransactionSchema = z
  .object({
    categoryId: z.uuid('Categoria inválida.').optional(),
    description: descriptionSchema.optional(),
    type: z.enum(TRANSACTION_TYPES, { error: 'Informe um tipo de lançamento válido.' }).optional(),
    amount: amountSchema.optional(),
    date: financialDateSchema.optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, 'Informe ao menos um campo.');

export const transactionParamsSchema = z.object({
  id: z.uuid('Lançamento inválido.'),
});

export const transactionListQuerySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido.')
      .optional(),
    year: z
      .string()
      .regex(/^\d{4}$/, 'Ano inválido.')
      .optional(),
    startDate: financialDateSchema.optional(),
    endDate: financialDateSchema.optional(),
    type: z.enum(TRANSACTION_TYPES, { error: 'Tipo inválido.' }).optional(),
    categoryId: z.uuid('Categoria inválida.').optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.month && (input.year || input.startDate || input.endDate)) {
      context.addIssue({
        code: 'custom',
        path: ['month'],
        message: 'Use mês, ano ou período de datas separadamente.',
      });
    }

    if (input.year && (input.startDate || input.endDate)) {
      context.addIssue({
        code: 'custom',
        path: ['year'],
        message: 'Use ano ou período de datas separadamente.',
      });
    }

    if (input.startDate && input.endDate && input.startDate > input.endDate) {
      context.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'A data final deve ser igual ou posterior à data inicial.',
      });
    }
  });

export const dashboardQuerySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido.')
      .optional(),
  })
  .strict();

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;

function isValidFinancialDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}
