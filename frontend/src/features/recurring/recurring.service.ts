import { apiRequest } from '../../lib/api';
import type { RecurringInput, RecurringTransaction, OccurrenceSchedule } from './recurring.types';

export async function getRecurrences(): Promise<RecurringTransaction[]> {
  return (
    await apiRequest<{ recurringTransactions: RecurringTransaction[] }>('/recurring-transactions')
  ).recurringTransactions;
}

export async function getRecurring(id: string): Promise<RecurringTransaction> {
  return (
    await apiRequest<{ recurringTransaction: RecurringTransaction }>(
      `/recurring-transactions/${id}`,
    )
  ).recurringTransaction;
}

export async function saveRecurring(
  input: RecurringInput,
  csrfToken: string,
  id?: string,
): Promise<RecurringTransaction> {
  return (
    await apiRequest<{ recurringTransaction: RecurringTransaction }>(
      `/recurring-transactions${id ? `/${id}` : ''}`,
      {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(input),
        csrfToken,
      },
    )
  ).recurringTransaction;
}

export async function setRecurringActive(
  id: string,
  active: boolean,
  csrfToken: string,
): Promise<RecurringTransaction> {
  return (
    await apiRequest<{ recurringTransaction: RecurringTransaction }>(
      `/recurring-transactions/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ active }),
        csrfToken,
      },
    )
  ).recurringTransaction;
}

export function deleteRecurring(id: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(`/recurring-transactions/${id}`, { method: 'DELETE', csrfToken });
}

export function getOccurrenceSchedule(
  month: string,
  projectionOnly: boolean,
): Promise<OccurrenceSchedule> {
  const params = new URLSearchParams({ month, projectionOnly: String(projectionOnly) });
  return apiRequest<OccurrenceSchedule>(`/recurring-transactions/occurrences?${params}`);
}
