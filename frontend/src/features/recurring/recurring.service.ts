import { fetchAll, unwrap } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { dateInMonth } from '../../utils/financial-date';
import { buildSchedule } from './recurring.rules';
import type { OccurrenceSchedule, RecurringInput, RecurringTransaction } from './recurring.types';

const recurringColumns =
  'id,categoryId:category_id,description,type,amount,dayOfMonth:day_of_month,startDate:start_date,endDate:end_date,active,includeInProjection:include_in_projection,createdAt:created_at,updatedAt:updated_at,category:categories(id,name,type,createdAt:created_at,updatedAt:updated_at)';

const notFound = { PGRST116: 'Item mensal não encontrado.' };

export function getRecurrences(): Promise<RecurringTransaction[]> {
  return fetchAll<RecurringTransaction>((from, to) =>
    supabase
      .from('recurring_transactions')
      .select(recurringColumns, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
}

export async function getRecurring(id: string): Promise<RecurringTransaction> {
  return unwrap(
    await supabase.from('recurring_transactions').select(recurringColumns).eq('id', id).single(),
    notFound,
  );
}

export async function saveRecurring(
  input: RecurringInput,
  id?: string,
): Promise<RecurringTransaction> {
  const row = {
    category_id: input.categoryId,
    description: input.description,
    type: input.type,
    amount: input.amount,
    day_of_month: input.dayOfMonth,
    start_date: input.startDate,
    end_date: input.endDate,
    active: input.active,
    include_in_projection: input.includeInProjection,
  };
  const table = supabase.from('recurring_transactions');
  const query = id ? table.update(row).eq('id', id) : table.insert(row);
  return unwrap(await query.select(recurringColumns).single(), {
    ...notFound,
    23503: 'A categoria deve possuir o mesmo tipo da recorrência.',
  });
}

export async function setRecurringActive(
  id: string,
  active: boolean,
): Promise<RecurringTransaction> {
  return unwrap(
    await supabase
      .from('recurring_transactions')
      .update({ active })
      .eq('id', id)
      .select(recurringColumns)
      .single(),
    notFound,
  );
}

export async function deleteRecurring(id: string): Promise<void> {
  unwrap(
    await supabase.from('recurring_transactions').delete().eq('id', id).select('id').single(),
    notFound,
  );
}

export async function getSchedule(
  period: Pick<OccurrenceSchedule, 'startDate' | 'endDate' | 'projectionOnly'>,
): Promise<OccurrenceSchedule> {
  return buildSchedule(await getRecurrences(), period);
}

export function getOccurrenceSchedule(
  month: string,
  projectionOnly: boolean,
): Promise<OccurrenceSchedule> {
  return getSchedule({
    startDate: `${month}-01`,
    endDate: dateInMonth(month, 31),
    projectionOnly,
  });
}
