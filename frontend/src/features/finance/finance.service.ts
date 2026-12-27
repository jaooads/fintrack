import { fetchAll, unwrap } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { addFinancialMonths, dateInMonth } from '../../utils/financial-date';
import { getPurchases } from '../installments/installment.service';
import { getSchedule } from '../recurring/recurring.service';
import { buildDashboard } from './dashboard';
import type {
  Category,
  DashboardSummary,
  FinancialProjection,
  FinancialTransaction,
  FinancialType,
  TransactionFilters,
  TransactionInput,
} from './finance.types';
import { buildProjection, projectedMonths } from './projection';

const categoryColumns = 'id,name,type,createdAt:created_at,updatedAt:updated_at';
const transactionColumns = `id,installmentId:installment_id,categoryId:category_id,description,type,amount,date,createdAt:created_at,updatedAt:updated_at,category:categories(${categoryColumns})`;

const duplicateCategory = { 23505: 'Já existe uma categoria com este nome e tipo.' };
const transactionErrors = { 23503: 'A categoria deve possuir o mesmo tipo do lançamento.' };

export function getCategories(): Promise<Category[]> {
  return fetchAll<Category>((from, to) =>
    supabase
      .from('categories')
      .select(categoryColumns, { count: 'exact' })
      .order('type')
      .order('name')
      .order('id')
      .range(from, to),
  );
}

export async function createCategory(input: {
  name: string;
  type: FinancialType;
}): Promise<Category> {
  return unwrap(
    await supabase.from('categories').insert(input).select(categoryColumns).single(),
    duplicateCategory,
  );
}

export async function updateCategory(
  categoryId: string,
  input: { name?: string; type?: FinancialType },
): Promise<Category> {
  return unwrap(
    await supabase
      .from('categories')
      .update(input)
      .eq('id', categoryId)
      .select(categoryColumns)
      .single(),
    {
      ...duplicateCategory,
      23503:
        'O tipo de uma categoria com lançamentos, parcelamentos ou recorrências não pode ser alterado.',
    },
  );
}

export async function deleteCategory(categoryId: string): Promise<void> {
  unwrap(await supabase.from('categories').delete().eq('id', categoryId).select('id').single(), {
    23503:
      'Esta categoria possui lançamentos, parcelamentos ou recorrências e não pode ser excluída.',
  });
}

export function getTransactions(filters: TransactionFilters = {}): Promise<FinancialTransaction[]> {
  let { startDate, endDate } = filters;
  if (filters.month) {
    startDate = `${filters.month}-01`;
    endDate = dateInMonth(filters.month, 31);
  } else if (filters.year) {
    startDate = `${filters.year}-01-01`;
    endDate = `${filters.year}-12-31`;
  }

  return fetchAll<FinancialTransaction>((from, to) => {
    let query = supabase.from('transactions').select(transactionColumns, { count: 'exact' });
    if (startDate) query = query.gte('date', startDate);
    if (endDate) query = query.lte('date', endDate);
    if (filters.type) query = query.eq('type', filters.type);
    if (filters.categoryId) query = query.eq('category_id', filters.categoryId);
    return query
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to);
  });
}

export async function getTransaction(transactionId: string): Promise<FinancialTransaction> {
  return unwrap(
    await supabase.from('transactions').select(transactionColumns).eq('id', transactionId).single(),
  );
}

export async function createTransaction(input: TransactionInput): Promise<FinancialTransaction> {
  return unwrap(
    await supabase
      .from('transactions')
      .insert(transactionRow(input))
      .select(transactionColumns)
      .single(),
    transactionErrors,
  );
}

export async function updateTransaction(
  transactionId: string,
  input: Partial<TransactionInput>,
): Promise<FinancialTransaction> {
  return unwrap(
    await supabase
      .from('transactions')
      .update(transactionRow(input))
      .eq('id', transactionId)
      .select(transactionColumns)
      .single(),
    transactionErrors,
  );
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  unwrap(
    await supabase.from('transactions').delete().eq('id', transactionId).select('id').single(),
  );
}

export async function getDashboard(month: string): Promise<DashboardSummary> {
  const [schedule, transactions, purchases] = await Promise.all([
    getSchedule({
      startDate: `${month}-01`,
      endDate: dateInMonth(month, 31),
      projectionOnly: false,
    }),
    getTransactions({ month }),
    getPurchases(),
  ]);
  return buildDashboard(month, schedule, transactions, purchases);
}

export async function getProjection(
  startMonth: string,
  months: number,
): Promise<FinancialProjection> {
  const [schedule, purchases] = await Promise.all([
    getSchedule({
      startDate: `${startMonth}-01`,
      endDate: dateInMonth(addFinancialMonths(startMonth, months - 1), 31),
      projectionOnly: true,
    }),
    getPurchases(),
  ]);
  return buildProjection(projectedMonths(startMonth, months), schedule, purchases);
}

function transactionRow({ categoryId, ...input }: Partial<TransactionInput>) {
  return { ...input, category_id: categoryId };
}
