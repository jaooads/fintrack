import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as service from './recurring.service';
import type { RecurringInput } from './recurring.types';

export const recurringKeys = {
  all: ['finance', 'recurring'] as const,
  list: ['finance', 'recurring', 'list'] as const,
  detail: (id: string) => ['finance', 'recurring', 'detail', id] as const,
  schedule: (month: string, projectionOnly: boolean) =>
    ['finance', 'recurring', 'schedule', month, projectionOnly] as const,
};

export function useRecurrences() {
  return useQuery({ queryKey: recurringKeys.list, queryFn: service.getRecurrences });
}
export function useRecurring(id?: string) {
  return useQuery({
    queryKey: recurringKeys.detail(id ?? ''),
    queryFn: () => service.getRecurring(id!),
    enabled: Boolean(id),
  });
}
export function useOccurrenceSchedule(month: string, projectionOnly: boolean) {
  return useQuery({
    queryKey: recurringKeys.schedule(month, projectionOnly),
    queryFn: () => service.getOccurrenceSchedule(month, projectionOnly),
  });
}
export function useSaveRecurring() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: RecurringInput }) =>
      service.saveRecurring(input, id),
    onSuccess: async (recurring) => {
      client.setQueryData(recurringKeys.detail(recurring.id), recurring);
      await client.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}
export function useSetRecurringActive() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      service.setRecurringActive(id, active),
    onSuccess: async (recurring) => {
      client.setQueryData(recurringKeys.detail(recurring.id), recurring);
      await client.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}
export function useDeleteRecurring() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => service.deleteRecurring(id),
    onSuccess: async (_data, id) => {
      client.removeQueries({ queryKey: recurringKeys.detail(id) });
      await client.invalidateQueries({ queryKey: ['finance'] });
    },
  });
}
