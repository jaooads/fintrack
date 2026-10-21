export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(cents / 100);
}

export function parseCurrencyToCents(value: string): number | null {
  const normalized = value.trim().replace(/R\$/gi, '').replace(/\s/g, '');

  if (!normalized) return null;

  // Aceita valores brasileiros e decimais com ponto, sem arredondar entradas
  // com mais de duas casas nem aceitar notação científica.
  const brazilian = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(normalized);
  const decimalWithDot = /^\d+\.\d{1,2}$/.test(normalized);
  if (!brazilian && !decimalWithDot) return null;
  const decimal = brazilian ? normalized.replace(/\./g, '').replace(',', '.') : normalized;
  const [whole, fraction = ''] = decimal.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 9_000_000_000_000 ? cents : null;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}
