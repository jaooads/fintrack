import type { AuthError, User } from '@supabase/supabase-js';

import { ApiError, unwrap } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import type { AuthSession, LoginInput, RegisterInput } from './auth.types';

const messages: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  user_already_exists: 'Não foi possível criar a conta. Tente entrar ou redefinir sua senha.',
  email_exists: 'Não foi possível criar a conta. Tente entrar ou redefinir sua senha.',
  signup_disabled: 'O cadastro de novos usuários está desativado.',
  weak_password: 'Essa senha é fraca demais. Escolha outra.',
  same_password: 'A nova senha deve ser diferente da atual.',
  over_email_send_rate_limit: 'Muitos e-mails enviados. Aguarde alguns minutos e tente de novo.',
  over_request_rate_limit: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  email_address_not_authorized: 'O envio de e-mails ainda não foi configurado neste ambiente.',
};

/** Endereço absoluto dentro do app, já com o subdiretório do GitHub Pages. */
function appUrl(path: string): string {
  return new URL(`${import.meta.env.BASE_URL}${path}`, window.location.origin).href;
}

function check(error: AuthError | null): void {
  if (!error) return;
  const code = error.code ?? 'AUTH_FAILED';
  throw new ApiError(
    error.status ?? 0,
    code,
    messages[code] ?? 'Não foi possível concluir a solicitação. Tente novamente.',
  );
}

async function openSession(user: User): Promise<AuthSession> {
  // Cria as categorias padrão no primeiro acesso; depois disso não faz nada.
  unwrap(await supabase.rpc('initialize_account'));
  const email = user.email ?? '';
  const name: unknown = user.user_metadata.name;
  return { user: { id: user.id, email, name: typeof name === 'string' && name ? name : email } };
}

export async function getSession(): Promise<AuthSession | null> {
  const { data, error } = await supabase.auth.getSession();
  check(error);
  if (!data.session) return null;

  try {
    return await openSession(data.session.user);
  } catch (error) {
    // Sessão recusada pelo servidor: descarta em vez de repetir o erro a cada visita.
    if (error instanceof ApiError && error.status === 401) {
      await logout();
      return null;
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<AuthSession> {
  const { data, error } = await supabase.auth.signInWithPassword(input);
  check(error);
  return openSession(data.user!);
}

/** Devolve null quando o ambiente exige confirmar o e-mail antes do primeiro acesso. */
export async function register({
  name,
  email,
  password,
}: RegisterInput): Promise<AuthSession | null> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name }, emailRedirectTo: appUrl('') },
  });
  check(error);
  return data.session ? openSession(data.session.user) : null;
}

export async function logout(): Promise<void> {
  // "local" encerra só esta sessão. O padrão derrubaria também os outros sistemas do ambiente.
  await supabase.auth.signOut({ scope: 'local' });
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: appUrl('reset-password'),
  });
  check(error);
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  check(error);
  // Quem redefine a senha pode ter tido a conta exposta: encerra as demais sessões.
  await supabase.auth.signOut({ scope: 'others' });
}

/** Avisa quando a sessão termina ou muda de dono, inclusive em outra aba. */
export function onSessionUserChange(listener: (userId: string | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_event, session) =>
    listener(session?.user.id ?? null),
  );
  return () => data.subscription.unsubscribe();
}
