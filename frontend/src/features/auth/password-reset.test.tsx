import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { AppProviders } from '../../app/providers';
import * as authService from './auth.service';

vi.mock('./auth.service');

beforeEach(() => {
  vi.mocked(authService.getSession).mockResolvedValue(null);
  vi.mocked(authService.onSessionUserChange).mockReturnValue(() => {});
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
}

it('pede o link sem revelar se o e-mail existe', async () => {
  const user = userEvent.setup();
  mount('/forgot-password');
  await user.type(await screen.findByLabelText('E-mail'), 'ana@example.com');
  await user.click(screen.getByRole('button', { name: 'Enviar link' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Se houver uma conta');
  expect(authService.requestPasswordReset).toHaveBeenCalledWith('ana@example.com');
});

it('exige senhas iguais e salva a nova senha', async () => {
  const user = userEvent.setup();
  vi.mocked(authService.getSession).mockResolvedValue({
    user: { id: 'ana', name: 'Ana', email: 'ana@example.com' },
  });
  mount('/reset-password');
  await user.type(await screen.findByLabelText('Nova senha'), 'senha-nova-123');
  const confirmation = screen.getByLabelText('Confirme a nova senha');
  await user.type(confirmation, 'outra-senha');
  await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
  expect(await screen.findByText('As senhas não coincidem.')).toBeInTheDocument();
  expect(authService.updatePassword).not.toHaveBeenCalled();
  await user.clear(confirmation);
  await user.type(confirmation, 'senha-nova-123');
  await user.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
  await vi.waitFor(() => expect(authService.updatePassword).toHaveBeenCalledWith('senha-nova-123'));
});

it('recusa um link expirado e oferece outro', async () => {
  mount('/reset-password');
  expect(await screen.findByText('Este link é inválido ou já expirou.')).toBeInTheDocument();
  expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Pedir um novo link' })).toBeInTheDocument();
});

it('mostra a confirmação de e-mail quando o cadastro não abre sessão', async () => {
  const user = userEvent.setup();
  vi.mocked(authService.register).mockResolvedValue(null);
  mount('/register');
  await user.type(await screen.findByLabelText('Nome'), 'Ana');
  await user.type(screen.getByLabelText('E-mail'), 'ana@example.com');
  await user.type(screen.getByLabelText('Senha'), 'senha-segura-123');
  await user.type(screen.getByLabelText('Confirme a senha'), 'senha-segura-123');
  await user.click(screen.getByRole('button', { name: 'Criar conta' }));
  expect(await screen.findByRole('status')).toHaveTextContent('link de confirmação');
});
