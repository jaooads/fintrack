import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!url || !key) {
  throw new Error(
    'Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY em frontend/.env.local.',
  );
}

export const supabase = createClient(url, key, {
  // O projeto Supabase é compartilhado: o FinTrack só acessa o próprio schema.
  db: { schema: 'fintrack' },
  // Chave própria para não dividir a sessão com outros sistemas no mesmo domínio github.io.
  auth: { storageKey: 'fintrack-auth' },
});
