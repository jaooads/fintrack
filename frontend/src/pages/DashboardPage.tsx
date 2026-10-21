import { Link, useSearchParams } from 'react-router-dom';

import { ErrorState, LoadingState } from '../components/ui/PageState';
import { useDashboard } from '../features/finance/finance.hooks';
import { ProjectionPanel } from '../features/finance/ProjectionPanel';
import type { DashboardSummary, FinancialTransaction } from '../features/finance/finance.types';
import { addMonths, currentMonth, formatFinancialDate, formatMonth } from '../utils/date';
import { formatCurrency } from '../utils/money';

export function DashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMonth = searchParams.get('month');
  const month = requestedMonth?.match(/^\d{4}-(0[1-9]|1[0-2])$/) ? requestedMonth : currentMonth();
  const dashboard = useDashboard(month);

  return (
    <main className="page-container">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Visão geral</p>
          <h1 className="page-title">{formatMonth(month)}</h1>
          <p className="page-description">
            Tudo que afeta seu mês, sem contar parcelas duas vezes.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="form-label">
            Mês
            <input
              aria-label="Mês analisado"
              className="form-control w-auto"
              min="1900-01"
              max="9999-12"
              type="month"
              value={month}
              onChange={(event) => {
                if (event.target.value)
                  setSearchParams({ month: event.target.value }, { replace: true });
              }}
            />
          </label>
          <Link className="button-secondary" to={`/planning?month=${month}`}>
            Planejamento
          </Link>
          <Link className="button-primary" to="/transactions/new">
            Novo lançamento
          </Link>
        </div>
      </header>

      {dashboard.isPending && <LoadingState message="Calculando seu mês…" />}
      {dashboard.isError && <ErrorState message="Não foi possível carregar o resumo financeiro." />}
      {dashboard.data && <DashboardContent dashboard={dashboard.data} />}
    </main>
  );
}

function DashboardContent({ dashboard }: { dashboard: DashboardSummary }) {
  return (
    <>
      <section className="mt-8 grid gap-4 xl:grid-cols-[1.25fr_1fr]" aria-label="Resumo financeiro">
        <article
          className={`relative overflow-hidden rounded-3xl p-6 text-white sm:p-8 ${
            dashboard.balance < 0 ? 'bg-rose-700' : 'bg-teal-700'
          }`}
        >
          <div
            className="absolute -right-16 -top-20 size-56 rounded-full bg-white/10"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-white/75">Disponível no mês</p>
          <p className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            {formatCurrency(dashboard.balance)}
          </p>
          <p className="mt-4 max-w-lg text-sm leading-6 text-white/80">
            {formatCurrency(dashboard.income)} em entradas menos {formatCurrency(dashboard.expense)}{' '}
            em despesas.
          </p>
          <Link
            className="mt-6 inline-flex text-sm font-semibold text-white underline-offset-4 hover:underline"
            to={`/planning?month=${dashboard.month}`}
          >
            Ver detalhes do planejamento →
          </Link>
        </article>

        <div className="grid grid-cols-2 gap-3">
          <MetricCard label="Entradas" value={dashboard.income} tone="income" />
          <MetricCard label="Despesas" value={dashboard.expense} tone="expense" />
          <MetricCard label="Ainda comprometido" value={dashboard.committed} />
          <MetricCard label="Guardado" value={dashboard.invested} tone="saved" />
        </div>
      </section>

      <section className="mt-4 grid gap-3 sm:grid-cols-3" aria-label="Composição do mês">
        <DetailCard
          label="Contas fixas"
          value={dashboard.details.fixedExpenses}
          note="Itens que se repetem todo mês"
        />
        <DetailCard
          label="Parcelas"
          value={dashboard.details.installments}
          note={`${formatCurrency(dashboard.installmentSummary.paidThisMonth)} pago neste mês`}
        />
        <DetailCard
          label="Gastos variáveis"
          value={dashboard.details.variableExpenses}
          note="Compras e gastos avulsos"
        />
      </section>

      <ProjectionPanel startMonth={addMonths(dashboard.month, 1)} />

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <CategoryBreakdown dashboard={dashboard} />
        <Payments dashboard={dashboard} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
        <InstallmentOverview dashboard={dashboard} />
        <RecentTransactions dashboard={dashboard} />
      </div>
    </>
  );
}

function MetricCard({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'income' | 'expense' | 'saved';
}) {
  const colors = {
    neutral: 'text-slate-900',
    income: 'text-emerald-700',
    expense: 'text-rose-700',
    saved: 'text-teal-700',
  }[tone];
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <p className="text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
      <p className={`mt-2 text-lg font-semibold tracking-tight sm:text-2xl ${colors}`}>
        {formatCurrency(value)}
      </p>
    </article>
  );
}

function DetailCard({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <p className="font-semibold">{formatCurrency(value)}</p>
      </div>
      <p className="mt-2 text-xs text-slate-500">{note}</p>
    </article>
  );
}

