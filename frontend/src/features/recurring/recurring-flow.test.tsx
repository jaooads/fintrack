import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { AppProviders } from '../../app/providers';
import * as financeService from '../finance/finance.service';
import * as installmentService from '../installments/installment.service';
import * as recurringService from './recurring.service';
import type { OccurrenceSchedule, RecurringTransaction } from './recurring.types';

vi.mock(import('../auth/auth.service'), async (importOriginal) => ({
  ...(await importOriginal()),
  getSession: async () => ({ user: { id: 'a', name: 'Ana', email: 'ana@example.com' } }),
  onSessionUserChange: () => () => {},
}));
vi.mock('../finance/finance.service');
vi.mock('../installments/installment.service');
vi.mock('./recurring.service');

const expense = {
  id: 'expense-a',
  name: 'Assinaturas',
  type: 'EXPENSE' as const,
  createdAt: '',
  updatedAt: '',
};
const income = { ...expense, id: 'income-a', name: 'Salário', type: 'INCOME' as const };
function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
}
function schedule(expectedExpense = 0): OccurrenceSchedule {
  return {
    startDate: '',
    endDate: '',
    projectionOnly: false,
    expectedIncome: 0,
    expectedExpense,
    expectedBalance: -expectedExpense,
    occurrences: [],
  };
}
function fixture(): RecurringTransaction {
  return {
    id: 'recurring-a',
    description: 'Internet',
    categoryId: expense.id,
    category: expense,
    type: 'EXPENSE',
    amount: 9990,
    dayOfMonth: 31,
    startDate: '2026-01-01',
    endDate: null,
    active: true,
    includeInProjection: true,
    createdAt: '',
    updatedAt: '',
  };
}

beforeEach(() => {
  vi.mocked(financeService.getCategories).mockResolvedValue([expense, income]);
  vi.mocked(financeService.getTransactions).mockResolvedValue([]);
  vi.mocked(installmentService.getPurchases).mockResolvedValue([]);
  vi.mocked(recurringService.getOccurrenceSchedule).mockResolvedValue(schedule());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('planejamento mensal', () => {
  it('cadastra em centavos, mostra a conta fixa e recalcula ao pausar', async () => {
    const user = userEvent.setup();
    let saved: RecurringTransaction | null = null;
    vi.mocked(recurringService.saveRecurring).mockImplementation(async (input) => {
      saved = { ...fixture(), ...input };
      return saved;
    });
    vi.mocked(recurringService.getRecurrences).mockImplementation(async () =>
      saved ? [saved] : [],
    );
    vi.mocked(recurringService.setRecurringActive).mockImplementation(async (_id, active) => {
      saved = { ...saved!, active };
      return saved;
    });
    vi.mocked(recurringService.getOccurrenceSchedule).mockImplementation(async (month) =>
      saved?.active
        ? {
            ...schedule(9990),
            occurrences: [
              {
                key: `${saved.id}:${month}-28`,
                recurringId: saved.id,
                description: saved.description,
                category: expense,
                type: 'EXPENSE',
                amount: 9990,
                date: `${month}-28`,
                includeInProjection: true,
              },
            ],
          }
        : schedule(),
    );
    mount('/planning/new');
    await screen.findByRole('option', { name: 'Assinaturas' });
    await user.type(screen.getByLabelText('Descrição'), 'Internet');
    await user.selectOptions(screen.getByLabelText('Categoria'), expense.id);
    await user.type(screen.getByLabelText('Valor por mês'), '99,90');
    await user.clear(screen.getByLabelText('Dia do mês'));
    await user.type(screen.getByLabelText('Dia do mês'), '31');
    await user.clear(screen.getByLabelText('Começar em'));
    await user.type(screen.getByLabelText('Começar em'), '2026-01-01');
    await user.click(screen.getByRole('button', { name: 'Salvar item mensal' }));
    expect(await screen.findByRole('heading', { name: 'Planejamento' })).toBeInTheDocument();
    expect(recurringService.saveRecurring).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 9990,
        dayOfMonth: 31,
        endDate: null,
        active: true,
        includeInProjection: true,
      }),
      undefined,
    );
    await user.click(screen.getByText('Gerenciar itens mensais'));
    await user.click(await screen.findByRole('button', { name: 'Pausar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Item mensal pausado');
    expect(screen.getByText('Nenhuma despesa fixa neste mês.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ativar' })).toBeInTheDocument();
  });

  it('edita tipo e categoria, remove término e preserva as configurações internas', async () => {
    const user = userEvent.setup();
    const current = { ...fixture(), endDate: '2026-12-31', includeInProjection: false };
    vi.mocked(recurringService.getRecurring).mockResolvedValue(current);
    vi.mocked(recurringService.getRecurrences).mockResolvedValue([current]);
    vi.mocked(recurringService.saveRecurring).mockResolvedValue(current);
    mount('/planning/recurring-a/edit');
    await screen.findByDisplayValue('Internet');
    await screen.findByRole('option', { name: 'Assinaturas' });
    await user.selectOptions(screen.getByLabelText('Este item é'), 'INCOME');
    expect(screen.getByLabelText('Categoria')).toHaveValue('');
    await user.selectOptions(screen.getByLabelText('Categoria'), income.id);
    await user.clear(screen.getByLabelText('Repetir até (opcional)'));
    await user.click(screen.getByRole('button', { name: 'Salvar item mensal' }));
    await waitFor(() =>
      expect(recurringService.saveRecurring).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'INCOME',
          categoryId: income.id,
          endDate: null,
          includeInProjection: false,
        }),
        'recurring-a',
      ),
    );
  });

  it('pede confirmação antes de excluir e invalida a lista após exclusão', async () => {
    const user = userEvent.setup();
    let deleted = false;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.mocked(recurringService.getRecurrences).mockImplementation(async () =>
      deleted ? [] : [fixture()],
    );
    vi.mocked(recurringService.deleteRecurring).mockImplementation(async () => {
      deleted = true;
    });
    mount('/planning');
    await user.click(await screen.findByText('Gerenciar itens mensais'));
    await user.click(await screen.findByRole('button', { name: 'Excluir' }));
    expect(deleted).toBe(false);
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText('Você ainda não possui itens mensais.')).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Excluir o item mensal'));
  });
});
