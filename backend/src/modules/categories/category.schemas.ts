import { z } from 'zod';

import { CATEGORY_TYPES } from './entities/category.entity';

const categoryNameSchema = z
  .string()
  .trim()
  .min(2, 'O nome deve possuir pelo menos 2 caracteres.')
  .max(60, 'O nome deve possuir no máximo 60 caracteres.');

export const createCategorySchema = z
  .object({
    name: categoryNameSchema,
    type: z.enum(CATEGORY_TYPES, { error: 'Informe um tipo de categoria válido.' }),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: categoryNameSchema.optional(),
    type: z.enum(CATEGORY_TYPES, { error: 'Informe um tipo de categoria válido.' }).optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, 'Informe ao menos um campo.');

export const categoryParamsSchema = z.object({
  id: z.uuid('Categoria inválida.'),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
