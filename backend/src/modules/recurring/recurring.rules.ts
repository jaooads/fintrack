import { dateInMonth } from '../../shared/finance/financial-date';
import type { RecurringTransaction } from './entities/recurring-transaction.entity';

type RecurringRule = Pick<
  RecurringTransaction,
  'active' | 'includeInProjection' | 'dayOfMonth' | 'startDate' | 'endDate'
>;

// Retorna somente datas civis dentro do período e da vigência da regra.
// O serviço limita a consulta a 24 meses; nenhum registro é materializado aqui.
export function occurrenceDates(
  rule: RecurringRule,
  startDate: string,
  endDate: string,
  projectionOnly = false,
): string[] {
  if (!rule.active || (projectionOnly && !rule.includeInProjection)) return [];
  const start = startDate > rule.startDate ? startDate : rule.startDate;
  const end = rule.endDate && rule.endDate < endDate ? rule.endDate : endDate;
  if (start > end) return [];
  const [startYear, startMonth] = start.split('-').map(Number);
  const [endYear, endMonth] = end.split('-').map(Number);
  const dates: string[] = [];
  for (let index = startYear * 12 + startMonth - 1; index <= endYear * 12 + endMonth - 1; index++) {
    const month = `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
    const dueDate = dateInMonth(month, rule.dayOfMonth);
    if (dueDate >= start && dueDate <= end) dates.push(dueDate);
  }
  return dates;
}
