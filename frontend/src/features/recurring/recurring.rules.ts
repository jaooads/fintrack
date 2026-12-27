import { dateInMonth, safeSum } from '../../utils/financial-date';
import type { OccurrenceSchedule, RecurringTransaction } from './recurring.types';

type RecurringRule = Pick<
  RecurringTransaction,
  'active' | 'includeInProjection' | 'dayOfMonth' | 'startDate' | 'endDate'
>;

// Retorna somente datas civis dentro do período e da vigência da regra; nada é gravado.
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

export function buildSchedule(
  rules: RecurringTransaction[],
  period: Pick<OccurrenceSchedule, 'startDate' | 'endDate' | 'projectionOnly'>,
): OccurrenceSchedule {
  const occurrences = rules
    .flatMap((rule) =>
      occurrenceDates(rule, period.startDate, period.endDate, period.projectionOnly).map(
        (date) => ({
          key: `${rule.id}:${date}`,
          recurringId: rule.id,
          description: rule.description,
          type: rule.type,
          amount: rule.amount,
          date,
          category: { id: rule.category.id, name: rule.category.name, type: rule.category.type },
          includeInProjection: rule.includeInProjection,
        }),
      ),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.description.localeCompare(b.description, 'pt-BR') ||
        a.key.localeCompare(b.key),
    );
  const total = (type: RecurringTransaction['type']) =>
    safeSum(occurrences.filter((item) => item.type === type).map((item) => item.amount));
  const expectedIncome = total('INCOME');
  const expectedExpense = total('EXPENSE');
  return {
    ...period,
    expectedIncome,
    expectedExpense,
    expectedBalance: expectedIncome - expectedExpense,
    occurrences,
  };
}
