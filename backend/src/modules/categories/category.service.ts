import { QueryFailedError, type DataSource } from 'typeorm';

import { AppError } from '../../shared/errors/app-error';
import { FinancialTransaction } from '../transactions/entities/financial-transaction.entity';
import { InstallmentPurchase } from '../installments/entities/installment-purchase.entity';
import { RecurringTransaction } from '../recurring/entities/recurring-transaction.entity';
import type { CreateCategoryInput, UpdateCategoryInput } from './category.schemas';
import { Category } from './entities/category.entity';

export class CategoryService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string): Promise<Category[]> {
    return this.dataSource.getRepository(Category).find({
      where: { userId },
      order: { type: 'ASC', name: 'ASC' },
    });
  }

  async create(userId: string, input: CreateCategoryInput): Promise<Category> {
    const category = this.dataSource.getRepository(Category).create({
      userId,
      name: input.name,
      type: input.type,
    });

    try {
      return await this.dataSource.getRepository(Category).save(category);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        throw duplicateCategoryError();
      }

      throw error;
    }
  }

  async update(userId: string, categoryId: string, input: UpdateCategoryInput): Promise<Category> {
    const category = await this.findOwnedCategory(userId, categoryId);

    if (input.type && input.type !== category.type) {
      const hasTransactions = await this.dataSource
        .getRepository(FinancialTransaction)
        .existsBy({ userId, categoryId });

      const hasPurchases = await this.dataSource
        .getRepository(InstallmentPurchase)
        .existsBy({ userId, categoryId });
      const hasRecurrences = await this.dataSource
        .getRepository(RecurringTransaction)
        .existsBy({ userId, categoryId });
      if (hasTransactions || hasPurchases || hasRecurrences) {
        throw new AppError(
          409,
          'CATEGORY_TYPE_IN_USE',
          'O tipo de uma categoria com lançamentos, parcelamentos ou recorrências não pode ser alterado.',
        );
      }
    }

    Object.assign(category, input);

    try {
      return await this.dataSource.getRepository(Category).save(category);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        throw duplicateCategoryError();
      }

      throw error;
    }
  }

  async delete(userId: string, categoryId: string): Promise<void> {
    const category = await this.findOwnedCategory(userId, categoryId);
    const hasTransactions = await this.dataSource
      .getRepository(FinancialTransaction)
      .existsBy({ userId, categoryId });

    const hasPurchases = await this.dataSource
      .getRepository(InstallmentPurchase)
      .existsBy({ userId, categoryId });
    const hasRecurrences = await this.dataSource
      .getRepository(RecurringTransaction)
      .existsBy({ userId, categoryId });
    if (hasTransactions || hasPurchases || hasRecurrences) {
      throw new AppError(
        409,
        'CATEGORY_IN_USE',
        'Esta categoria possui lançamentos, parcelamentos ou recorrências e não pode ser excluída.',
      );
    }

    await this.dataSource.getRepository(Category).remove(category);
  }

  async findOwnedCategory(userId: string, categoryId: string): Promise<Category> {
    const category = await this.dataSource.getRepository(Category).findOneBy({
      id: categoryId,
      userId,
    });

    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Categoria não encontrada.');
    }

    return category;
  }
}

function duplicateCategoryError(): AppError {
  return new AppError(
    409,
    'CATEGORY_ALREADY_EXISTS',
    'Já existe uma categoria com este nome e tipo.',
  );
}
