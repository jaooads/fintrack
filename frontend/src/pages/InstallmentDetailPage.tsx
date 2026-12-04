import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { ErrorState, LoadingState } from '../components/ui/PageState';
import {
  useChangeInstallment,
  useDeletePurchase,
  usePurchase,
} from '../features/installments/installment.hooks';
import { PurchaseProgress, PurchaseStatus } from '../features/installments/PurchaseProgress';
import { ApiError } from '../lib/api';
import { formatFinancialDate } from '../utils/date';
import { formatCurrency } from '../utils/money';

export function InstallmentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const query = usePurchase(id);
  const change = useChangeInstallment();
  const deletion = useDeletePurchase();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = change.isPending || deletion.isPending;

  async function changeStatus(installmentId: string, action: 'pay' | 'reopen') {
    if (
      action === 'reopen' &&
      !window.confirm(
        purchase?.paymentMethod === 'CREDIT_CARD'
          ? 'Reabrir esta parcela? O lançamento da fatura não será alterado.'
          : 'Reabrir esta parcela e remover a despesa vinculada dos lançamentos?',
      )
    )
      return;
    setError(null);
    setNotice(null);
    try {
      await change.mutateAsync({ id: installmentId, action });
      setNotice(
        action === 'pay'
          ? purchase?.paymentMethod === 'CREDIT_CARD'
            ? 'Parcela paga. O saldo continua sendo contabilizado somente pela fatura do cartão.'
            : 'Parcela paga. A despesa foi registrada nos lançamentos de hoje.'
          : purchase?.paymentMethod === 'CREDIT_CARD'
            ? 'Parcela reaberta. O lançamento da fatura não foi alterado.'
            : 'Parcela reaberta e despesa vinculada removida.',
      );
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Não foi possível atualizar a parcela.');
    }
  }

  async function remove() {
    if (!id || !window.confirm('Excluir este parcelamento e todas as suas parcelas?')) return;
    setError(null);
    try {
      await deletion.mutateAsync(id);
      navigate('/installments');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Não foi possível excluir.');
    }
  }

  const purchase = query.data;
  if (query.isPending)
    return (
      <main className="page-container">
        <LoadingState message="Carregando parcelas…" />
      </main>
    );
  if (!purchase)
    return (
      <main className="page-container">
        <ErrorState message="Não foi possível localizar este parcelamento." />
        <Link className="button-secondary mt-4" to="/installments">
          Voltar
        </Link>
      </main>
    );

  return (
    <main className="page-container">
      <Link className="text-sm font-semibold text-teal-700" to="/installments">
        ← Parcelamentos
      </Link>
      <header className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <PurchaseStatus status={purchase.status} />
          <h1 className="page-title mt-3">{purchase.description}</h1>
          <p className="page-description">
            {purchase.category.name} · Primeiro vencimento em{' '}
            {formatFinancialDate(purchase.firstDueDate)}
          </p>
        </div>
        <div className="flex gap-2">
          {(purchase.paidCount === 0 || purchase.paymentMethod === 'DIRECT') && (
            <Link className="button-secondary" to={`/installments/${purchase.id}/edit`}>
              Editar
            </Link>
          )}
          <button
            type="button"
            className="button-danger"
            disabled={busy || purchase.paidCount > 0}
            onClick={() => void remove()}
          >
            Excluir
          </button>
        </div>
      </header>
      <section className="mt-7 grid gap-4 sm:grid-cols-3">
        {[
          ['Valor total', purchase.totalAmount],
          ['Valor já pago', purchase.paidAmount],
          ['Saldo restante', purchase.remainingAmount],
        ].map(([label, amount]) => (
          <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{formatCurrency(Number(amount))}</p>
          </article>
        ))}
      </section>
      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
        <PurchaseProgress purchase={purchase} />
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm text-slate-600">
          <p>
            {purchase.paymentMethod === 'CREDIT_CARD'
              ? 'Pagamento na fatura do cartão'
              : 'Pagamento por fora da fatura'}
          </p>
          <p>{purchase.remainingCount} parcelas restantes</p>
          <p>Último vencimento: {formatFinancialDate(purchase.finalDueDate)}</p>
          {purchase.nextInstallment && (
            <p>Próxima parcela: {formatFinancialDate(purchase.nextInstallment.dueDate)}</p>
          )}
        </div>
        <p className="mt-4 text-sm leading-6 text-slate-500">
          {purchase.paymentMethod === 'CREDIT_CARD'
            ? 'Ao marcar como paga, a parcela não gera outra despesa, pois o valor é contabilizado pelo lançamento da fatura.'
            : 'Ao marcar como paga, a parcela gera uma despesa na data de hoje.'}{' '}
          Use a reabertura para desfazer o pagamento. O último vencimento é o término previsto do
          cronograma; parcelas atrasadas continuam em aberto.
        </p>
        {purchase.paidCount > 0 && (
          <p className="mt-2 text-sm text-slate-500">
            {purchase.paymentMethod === 'DIRECT'
              ? 'A forma de pagamento ainda pode ser corrigida. Para editar os demais dados ou excluir esta compra, reabra antes todas as parcelas pagas.'
              : 'Para editar ou excluir esta compra, reabra antes todas as parcelas pagas.'}
          </p>
        )}
      </section>
      {error && (
        <div className="mt-5">
          <ErrorState message={error} />
        </div>
      )}
      {notice && (
        <p role="status" className="mt-5 rounded-xl bg-teal-50 p-4 text-sm text-teal-800">
          {notice}
        </p>
      )}
      <section className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <h2 className="border-b border-slate-100 px-5 py-4 text-lg font-semibold">Parcelas</h2>
        <div className="divide-y divide-slate-100">
          {purchase.installments.map((installment) => (
            <article
              key={installment.id}
              className="flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div>
                <p className="font-semibold">
                  {String(installment.number).padStart(2, '0')}/{purchase.installmentCount} ·{' '}
                  {formatCurrency(installment.amount)}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Vencimento: {formatFinancialDate(installment.dueDate)}
                </p>
                {installment.paidAt && (
                  <p className="mt-1 text-xs text-slate-500">
                    Pagamento registrado em{' '}
                    {new Date(installment.paidAt).toLocaleString('pt-BR', {
                      timeZone: 'America/Sao_Paulo',
                    })}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`text-sm font-medium ${installment.status === 'PAID' ? 'text-emerald-700' : installment.status === 'OVERDUE' ? 'text-amber-700' : 'text-slate-500'}`}
                >
                  {{ PAID: 'Paga', OVERDUE: 'Atrasada', PENDING: 'Pendente' }[installment.status]}
                </span>
                <button
                  className={installment.status === 'PAID' ? 'button-secondary' : 'button-primary'}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void changeStatus(
                      installment.id,
                      installment.status === 'PAID' ? 'reopen' : 'pay',
                    )
                  }
                >
                  {installment.status === 'PAID' ? 'Reabrir' : 'Marcar paga'}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
