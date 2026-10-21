import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';

import { formatMonth } from '../../utils/date';
import { formatCurrency } from '../../utils/money';
import { useProjection } from './finance.hooks';

const ProjectionChart = lazy(() =>
  import('./ProjectionChart').then((module) => ({ default: module.ProjectionChart })),
);

export function ProjectionPanel({ startMonth }: { startMonth: string }) {
  const [period, setPeriod] = useState(6);
  const projection = useProjection(startMonth, period);

  return (
    <section
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      aria-labelledby="projection-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Projeção</p>
          <h2 className="mt-2 text-xl font-semibold" id="projection-title">
            Quando as contas vão aliviar?
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Renda mensal, contas fixas e parcelas futuras. Gastos variáveis não entram.
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1" aria-label="Período da projeção">
          {[6, 12].map((months) => (
            <button
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                period === months ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500'
              }`}
              key={months}
              onClick={() => setPeriod(months)}
              type="button"
            >
              {months} meses
            </button>
          ))}
        </div>
      </div>

      {projection.isPending && (
        <p className="mt-6 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
          Calculando os próximos meses…
        </p>
      )}
      {projection.isError && (
        <p className="mt-6 rounded-xl bg-rose-50 p-6 text-center text-sm text-rose-700">
          Não foi possível calcular a projeção agora.
        </p>
      )}
      {projection.data && <ProjectionContent projection={projection.data} />}
    </section>
  );
}

function ProjectionContent({
  projection,
}: {
  projection: NonNullable<ReturnType<typeof useProjection>['data']>;
}) {
  const hasProjectedValues = projection.months.some(
    (month) => month.expectedIncome !== 0 || month.totalCommitted !== 0,
  );
  if (!hasProjectedValues) {
    return (
      <div className="mt-6 rounded-2xl bg-slate-50 p-6 text-center">
        <p className="font-medium">Ainda não há valores para projetar.</p>
        <p className="mt-1 text-sm text-slate-500">
          Adicione sua renda e contas mensais para visualizar os próximos meses.
        </p>
        <Link className="button-secondary mt-4" to="/planning/new">
          Adicionar item mensal
        </Link>
      </div>
    );
  }

  const hasProjectedIncome = projection.months.some((month) => month.expectedIncome > 0);
  const bestMonth = projection.months.reduce((best, month) =>
    month.estimatedAvailable > best.estimatedAvailable ? month : best,
  );
  return (
    <>
      {!hasProjectedIncome && (
        <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          Nenhuma renda mensal está incluída. Para uma previsão útil, registre seu salário como item
          mensal no{' '}
          <Link className="font-semibold underline" to="/planning">
            planejamento
          </Link>
          .
        </div>
      )}
      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_15rem]">
        <Suspense
          fallback={
            <div className="h-72 animate-pulse rounded-xl bg-slate-50" aria-hidden="true" />
          }
        >
          <ProjectionChart months={projection.months} />
        </Suspense>
        <aside className="rounded-2xl bg-teal-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">Melhor mês</p>
          <p className="mt-2 font-semibold">{formatMonth(bestMonth.month)}</p>
          <p className="mt-3 text-2xl font-semibold text-teal-800">
            {formatCurrency(bestMonth.estimatedAvailable)}
          </p>
          <p className="mt-1 text-xs leading-5 text-teal-800/70">disponível pela previsão atual</p>
        </aside>
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Meses projetados">
        {projection.months.map((month) => (
          <article className="rounded-xl border border-slate-100 p-4" key={month.month}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">{formatMonth(month.month)}</p>
              <p
                className={`text-sm font-semibold ${
                  month.estimatedAvailable < 0 ? 'text-rose-700' : 'text-teal-700'
                }`}
              >
                {formatCurrency(month.estimatedAvailable)}
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Fixas {formatCurrency(month.recurringExpenses)} · Parcelas{' '}
              {formatCurrency(month.installments)}
            </p>
          </article>
        ))}
      </div>

      {projection.insights.length > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h3 className="text-sm font-semibold">Alívios previstos</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {projection.insights.map((insight) => (
              <Link
                className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950 transition hover:bg-amber-100"
                key={insight.purchaseId}
                to={`/installments/${insight.purchaseId}`}
              >
                <span aria-hidden="true">🎉 </span>
                <strong>{formatMonth(insight.month)}:</strong> “{insight.description}” termina e
                libera {formatCurrency(insight.amountReleased)} por mês.
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
