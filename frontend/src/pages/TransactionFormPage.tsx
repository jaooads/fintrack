import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { ErrorState, LoadingState } from '../components/ui/PageState';
import {
  useCategories,
  useCreateTransaction,
  useTransaction,
  useUpdateTransaction,
} from '../features/finance/finance.hooks';
import type { FinancialType } from '../features/finance/finance.types';
import { ApiError } from '../lib/api';
import { todayAsFinancialDate } from '../utils/date';
import { centsToInput, parseCurrencyToCents } from '../utils/money';

const formSchema = z.object({
  description: z.string().trim().min(2, 'Informe uma descrição.').max(120),
  type: z.enum(['INCOME', 'EXPENSE']),
  categoryId: z.string().min(1, 'Selecione uma categoria.'),
  amount: z
    .string()
    .refine((value) => parseCurrencyToCents(value) !== null, 'Informe um valor válido.'),
  date: z.string().min(1, 'Informe a data.'),
});

type TransactionForm = z.infer<typeof formSchema>;

export function TransactionFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedType = searchParams.get('type');
  const initialType: FinancialType = requestedType === 'INCOME' ? 'INCOME' : 'EXPENSE';
  const requestedMonth = searchParams.get('month');
  const planningMonth = requestedMonth?.match(/^\d{4}-(0[1-9]|1[0-2])$/) ? requestedMonth : null;
  const cameFromPlanning = searchParams.get('from') === 'planning';
  const backTo =
    cameFromPlanning && planningMonth ? `/planning?month=${planningMonth}` : '/transactions';
  const [serverError, setServerError] = useState<string | null>(null);
  const categories = useCategories();
  const transaction = useTransaction(id);
  const createTransaction = useCreateTransaction();
  const updateTransaction = useUpdateTransaction();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<TransactionForm>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      description: '',
      type: initialType,
      categoryId: '',
      amount: '',
      date: planningMonth ? `${planningMonth}-01` : todayAsFinancialDate(),
    },
  });
  const selectedType = useWatch({ control, name: 'type' });
  const selectedCategoryId = useWatch({ control, name: 'categoryId' });
  const matchingCategories = useMemo(
    () => categories.data?.filter((category) => category.type === selectedType) ?? [],
    [categories.data, selectedType],
  );

  useEffect(() => {
    if (!transaction.data) return;
    reset({
      description: transaction.data.description,
      type: transaction.data.type,
      categoryId: transaction.data.categoryId,
      amount: centsToInput(transaction.data.amount),
      date: transaction.data.date,
    });
  }, [reset, transaction.data]);

  useEffect(() => {
    if (
      selectedCategoryId &&
      categories.data &&
      !categories.data.some(
        (category) => category.id === selectedCategoryId && category.type === selectedType,
      )
    ) {
      setValue('categoryId', '');
    }
  }, [categories.data, selectedCategoryId, selectedType, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const amount = parseCurrencyToCents(values.amount);
    if (amount === null) return;

    try {
      const input = { ...values, amount, type: values.type as FinancialType };
      if (id) await updateTransaction.mutateAsync({ id, input });
      else await createTransaction.mutateAsync(input);
      navigate(backTo);
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : 'Não foi possível salvar o lançamento.',
      );
    }
  });

  if (editing && transaction.isPending) {
    return (
      <main className="page-container">
        <LoadingState message="Carregando lançamento…" />
      </main>
    );
  }

  if (editing && transaction.isError) {
    return (
      <main className="page-container">
        <ErrorState message="Não foi possível localizar este lançamento." />
      </main>
    );
  }

  if (transaction.data?.installmentId) {
    return (
      <main className="page-container">
        <ErrorState message="Este lançamento foi gerado pelo pagamento de uma parcela. Gerencie-o em Parcelamentos." />
        <Link className="button-secondary mt-4" to="/installments">
          Ver parcelamentos
        </Link>
      </main>
    );
  }

  return (
    <main className="page-container max-w-3xl">
      <header>
        <p className="eyebrow">{editing ? 'Editar' : 'Novo registro'}</p>
        <h1 className="page-title">
          {editing
            ? 'Editar lançamento'
            : cameFromPlanning
              ? 'Novo gasto variável'
              : 'Novo lançamento'}
        </h1>
        <p className="page-description">
          {cameFromPlanning
            ? 'Registre algo que aconteceu somente neste mês.'
            : 'Valores são armazenados com precisão em centavos.'}
        </p>
      </header>

      <form
        className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
        onSubmit={onSubmit}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="form-label">
            Tipo
            <select className="form-control" {...register('type')}>
              <option value="EXPENSE">Despesa</option>
              <option value="INCOME">Receita</option>
            </select>
          </label>
          <label className="form-label">
            Categoria
            <select className="form-control" {...register('categoryId')}>
              <option value="">Selecione</option>
              {matchingCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            {errors.categoryId && <span className="form-error">{errors.categoryId.message}</span>}
          </label>
        </div>
        <label className="form-label">
          Descrição
          <input
            className="form-control"
            placeholder="Ex.: Supermercado"
            {...register('description')}
          />
          {errors.description && <span className="form-error">{errors.description.message}</span>}
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="form-label">
            Valor
            <input
              className="form-control"
              inputMode="decimal"
              placeholder="0,00"
              {...register('amount')}
            />
            {errors.amount && <span className="form-error">{errors.amount.message}</span>}
          </label>
          <label className="form-label">
            Data
            <input className="form-control" type="date" {...register('date')} />
            {errors.date && <span className="form-error">{errors.date.message}</span>}
          </label>
        </div>

        {serverError && <ErrorState message={serverError} />}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Link className="button-secondary text-center" to={backTo}>
            Cancelar
          </Link>
          <button
            className="button-primary"
            disabled={isSubmitting || categories.isPending}
            type="submit"
          >
            {isSubmitting ? 'Salvando…' : 'Salvar lançamento'}
          </button>
        </div>
      </form>
    </main>
  );
}
