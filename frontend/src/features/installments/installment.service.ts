import { fetchAll, unwrap } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { summarizePurchase, type PurchaseRow } from './installment.rules';
import type { InstallmentPurchase, PurchaseInput } from './installment.types';

const purchaseColumns =
  'id,categoryId:category_id,description,totalAmount:total_amount,installmentCount:installment_count,firstDueDate:first_due_date,paymentMethod:payment_method,category:categories(id,name,type,createdAt:created_at,updatedAt:updated_at),installments(id,number,amount,dueDate:due_date,paidAt:paid_at)';

export async function getPurchases(): Promise<InstallmentPurchase[]> {
  const rows = await fetchAll<PurchaseRow>((from, to) =>
    supabase
      .from('installment_purchases')
      .select(purchaseColumns, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  return rows.map((row) => summarizePurchase(row));
}

export async function getPurchase(id: string): Promise<InstallmentPurchase> {
  return summarizePurchase(
    unwrap<PurchaseRow>(
      await supabase.from('installment_purchases').select(purchaseColumns).eq('id', id).single(),
      { PGRST116: 'Parcelamento não encontrado.' },
    ),
  );
}

export async function savePurchase(
  input: PurchaseInput,
  id?: string,
): Promise<InstallmentPurchase> {
  const purchaseId = unwrap<string>(
    await supabase.rpc('save_purchase', {
      p_id: id ?? null,
      p_description: input.description,
      p_category_id: input.categoryId,
      p_total_amount: input.totalAmount,
      p_installment_count: input.installmentCount,
      p_first_due_date: input.firstDueDate,
      p_payment_method: input.paymentMethod,
      p_paid_installments: input.paidInstallments ?? 0,
    }),
  );
  return getPurchase(purchaseId);
}

export async function deletePurchase(id: string): Promise<void> {
  unwrap(await supabase.rpc('delete_purchase', { p_id: id }));
}

export async function changeInstallment(
  id: string,
  action: 'pay' | 'reopen',
): Promise<InstallmentPurchase> {
  const purchaseId = unwrap<string>(
    await supabase.rpc('set_installment_paid', { p_id: id, p_paid: action === 'pay' }),
  );
  return getPurchase(purchaseId);
}
