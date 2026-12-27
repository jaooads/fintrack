import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { AppProviders } from './app/providers';

vi.mock(import('./features/auth/auth.service'), async (importOriginal) => ({
  ...(await importOriginal()),
  getSession: async () => null,
  onSessionUserChange: () => () => {},
}));

describe('App', () => {
  it('exibe o login para um visitante sem sessão', async () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppProviders>
          <App />
        </AppProviders>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Entre na sua conta' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });
});
