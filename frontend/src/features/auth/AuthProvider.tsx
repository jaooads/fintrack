import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, type PropsWithChildren } from 'react';

import { AuthContext } from './auth-context';
import * as authService from './auth.service';
import type { AuthSession } from './auth.types';

const authSessionKey = ['auth', 'session'] as const;

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const sessionQuery = useQuery({
    queryKey: authSessionKey,
    queryFn: authService.getSession,
    staleTime: Infinity,
    retry: false,
  });

  useEffect(
    () =>
      authService.onSessionUserChange((userId) => {
        const current = queryClient.getQueryData<AuthSession | null>(authSessionKey);
        if (!current || current.user.id === userId) return;
        queryClient.setQueryData(authSessionKey, null);
        void clearFinancialCache(queryClient);
        if (userId) void queryClient.invalidateQueries({ queryKey: authSessionKey });
      }),
    [queryClient],
  );

  async function startSession(session: AuthSession | null) {
    if (!session) return;
    await clearFinancialCache(queryClient);
    queryClient.setQueryData(authSessionKey, session);
  }

  const loginMutation = useMutation({ mutationFn: authService.login, onSuccess: startSession });
  const registerMutation = useMutation({
    mutationFn: authService.register,
    onSuccess: startSession,
  });
  const logoutMutation = useMutation({
    mutationFn: authService.logout,
    onSuccess: async () => {
      queryClient.setQueryData(authSessionKey, null);
      await clearFinancialCache(queryClient);
    },
  });

  return (
    <AuthContext.Provider
      value={{
        session: sessionQuery.data ?? null,
        isLoading: sessionQuery.isPending,
        error: sessionQuery.error,
        retry: () => void sessionQuery.refetch(),
        login: loginMutation.mutateAsync,
        register: registerMutation.mutateAsync,
        logout: logoutMutation.mutateAsync,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

async function clearFinancialCache(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: ['finance'] });
  queryClient.removeQueries({ queryKey: ['finance'] });
}
