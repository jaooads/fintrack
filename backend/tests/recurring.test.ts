import type { Express } from 'express';
import request, { type Agent } from 'supertest';
import type { DataSource } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createDataSource } from '../src/database/data-source';
import { RecurringTransaction } from '../src/modules/recurring/entities/recurring-transaction.entity';
import { FinancialTransaction } from '../src/modules/transactions/entities/financial-transaction.entity';
import { RecurringTransactions1792273000000 } from '../src/database/migrations/1792273000000-recurring-transactions';

describe('API de recorrências', () => {
  let db: DataSource;
  let app: Express;
  let user: Agent;
  let other: Agent;
  let csrf: string;
  let otherCsrf: string;
  let expenseCategoryId: string;
  let incomeCategoryId: string;
  let otherCategoryId: string;

  beforeEach(async () => {
    db = createDataSource(':memory:');
    await db.initialize();
    await db.runMigrations();
    app = createApp(db);
    user = request.agent(app);
    other = request.agent(app);
    const register = (agent: Agent, email: string) =>
      agent
        .post('/api/auth/register')
        .send({ name: 'Pessoa Teste', email, password: 'senha-segura-123' });
    csrf = (await register(user, 'ana@example.com')).body.csrfToken as string;
    otherCsrf = (await register(other, 'bia@example.com')).body.csrfToken as string;
    const categories = (await user.get('/api/categories')).body.categories as Array<{
      id: string;
      type: string;
    }>;
    expenseCategoryId = categories.find((item) => item.type === 'EXPENSE')!.id;
    incomeCategoryId = categories.find((item) => item.type === 'INCOME')!.id;
    otherCategoryId = (await other.get('/api/categories')).body.categories[0].id as string;
  });
  afterEach(async () => {
    await db.destroy();
  });

  const input = () => ({
    description: 'Internet',
    type: 'EXPENSE',
    categoryId: expenseCategoryId,
    amount: 9990,
    dayOfMonth: 31,
    startDate: '2026-01-01',
  });
  async function create(override: Record<string, unknown> = {}) {
    const response = await user
      .post('/api/recurring-transactions')
      .set('x-csrf-token', csrf)
      .send({ ...input(), ...override });
    expect(response.status).toBe(201);
    return response.body.recurringTransaction as RecurringTransaction;
  }

  it('cria, consulta, edita, desativa, reativa e exclui uma regra pessoal', async () => {
    const created = await create();
    expect(created).toMatchObject({
      amount: 9990,
      active: true,
      includeInProjection: true,
      endDate: null,
    });
    expect((await user.get('/api/recurring-transactions')).body.recurringTransactions).toHaveLength(
      1,
    );
    expect(
      (await user.get(`/api/recurring-transactions/${created.id}`)).body.recurringTransaction
        .description,
    ).toBe('Internet');
    const edited = await user
      .patch(`/api/recurring-transactions/${created.id}`)
      .set('x-csrf-token', csrf)
      .send({ amount: 10990, active: false, endDate: '2026-12-31' });
    expect(edited.status).toBe(200);
    expect(edited.body.recurringTransaction).toMatchObject({ amount: 10990, active: false });
    expect(
      (await user.get('/api/recurring-transactions/occurrences?month=2026-02')).body.occurrences,
    ).toEqual([]);
    const reactivated = await user
      .patch(`/api/recurring-transactions/${created.id}`)
      .set('x-csrf-token', csrf)
      .send({ active: true, endDate: null });
    expect(reactivated.body.recurringTransaction.endDate).toBeNull();
    expect(
      (await user.get('/api/recurring-transactions/occurrences?month=2026-02')).body.occurrences,
    ).toHaveLength(1);
    expect(
      (await user.delete(`/api/recurring-transactions/${created.id}`).set('x-csrf-token', csrf))
        .status,
    ).toBe(204);
    expect(await db.getRepository(RecurringTransaction).count()).toBe(0);
  });

  it('calcula agenda e totais em centavos sem persistir ocorrências nem despesas', async () => {
    await create();
    await create({
      description: 'Salário',
      type: 'INCOME',
      categoryId: incomeCategoryId,
      amount: 420000,
      dayOfMonth: 5,
    });
    const url = '/api/recurring-transactions/occurrences?startDate=2026-01-01&endDate=2026-03-31';
    const first = await user.get(url);
    const second = await user.get(url);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      expectedIncome: 1260000,
      expectedExpense: 29970,
      expectedBalance: 1230030,
    });
    expect(first.body.occurrences).toHaveLength(6);
    expect(first.body.occurrences[3].date).toBe('2026-02-28');
    expect(second.body).toEqual(first.body);
    expect(await db.getRepository(RecurringTransaction).count()).toBe(2);
    expect(await db.getRepository(FinancialTransaction).count()).toBe(0);
    expect((await user.get('/api/dashboard?month=2026-02')).body.expense).toBe(9990);
  });

  it('separa inclusão em projeções da ativação e da agenda mensal', async () => {
    await create({ includeInProjection: false });
    await create({ active: false });
    expect(
      (await user.get('/api/recurring-transactions/occurrences?month=2026-01')).body.occurrences,
    ).toHaveLength(1);
    expect(
      (await user.get('/api/recurring-transactions/occurrences?month=2026-01&projectionOnly=true'))
        .body.occurrences,
    ).toEqual([]);
    expect(
      (await user.get('/api/recurring-transactions/occurrences?month=2026-01&projectionOnly=false'))
        .body.expectedExpense,
    ).toBe(9990);
  });

  it('isola listagem, agenda, consulta, alteração e exclusão entre usuários', async () => {
    const created = await create();
    expect((await other.get('/api/recurring-transactions')).body.recurringTransactions).toEqual([]);
    expect(
      (await other.get('/api/recurring-transactions/occurrences?month=2026-01')).body.occurrences,
    ).toEqual([]);
    expect((await other.get(`/api/recurring-transactions/${created.id}`)).status).toBe(404);
    expect(
      (
        await other
          .patch(`/api/recurring-transactions/${created.id}`)
          .set('x-csrf-token', otherCsrf)
          .send({ active: false })
      ).status,
    ).toBe(404);
    expect(
      (
        await other
          .delete(`/api/recurring-transactions/${created.id}`)
          .set('x-csrf-token', otherCsrf)
      ).status,
    ).toBe(404);
  });

  it('exige sessão e CSRF e valida categoria, userId e consultas', async () => {
    expect((await request(app).get('/api/recurring-transactions')).status).toBe(401);
    expect((await user.post('/api/recurring-transactions').send(input())).status).toBe(403);
    for (const [override, status] of [
      [{ categoryId: otherCategoryId }, 404],
      [{ categoryId: incomeCategoryId }, 422],
      [{ userId: 'injetado' }, 422],
      [{ amount: 99.9 }, 422],
      [{ startDate: '2026-02-30' }, 422],
    ] as const) {
      expect(
        (
          await user
            .post('/api/recurring-transactions')
            .set('x-csrf-token', csrf)
            .send({ ...input(), ...override })
        ).status,
      ).toBe(status);
    }
    expect(
      (
        await user.get(
          '/api/recurring-transactions/occurrences?startDate=2026-01-01&endDate=2030-01-01',
        )
      ).status,
    ).toBe(422);
    expect((await user.get('/api/recurring-transactions/occurrences?userId=outro')).status).toBe(
      422,
    );
    const created = await create();
    expect(
      (await user.patch(`/api/recurring-transactions/${created.id}`).send({ active: false }))
        .status,
    ).toBe(403);
    expect((await user.delete(`/api/recurring-transactions/${created.id}`)).status).toBe(403);
  });

  it('valida o estado completo em edições parciais e permite remover a data final', async () => {
    const created = await create({ endDate: '2026-03-31' });
    const url = `/api/recurring-transactions/${created.id}`;
    expect(
      (await user.patch(url).set('x-csrf-token', csrf).send({ startDate: '2026-04-01' })).status,
    ).toBe(422);
    expect((await user.patch(url).set('x-csrf-token', csrf).send({ type: 'INCOME' })).status).toBe(
      422,
    );
    expect((await user.patch(url).set('x-csrf-token', csrf).send({})).status).toBe(422);
    const changed = await user
      .patch(url)
      .set('x-csrf-token', csrf)
      .send({ endDate: null, type: 'INCOME', categoryId: incomeCategoryId });
    expect(changed.status).toBe(200);
    expect(changed.body.recurringTransaction).toMatchObject({ endDate: null, type: 'INCOME' });
  });

  it('impede exclusão e troca de tipo de categoria vinculada mesmo com regra inativa', async () => {
    const created = await create({ active: false });
    expect(
      (await user.delete(`/api/categories/${expenseCategoryId}`).set('x-csrf-token', csrf)).status,
    ).toBe(409);
    expect(
      (
        await user
          .patch(`/api/categories/${expenseCategoryId}`)
          .set('x-csrf-token', csrf)
          .send({ type: 'INCOME' })
      ).status,
    ).toBe(409);
    await user.delete(`/api/recurring-transactions/${created.id}`).set('x-csrf-token', csrf);
    expect(
      (await user.delete(`/api/categories/${expenseCategoryId}`).set('x-csrf-token', csrf)).status,
    ).toBe(204);
  });

  it('mantém o schema alinhado e preserva lançamentos na reversão da migration', async () => {
    const response = await user.post('/api/transactions').set('x-csrf-token', csrf).send({
      description: 'Despesa existente',
      categoryId: expenseCategoryId,
      type: 'EXPENSE',
      amount: 1234,
      date: '2026-10-19',
    });
    expect(response.status).toBe(201);
    expect((await db.driver.createSchemaBuilder().log()).upQueries).toEqual([]);
    const runner = db.createQueryRunner();
    try {
      const migration = new RecurringTransactions1792273000000();
      await migration.down(runner);
      await migration.up(runner);
      expect(await db.getRepository(FinancialTransaction).count()).toBe(1);
      expect((await db.driver.createSchemaBuilder().log()).upQueries).toEqual([]);
    } finally {
      await runner.release();
    }
  });
});
