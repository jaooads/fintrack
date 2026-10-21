import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { AuthProvider } from './AuthProvider';
import { useAuth } from './useAuth';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('limpa dados financeiros no logout e na entrada de outra conta', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const session = {
    user: { id: 'ana', name: 'Ana', email: 'ana@example.com', createdAt: '' },
    csrfToken: 'csrf-ana',
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => ({
      ok: true,
      status: path.endsWith('/logout') ? 204 : 200,
      json: async () =>
        path.endsWith('/login')
          ? { ...session, user: { ...session.user, id: 'bia', name: 'Bia' } }
          : session,
    })),
  );
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
  }
  const { result } = renderHook(useAuth, { wrapper: Wrapper });
  await waitFor(() => expect(result.current.session?.user.id).toBe('ana'));
  client.setQueryData(['finance', 'installments', 'list'], ['dados-da-ana']);
  await act(async () => {
    await result.current.logout();
  });
  expect(client.getQueryData(['finance', 'installments', 'list'])).toBeUndefined();
  client.setQueryData(['finance', 'categories'], ['cache-antigo']);
  await act(async () => {
    await result.current.login({ email: 'bia@example.com', password: 'senha-segura-123' });
  });
  expect(result.current.session?.user.id).toBe('bia');
  expect(client.getQueryData(['finance', 'categories'])).toBeUndefined();
});
