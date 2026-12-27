import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import * as authService from './auth.service';
import { AuthProvider } from './AuthProvider';
import { useAuth } from './useAuth';

vi.mock('./auth.service');

const ana = { user: { id: 'ana', name: 'Ana', email: 'ana@example.com' } };
const bia = { user: { id: 'bia', name: 'Bia', email: 'bia@example.com' } };
let emitUser: (userId: string | null) => void;

beforeEach(() => {
  vi.mocked(authService.getSession).mockResolvedValue(ana);
  vi.mocked(authService.login).mockResolvedValue(bia);
  vi.mocked(authService.logout).mockResolvedValue();
  vi.mocked(authService.onSessionUserChange).mockImplementation((listener) => {
    emitUser = listener;
    return () => {};
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
  }
  const { result } = renderHook(useAuth, { wrapper: Wrapper });
  await waitFor(() => expect(result.current.session?.user.id).toBe('ana'));
  return { client, result };
}

it('limpa dados financeiros no logout e na entrada de outra conta', async () => {
  const { client, result } = await setup();
  client.setQueryData(['finance', 'installments', 'list'], ['dados-da-ana']);
  await act(() => result.current.logout());
  expect(client.getQueryData(['finance', 'installments', 'list'])).toBeUndefined();
  client.setQueryData(['finance', 'categories'], ['cache-antigo']);
  await act(async () => {
    await result.current.login({ email: 'bia@example.com', password: 'senha-segura-123' });
  });
  await waitFor(() => expect(result.current.session?.user.id).toBe('bia'));
  expect(client.getQueryData(['finance', 'categories'])).toBeUndefined();
});

it('encerra a sessão e limpa os dados quando ela termina em outra aba', async () => {
  const { client, result } = await setup();
  client.setQueryData(['finance', 'categories'], ['dados-da-ana']);
  act(() => emitUser('ana'));
  expect(client.getQueryData(['finance', 'categories'])).toBeDefined();
  act(() => emitUser(null));
  await waitFor(() => expect(result.current.session).toBeNull());
  await waitFor(() => expect(client.getQueryData(['finance', 'categories'])).toBeUndefined());
});