function CategoryBreakdown({ dashboard }: { dashboard: DashboardSummary }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">Para onde foi o dinheiro</h2>
        <p className="mt-1 text-sm text-slate-500">Despesas do mês por categoria.</p>
      </div>
      {dashboard.categories.length ? (
        <div className="mt-6 space-y-5">
          {dashboard.categories.slice(0, 6).map((category) => (
            <div key={category.categoryId}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="truncate font-medium">{category.name}</p>
                <p className="shrink-0 text-slate-600">{formatCurrency(category.amount)}</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-teal-600"
                  style={{ width: `${Math.min(100, category.percentage)}%` }}
                />
              </div>
              <p className="mt-1 text-right text-[11px] text-slate-400">
                {category.percentage.toLocaleString('pt-BR')}%
              </p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyMessage>As categorias aparecerão quando houver despesas no mês.</EmptyMessage>
      )}
    </section>
  );
}

function Payments({ dashboard }: { dashboard: DashboardSummary }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Compromissos do mês</h2>
          <p className="mt-1 text-sm text-slate-500">Contas fixas e parcelas.</p>
        </div>
        <Link
          className="text-sm font-semibold text-teal-700"
          to={`/planning?month=${dashboard.month}`}
        >
          Ver todos
        </Link>
      </div>
      {dashboard.payments.length ? (
        <div className="mt-5 divide-y divide-slate-100">
          {dashboard.payments.map((payment) => (
            <Link
              key={payment.key}
              className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
              to={
                payment.source === 'MONTHLY'
                  ? `/planning/${payment.resourceId}/edit?month=${dashboard.month}`
                  : `/installments/${payment.resourceId}`
              }
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium">{payment.description}</p>
                  <PaymentStatus status={payment.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {payment.category} · {formatFinancialDate(payment.date)}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold">{formatCurrency(payment.amount)}</p>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyMessage>Nenhum compromisso neste mês.</EmptyMessage>
      )}
    </section>
  );
}

function PaymentStatus({ status }: { status: DashboardSummary['payments'][number]['status'] }) {
  const labels = { EXPECTED: 'Mensal', PENDING: 'Pendente', PAID: 'Pago', OVERDUE: 'Atrasado' };
  const colors = {
    EXPECTED: 'bg-slate-100 text-slate-600',
    PENDING: 'bg-amber-50 text-amber-700',
    PAID: 'bg-emerald-50 text-emerald-700',
    OVERDUE: 'bg-rose-50 text-rose-700',
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${colors[status]}`}>
      {labels[status]}
    </span>
  );
}

function InstallmentOverview({ dashboard }: { dashboard: DashboardSummary }) {
  const summary = dashboard.installmentSummary;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Parcelamentos</h2>
          <p className="mt-1 text-sm text-slate-500">O que ainda falta quitar.</p>
        </div>
        <Link className="text-sm font-semibold text-teal-700" to="/installments">
          Abrir
        </Link>
      </div>
      <p className="mt-6 text-3xl font-semibold tracking-tight">
        {formatCurrency(summary.remainingAmount)}
      </p>
      <p className="mt-1 text-sm text-slate-500">saldo restante</p>
      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5">
        <div>
          <p className="text-xs text-slate-500">Compras ativas</p>
          <p className="mt-1 font-semibold">{summary.activePurchases}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Parcelas atrasadas</p>
          <p className={`mt-1 font-semibold ${summary.overdueInstallments ? 'text-rose-700' : ''}`}>
            {summary.overdueInstallments}
          </p>
        </div>
      </div>
    </section>
  );
}

function RecentTransactions({ dashboard }: { dashboard: DashboardSummary }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Movimentações recentes</h2>
          <p className="mt-1 text-sm text-slate-500">Últimos registros do mês.</p>
        </div>
        <Link
          className="text-sm font-semibold text-teal-700"
          to={`/transactions?month=${dashboard.month}`}
        >
          Ver todos
        </Link>
      </div>
      {dashboard.recentTransactions.length ? (
        <div className="mt-5 divide-y divide-slate-100">
          {dashboard.recentTransactions.map((transaction) => (
            <TransactionRow key={transaction.id} transaction={transaction} />
          ))}
        </div>
      ) : (
        <EmptyMessage>Nenhuma movimentação registrada neste mês.</EmptyMessage>
      )}
    </section>
  );
}

function TransactionRow({ transaction }: { transaction: FinancialTransaction }) {
  const income = transaction.type === 'INCOME';
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{transaction.description}</p>
        <p className="mt-1 text-xs text-slate-500">
          {transaction.category.name} · {formatFinancialDate(transaction.date)}
        </p>
      </div>
      <p
        className={`shrink-0 text-sm font-semibold ${income ? 'text-emerald-700' : 'text-rose-700'}`}
      >
        {income ? '+' : '−'} {formatCurrency(transaction.amount)}
      </p>
    </div>
  );
}

function EmptyMessage({ children }: { children: string }) {
  return (
    <p className="mt-5 rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">{children}</p>
  );
}
