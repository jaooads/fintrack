import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as financeService from './finance.service';
import type { FinancialType, TransactionFilters, TransactionInput } from './finance.types';

export const financeKeys = {
  categories: ['finance', 'categories'] as const,
  transactions: (filters: TransactionFilters) => ['finance', 'transactions', filters] as const,
  transaction: (id: string) => ['finance', 'transaction', id] as const,
  dashboard: (month: string) => ['finance', 'dashboard', month] as const,
  projection: (startMonth: string, months: number) =>
    ['finance', 'projection', startMonth, months] as const,
};

export function useCategories() {
  return useQuery({ queryKey: financeKeys.categories, queryFn: financeService.getCategories });
}

export function useTransactions(filters: TransactionFilters) {
  return useQuery({
    queryKey: financeKeys.transactions(filters),
    queryFn: () => financeService.getTransactions(filters),
  });
}

export function useTransaction(id: string | undefined) {
  return useQuery({
    queryKey: financeKeys.transaction(id ?? ''),
    queryFn: () => financeService.getTransaction(id!),
    enabled: Boolean(id),
  });
}

export function useDashboard(month: string) {
  return useQuery({
    queryKey: financeKeys.dashboard(month),
    queryFn: () => financeService.getDashboard(month),
  });
}

export function useProjection(startMonth: string, months: number) {
  return useQuery({
    queryKey: financeKeys.projection(startMonth, months),
    queryFn: () => financeService.getProjection(startMonth, months),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; type: FinancialType }) =>
      financeService.createCategory(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: financeKeys.categories }),
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: { name?: string; type?: FinancialType } }) =>
      financeService.updateCategory(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: financeKeys.categories }),
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => financeService.deleteCategory(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: financeKeys.categories }),
  });
}

export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TransactionInput) => financeService.createTransaction(input),
    onSuccess: () => invalidateFinancialData(queryClient),
  });
}

export function useUpdateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<TransactionInput> }) =>
      financeService.updateTransaction(id, input),
    onSuccess: () => invalidateFinancialData(queryClient),
  });
}

export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => financeService.deleteTransaction(id),
    onSuccess: () => invalidateFinancialData(queryClient),
  });
}

function invalidateFinancialData(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: ['finance', 'transactions'] });
  void queryClient.invalidateQueries({ queryKey: ['finance', 'transaction'] });
  void queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] });
}
