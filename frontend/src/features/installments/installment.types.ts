import type { Category } from '../finance/finance.types';

export type Installment = {
  id: string;
  number: number;
  amount: number;
  dueDate: string;
  paidAt: string | null;
  status: 'PENDING' | 'PAID' | 'OVERDUE';
};

export type InstallmentPurchase = {
  id: string;
  categoryId: string;
  category: Category;
  description: string;
  totalAmount: number;
  installmentCount: number;
  firstDueDate: string;
  paymentMethod: 'DIRECT' | 'CREDIT_CARD';
  installments: Installment[];
  paidCount: number;
  remainingCount: number;
  paidAmount: number;
  remainingAmount: number;
  progressPercent: number;
  nextInstallment: Installment | null;
  finalDueDate: string;
  status: 'ACTIVE' | 'PAID' | 'OVERDUE';
};

export type PurchaseInput = {
  description: string;
  categoryId: string;
  totalAmount: number;
  installmentCount: number;
  firstDueDate: string;
  paymentMethod: 'DIRECT' | 'CREDIT_CARD';
  paidInstallments?: number;
};
