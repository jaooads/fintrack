import type { Category, FinancialType } from '../finance/finance.types';

export type RecurringInput = {
  description: string;
  categoryId: string;
  type: FinancialType;
  amount: number;
  dayOfMonth: number;
  startDate: string;
  endDate: string | null;
  active: boolean;
  includeInProjection: boolean;
};

export type RecurringTransaction = RecurringInput & {
  id: string;
  category: Category;
  createdAt: string;
  updatedAt: string;
};

export type RecurringOccurrence = {
  key: string;
  recurringId: string;
  description: string;
  type: FinancialType;
  amount: number;
  date: string;
  category: Pick<Category, 'id' | 'name' | 'type'>;
  includeInProjection: boolean;
};

export type OccurrenceSchedule = {
  startDate: string;
  endDate: string;
  projectionOnly: boolean;
  expectedIncome: number;
  expectedExpense: number;
  expectedBalance: number;
  occurrences: RecurringOccurrence[];
};
