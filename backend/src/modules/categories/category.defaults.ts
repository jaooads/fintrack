import type { EntityManager } from 'typeorm';

import { Category, type CategoryType } from './entities/category.entity';

const DEFAULT_CATEGORIES: ReadonlyArray<{ name: string; type: CategoryType }> = [
  { name: 'Salário', type: 'INCOME' },
  { name: 'Freelance', type: 'INCOME' },
  { name: 'Outros', type: 'INCOME' },
  { name: 'Alimentação', type: 'EXPENSE' },
  { name: 'Transporte', type: 'EXPENSE' },
  { name: 'Moradia', type: 'EXPENSE' },
  { name: 'Educação', type: 'EXPENSE' },
  { name: 'Lazer', type: 'EXPENSE' },
  { name: 'Saúde', type: 'EXPENSE' },
  { name: 'Assinaturas', type: 'EXPENSE' },
  { name: 'Eletrônicos', type: 'EXPENSE' },
  { name: 'Outros', type: 'EXPENSE' },
];

export async function createDefaultCategories(
  manager: EntityManager,
  userId: string,
): Promise<void> {
  const categories = DEFAULT_CATEGORIES.map((category) =>
    manager.create(Category, { ...category, userId }),
  );

  await manager.save(categories);
}
