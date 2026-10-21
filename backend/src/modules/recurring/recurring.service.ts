import type { DataSource } from 'typeorm';

import { AppError } from '../../shared/errors/app-error';
import { Category } from '../categories/entities/category.entity';
import { RecurringTransaction } from './entities/recurring-transaction.entity';
import { occurrenceDates } from './recurring.rules';
import {
  createRecurringSchema,
  type CreateRecurringInput,
  type UpdateRecurringInput,
  type OccurrenceQuery,
} from './recurring.schemas';

export class RecurringService {
  constructor(private readonly dataSource: DataSource) {}

  list(userId: string): Promise<RecurringTransaction[]> {
    return this.dataSource.getRepository(RecurringTransaction).find({
      where: { userId },
      relations: { category: true },
      order: { createdAt: 'DESC', id: 'ASC' },
    });
  }

  async get(userId: string, id: string): Promise<RecurringTransaction> {
    const recurring = await this.dataSource.getRepository(RecurringTransaction).findOne({
      where: { id, userId },
      relations: { category: true },
    });
    if (!recurring) throw new AppError(404, 'RECURRING_NOT_FOUND', 'Recorrência não encontrada.');
    return recurring;
  }

  async create(userId: string, input: CreateRecurringInput): Promise<RecurringTransaction> {
    await this.assertCompatibleCategory(userId, input.categoryId, input.type);
    const repository = this.dataSource.getRepository(RecurringTransaction);
    const recurring = await repository.save(repository.create({ ...input, userId }));
    return this.get(userId, recurring.id);
  }

  async update(
    userId: string,
    id: string,
    input: UpdateRecurringInput,
  ): Promise<RecurringTransaction> {
    const current = await this.get(userId, id);
    const parsed = createRecurringSchema.safeParse({
      description: input.description ?? current.description,
      categoryId: input.categoryId ?? current.categoryId,
      type: input.type ?? current.type,
      amount: input.amount ?? current.amount,
      dayOfMonth: input.dayOfMonth ?? current.dayOfMonth,
      startDate: input.startDate ?? current.startDate,
      endDate: input.endDate === undefined ? current.endDate : input.endDate,
      active: input.active ?? current.active,
      includeInProjection: input.includeInProjection ?? current.includeInProjection,
    });
    if (!parsed.success)
      throw new AppError(422, 'INVALID_RECURRING', parsed.error.issues[0].message);
    await this.assertCompatibleCategory(userId, parsed.data.categoryId, parsed.data.type);
    await this.dataSource.getRepository(RecurringTransaction).update({ id, userId }, parsed.data);
    return this.get(userId, id);
  }

  async delete(userId: string, id: string): Promise<void> {
    const result = await this.dataSource.getRepository(RecurringTransaction).delete({ id, userId });
    if (!result.affected)
      throw new AppError(404, 'RECURRING_NOT_FOUND', 'Recorrência não encontrada.');
  }

  async occurrences(userId: string, period: OccurrenceQuery) {
    const query = this.dataSource
      .getRepository(RecurringTransaction)
      .createQueryBuilder('recurring')
      .innerJoinAndSelect('recurring.category', 'category')
      .where('recurring.userId = :userId', { userId })
      .andWhere('recurring.active = :active', { active: true })
      .andWhere('recurring.startDate <= :endDate', { endDate: period.endDate })
      .andWhere('(recurring.endDate IS NULL OR recurring.endDate >= :startDate)', {
        startDate: period.startDate,
      });
    if (period.projectionOnly)
      query.andWhere('recurring.includeInProjection = :included', { included: true });
    const rules = await query.getMany();
    const occurrences = rules
      .flatMap((rule) =>
        occurrenceDates(rule, period.startDate, period.endDate, period.projectionOnly).map(
          (date) => ({
            key: `${rule.id}:${date}`,
            recurringId: rule.id,
            description: rule.description,
            type: rule.type,
            amount: rule.amount,
            date,
            category: { id: rule.category.id, name: rule.category.name, type: rule.category.type },
            includeInProjection: rule.includeInProjection,
          }),
        ),
      )
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.description.localeCompare(b.description, 'pt-BR') ||
          a.key.localeCompare(b.key),
      );
    let expectedIncome = 0;
    let expectedExpense = 0;
    for (const occurrence of occurrences) {
      if (occurrence.type === 'INCOME') expectedIncome += occurrence.amount;
      else expectedExpense += occurrence.amount;
      if (!Number.isSafeInteger(expectedIncome) || !Number.isSafeInteger(expectedExpense)) {
        throw new AppError(
          422,
          'TOTAL_EXCEEDS_SAFE_RANGE',
          'O total do período excede o limite suportado. Reduza o período consultado.',
        );
      }
    }
    return {
      ...period,
      expectedIncome,
      expectedExpense,
      expectedBalance: expectedIncome - expectedExpense,
      occurrences,
    };
  }

  private async assertCompatibleCategory(
    userId: string,
    categoryId: string,
    type: string,
  ): Promise<void> {
    const category = await this.dataSource
      .getRepository(Category)
      .findOneBy({ id: categoryId, userId });
    if (!category) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Categoria não encontrada.');
    if (category.type !== type)
      throw new AppError(
        422,
        'CATEGORY_TYPE_MISMATCH',
        'A categoria deve possuir o mesmo tipo da recorrência.',
      );
  }
}
