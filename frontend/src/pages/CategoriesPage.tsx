import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { EmptyState, ErrorState, LoadingState } from '../components/ui/PageState';
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useUpdateCategory,
} from '../features/finance/finance.hooks';
import type { Category } from '../features/finance/finance.types';
import { ApiError } from '../lib/api';

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome da categoria.').max(60),
  type: z.enum(['INCOME', 'EXPENSE']),
});

type CategoryForm = z.infer<typeof categorySchema>;

export function CategoriesPage() {
  const categories = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CategoryForm>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', type: 'EXPENSE' },
  });

  function startEditing(category: Category) {
    setEditingId(category.id);
    setServerError(null);
    reset({ name: category.name, type: category.type });
  }

  function cancelEditing() {
    setEditingId(null);
    setServerError(null);
    reset({ name: '', type: 'EXPENSE' });
  }

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      if (editingId) {
        await updateCategory.mutateAsync({ id: editingId, input: values });
      } else {
        await createCategory.mutateAsync(values);
      }
      cancelEditing();
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Não foi possível salvar.');
    }
  });

  async function handleDelete(category: Category) {
    if (!window.confirm(`Excluir a categoria “${category.name}”?`)) return;
    setServerError(null);
    try {
      await deleteCategory.mutateAsync(category.id);
      if (editingId === category.id) cancelEditing();
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Não foi possível excluir.');
    }
  }

  const incomeCategories = categories.data?.filter((category) => category.type === 'INCOME') ?? [];
  const expenseCategories =
    categories.data?.filter((category) => category.type === 'EXPENSE') ?? [];

  return (
    <main className="page-container">
      <header>
        <p className="eyebrow">Organização</p>
        <h1 className="page-title">Categorias</h1>
        <p className="page-description">Personalize como suas receitas e despesas são agrupadas.</p>
      </header>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="order-2 space-y-6 lg:order-1">
          {categories.isPending && <LoadingState message="Carregando categorias…" />}
          {categories.isError && <ErrorState message="Não foi possível carregar as categorias." />}
          {categories.data?.length === 0 && (
            <EmptyState
              title="Nenhuma categoria cadastrada"
              description="Crie categorias para organizar seus lançamentos."
            />
          )}
          {categories.data && categories.data.length > 0 && (
            <>
              <CategoryGroup
                title="Despesas"
                categories={expenseCategories}
                editingId={editingId}
                onEdit={startEditing}
                onDelete={handleDelete}
                isDeleting={deleteCategory.isPending}
              />
              <CategoryGroup
                title="Receitas"
                categories={incomeCategories}
                editingId={editingId}
                onEdit={startEditing}
                onDelete={handleDelete}
                isDeleting={deleteCategory.isPending}
              />
            </>
          )}
        </section>

        <aside className="order-1 rounded-2xl border border-slate-200 bg-white p-5 lg:order-2">
          <h2 className="font-semibold">{editingId ? 'Editar categoria' : 'Nova categoria'}</h2>
          <form className="mt-5 space-y-4" onSubmit={onSubmit}>
            <label className="form-label">
              Nome
              <input className="form-control" placeholder="Ex.: Pets" {...register('name')} />
              {errors.name && <span className="form-error">{errors.name.message}</span>}
            </label>
            <label className="form-label">
              Tipo
              <select className="form-control" {...register('type')}>
                <option value="EXPENSE">Despesa</option>
                <option value="INCOME">Receita</option>
              </select>
            </label>
            {serverError && <ErrorState message={serverError} />}
            <button className="primary-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Salvando…' : editingId ? 'Salvar alterações' : 'Criar categoria'}
            </button>
            {editingId && (
              <button className="button-secondary w-full" onClick={cancelEditing} type="button">
                Cancelar edição
              </button>
            )}
          </form>
        </aside>
      </div>
    </main>
  );
}

function CategoryGroup({
  title,
  categories,
  editingId,
  onEdit,
  onDelete,
  isDeleting,
}: {
  title: string;
  categories: Category[];
  editingId: string | null;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => Promise<void>;
  isDeleting: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold">{title}</h2>
      </div>
      <div className="divide-y divide-slate-100">
        {categories.map((category) => (
          <div
            key={category.id}
            className={`flex items-center justify-between gap-4 px-5 py-4 ${
              editingId === category.id ? 'bg-teal-50' : ''
            }`}
          >
            <span className="font-medium">{category.name}</span>
            <div className="flex gap-2">
              <button className="button-secondary" onClick={() => onEdit(category)} type="button">
                Editar
              </button>
              <button
                className="button-danger"
                disabled={isDeleting}
                onClick={() => void onDelete(category)}
                type="button"
              >
                Excluir
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
