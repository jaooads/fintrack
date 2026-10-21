import { z } from 'zod';

export const financialDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data no formato AAAA-MM-DD.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1900 || year > 9999) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Informe uma data válida entre 1900 e 9999.');

// Vencimentos usam datas civis brasileiras; timestamps continuam em UTC.
export function financialToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function monthlyDueDate(firstDueDate: string, offset: number): string {
  const [year, month, day] = firstDueDate.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + offset, 1));
  return dateInMonth(
    `${String(target.getUTCFullYear()).padStart(4, '0')}-${String(target.getUTCMonth() + 1).padStart(2, '0')}`,
    day,
  );
}

export function dateInMonth(month: string, day: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

export function addFinancialMonths(month: string, offset: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const target = new Date(Date.UTC(year, monthNumber - 1 + offset, 1));
  return `${String(target.getUTCFullYear()).padStart(4, '0')}-${String(
    target.getUTCMonth() + 1,
  ).padStart(2, '0')}`;
}
