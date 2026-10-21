import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';

import { ErrorState, LoadingState } from '../components/ui/PageState';
import { useCategories } from '../features/finance/finance.hooks';
import { useRecurring, useSaveRecurring } from '../features/recurring/recurring.hooks';
import type { RecurringTransaction } from '../features/recurring/recurring.types';
import { ApiError } from '../lib/api';
import { todayAsFinancialDate } from '../utils/date';
import { centsToInput, parseCurrencyToCents } from '../utils/money';

const formSchema = z
  .object({
    description: z.string().trim().min(2, 'Informe a descrição.').max(120),
    type: z.enum(['INCOME', 'EXPENSE']),
    categoryId: z.string().min(1, 'Selecione uma categoria.'),
    amount: z
      .string()
      .refine(
        (value) => parseCurrencyToCents(value) !== null,
        'Informe um valor válido com até duas casas decimais.',
      ),
    dayOfMonth: z
      .string()
      .regex(/^\d+$/, 'Informe um dia inteiro.')
      .refine((value) => Number(value) >= 1 && Number(value) <= 31, 'Use um dia entre 1 e 31.'),
    startDate: z.string().min(1, 'Informe a data inicial.'),
    endDate: z.string(),
  })
  .refine((value) => !value.endDate || value.endDate >= value.startDate, {
    path: ['endDate'],
    message: 'A data final deve ser igual ou posterior à inicial.',
  });
type RecurringForm = z.infer<typeof formSchema>;

export function RecurringFormPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const query = useRecurring(id);
  if (id && query.isPending)
    return (
      <main className="page-container">
        <LoadingState message="Carregando item mensal…" />
      </main>
    );
  if (id && !query.data)
    return (
      <main className="page-container">
        <ErrorState message="Não foi possível localizar este item mensal." />
        <Link
          className="button-secondary mt-4"
          to={`/planning?month=${searchParams.get('month') ?? ''}`}
        >
          Voltar
        </Link>
      </main>
    );
  const requestedType = searchParams.get('type');
  const type =
    requestedType === 'INCOME' || requestedType === 'EXPENSE' ? requestedType : undefined;
  const requestedMonth = searchParams.get('month');
  const month = requestedMonth?.match(/^\d{4}-(0[1-9]|1[0-2])$/) ? requestedMonth : undefined;
  return (
    <RecurringEditor key={id ?? 'new'} recurring={query.data} initialType={type} month={month} />
  );
}

function RecurringEditor({
  recurring,
  initialType,
  month,
}: {
  recurring?: RecurringTransaction;
  initialType?: 'INCOME' | 'EXPENSE';
  month?: string;
}) {
  const categories = useCategories();
  const save = useSaveRecurring();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RecurringForm>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      description: recurring?.description ?? '',
      type: recurring?.type ?? initialType ?? 'EXPENSE',
      categoryId: recurring?.categoryId ?? '',
      amount: recurring ? centsToInput(recurring.amount) : '',
      dayOfMonth: String(recurring?.dayOfMonth ?? new Date().getDate()),
      startDate: recurring?.startDate ?? (month ? `${month}-01` : todayAsFinancialDate()),
      endDate: recurring?.endDate ?? '',
    },
  });
  const selectedType = useWatch({ control, name: 'type' });
  const matchingCategories =
    categories.data?.filter((category) => category.type === selectedType) ?? [];
  const typeField = register('type');
  const submit = handleSubmit(async (value) => {
    const amount = parseCurrencyToCents(value.amount);
    if (amount === null) return;
    setError(null);
    try {
      await save.mutateAsync({
        id: recurring?.id,
        input: {
          ...value,
          amount,
          dayOfMonth: Number(value.dayOfMonth),
          endDate: value.endDate || null,
          active: recurring?.active ?? true,
          includeInProjection: recurring?.includeInProjection ?? true,
        },
      });
      navigate(month ? `/planning?month=${month}` : '/planning');
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : 'Não foi possível salvar o item mensal.',
      );
    }
  });

  return (
    <main className="page-container max-w-3xl">
      <header>
        <p className="eyebrow">Planejamento</p>
        <h1 className="page-title">
          {recurring
            ? selectedType === 'INCOME'
              ? 'Editar renda mensal'
              : 'Editar despesa fixa'
            : selectedType === 'INCOME'
              ? 'Nova renda mensal'
              : 'Nova despesa fixa'}
        </h1>
        <p className="page-description">
          Cadastre uma vez e o FinTrack organiza os próximos meses.
        </p>
      </header>
      <form
        className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
        onSubmit={submit}
        noValidate
      >
        <label className="form-label">
          Descrição
          <input
            className="form-control"
            placeholder="Ex.: Internet"
            maxLength={120}
            {...register('description')}
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description && <span className="form-error">{errors.description.message}</span>}
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="form-label">
            Este item é
            <select
              className="form-control"
              {...typeField}
              onChange={(event) => {
                void typeField.onChange(event);
                setValue('categoryId', '');
              }}
            >
              <option value="EXPENSE">Uma despesa fixa</option>
              <option value="INCOME">Uma renda mensal</option>
            </select>
          </label>
          <label className="form-label">
            Categoria
            <select
              className="form-control"
              {...register('categoryId')}
              aria-invalid={Boolean(errors.categoryId)}
            >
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
        {categories.isError && (
          <ErrorState message="Não foi possível carregar as categorias. Recarregue a página para tentar novamente." />
        )}
        {categories.data && matchingCategories.length === 0 && (
          <p className="text-sm text-slate-600">
            Crie uma categoria deste tipo em{' '}
            <Link className="font-semibold text-teal-700" to="/categories">
              Categorias
            </Link>{' '}
            para continuar.
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="form-label">
            Valor por mês
            <input
              className="form-control"
              inputMode="decimal"
              placeholder="0,00"
              {...register('amount')}
              aria-invalid={Boolean(errors.amount)}
            />
            {errors.amount && <span className="form-error">{errors.amount.message}</span>}
          </label>
          <label className="form-label">
            Dia do mês
            <input
              className="form-control"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              step={1}
              {...register('dayOfMonth')}
              aria-invalid={Boolean(errors.dayOfMonth)}
            />
            {errors.dayOfMonth && <span className="form-error">{errors.dayOfMonth.message}</span>}
          </label>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="form-label">
            Começar em
            <input
              className="form-control"
              type="date"
              min="1900-01-01"
              max="9999-12-31"
              {...register('startDate')}
              aria-invalid={Boolean(errors.startDate)}
            />
            {errors.startDate && <span className="form-error">{errors.startDate.message}</span>}
          </label>
          <label className="form-label">
            Repetir até (opcional)
            <input
              className="form-control"
              type="date"
              min="1900-01-01"
              max="9999-12-31"
              {...register('endDate')}
              aria-invalid={Boolean(errors.endDate)}
            />
            {errors.endDate && <span className="form-error">{errors.endDate.message}</span>}
          </label>
        </div>
        <p className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
          Este valor aparecerá automaticamente em cada mês. Se escolher os dias 29, 30 ou 31, nos
          meses menores será usado o último dia disponível.
        </p>
        {error && <ErrorState message={error} />}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Link className="button-secondary" to={month ? `/planning?month=${month}` : '/planning'}>
            Cancelar
          </Link>
          <button
            className="button-primary"
            type="submit"
            disabled={isSubmitting || !categories.data || categories.isError}
          >
            {isSubmitting ? 'Salvando…' : 'Salvar item mensal'}
          </button>
        </div>
      </form>
    </main>
  );
}
