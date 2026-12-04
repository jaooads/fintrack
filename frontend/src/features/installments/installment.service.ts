import { apiRequest } from '../../lib/api';
import type { InstallmentPurchase, PurchaseInput } from './installment.types';

export async function getPurchases(): Promise<InstallmentPurchase[]> {
  return (await apiRequest<{ purchases: InstallmentPurchase[] }>('/installment-purchases'))
    .purchases;
}

export async function getPurchase(id: string): Promise<InstallmentPurchase> {
  return (await apiRequest<{ purchase: InstallmentPurchase }>(`/installment-purchases/${id}`))
    .purchase;
}

export async function savePurchase(
  input: PurchaseInput,
  csrfToken: string,
  id?: string,
  paymentMethodOnly = false,
): Promise<InstallmentPurchase> {
  const editableInput = {
    description: input.description,
    categoryId: input.categoryId,
    totalAmount: input.totalAmount,
    installmentCount: input.installmentCount,
    firstDueDate: input.firstDueDate,
    paymentMethod: input.paymentMethod,
  };
  const response = await apiRequest<{ purchase: InstallmentPurchase }>(
    `/installment-purchases${id ? `/${id}` : ''}`,
    {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(
        id ? (paymentMethodOnly ? { paymentMethod: input.paymentMethod } : editableInput) : input,
      ),
      csrfToken,
    },
  );
  return response.purchase;
}

export function deletePurchase(id: string, csrfToken: string): Promise<void> {
  return apiRequest<void>(`/installment-purchases/${id}`, { method: 'DELETE', csrfToken });
}

export async function changeInstallment(
  id: string,
  action: 'pay' | 'reopen',
  csrfToken: string,
): Promise<InstallmentPurchase> {
  return (
    await apiRequest<{ purchase: InstallmentPurchase }>(`/installments/${id}/${action}`, {
      method: 'PATCH',
      body: JSON.stringify({}),
      csrfToken,
    })
  ).purchase;
}
