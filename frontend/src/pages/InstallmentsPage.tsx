import { Link } from 'react-router-dom';

import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState';
import { usePurchases } from '../features/installments/installment.hooks';
import { PurchaseProgress, PurchaseStatus } from '../features/installments/PurchaseProgress';
import { formatFinancialDate } from '../utils/date';
import { formatCurrency } from '../utils/money';

export function InstallmentsPage() {
  const query = usePurchases();
  return (
    <main className="page-container">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Compromissos</p>
          <h1 className="page-title">Parcelamentos</h1>
          <p className="page-description">Acompanhe cada compra e quanto falta para quitar.</p>
        </div>
        <Link className="button-primary" to="/installments/new">
          Novo parcelamento
        </Link>
      </header>
      <div className="mt-8">
        {query.isPending && <LoadingState message="Carregando parcelamentos…" />}
        {query.isError && <ErrorState message="Não foi possível carregar os parcelamentos." />}
        {query.data?.length === 0 && (
          <EmptyState
            title="Você ainda não possui parcelamentos"
            description="Cadastre sua primeira compra parcelada para acompanhar os pagamentos e o saldo restante."
            action={
              <Link className="button-primary" to="/installments/new">
                Novo parcelamento
              </Link>
            }
          />
        )}
        {query.data && (
          <div className="grid gap-5 xl:grid-cols-2">
            {query.data.map((purchase) => (
              <article
                key={purchase.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">
                    <Link className="hover:text-teal-700" to={`/installments/${purchase.id}`}>
                      {purchase.description}
                    </Link>
                  </h2>
                  <PurchaseStatus status={purchase.status} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {purchase.category.name} · Total {formatCurrency(purchase.totalAmount)}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-500">
                  {purchase.paymentMethod === 'CREDIT_CARD'
                    ? 'Na fatura do cartão'
                    : 'Por fora da fatura'}
                </p>
                <div className="my-5">
                  <PurchaseProgress purchase={purchase} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Saldo restante</p>
                    <p className="mt-1 text-xl font-semibold">
                      {formatCurrency(purchase.remainingAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Último vencimento</p>
                    <p className="mt-1 font-medium">{formatFinancialDate(purchase.finalDueDate)}</p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-sm text-slate-500">
                    {purchase.nextInstallment ? (
                      <>
                        Próxima: {formatCurrency(purchase.nextInstallment.amount)} em{' '}
                        {formatFinancialDate(purchase.nextInstallment.dueDate)}
                      </>
                    ) : (
                      'Todas as parcelas foram pagas.'
                    )}
                  </p>
                  <Link
                    className="text-sm font-semibold text-teal-700"
                    to={`/installments/${purchase.id}`}
                  >
                    Ver parcelas →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
