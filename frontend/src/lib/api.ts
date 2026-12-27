export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type DatabaseResult = {
  data: unknown;
  error: { code?: string; message: string } | null;
  status: number;
  count?: number | null;
};

const defaultMessages: Record<string, string> = {
  PGRST106: 'O schema "fintrack" ainda não foi exposto na API do Supabase.',
  PGRST116: 'Registro não encontrado.',
  PGRST202: 'O banco do FinTrack ainda não foi instalado no Supabase.',
  PGRST205: 'O banco do FinTrack ainda não foi instalado no Supabase.',
  '22P02': 'Identificador inválido.',
  '23514': 'Confira os dados informados.',
};

/** Devolve os dados ou lança um ApiError com mensagem própria para o usuário. */
export function unwrap<T>(result: DatabaseResult, messages: Record<string, string> = {}): T {
  if (result.error) {
    const code = result.error.code ?? '';
    // PT4xx são erros de negócio lançados pelas funções SQL, já em português.
    const message = code.startsWith('PT')
      ? result.error.message
      : (messages[code] ?? defaultMessages[code] ?? 'Não foi possível concluir a solicitação.');
    throw new ApiError(result.status, code || 'REQUEST_FAILED', message);
  }
  return result.data as T;
}

/**
 * A API do Supabase limita as linhas por resposta. Sem paginar, os totais ficariam
 * errados em silêncio. A consulta deve pedir `count: 'exact'` e ter ordem estável.
 */
export async function fetchAll<T>(
  query: (from: number, to: number) => PromiseLike<DatabaseResult>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const result = await query(rows.length, rows.length + 999);
    const page = unwrap<T[]>(result);
    rows.push(...page);
    if (page.length === 0 || rows.length >= (result.count ?? 0)) return rows;
  }
}
