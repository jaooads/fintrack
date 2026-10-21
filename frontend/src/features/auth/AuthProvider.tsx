import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';

import { AuthContext } from './auth-context';
import * as authService from './auth.service';
import type { AuthSession } from './auth.types';

const authSessionKey = ['auth', 'session'] as const;

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const sessionQuery = useQuery({
    queryKey: authSessionKey,
    queryFn: authService.getSession,
    staleTime: 60_000,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: async (session) => {
      await clearFinancialCache();
      queryClient.setQueryData(authSessionKey, session);
    },
  });
  const registerMutation = useMutation({
    mutationFn: authService.register,
    onSuccess: async (session) => {
      await clearFinancialCache();
      queryClient.setQueryData(authSessionKey, session);
    },
  });
  const logoutMutation = useMutation({
    mutationFn: async () => {
      const session = queryClient.getQueryData<AuthSession | null>(authSessionKey);

      if (session) {
        await authService.logout(session.csrfToken);
      }
    },
    onSuccess: async () => {
      queryClient.setQueryData(authSessionKey, null);
      await clearFinancialCache();
    },
  });

  async function clearFinancialCache() {
    await queryClient.cancelQueries({ queryKey: ['finance'] });
    queryClient.removeQueries({ queryKey: ['finance'] });
  }

  return (
    <AuthContext.Provider
      value={{
        session: sessionQuery.data ?? null,
        isLoading: sessionQuery.isPending,
        login: loginMutation.mutateAsync,
        register: registerMutation.mutateAsync,
        logout: logoutMutation.mutateAsync,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
