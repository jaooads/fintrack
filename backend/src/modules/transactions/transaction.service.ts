import type { DataSource, SelectQueryBuilder } from 'typeorm';

import { AppError } from '../../shared/errors/app-error';
import { Category } from '../categories/entities/category.entity';
import { FinancialTransaction } from './entities/financial-transaction.entity';
import type {
  CreateTransactionInput,
  TransactionListQuery,
  UpdateTransactionInput,
} from './transaction.schemas';

export type MonthlySummary = {
  month: string;
  income: number;
  expense: number;
  balance: number;
  recentTransactions: FinancialTransaction[];
};

export class TransactionService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string, filters: TransactionListQuery): Promise<FinancialTransaction[]> {
    const query = this.ownedTransactionsQuery(userId);
    applyFilters(query, filters);

    return query
      .orderBy('transaction.date', 'DESC')
      .addOrderBy('transaction.createdAt', 'DESC')
      .getMany();
  }

  async get(userId: string, transactionId: string): Promise<FinancialTransaction> {
    const transaction = await this.ownedTransactionsQuery(userId)
      .andWhere('transaction.id = :transactionId', { transactionId })
      .getOne();

    if (!transaction) {
      throw new AppError(404, 'TRANSACTION_NOT_FOUND', 'Lançamento não encontrado.');
    }

    return transaction;
  }

  async create(userId: string, input: CreateTransactionInput): Promise<FinancialTransaction> {
    await this.assertCompatibleCategory(userId, input.categoryId, input.type);

    const transaction = this.dataSource.getRepository(FinancialTransaction).create({
      ...input,
      userId,
    });
    await this.dataSource.getRepository(FinancialTransaction).save(transaction);

    return this.get(userId, transaction.id);
  }

  async update(
    userId: string,
    transactionId: string,
    input: UpdateTransactionInput,
  ): Promise<FinancialTransaction> {
    const transaction = await this.get(userId, transactionId);
    this.assertManualTransaction(transaction);
    const categoryId = input.categoryId ?? transaction.categoryId;
    const type = input.type ?? transaction.type;

    if (input.categoryId || input.type) {
      await this.assertCompatibleCategory(userId, categoryId, type);
    }

    Object.assign(transaction, input);
    await this.dataSource.getRepository(FinancialTransaction).save(transaction);

    return this.get(userId, transaction.id);
  }

  async delete(userId: string, transactionId: string): Promise<void> {
    this.assertManualTransaction(await this.get(userId, transactionId));
    const result = await this.dataSource.getRepository(FinancialTransaction).delete({
      id: transactionId,
      userId,
    });

    if (!result.affected) {
      throw new AppError(404, 'TRANSACTION_NOT_FOUND', 'Lançamento não encontrado.');
    }
  }

  async getMonthlySummary(userId: string, requestedMonth?: string): Promise<MonthlySummary> {
    const month = requestedMonth ?? currentMonth();
    const { startDate, endDate } = monthBounds(month);
    const rawTotals = await this.dataSource
      .getRepository(FinancialTransaction)
      .createQueryBuilder('transaction')
      .select(
        `COALESCE(SUM(CASE WHEN transaction.type = 'INCOME' THEN transaction.amount ELSE 0 END), 0)`,
        'income',
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN transaction.type = 'EXPENSE' THEN transaction.amount ELSE 0 END), 0)`,
        'expense',
      )
      .where('transaction.userId = :userId', { userId })
      .andWhere('transaction.date >= :startDate AND transaction.date < :endDate', {
        startDate,
        endDate,
      })
      .getRawOne<{ income: number | string; expense: number | string }>();

    const recentTransactions = await this.ownedTransactionsQuery(userId)
      .andWhere('transaction.date >= :startDate AND transaction.date < :endDate', {
        startDate,
        endDate,
      })
      .orderBy('transaction.date', 'DESC')
      .addOrderBy('transaction.createdAt', 'DESC')
      .limit(5)
      .getMany();
    const income = Number(rawTotals?.income ?? 0);
    const expense = Number(rawTotals?.expense ?? 0);

    return {
      month,
      income,
      expense,
      balance: income - expense,
      recentTransactions,
    };
  }

  private ownedTransactionsQuery(userId: string): SelectQueryBuilder<FinancialTransaction> {
    return this.dataSource
      .getRepository(FinancialTransaction)
      .createQueryBuilder('transaction')
      .innerJoinAndSelect('transaction.category', 'category')
      .where('transaction.userId = :userId', { userId });
  }

  private assertManualTransaction(transaction: FinancialTransaction): void {
    if (transaction.installmentId) {
      throw new AppError(
        409,
        'INSTALLMENT_TRANSACTION_LOCKED',
        'Gerencie este pagamento na página de parcelamentos. Para removê-lo, reabra a parcela.',
      );
    }
  }

  private async assertCompatibleCategory(
    userId: string,
    categoryId: string,
    transactionType: string,
  ): Promise<void> {
    const category = await this.dataSource.getRepository(Category).findOneBy({
      id: categoryId,
      userId,
    });

    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Categoria não encontrada.');
    }

    if (category.type !== transactionType) {
      throw new AppError(
        422,
        'CATEGORY_TYPE_MISMATCH',
        'A categoria deve possuir o mesmo tipo do lançamento.',
      );
    }
  }
}

function applyFilters(
  query: SelectQueryBuilder<FinancialTransaction>,
  filters: TransactionListQuery,
): void {
  if (filters.month) {
    const { startDate, endDate } = monthBounds(filters.month);
    query.andWhere('transaction.date >= :startDate AND transaction.date < :endDate', {
      startDate,
      endDate,
    });
  } else if (filters.year) {
    query.andWhere('transaction.date >= :yearStart AND transaction.date < :yearEnd', {
      yearStart: `${filters.year}-01-01`,
      yearEnd: `${Number(filters.year) + 1}-01-01`,
    });
  } else {
    if (filters.startDate) {
      query.andWhere('transaction.date >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('transaction.date <= :endDate', { endDate: filters.endDate });
    }
  }

  if (filters.type) {
    query.andWhere('transaction.type = :type', { type: filters.type });
  }
  if (filters.categoryId) {
    query.andWhere('transaction.categoryId = :categoryId', {
      categoryId: filters.categoryId,
    });
  }
}

function monthBounds(month: string): { startDate: string; endDate: string } {
  const [year, monthNumber] = month.split('-').map(Number);
  const nextMonth = new Date(Date.UTC(year, monthNumber, 1));

  return {
    startDate: `${month}-01`,
    endDate: nextMonth.toISOString().slice(0, 10),
  };
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
