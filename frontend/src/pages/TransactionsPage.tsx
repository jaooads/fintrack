import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState';
import {
  useCategories,
  useDeleteTransaction,
  useTransactions,
} from '../features/finance/finance.hooks';
import type { FinancialType, TransactionFilters } from '../features/finance/finance.types';
import { ApiError } from '../lib/api';
import { currentMonth, formatFinancialDate } from '../utils/date';
import { formatCurrency } from '../utils/money';

export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [actionError, setActionError] = useState<string | null>(null);
  const filters: TransactionFilters = {
    month: searchParams.get('month') ?? currentMonth(),
    type: (searchParams.get('type') as FinancialType | null) ?? undefined,
    categoryId: searchParams.get('categoryId') ?? undefined,
  };
  const transactions = useTransactions(filters);
  const categories = useCategories();
  const deleteTransaction = useDeleteTransaction();

  function updateFilter(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    setSearchParams(next, { replace: true });
  }

  function updateTypeFilter(value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('type', value);
    else next.delete('type');
    next.delete('categoryId');
    setSearchParams(next, { replace: true });
  }

  async function handleDelete(id: string, description: string) {
    if (!window.confirm(`Excluir o lançamento “${description}”?`)) return;
    setActionError(null);
    try {
      await deleteTransaction.mutateAsync(id);
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'Não foi possível excluir.');
    }
  }

  const visibleCategories = categories.data?.filter(
    (category) => !filters.type || category.type === filters.type,
  );

  return (
    <main className="page-container">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Movimentação</p>
          <h1 className="page-title">Lançamentos</h1>
          <p className="page-description">Consulte e organize suas receitas e despesas.</p>
        </div>
        <Link className="button-primary" to="/transactions/new">
          Novo lançamento
        </Link>
      </header>

      <section className="mt-8 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <label className="form-label">
          Mês
          <input
            className="form-control"
            type="month"
            value={filters.month}
            onChange={(event) => updateFilter('month', event.target.value)}
          />
        </label>
        <label className="form-label">
          Tipo
          <select
            className="form-control"
            value={filters.type ?? ''}
            onChange={(event) => updateTypeFilter(event.target.value)}
          >
            <option value="">Todos</option>
            <option value="INCOME">Receitas</option>
            <option value="EXPENSE">Despesas</option>
          </select>
        </label>
        <label className="form-label">
          Categoria
          <select
            className="form-control"
            value={filters.categoryId ?? ''}
            onChange={(event) => updateFilter('categoryId', event.target.value)}
          >
            <option value="">Todas</option>
            {visibleCategories?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <div className="mt-6 space-y-4">
        {actionError && <ErrorState message={actionError} />}
        {transactions.isPending && <LoadingState message="Carregando lançamentos…" />}
        {transactions.isError && <ErrorState message="Não foi possível carregar os lançamentos." />}
        {transactions.data?.length === 0 && (
          <EmptyState
            title="Nenhum lançamento encontrado"
            description="Registre sua primeira receita ou despesa para começar a acompanhar o mês."
            action={
              <Link className="button-primary inline-flex" to="/transactions/new">
                Novo lançamento
              </Link>
            }
          />
        )}
        {transactions.data && transactions.data.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="divide-y divide-slate-100">
              {transactions.data.map((transaction) => {
                const income = transaction.type === 'INCOME';
                return (
                  <article
                    key={transaction.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-semibold ${
                            income ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {income ? 'Receita' : 'Despesa'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {formatFinancialDate(transaction.date)}
                        </span>
                      </div>
                      <h2 className="mt-2 truncate font-semibold">{transaction.description}</h2>
                      <p className="mt-1 text-sm text-slate-500">{transaction.category.name}</p>
                    </div>
                    <p className={`font-semibold ${income ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {income ? '+' : '−'} {formatCurrency(transaction.amount)}
                    </p>
                    <div className="flex gap-2">
                      {transaction.installmentId ? (
                        <Link className="button-secondary" to="/installments">
                          Ver parcelamentos
                        </Link>
                      ) : (
                        <>
                          <Link
                            className="button-secondary"
                            to={`/transactions/${transaction.id}/edit`}
                          >
                            Editar
                          </Link>
                          <button
                            className="button-danger"
                            disabled={deleteTransaction.isPending}
                            onClick={() =>
                              void handleDelete(transaction.id, transaction.description)
                            }
                            type="button"
                          >
                            Excluir
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
