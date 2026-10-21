import type { Express } from 'express';
import request, { type Agent } from 'supertest';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createDataSource } from '../src/database/data-source';

describe('projeção financeira', () => {
  let app: Express;
  let dataSource: DataSource;
  let user: Agent;
  let other: Agent;
  let csrf: string;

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
        email: 'ana-projection@example.com',
        password: 'senha-segura-123',
      })
    ).body.csrfToken as string;
    await other.post('/api/auth/register').send({
      name: 'Bia',
      email: 'bia-projection@example.com',
      password: 'senha-segura-123',
    });
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('projeta itens mensais e parcelas sem incluir o que foi pago ou desmarcado', async () => {
    const categories = (await user.get('/api/categories')).body.categories as Array<{
      id: string;
      name: string;
      type: string;
    }>;
    const salary = category(categories, 'Salário', 'INCOME');
    const home = category(categories, 'Moradia', 'EXPENSE');
    const education = category(categories, 'Educação', 'EXPENSE');

    await recurring('Salário mensal', 'INCOME', salary, 400_000, {
      startDate: '2027-01-01',
    });
    await recurring('Aluguel', 'EXPENSE', home, 100_000, {
      startDate: '2027-01-01',
      endDate: '2027-02-28',
    });
    await recurring('Fora da projeção', 'EXPENSE', home, 10_000, {
      startDate: '2027-01-01',
      includeInProjection: false,
    });
    const purchase = await user.post('/api/installment-purchases').set('x-csrf-token', csrf).send({
      description: 'Curso',
      categoryId: education,
      totalAmount: 90_000,
      installmentCount: 3,
      firstDueDate: '2027-01-10',
    });
    const firstInstallmentId = purchase.body.purchase.installments[0].id as string;
    await user
      .patch(`/api/installments/${firstInstallmentId}/pay`)
      .set('x-csrf-token', csrf)
      .send({});

    const response = await user.get('/api/projection?startMonth=2027-01&months=4');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      startMonth: '2027-01',
      endMonth: '2027-04',
      months: [
        {
          month: '2027-01',
          expectedIncome: 400_000,
          recurringExpenses: 100_000,
          installments: 0,
          totalCommitted: 100_000,
          estimatedAvailable: 300_000,
        },
        {
          month: '2027-02',
          expectedIncome: 400_000,
          recurringExpenses: 100_000,
          installments: 30_000,
          totalCommitted: 130_000,
          estimatedAvailable: 270_000,
        },
        {
          month: '2027-03',
          expectedIncome: 400_000,
          recurringExpenses: 0,
          installments: 30_000,
          totalCommitted: 30_000,
          estimatedAvailable: 370_000,
        },
        {
          month: '2027-04',
          expectedIncome: 400_000,
          recurringExpenses: 0,
          installments: 0,
          totalCommitted: 0,
          estimatedAvailable: 400_000,
        },
      ],
      insights: [
        {
          type: 'INSTALLMENT_ENDS',
          month: '2027-03',
          purchaseId: purchase.body.purchase.id,
          description: 'Curso',
          amountReleased: 30_000,
        },
      ],
    });
  });

  it('isola usuários e rejeita períodos inválidos', async () => {
    expect((await other.get('/api/projection?startMonth=2027-01&months=4')).body).toEqual({
      startMonth: '2027-01',
      endMonth: '2027-04',
      months: [
        emptyMonth('2027-01'),
        emptyMonth('2027-02'),
        emptyMonth('2027-03'),
        emptyMonth('2027-04'),
      ],
      insights: [],
    });
    expect((await user.get('/api/projection?months=0')).status).toBe(422);
    expect((await user.get('/api/projection?months=25')).status).toBe(422);
    expect((await user.get('/api/projection?startMonth=2027-13')).status).toBe(422);
    expect((await user.get('/api/projection?startMonth=9999-12&months=2')).status).toBe(422);
  });

  async function recurring(
    description: string,
    type: 'INCOME' | 'EXPENSE',
    categoryId: string,
    amount: number,
    override: Record<string, unknown>,
  ) {
    const response = await user
      .post('/api/recurring-transactions')
      .set('x-csrf-token', csrf)
      .send({
        description,
        type,
        categoryId,
        amount,
        dayOfMonth: 10,
        ...override,
      });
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

function emptyMonth(month: string) {
  return {
    month,
    expectedIncome: 0,
    recurringExpenses: 0,
    installments: 0,
    totalCommitted: 0,
    estimatedAvailable: 0,
  };
}
