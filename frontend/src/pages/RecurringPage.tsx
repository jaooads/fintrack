import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { ErrorState, LoadingState } from '../components/ui/PageState';
import { useTransactions } from '../features/finance/finance.hooks';
import type { FinancialType } from '../features/finance/finance.types';
import { usePurchases } from '../features/installments/installment.hooks';
import { buildMonthlyPlan } from '../features/recurring/monthly-plan';
import {
  useDeleteRecurring,
  useOccurrenceSchedule,
  useRecurrences,
  useSetRecurringActive,
} from '../features/recurring/recurring.hooks';
import type { RecurringTransaction } from '../features/recurring/recurring.types';
import { ApiError } from '../lib/api';
import { currentMonth, formatFinancialDate, formatMonth } from '../utils/date';
import { formatCurrency } from '../utils/money';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export function RecurringPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMonth = searchParams.get('month');
  const month = requestedMonth?.match(/^\d{4}-(0[1-9]|1[0-2])$/) ? requestedMonth : currentMonth();
  const [year, monthNumber] = month.split('-').map(Number);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const schedule = useOccurrenceSchedule(month, false);
  const transactions = useTransactions({ month });
  const purchases = usePurchases();
  const rules = useRecurrences();
  const activation = useSetRecurringActive();
  const deletion = useDeleteRecurring();
  const busy = activation.isPending || deletion.isPending;
  const plan = useMemo(() => {
    if (!schedule.data || !transactions.data || !purchases.data) return null;
    return buildMonthlyPlan(month, schedule.data, transactions.data, purchases.data);
  }, [month, purchases.data, schedule.data, transactions.data]);
  const loading = schedule.isPending || transactions.isPending || purchases.isPending;
  const failed = schedule.isError || transactions.isError || purchases.isError;

  function selectMonth(nextMonth: string) {
    setSearchParams({ month: nextMonth }, { replace: true });
  }

  function changeYear(direction: -1 | 1) {
    const nextYear = Math.min(9999, Math.max(1900, year + direction));
    selectMonth(`${nextYear}-${String(monthNumber).padStart(2, '0')}`);
  }

  async function toggle(rule: RecurringTransaction) {
    setError(null);
    setNotice(null);
    try {
      await activation.mutateAsync({ id: rule.id, active: !rule.active });
      setNotice(rule.active ? 'Item mensal pausado.' : 'Item mensal ativado.');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Não foi possível alterar o item.');
    }
  }

  async function remove(rule: RecurringTransaction) {
    if (!window.confirm(`Excluir o item mensal “${rule.description}”?`)) return;
    setError(null);
    setNotice(null);
    try {
      await deletion.mutateAsync(rule.id);
      setNotice('Item mensal excluído.');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Não foi possível excluir o item.');
    }
  }

  return (
    <main className="page-container">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Seu controle do mês</p>
          <h1 className="page-title">Planejamento</h1>
          <p className="page-description">
            Receitas, contas fixas e gastos variáveis de um jeito simples.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="button-secondary" to={`/transactions/new?month=${month}&from=planning`}>
            Novo gasto
          </Link>
          <Link className="button-primary" to={`/planning/new?month=${month}`}>
            Novo item mensal
          </Link>
        </div>
      </header>

      <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
          <button
            aria-label={`Ver ${year - 1}`}
            className="button-secondary"
            disabled={year <= 1900}
            onClick={() => changeYear(-1)}
            type="button"
          >
            ←
          </button>
          <div className="text-center">
            <p className="text-xs font-medium text-slate-500">Ano</p>
            <p className="text-xl font-semibold">{year}</p>
          </div>
          <button
            aria-label={`Ver ${year + 1}`}
            className="button-secondary"
            disabled={year >= 9999}
            onClick={() => changeYear(1)}
            type="button"
          >
            →
          </button>
        </div>
        <div className="grid grid-cols-6 border-slate-200 sm:grid-cols-12">
          {MONTHS.map((label, index) => {
            const value = `${year}-${String(index + 1).padStart(2, '0')}`;
            const selected = value === month;
            return (
              <button
                key={value}
                aria-current={selected ? 'date' : undefined}
                className={`border-r border-b border-slate-100 px-2 py-3 text-xs font-semibold transition sm:border-b-0 ${
                  selected
                    ? 'bg-teal-700 text-white'
                    : 'bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                }`}
                onClick={() => selectMonth(value)}
                type="button"
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-teal-700">Mês selecionado</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">{formatMonth(month)}</h2>
        </div>
        <p className="max-w-xl text-sm leading-6 text-slate-500">
          Itens mensais são repetidos automaticamente. Gastos variáveis aparecem quando você os
          registra.
        </p>
      </div>

      {loading && <LoadingState message="Organizando seu mês…" />}
      {failed && <ErrorState message="Não foi possível carregar o planejamento deste mês." />}

      {plan && (
        <>
          <section
            className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            aria-label="Resumo do mês"
          >
            <SummaryCard
              label="Entradas"
              value={plan.income}
              note="Renda mensal + extras"
              tone="income"
            />
            <SummaryCard
              label="Fixas"
              value={plan.fixed + plan.installmentTotal}
              note="Contas mensais + parcelas"
              tone="fixed"
            />
            <SummaryCard
              label="Variáveis"
              value={plan.variable}
              note="Gastos registrados no mês"
              tone="variable"
            />
            <SummaryCard
              label="Disponível"
              value={plan.available}
              note="Entradas menos todos os gastos"
              tone={plan.available < 0 ? 'negative' : 'available'}
            />
          </section>

          <div className="mt-6 grid gap-5 xl:grid-cols-2">
            <PlanSection
              title="Receitas"
              description="Sua renda mensal e entradas extras."
              total={plan.income}
              accent="income"
              action={
                <Link
                  className="text-sm font-semibold text-teal-700"
                  to={`/planning/new?type=INCOME&month=${month}`}
                >
                  Adicionar renda
                </Link>
              }
            >
              {plan.monthlyIncome.map((item) => (
                <PlanRow
                  key={item.key}
                  title={item.description}
                  detail={`${item.category.name} · ${formatFinancialDate(item.date)}`}
                  amount={item.amount}
                  type="INCOME"
                  badge="Mensal"
                  to={`/planning/${item.recurringId}/edit?month=${month}`}
                />
              ))}
              {plan.extraIncome.map((item) => (
                <PlanRow
                  key={item.id}
                  title={item.description}
                  detail={`${item.category.name} · ${formatFinancialDate(item.date)}`}
                  amount={item.amount}
                  type="INCOME"
                  badge="Extra"
                  to={`/transactions/${item.id}/edit`}
                />
              ))}
              {plan.monthlyIncome.length === 0 && plan.extraIncome.length === 0 && (
                <EmptyLine message="Nenhuma receita neste mês." />
              )}
            </PlanSection>

            <PlanSection
              title="Despesas fixas"
              description="Contas mensais e parcelas já comprometidas."
              total={plan.fixed + plan.installmentTotal}
              accent="fixed"
              action={
                <Link
                  className="text-sm font-semibold text-teal-700"
                  to={`/planning/new?type=EXPENSE&month=${month}`}
                >
                  Adicionar conta fixa
                </Link>
              }
            >
              {plan.fixedExpenses.map((item) => (
                <PlanRow
                  key={item.key}
                  title={item.description}
                  detail={`${item.category.name} · vence em ${formatFinancialDate(item.date)}`}
                  amount={item.amount}
                  type="EXPENSE"
                  badge="Mensal"
                  to={`/planning/${item.recurringId}/edit?month=${month}`}
                />
              ))}
              {plan.installments.map((item) => (
                <PlanRow
                  key={item.id}
                  title={item.purchaseDescription}
                  detail={`${item.categoryName} · parcela ${item.number} · ${formatFinancialDate(item.dueDate)}`}
                  amount={item.amount}
                  type="EXPENSE"
                  badge={item.paidAt ? 'Paga' : item.status === 'OVERDUE' ? 'Atrasada' : 'Parcela'}
                  to={`/installments/${item.purchaseId}`}
                />
              ))}
              {plan.fixedExpenses.length === 0 && plan.installments.length === 0 && (
                <EmptyLine message="Nenhuma despesa fixa neste mês." />
              )}
            </PlanSection>
          </div>

          <PlanSection
            className="mt-5"
            title="Despesas variáveis"
            description="Compras e gastos que mudam de um mês para outro."
            total={plan.variable}
            accent="variable"
            action={
              <Link
                className="text-sm font-semibold text-teal-700"
                to={`/transactions/new?type=EXPENSE&month=${month}&from=planning`}
              >
                Adicionar gasto
              </Link>
            }
          >
            {plan.variableExpenses.map((item) => (
              <PlanRow
                key={item.id}
                title={item.description}
                detail={`${item.category.name} · ${formatFinancialDate(item.date)}`}
                amount={item.amount}
                type="EXPENSE"
                to={`/transactions/${item.id}/edit`}
              />
            ))}
            {plan.variableExpenses.length === 0 && (
              <EmptyLine message="Nenhum gasto variável registrado neste mês." />
            )}
          </PlanSection>
        </>
      )}

      <details className="mt-8 rounded-2xl border border-slate-200 bg-white">
        <summary className="cursor-pointer list-none px-5 py-4 font-semibold marker:hidden">
          Gerenciar itens mensais
          <span className="ml-2 text-sm font-normal text-slate-500">
            ({rules.data?.length ?? 0})
          </span>
        </summary>
        <div className="border-t border-slate-100 px-5 pb-5">
          <p className="py-4 text-sm leading-6 text-slate-500">
            Pause uma renda ou conta quando ela deixar de fazer parte do seu mês.
          </p>
          {notice && (
            <p role="status" className="mb-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-800">
              {notice}
            </p>
          )}
          {error && <ErrorState message={error} />}
          {rules.isPending && <LoadingState message="Carregando itens mensais…" />}
          {rules.isError && <ErrorState message="Não foi possível carregar os itens mensais." />}
          {rules.data?.length === 0 && <EmptyLine message="Você ainda não possui itens mensais." />}
          <div className="divide-y divide-slate-100">
            {rules.data?.map((rule) => (
              <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-medium">{rule.description}</p>
                    {!rule.active && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                        Pausado
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {rule.type === 'INCOME' ? 'Renda mensal' : 'Despesa fixa'} ·{' '}
                    {formatCurrency(rule.amount)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    className="button-secondary"
                    to={`/planning/${rule.id}/edit?month=${month}`}
                  >
                    Editar
                  </Link>
                  <button
                    className="button-secondary"
                    disabled={busy}
                    onClick={() => void toggle(rule)}
                    type="button"
                  >
                    {rule.active ? 'Pausar' : 'Ativar'}
                  </button>
                  <button
                    className="button-danger"
                    disabled={busy}
                    onClick={() => void remove(rule)}
                    type="button"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </details>
    </main>
  );
}

function SummaryCard({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: number;
  note: string;
  tone: 'income' | 'fixed' | 'variable' | 'available' | 'negative';
}) {
  const styles = {
    income: 'border-emerald-200 bg-emerald-50/60 text-emerald-900',
    fixed: 'border-amber-200 bg-amber-50/60 text-amber-950',
    variable: 'border-sky-200 bg-sky-50/60 text-sky-950',
    available: 'border-teal-700 bg-teal-700 text-white',
    negative: 'border-rose-700 bg-rose-700 text-white',
  }[tone];
  const noteStyle =
    tone === 'available' || tone === 'negative' ? 'text-white/75' : 'text-slate-500';

  return (
    <article className={`rounded-2xl border p-5 ${styles}`}>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{formatCurrency(value)}</p>
      <p className={`mt-2 text-xs ${noteStyle}`}>{note}</p>
    </article>
  );
}

function PlanSection({
  title,
  description,
  total,
  accent,
  action,
  className = '',
  children,
}: {
  title: string;
  description: string;
  total: number;
  accent: 'income' | 'fixed' | 'variable';
  action: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const accentClass = { income: 'bg-emerald-500', fixed: 'bg-amber-500', variable: 'bg-sky-500' }[
    accent
  ];
  return (
    <section
      className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 p-5">
        <div className="flex gap-3">
          <span className={`mt-1 h-10 w-1 rounded-full ${accentClass}`} aria-hidden="true" />
          <div>
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">{formatCurrency(total)}</p>
          <div className="mt-1">{action}</div>
        </div>
      </div>
      <div className="divide-y divide-slate-100 border-t border-slate-100 px-5">{children}</div>
    </section>
  );
}

function PlanRow({
  title,
  detail,
  amount,
  type,
  to,
  badge,
}: {
  title: string;
  detail: string;
  amount: number;
  type: FinancialType;
  to: string;
  badge?: string;
}) {
  return (
    <Link className="flex items-center justify-between gap-4 py-4 hover:text-teal-800" to={to}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium">{title}</p>
          {badge && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {badge}
            </span>
          )}
        </div>
        <p className="mt-1 truncate text-xs text-slate-500">{detail}</p>
      </div>
      <p
        className={`shrink-0 font-semibold ${type === 'INCOME' ? 'text-emerald-700' : 'text-slate-900'}`}
      >
        {type === 'INCOME' ? '+' : '−'} {formatCurrency(amount)}
      </p>
    </Link>
  );
}

function EmptyLine({ message }: { message: string }) {
  return <p className="py-6 text-center text-sm text-slate-500">{message}</p>;
}
