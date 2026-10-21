import type { InstallmentPurchase } from './installment.types';

export function PurchaseProgress({ purchase }: { purchase: InstallmentPurchase }) {
  return (
    <div>
      <div className="flex justify-between gap-4 text-sm">
        <span>
          {purchase.paidCount} de {purchase.installmentCount} pagas
        </span>
        <span className="font-semibold text-teal-700">{purchase.progressPercent}%</span>
      </div>
      <progress
        className="mt-2 h-2 w-full overflow-hidden rounded-full accent-teal-700"
        aria-label="Parcelas pagas"
        max={purchase.installmentCount}
        value={purchase.paidCount}
      />
    </div>
  );
}

export function PurchaseStatus({ status }: { status: InstallmentPurchase['status'] }) {
  const styles = {
    ACTIVE: 'bg-slate-100 text-slate-700',
    PAID: 'bg-emerald-50 text-emerald-800',
    OVERDUE: 'bg-amber-50 text-amber-800',
  };
  const labels = { ACTIVE: 'Em andamento', PAID: 'Quitado', OVERDUE: 'Com atraso' };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
