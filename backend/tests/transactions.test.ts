import type { Express } from 'express';
import request, { type Agent } from 'supertest';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createDataSource } from '../src/database/data-source';

describe('categorias e transações', () => {
  let app: Express;
  let dataSource: DataSource;
  let userA: Agent;
  let userB: Agent;
  let userACsrf: string;
  let userBCsrf: string;
  let salaryCategoryId: string;
  let foodCategoryId: string;
  let customCategoryId: string;
  let transactionId: string;

  beforeAll(async () => {
    dataSource = createDataSource(':memory:');
    await dataSource.initialize();
    await dataSource.runMigrations();
    app = createApp(dataSource);
    userA = request.agent(app);
    userB = request.agent(app);

    const registrationA = await userA.post('/api/auth/register').send({
      name: 'Ana Souza',
      email: 'ana-finance@example.com',
      password: 'senha-segura-123',
    });
    const registrationB = await userB.post('/api/auth/register').send({
      name: 'Bruno Lima',
      email: 'bruno-finance@example.com',
      password: 'senha-segura-456',
    });
    userACsrf = registrationA.body.csrfToken as string;
    userBCsrf = registrationB.body.csrfToken as string;
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('cria categorias padrão e permite categorias personalizadas', async () => {
    const list = await userA.get('/api/categories');

    expect(list.status).toBe(200);
    expect(list.body.categories).toHaveLength(12);
    salaryCategoryId = findCategoryId(list.body.categories, 'Salário', 'INCOME');
    foodCategoryId = findCategoryId(list.body.categories, 'Alimentação', 'EXPENSE');

    const created = await userA
      .post('/api/categories')
      .set('x-csrf-token', userACsrf)
      .send({ name: 'Bônus', type: 'INCOME' });

    expect(created.status).toBe(201);
    expect(created.body.category).toMatchObject({ name: 'Bônus', type: 'INCOME' });
    customCategoryId = created.body.category.id as string;

    const duplicate = await userA
      .post('/api/categories')
      .set('x-csrf-token', userACsrf)
      .send({ name: 'bônus', type: 'INCOME' });
    expect(duplicate.status).toBe(409);
  });

  it('cria, consulta e filtra receitas e despesas em centavos', async () => {
    const income = await userA.post('/api/transactions').set('x-csrf-token', userACsrf).send({
      categoryId: salaryCategoryId,
      description: 'Salário mensal',
      type: 'INCOME',
      amount: 420_000,
      date: '2026-10-05',
    });
    const expense = await userA.post('/api/transactions').set('x-csrf-token', userACsrf).send({
      categoryId: foodCategoryId,
      description: 'Supermercado',
      type: 'EXPENSE',
      amount: 35_090,
      date: '2026-10-08',
    });
    await userA.post('/api/transactions').set('x-csrf-token', userACsrf).send({
      categoryId: foodCategoryId,
      description: 'Compra de setembro',
      type: 'EXPENSE',
      amount: 10_000,
      date: '2026-09-30',
    });

    expect(income.status).toBe(201);
    expect(expense.status).toBe(201);
    expect(expense.body.transaction.amount).toBe(35_090);
    transactionId = expense.body.transaction.id as string;

    const octoberExpenses = await userA.get('/api/transactions?month=2026-10&type=EXPENSE');
    expect(octoberExpenses.status).toBe(200);
    expect(octoberExpenses.body.transactions).toHaveLength(1);
    expect(octoberExpenses.body.transactions[0].category.name).toBe('Alimentação');

    const summary = await userA.get('/api/dashboard?month=2026-10');
    expect(summary.status).toBe(200);
    expect(summary.body).toMatchObject({
      month: '2026-10',
      income: 420_000,
      expense: 35_090,
      balance: 384_910,
    });
  });

  it('impede categoria de tipo incompatível e userId enviado pelo cliente', async () => {
    const mismatch = await userA.post('/api/transactions').set('x-csrf-token', userACsrf).send({
      categoryId: salaryCategoryId,
      description: 'Despesa inválida',
      type: 'EXPENSE',
      amount: 1_000,
      date: '2026-10-10',
    });
    const injectedUser = await userA.post('/api/transactions').set('x-csrf-token', userACsrf).send({
      userId: '8e075f3a-7801-4498-a839-bc0ac863a60f',
      categoryId: salaryCategoryId,
      description: 'Receita inválida',
      type: 'INCOME',
      amount: 1_000,
      date: '2026-10-10',
    });

    expect(mismatch.status).toBe(422);
    expect(mismatch.body.code).toBe('CATEGORY_TYPE_MISMATCH');
    expect(injectedUser.status).toBe(422);
    expect(injectedUser.body.code).toBe('VALIDATION_ERROR');
  });

  it('edita lançamentos e protege recursos de outro usuário', async () => {
    const update = await userA
      .patch(`/api/transactions/${transactionId}`)
      .set('x-csrf-token', userACsrf)
      .send({ description: 'Mercado do mês', amount: 36_000 });
    expect(update.status).toBe(200);
    expect(update.body.transaction).toMatchObject({
      description: 'Mercado do mês',
      amount: 36_000,
    });

    const foreignRead = await userB.get(`/api/transactions/${transactionId}`);
    const foreignUpdate = await userB
      .patch(`/api/transactions/${transactionId}`)
      .set('x-csrf-token', userBCsrf)
      .send({ amount: 1 });
    const foreignDelete = await userB
      .delete(`/api/transactions/${transactionId}`)
      .set('x-csrf-token', userBCsrf);

    expect(foreignRead.status).toBe(404);
    expect(foreignUpdate.status).toBe(404);
    expect(foreignDelete.status).toBe(404);
  });

  it('bloqueia exclusão de categoria em uso e exclui recursos livres', async () => {
    const categoryInUse = await userA
      .delete(`/api/categories/${foodCategoryId}`)
      .set('x-csrf-token', userACsrf);
    expect(categoryInUse.status).toBe(409);
    expect(categoryInUse.body.code).toBe('CATEGORY_IN_USE');

    const deleteCustom = await userA
      .delete(`/api/categories/${customCategoryId}`)
      .set('x-csrf-token', userACsrf);
    expect(deleteCustom.status).toBe(204);

    const deleteTransaction = await userA
      .delete(`/api/transactions/${transactionId}`)
      .set('x-csrf-token', userACsrf);
    expect(deleteTransaction.status).toBe(204);
  });
});

function findCategoryId(
  categories: Array<{ id: string; name: string; type: string }>,
  name: string,
  type: string,
): string {
  const category = categories.find((item) => item.name === name && item.type === type);
  expect(category).toBeDefined();
  return category!.id;
}
