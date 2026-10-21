import { describe, expect, it } from 'vitest';

import { centsToInput, formatCurrency, parseCurrencyToCents } from './money';

describe('utilitários monetários', () => {
  it('converte entrada brasileira para centavos inteiros', () => {
    expect(parseCurrencyToCents('R$ 1.250,90')).toBe(125_090);
    expect(parseCurrencyToCents('39,90')).toBe(3_990);
    expect(parseCurrencyToCents('0')).toBeNull();
    expect(parseCurrencyToCents('texto')).toBeNull();
    expect(parseCurrencyToCents('1.000')).toBe(100_000);
    expect(parseCurrencyToCents('39.90')).toBe(3_990);
    expect(parseCurrencyToCents('0,001')).toBeNull();
    expect(parseCurrencyToCents('1e3')).toBeNull();
    expect(parseCurrencyToCents('-10')).toBeNull();
  });

  it('formata centavos sem perder precisão', () => {
    expect(formatCurrency(125_090)).toContain('1.250,90');
    expect(centsToInput(3_990)).toBe('39,90');
  });
});
