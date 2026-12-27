import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as service from './installment.service';
import type { PurchaseInput } from './installment.types';

export const installmentKeys = {
  all: ['finance', 'installments'] as const,
  list: ['finance', 'installments', 'list'] as const,
  detail: (id: string) => ['finance', 'installments', 'detail', id] as const,
};

export function usePurchases() {
  return useQuery({ queryKey: installmentKeys.list, queryFn: service.getPurchases });
}

export function usePurchase(id?: string) {
  return useQuery({
    queryKey: installmentKeys.detail(id ?? ''),
    queryFn: () => service.getPurchase(id!),
    enabled: Boolean(id),
  });
}

export function useSavePurchase() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: PurchaseInput }) =>
      service.savePurchase(input, id),
    onSuccess: async (purchase) => {
      client.setQueryData(installmentKeys.detail(purchase.id), purchase);
      await client.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useDeletePurchase() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => service.deletePurchase(id),
    onSuccess: async (_data, id) => {
      client.removeQueries({ queryKey: installmentKeys.detail(id) });
      await client.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}

export function useChangeInstallment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'pay' | 'reopen' }) =>
      service.changeInstallment(id, action),
    onSuccess: async (purchase) => {
      client.setQueryData(installmentKeys.detail(purchase.id), purchase);
      await client.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}
