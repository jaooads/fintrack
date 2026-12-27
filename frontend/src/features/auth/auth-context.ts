import { createContext } from 'react';

import type { AuthSession, LoginInput, RegisterInput } from './auth.types';

export type AuthContextValue = {
  session: AuthSession | null;
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
  login: (input: LoginInput) => Promise<AuthSession>;
  register: (input: RegisterInput) => Promise<AuthSession | null>;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
