import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';

import { ErrorState, LoadingState } from '../components/ui/PageState';
import { useCategories } from '../features/finance/finance.hooks';
import { usePurchase, useSavePurchase } from '../features/installments/installment.hooks';
import type { InstallmentPurchase } from '../features/installments/installment.types';
import { ApiError } from '../lib/api';
import { todayAsFinancialDate } from '../utils/date';
import { centsToInput, parseCurrencyToCents } from '../utils/money';

const formSchema = z
  .object({
    description: z.string().trim().min(2, 'Informe a descrição.').max(100),
    categoryId: z.string().min(1, 'Selecione uma categoria de despesa.'),
    amount: z
      .string()
      .refine(
        (value) => parseCurrencyToCents(value) !== null,
        'Informe um valor válido, com até duas casas decimais.',
      ),
    installmentCount: z
      .string()
      .regex(/^\d+$/, 'Informe uma quantidade inteira.')
      .refine((value) => Number(value) >= 1 && Number(value) <= 360, 'Use de 1 a 360 parcelas.'),
    paidInstallments: z
      .string()
      .regex(/^\d+$/, 'Informe uma quantidade inteira.')
      .refine((value) => Number(value) >= 0 && Number(value) <= 360, 'Use de 0 a 360 parcelas.'),
    firstDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe o primeiro vencimento.'),
    paymentMethod: z.enum(['DIRECT', 'CREDIT_CARD']),
  })
  .superRefine((value, context) => {
    const cents = parseCurrencyToCents(value.amount);
    if (cents !== null && cents < Number(value.installmentCount))
      context.addIssue({
        code: 'custom',
        path: ['amount'],
        message: 'Cada parcela deve ter pelo menos um centavo.',
      });
    if (Number(value.paidInstallments) > Number(value.installmentCount))
      context.addIssue({
        code: 'custom',
        path: ['paidInstallments'],
        message: 'Não pode superar a quantidade total de parcelas.',
      });
  });
type PurchaseForm = z.infer<typeof formSchema>;

export function InstallmentFormPage() {
  const { id } = useParams();
  const query = usePurchase(id);
  if (id && query.isPending)
    return (
      <main className="page-container">
        <LoadingState message="Carregando parcelamento…" />
      </main>
    );
  if (id && !query.data)
    return (
      <main className="page-container">
        <ErrorState message="Não foi possível localizar este parcelamento." />
      </main>
    );
  return <PurchaseEditor key={id ?? 'new'} purchase={query.data} />;
}

