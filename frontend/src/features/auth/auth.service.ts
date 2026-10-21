import { apiRequest } from '../../lib/api';
import type { AuthSession, LoginInput, RegisterInput } from './auth.types';

type SessionResponse = {
  user: AuthSession['user'] | null;
  csrfToken: string | null;
};

export async function getSession(): Promise<AuthSession | null> {
  const response = await apiRequest<SessionResponse>('/auth/session');

  if (!response.user || !response.csrfToken) {
    return null;
  }

  return {
    user: response.user,
    csrfToken: response.csrfToken,
  };
}

export function login(input: LoginInput): Promise<AuthSession> {
  return apiRequest<AuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function register(input: RegisterInput): Promise<AuthSession> {
  return apiRequest<AuthSession>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function logout(csrfToken: string): Promise<void> {
  return apiRequest<void>('/auth/logout', {
    method: 'POST',
    csrfToken,
  });
}
