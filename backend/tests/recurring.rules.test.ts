import { describe, expect, it } from 'vitest';

import { occurrenceDates } from '../src/modules/recurring/recurring.rules';
import {
  createRecurringSchema,
  occurrenceQuerySchema,
} from '../src/modules/recurring/recurring.schemas';

const rule = {
  active: true,
  includeInProjection: true,
  dayOfMonth: 31,
  startDate: '2026-01-01',
  endDate: null as string | null,
};

describe('ocorrências mensais', () => {
  it('ajusta dias 29, 30 e 31 em fevereiro e retoma o dia original em março', () => {
    for (const day of [29, 30, 31]) {
      expect(occurrenceDates({ ...rule, dayOfMonth: day }, '2026-01-01', '2026-03-31')).toEqual([
        `2026-01-${day}`,
        '2026-02-28',
        `2026-03-${day}`,
      ]);
    }
    expect(occurrenceDates(rule, '2028-02-01', '2028-03-31')).toEqual(['2028-02-29', '2028-03-31']);
  });

  it('respeita início e término inclusivos sem antecipar a ocorrência do primeiro mês', () => {
    const bounded = { ...rule, dayOfMonth: 15, startDate: '2026-01-16', endDate: '2026-03-15' };
    expect(occurrenceDates(bounded, '2026-01-01', '2026-04-30')).toEqual([
      '2026-02-15',
      '2026-03-15',
    ]);
    expect(
      occurrenceDates({ ...bounded, startDate: '2026-03-15' }, '2026-03-15', '2026-03-15'),
    ).toEqual(['2026-03-15']);
    expect(occurrenceDates(bounded, '2026-04-01', '2026-04-30')).toEqual([]);
  });

  it('respeita os limites de um período parcial e a mudança de ano', () => {
    expect(occurrenceDates({ ...rule, dayOfMonth: 10 }, '2026-12-11', '2027-02-09')).toEqual([
      '2027-01-10',
    ]);
    expect(occurrenceDates(rule, '9999-12-01', '9999-12-31')).toEqual(['9999-12-31']);
  });

  it('não gera ocorrências inativas e trata projeção como opção independente', () => {
    expect(occurrenceDates({ ...rule, active: false }, '2026-01-01', '2026-03-31')).toEqual([]);
    const excluded = { ...rule, includeInProjection: false };
    expect(occurrenceDates(excluded, '2026-01-01', '2026-01-31')).toEqual(['2026-01-31']);
    expect(occurrenceDates(excluded, '2026-01-01', '2026-01-31', true)).toEqual([]);
  });

  it('normaliza mês em período válido, inclusive fevereiro bissexto', () => {
    expect(occurrenceQuerySchema.parse({ month: '2028-02', projectionOnly: 'true' })).toEqual({
      startDate: '2028-02-01',
      endDate: '2028-02-29',
      projectionOnly: true,
    });
    expect(
      occurrenceQuerySchema.safeParse({ startDate: '2026-01-01', endDate: '2027-12-31' }).success,
    ).toBe(true);
  });

  it('rejeita datas, períodos ambíguos e consultas com mais de 24 meses', () => {
    for (const query of [
      { month: '2026-13' },
      { month: '0000-01' },
      { startDate: '2026-02-30', endDate: '2026-03-01' },
      { month: '2026-01', startDate: '2026-01-01', endDate: '2026-01-31' },
      { startDate: '2026-01-01' },
      { startDate: '2026-03-01', endDate: '2026-02-28' },
      { startDate: '2026-01-01', endDate: '2028-01-01' },
      { projectionOnly: 'anything' },
    ])
      expect(occurrenceQuerySchema.safeParse(query).success).toBe(false);
  });

  it('valida centavos, booleanos, limites do dia e vigência', () => {
    const input = {
      description: 'Internet',
      categoryId: '6c2fb899-4dfa-4cda-8ce3-98233b64a299',
      type: 'EXPENSE',
      amount: 9990,
      dayOfMonth: 15,
      startDate: '2026-01-01',
    };
    expect(createRecurringSchema.parse(input)).toMatchObject({
      active: true,
      includeInProjection: true,
      endDate: null,
    });
    for (const invalid of [
      { amount: 99.9 },
      { dayOfMonth: 0 },
      { dayOfMonth: 32 },
      { active: 'false' },
      { endDate: '2025-12-31' },
    ]) {
      expect(createRecurringSchema.safeParse({ ...input, ...invalid }).success).toBe(false);
    }
  });
});
