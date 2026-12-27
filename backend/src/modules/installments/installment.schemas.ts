import { z } from 'zod';

import { financialDateSchema, monthlyDueDate } from '../../shared/finance/financial-date';
import { INSTALLMENT_PAYMENT_METHODS } from './entities/installment-purchase.entity';

const purchaseFields = {
  description: z.string().trim().min(2, 'Informe a descrição.').max(100),
  categoryId: z.uuid('Categoria inválida.'),
  totalAmount: z.number().int().positive().max(9_000_000_000_000),
  installmentCount: z.number().int().min(1).max(360),
  firstDueDate: financialDateSchema,
  paymentMethod: z.enum(INSTALLMENT_PAYMENT_METHODS, {
    error: 'Informe como as parcelas são pagas.',
  }),
};

function validatePurchaseSchedule(
  input: { totalAmount: number; installmentCount: number; firstDueDate: string },
  context: z.RefinementCtx,
) {
  if (input.totalAmount < input.installmentCount) {
    context.addIssue({
      code: 'custom',
      path: ['totalAmount'],
      message: 'Cada parcela deve ter pelo menos um centavo.',
    });
  }
  if (monthlyDueDate(input.firstDueDate, input.installmentCount - 1).length !== 10) {
    context.addIssue({
      code: 'custom',
      path: ['firstDueDate'],
      message: 'A última parcela deve vencer até 9999.',
    });
  }
}

export const createPurchaseSchema = z
  .object({
    ...purchaseFields,
    paymentMethod: purchaseFields.paymentMethod.default('DIRECT'),
    paidInstallments: z.number().int().min(0).max(360).default(0),
  })
  .strict()
  .superRefine((input, context) => {
    validatePurchaseSchedule(input, context);
    if (input.paidInstallments > input.installmentCount) {
      context.addIssue({
        code: 'custom',
        path: ['paidInstallments'],
        message: 'As parcelas pagas não podem superar o total de parcelas.',
      });
    }
  });
export const updatePurchaseSchema = z
  .object(purchaseFields)
  .partial()
  .strict()
  .refine((input) => Object.keys(input).length > 0, 'Informe ao menos um campo.');
export const installmentParamsSchema = z.object({ id: z.uuid('Identificador inválido.') });
export const emptyMutationSchema = z.object({}).strict();

export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
export type UpdatePurchaseInput = z.infer<typeof updatePurchaseSchema>;
