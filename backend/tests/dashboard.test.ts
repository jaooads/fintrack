import type { Express } from 'express';
import request, { type Agent } from 'supertest';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createDataSource } from '../src/database/data-source';
import { financialToday } from '../src/shared/finance/financial-date';

describe('dashboard financeiro', () => {
  let app: Express;
  let dataSource: DataSource;
  let user: Agent;
  let other: Agent;
  let csrf: string;
  let month: string;

  beforeAll(async () => {
    dataSource = createDataSource(':memory:');
    await dataSource.initialize();
    await dataSource.runMigrations();
    app = createApp(dataSource);
    user = request.agent(app);
    other = request.agent(app);
    csrf = (
      await user.post('/api/auth/register').send({
        name: 'Ana',
        email: 'ana-dashboard@example.com',
        password: 'senha-segura-123',
      })
    ).body.csrfToken as string;
    await other.post('/api/auth/register').send({
      name: 'Bia',
      email: 'bia-dashboard@example.com',
      password: 'senha-segura-123',
    });
    month = financialToday().slice(0, 7);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('compõe renda, fixas, variáveis e parcela paga sem duplicidade', async () => {
    const categories = (await user.get('/api/categories')).body.categories as Array<{
      id: string;
      name: string;
      type: string;
    }>;
    const salary = category(categories, 'Salário', 'INCOME');
    const subscriptions = category(categories, 'Assinaturas', 'EXPENSE');
    const food = category(categories, 'Alimentação', 'EXPENSE');
    const electronics = category(categories, 'Eletrônicos', 'EXPENSE');
    const investments = (
      await user
        .post('/api/categories')
        .set('x-csrf-token', csrf)
        .send({ name: 'Investimentos', type: 'EXPENSE' })
    ).body.category.id as string;

    await recurring('Salário mensal', 'INCOME', salary, 400_000, 5);
    await recurring('Internet', 'EXPENSE', subscriptions, 10_000, 10);
    await transaction('Bônus', 'INCOME', salary, 20_000);
    await transaction('Mercado', 'EXPENSE', food, 30_000);
    await transaction('Reserva', 'EXPENSE', investments, 15_000);
    const purchase = await user
      .post('/api/installment-purchases')
      .set('x-csrf-token', csrf)
      .send({
        description: 'Notebook',
        categoryId: electronics,
        totalAmount: 60_000,
        installmentCount: 2,
        firstDueDate: `${month}-20`,
      });
    const firstInstallmentId = purchase.body.purchase.installments[0].id as string;
    await user
      .patch(`/api/installments/${firstInstallmentId}/pay`)
      .set('x-csrf-token', csrf)
      .send({});

    const response = await user.get(`/api/dashboard?month=${month}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      month,
      income: 420_000,
      expense: 85_000,
      balance: 335_000,
      committed: 10_000,
      invested: 15_000,
      details: {
        monthlyIncome: 400_000,
        registeredIncome: 20_000,
        fixedExpenses: 10_000,
        variableExpenses: 45_000,
        installments: 30_000,
      },
      installmentSummary: {
        activePurchases: 1,
        remainingAmount: 30_000,
        dueThisMonth: 30_000,
        paidThisMonth: 30_000,
      },
    });
    expect(
      response.body.categories.reduce(
        (total: number, item: { amount: number }) => total + item.amount,
        0,
      ),
    ).toBe(85_000);
    expect(response.body.categories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Investimentos', amount: 15_000 }),
        expect.objectContaining({ name: 'Eletrônicos', amount: 30_000 }),
      ]),
    );
    expect(response.body.payments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ description: 'Internet', source: 'MONTHLY' }),
        expect.objectContaining({ description: 'Notebook (1/2)', status: 'PAID' }),
      ]),
    );
    expect(response.body.recentTransactions).toHaveLength(4);
  });

  it('isola os dados por usuário e valida o mês', async () => {
    expect((await other.get(`/api/dashboard?month=${month}`)).body).toMatchObject({
      income: 0,
      expense: 0,
      balance: 0,
      categories: [],
      payments: [],
    });
    expect((await user.get('/api/dashboard?month=2026-13')).status).toBe(422);
  });

  async function recurring(
    description: string,
    type: 'INCOME' | 'EXPENSE',
    categoryId: string,
    amount: number,
    dayOfMonth: number,
  ) {
    const response = await user
      .post('/api/recurring-transactions')
      .set('x-csrf-token', csrf)
      .send({
        description,
        type,
        categoryId,
        amount,
        dayOfMonth,
        startDate: `${month}-01`,
      });
    expect(response.status).toBe(201);
  }

  async function transaction(
    description: string,
    type: 'INCOME' | 'EXPENSE',
    categoryId: string,
    amount: number,
  ) {
    const response = await user
      .post('/api/transactions')
      .set('x-csrf-token', csrf)
      .send({ description, type, categoryId, amount, date: `${month}-15` });
    expect(response.status).toBe(201);
  }
});

function category(
  categories: Array<{ id: string; name: string; type: string }>,
  name: string,
  type: string,
): string {
  const found = categories.find((item) => item.name === name && item.type === type);
  expect(found).toBeDefined();
  return found!.id;
}
