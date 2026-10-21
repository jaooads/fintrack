import { apiRequest } from '../../lib/api';
import type {
  Category,
  DashboardSummary,
  FinancialProjection,
  FinancialTransaction,
  FinancialType,
  TransactionFilters,
  TransactionInput,
} from './finance.types';

export async function getCategories(): Promise<Category[]> {
  const response = await apiRequest<{ categories: Category[] }>('/categories');
  return response.categories;
}

export async function createCategory(
  input: { name: string; type: FinancialType },
  csrfToken: string,
): Promise<Category> {
  const response = await apiRequest<{ category: Category }>('/categories', {
    method: 'POST',
    body: JSON.stringify(input),
    csrfToken,
  });
  return response.category;
}

export async function updateCategory(
  categoryId: string,
  input: { name?: string; type?: FinancialType },
  csrfToken: string,
): Promise<Category> {
  const response = await apiRequest<{ category: Category }>(`/categories/${categoryId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
    csrfToken,
  });
  return response.category;
}

export async function deleteCategory(categoryId: string, csrfToken: string): Promise<void> {
  await apiRequest<void>(`/categories/${categoryId}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export async function getTransactions(
  filters: TransactionFilters = {},
): Promise<FinancialTransaction[]> {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(filters)) {
    if (value) search.set(key, value);
  }

  const response = await apiRequest<{ transactions: FinancialTransaction[] }>(
    `/transactions${search.size ? `?${search.toString()}` : ''}`,
  );
  return response.transactions;
}

export async function getTransaction(transactionId: string): Promise<FinancialTransaction> {
  const response = await apiRequest<{ transaction: FinancialTransaction }>(
    `/transactions/${transactionId}`,
  );
  return response.transaction;
}

export async function createTransaction(
  input: TransactionInput,
  csrfToken: string,
): Promise<FinancialTransaction> {
  const response = await apiRequest<{ transaction: FinancialTransaction }>('/transactions', {
    method: 'POST',
    body: JSON.stringify(input),
    csrfToken,
  });
  return response.transaction;
}

export async function updateTransaction(
  transactionId: string,
  input: Partial<TransactionInput>,
  csrfToken: string,
): Promise<FinancialTransaction> {
  const response = await apiRequest<{ transaction: FinancialTransaction }>(
    `/transactions/${transactionId}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
      csrfToken,
    },
  );
  return response.transaction;
}

export async function deleteTransaction(transactionId: string, csrfToken: string): Promise<void> {
  await apiRequest<void>(`/transactions/${transactionId}`, {
    method: 'DELETE',
    csrfToken,
  });
}

export function getDashboard(month: string): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>(`/dashboard?month=${encodeURIComponent(month)}`);
}

export function getProjection(startMonth: string, months: number): Promise<FinancialProjection> {
  const search = new URLSearchParams({ startMonth, months: String(months) });
  return apiRequest<FinancialProjection>(`/projection?${search.toString()}`);
}
