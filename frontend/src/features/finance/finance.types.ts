export type FinancialType = 'INCOME' | 'EXPENSE';

export type Category = {
  id: string;
  name: string;
  type: FinancialType;
  createdAt: string;
  updatedAt: string;
};

export type FinancialTransaction = {
  id: string;
  installmentId: string | null;
  categoryId: string;
  description: string;
  type: FinancialType;
  amount: number;
  date: string;
  category: Category;
  createdAt: string;
  updatedAt: string;
};

export type TransactionInput = {
  categoryId: string;
  description: string;
  type: FinancialType;
  amount: number;
  date: string;
};

export type TransactionFilters = {
  month?: string;
  year?: string;
  startDate?: string;
  endDate?: string;
  type?: FinancialType;
  categoryId?: string;
};

export type DashboardSummary = {
  month: string;
  income: number;
  expense: number;
  balance: number;
  committed: number;
  invested: number;
  details: {
    monthlyIncome: number;
    registeredIncome: number;
    fixedExpenses: number;
    variableExpenses: number;
    installments: number;
  };
  categories: Array<{
    categoryId: string;
    name: string;
    amount: number;
    percentage: number;
  }>;
  payments: Array<{
    key: string;
    resourceId: string;
    description: string;
    category: string;
    amount: number;
    date: string;
    source: 'MONTHLY' | 'INSTALLMENT';
    status: 'EXPECTED' | 'PENDING' | 'PAID' | 'OVERDUE';
  }>;
  installmentSummary: {
    activePurchases: number;
    overdueInstallments: number;
    remainingAmount: number;
    dueThisMonth: number;
    paidThisMonth: number;
  };
  recentTransactions: FinancialTransaction[];
};

export type FinancialProjection = {
  startMonth: string;
  endMonth: string;
  months: Array<{
    month: string;
    expectedIncome: number;
    recurringExpenses: number;
    installments: number;
    totalCommitted: number;
    estimatedAvailable: number;
  }>;
  insights: Array<{
    type: 'INSTALLMENT_ENDS';
    month: string;
    purchaseId: string;
    description: string;
    amountReleased: number;
  }>;
};
