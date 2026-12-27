import { ApiError } from '../lib/api';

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

/** Soma centavos sem perder precisão silenciosamente. */
export function safeSum(values: number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
    if (!Number.isSafeInteger(total)) {
      throw new ApiError(
        422,
        'TOTAL_EXCEEDS_SAFE_RANGE',
        'O total do período excede o limite suportado.',
      );
    }
  }
  return total;
}