function PurchaseEditor({ purchase }: { purchase?: InstallmentPurchase }) {
  const categories = useCategories();
  const save = useSavePurchase();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const paymentFieldsLocked = Boolean(purchase && purchase.paidCount > 0);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<PurchaseForm>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      description: purchase?.description ?? '',
      categoryId: purchase?.categoryId ?? '',
      amount: purchase ? centsToInput(purchase.totalAmount) : '',
      installmentCount: String(purchase?.installmentCount ?? 12),
      paidInstallments: '0',
      firstDueDate: purchase?.firstDueDate ?? todayAsFinancialDate(),
      paymentMethod: purchase?.paymentMethod ?? 'DIRECT',
    },
  });
  const paymentMethod = useWatch({ control, name: 'paymentMethod' });
  const cancelPath = purchase ? `/installments/${purchase.id}` : '/installments';
  const onSubmit = handleSubmit(async (value) => {
    const totalAmount = parseCurrencyToCents(value.amount);
    if (totalAmount === null) return;
    setError(null);
    try {
      const saved = await save.mutateAsync({
        id: purchase?.id,
        input: {
          description: value.description,
          categoryId: value.categoryId,
          totalAmount,
          installmentCount: Number(value.installmentCount),
          firstDueDate: value.firstDueDate,
          paymentMethod: value.paymentMethod,
          ...(purchase ? {} : { paidInstallments: Number(value.paidInstallments) }),
        },
        paymentMethodOnly: paymentFieldsLocked,
      });
      navigate(`/installments/${saved.id}`);
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : 'Não foi possível salvar o parcelamento.',
      );
    }
  });

  return (
    <main className="page-container max-w-3xl">
      <header>
        <p className="eyebrow">Compra parcelada</p>
        <h1 className="page-title">{purchase ? 'Editar parcelamento' : 'Novo parcelamento'}</h1>
        <p className="page-description">
          {paymentFieldsLocked
            ? 'Você pode corrigir como as parcelas entram no saldo. Para alterar os demais dados, reabra antes as parcelas pagas.'
            : 'Informe o total da compra para gerar o cronograma de parcelas.'}
        </p>
      </header>
      <form
        className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
        onSubmit={onSubmit}
        noValidate
      >
        <fieldset className="space-y-5" disabled={paymentFieldsLocked}>
          <label className="form-label">
            Descrição
            <input
              className="form-control"
              placeholder="Ex.: Notebook"
              maxLength={100}
              {...register('description')}
              aria-invalid={Boolean(errors.description)}
            />
            {errors.description && <span className="form-error">{errors.description.message}</span>}
          </label>
          <label className="form-label">
            Categoria
            <select
              className="form-control"
              {...register('categoryId')}
              aria-invalid={Boolean(errors.categoryId)}
            >
              <option value="">Selecione</option>
              {categories.data
                ?.filter((category) => category.type === 'EXPENSE')
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>
            {errors.categoryId && <span className="form-error">{errors.categoryId.message}</span>}
          </label>
          {categories.isError && (
            <ErrorState message="Não foi possível carregar as categorias. Recarregue a página para tentar novamente." />
          )}
          {categories.data && !categories.data.some((category) => category.type === 'EXPENSE') && (
            <p className="text-sm text-slate-600">
              Crie uma{' '}
              <Link className="font-semibold text-teal-700" to="/categories">
                categoria de despesa
              </Link>{' '}
              para continuar.
            </p>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="form-label">
              Valor total da compra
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
              Quantidade de parcelas
              <input
                className="form-control"
                inputMode="numeric"
                type="number"
                min={1}
                max={360}
                step={1}
                {...register('installmentCount')}
                aria-invalid={Boolean(errors.installmentCount)}
              />
              {errors.installmentCount && (
                <span className="form-error">{errors.installmentCount.message}</span>
              )}
            </label>
          </div>
          <div className={`grid gap-5 ${purchase ? '' : 'sm:grid-cols-2'}`}>
            {!purchase && (
              <label className="form-label">
                Parcelas já pagas
                <input
                  className="form-control"
                  inputMode="numeric"
                  type="number"
                  min={0}
                  max={360}
                  step={1}
                  {...register('paidInstallments')}
                  aria-invalid={Boolean(errors.paidInstallments)}
                />
                {errors.paidInstallments && (
                  <span className="form-error">{errors.paidInstallments.message}</span>
                )}
              </label>
            )}
            <label className="form-label">
              Primeiro vencimento
              <input
                className="form-control"
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                {...register('firstDueDate')}
                aria-invalid={Boolean(errors.firstDueDate)}
              />
              {errors.firstDueDate && (
                <span className="form-error">{errors.firstDueDate.message}</span>
              )}
            </label>
          </div>
        </fieldset>
        <label className="form-label">
          Como as parcelas entram no saldo?
          <select className="form-control" {...register('paymentMethod')}>
            <option
              value="DIRECT"
              disabled={paymentFieldsLocked && purchase?.paymentMethod === 'CREDIT_CARD'}
            >
              Por fora da fatura
            </option>
            <option value="CREDIT_CARD">Na fatura do cartão</option>
          </select>
        </label>
        <p className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
          {paymentMethod === 'CREDIT_CARD'
            ? 'Ao marcar uma parcela como paga, ela não cria outra despesa: o valor já deve estar no lançamento da fatura do cartão.'
            : 'Ao marcar uma parcela como paga, o sistema cria uma despesa na data do pagamento.'}{' '}
          Parcelas já pagas no cadastro entram somente como histórico e não criam despesas
          retroativas.
        </p>
        {error && <ErrorState message={error} />}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Link className="button-secondary" to={cancelPath}>
            Cancelar
          </Link>
          <button
            className="button-primary"
            type="submit"
            disabled={isSubmitting || !categories.data || categories.isError}
          >
            {isSubmitting ? 'Salvando…' : 'Salvar parcelamento'}
          </button>
        </div>
      </form>
    </main>
  );
}
