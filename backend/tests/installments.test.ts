import request, { type Agent } from 'supertest';
import type { Express } from 'express';
import type { DataSource } from 'typeorm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { createDataSource } from '../src/database/data-source';
import { InstallmentPurchase } from '../src/modules/installments/entities/installment-purchase.entity';
import { Installment } from '../src/modules/installments/entities/installment.entity';
import { FinancialTransaction } from '../src/modules/transactions/entities/financial-transaction.entity';
import { financialToday } from '../src/shared/finance/financial-date';
import { Installments1792272000000 } from '../src/database/migrations/1792272000000-installments';
import { InstallmentPaymentMethod1792274000000 } from '../src/database/migrations/1792274000000-installment-payment-method';

describe('API de parcelamentos', () => {
  let db: DataSource;
  let app: Express;
  let user: Agent;
  let other: Agent;
  let csrf: string;
  let otherCsrf: string;
  let categoryId: string;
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
    categoryId = categories.find((item) => item.type === 'EXPENSE')!.id;
    incomeCategoryId = categories.find((item) => item.type === 'INCOME')!.id;
    otherCategoryId = (await other.get('/api/categories')).body.categories[0].id as string;
  });
  afterEach(async () => {
    await db.destroy();
  });

  function input() {
    return {
      description: 'Notebook',
      categoryId,
      totalAmount: 10_000,
      installmentCount: 3,
      firstDueDate: '2026-01-31',
    };
  }
  async function create() {
    const response = await user
      .post('/api/installment-purchases')
      .set('x-csrf-token', csrf)
      .send(input());
    expect(response.status).toBe(201);
    return response.body.purchase as { id: string; installments: Array<{ id: string }> };
  }
  function mutate(path: string, agent = user, token = csrf) {
    return agent.patch(`/api${path}`).set('x-csrf-token', token).send({});
  }

  it('cria cronograma, lista, consulta, edita e exclui uma compra sem pagamentos', async () => {
    const purchase = await create();
    expect(purchase.installments).toHaveLength(3);
    expect((await user.get('/api/installment-purchases')).body.purchases).toHaveLength(1);
    const edited = await user
      .patch(`/api/installment-purchases/${purchase.id}`)
      .set('x-csrf-token', csrf)
      .send({ totalAmount: 12_001, installmentCount: 2, firstDueDate: '2028-01-31' });
    expect(edited.status).toBe(200);
    expect(
      edited.body.purchase.installments.map((item: { amount: number }) => item.amount),
    ).toEqual([6001, 6000]);
    expect(edited.body.purchase.finalDueDate).toBe('2028-02-29');
    expect(
      (await user.get(`/api/installment-purchases/${purchase.id}`)).body.purchase.remainingAmount,
    ).toBe(12_001);
    expect(
      (await user.delete(`/api/installment-purchases/${purchase.id}`).set('x-csrf-token', csrf))
        .status,
    ).toBe(204);
    expect(await db.getRepository(Installment).count()).toBe(0);
  });

  it('inicia com parcelas já pagas sem criar despesas retroativas', async () => {
    const response = await user
      .post('/api/installment-purchases')
      .set('x-csrf-token', csrf)
      .send({ ...input(), paidInstallments: 2 });

    expect(response.status).toBe(201);
    expect(response.body.purchase).toMatchObject({
      paidCount: 2,
      remainingCount: 1,
      paidAmount: 6667,
      remainingAmount: 3333,
      progressPercent: 66.67,
    });
    expect(
      response.body.purchase.installments.map((item: { number: number; status: string }) => ({
        number: item.number,
        status: item.status,
      })),
    ).toEqual([
      { number: 1, status: 'PAID' },
      { number: 2, status: 'PAID' },
      { number: 3, status: 'OVERDUE' },
    ]);
    expect(await db.getRepository(FinancialTransaction).count()).toBe(0);
  });

  it('paga uma vez, reflete a despesa no dashboard e reabre atomicamente', async () => {
    const purchase = await create();
    const id = purchase.installments[0].id;
    const paid = await mutate(`/installments/${id}/pay`);
    expect(paid.status).toBe(200);
    expect(paid.body.purchase).toMatchObject({
      paidCount: 1,
      paidAmount: 3334,
      remainingAmount: 6666,
    });
    expect(paid.body.purchase.installments[0]).toMatchObject({
      status: 'PAID',
      paidAt: expect.any(String),
    });
    await mutate(`/installments/${id}/pay`);
    expect(await db.getRepository(FinancialTransaction).count()).toBe(1);
    const month = financialToday().slice(0, 7);
    expect((await user.get(`/api/dashboard?month=${month}`)).body.expense).toBe(3334);
    const transaction = await db
      .getRepository(FinancialTransaction)
      .findOneByOrFail({ installmentId: id });
    expect(
      (
        await user
          .patch(`/api/transactions/${transaction.id}`)
          .set('x-csrf-token', csrf)
          .send({ amount: 1 })
      ).status,
    ).toBe(409);
    expect(
      (await user.delete(`/api/transactions/${transaction.id}`).set('x-csrf-token', csrf)).status,
    ).toBe(409);
    const reopened = await mutate(`/installments/${id}/reopen`);
    expect(reopened.body.purchase).toMatchObject({
      paidCount: 0,
      paidAmount: 0,
      remainingAmount: 10_000,
    });
    expect(reopened.body.purchase.installments[0].paidAt).toBeNull();
    await mutate(`/installments/${id}/reopen`);
    expect(await db.getRepository(FinancialTransaction).count()).toBe(0);
    expect((await user.get(`/api/dashboard?month=${month}`)).body.expense).toBe(0);
  });

  it('acompanha parcelas na fatura do cartão sem criar uma segunda despesa', async () => {
    const invoice = await user.post('/api/transactions').set('x-csrf-token', csrf).send({
      description: 'Fatura do cartão',
      categoryId,
      type: 'EXPENSE',
      amount: 10_000,
      date: financialToday(),
    });
    expect(invoice.status).toBe(201);
    const creation = await user
      .post('/api/installment-purchases')
      .set('x-csrf-token', csrf)
      .send({ ...input(), paymentMethod: 'CREDIT_CARD' });
    const purchase = creation.body.purchase as {
      paymentMethod: string;
      installments: Array<{ id: string }>;
    };
    expect(purchase.paymentMethod).toBe('CREDIT_CARD');

    await mutate(`/installments/${purchase.installments[0].id}/pay`);

    expect(await db.getRepository(FinancialTransaction).count()).toBe(1);
    const dashboard = (await user.get(`/api/dashboard?month=${financialToday().slice(0, 7)}`)).body;
    expect(dashboard.expense).toBe(10_000);
    expect(dashboard.installmentSummary.paidThisMonth).toBe(3334);
    expect(dashboard.payments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ description: 'Notebook (1/3)', status: 'PAID' }),
      ]),
    );
  });

  it('corrige um parcelamento pago para fatura e remove somente despesas automáticas', async () => {
    const purchase = await create();
    await mutate(`/installments/${purchase.installments[0].id}/pay`);
    const invoice = await user.post('/api/transactions').set('x-csrf-token', csrf).send({
      description: 'Fatura preservada',
      categoryId,
      type: 'EXPENSE',
      amount: 20_000,
      date: financialToday(),
    });
    expect(invoice.status).toBe(201);

    const corrected = await user
      .patch(`/api/installment-purchases/${purchase.id}`)
      .set('x-csrf-token', csrf)
      .send({ paymentMethod: 'CREDIT_CARD' });

    expect(corrected.status).toBe(200);
    expect(corrected.body.purchase.paymentMethod).toBe('CREDIT_CARD');
    expect(await db.getRepository(FinancialTransaction).count()).toBe(1);
    expect(
      await db.getRepository(FinancialTransaction).findOneBy({ id: invoice.body.transaction.id }),
    ).not.toBeNull();
    expect(
      (
        await user
          .patch(`/api/installment-purchases/${purchase.id}`)
          .set('x-csrf-token', csrf)
          .send({ paymentMethod: 'DIRECT' })
      ).status,
    ).toBe(409);
  });

  it('tolera solicitações simultâneas de pagamento sem duplicar despesas', async () => {
    const purchase = await create();
    const results = await Promise.all([
      mutate(`/installments/${purchase.installments[0].id}/pay`),
      mutate(`/installments/${purchase.installments[0].id}/pay`),
    ]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    expect(await db.getRepository(FinancialTransaction).count()).toBe(1);
  });

  it('bloqueia alterações destrutivas após pagamento e libera após reabertura', async () => {
    const purchase = await create();
    await mutate(`/installments/${purchase.installments[0].id}/pay`);
    expect(
      (
        await user
          .patch(`/api/installment-purchases/${purchase.id}`)
          .set('x-csrf-token', csrf)
          .send({ totalAmount: 20_000 })
      ).status,
    ).toBe(409);
    expect(
      (await user.delete(`/api/installment-purchases/${purchase.id}`).set('x-csrf-token', csrf))
        .status,
    ).toBe(409);
    await mutate(`/installments/${purchase.installments[0].id}/reopen`);
    expect(
      (await user.delete(`/api/installment-purchases/${purchase.id}`).set('x-csrf-token', csrf))
        .status,
    ).toBe(204);
  });

  it('isola consulta, edição, exclusão, pagamento e reabertura de outro usuário', async () => {
    const purchase = await create();
    const id = purchase.installments[0].id;
    expect((await other.get('/api/installment-purchases')).body.purchases).toEqual([]);
    expect((await other.get(`/api/installment-purchases/${purchase.id}`)).status).toBe(404);
    expect(
      (
        await other
          .patch(`/api/installment-purchases/${purchase.id}`)
          .set('x-csrf-token', otherCsrf)
          .send({ description: 'Ataque' })
      ).status,
    ).toBe(404);
    expect(
      (
        await other
          .delete(`/api/installment-purchases/${purchase.id}`)
          .set('x-csrf-token', otherCsrf)
      ).status,
    ).toBe(404);
    expect((await mutate(`/installments/${id}/pay`, other, otherCsrf)).status).toBe(404);
    await mutate(`/installments/${id}/pay`);
    expect((await mutate(`/installments/${id}/reopen`, other, otherCsrf)).status).toBe(404);
    expect((await other.get('/api/transactions')).body.transactions).toEqual([]);
  });

  it('exige sessão e CSRF, valida categoria e rejeita userId no payload', async () => {
    expect((await request(app).get('/api/installment-purchases')).status).toBe(401);
    expect((await user.post('/api/installment-purchases').send(input())).status).toBe(403);
    for (const [override, status] of [
      [{ categoryId: incomeCategoryId }, 422],
      [{ categoryId: otherCategoryId }, 404],
      [{ userId: 'injetado' }, 422],
      [{ firstDueDate: '2026-02-30' }, 422],
      [{ totalAmount: 2 }, 422],
    ] as const) {
      expect(
        (
          await user
            .post('/api/installment-purchases')
            .set('x-csrf-token', csrf)
            .send({ ...input(), ...override })
        ).status,
      ).toBe(status);
    }
    const purchase = await create();
    expect(
      (await user.patch(`/api/installments/${purchase.installments[0].id}/pay`).send({})).status,
    ).toBe(403);
  });

  it('protege categorias usadas por parcelamentos mesmo antes do primeiro pagamento', async () => {
    await create();
    expect(
      (await user.delete(`/api/categories/${categoryId}`).set('x-csrf-token', csrf)).status,
    ).toBe(409);
    expect(
      (
        await user
          .patch(`/api/categories/${categoryId}`)
          .set('x-csrf-token', csrf)
          .send({ type: 'INCOME' })
      ).status,
    ).toBe(409);
  });

  it('reverte toda a compra se a geração de uma parcela falhar', async () => {
    await db.query(
      `CREATE TRIGGER fail_schedule BEFORE INSERT ON installments WHEN NEW.number = 2 BEGIN SELECT RAISE(ABORT, 'falha de teste'); END`,
    );
    const response = await user
      .post('/api/installment-purchases')
      .set('x-csrf-token', csrf)
      .send(input());
    expect(response.status).toBe(500);
    expect(await db.getRepository(InstallmentPurchase).count()).toBe(0);
    expect(await db.getRepository(Installment).count()).toBe(0);
  });

  it('reverte a despesa se a gravação do pagamento falhar', async () => {
    const purchase = await create();
    await db.query(
      `CREATE TRIGGER fail_payment BEFORE UPDATE OF paid_at ON installments BEGIN SELECT RAISE(ABORT, 'falha de teste'); END`,
    );
    expect((await mutate(`/installments/${purchase.installments[0].id}/pay`)).status).toBe(500);
    expect(await db.getRepository(FinancialTransaction).count()).toBe(0);
    expect(
      (await db.getRepository(Installment).findOneByOrFail({ id: purchase.installments[0].id }))
        .paidAt,
    ).toBeNull();
  });

  it('reverte a reabertura inteira quando o banco rejeita a alteração', async () => {
    const purchase = await create();
    await mutate(`/installments/${purchase.installments[0].id}/pay`);
    await db.query(
      `CREATE TRIGGER fail_reopen BEFORE UPDATE OF paid_at ON installments WHEN NEW.paid_at IS NULL BEGIN SELECT RAISE(ABORT, 'falha de teste'); END`,
    );
    expect((await mutate(`/installments/${purchase.installments[0].id}/reopen`)).status).toBe(500);
    expect(await db.getRepository(FinancialTransaction).count()).toBe(1);
    expect(
      (await db.getRepository(Installment).findOneByOrFail({ id: purchase.installments[0].id }))
        .paidAt,
    ).not.toBeNull();
  });

  it('preserva lançamentos existentes ao reverter e reaplicar a migration', async () => {
    const existing = await user.post('/api/transactions').set('x-csrf-token', csrf).send({
      description: 'Compra à vista',
      categoryId,
      type: 'EXPENSE',
      amount: 1234,
      date: '2026-10-19',
    });
    expect(existing.status).toBe(201);
    const runner = db.createQueryRunner();
    try {
      const migration = new Installments1792272000000();
      const paymentMethodMigration = new InstallmentPaymentMethod1792274000000();
      await paymentMethodMigration.down(runner);
      await migration.down(runner);
      const rows = await runner.query('SELECT amount, description FROM transactions');
      expect(rows).toEqual([{ amount: 1234, description: 'Compra à vista' }]);
      await migration.up(runner);
      await paymentMethodMigration.up(runner);
      const transaction = await db
        .getRepository(FinancialTransaction)
        .findOneByOrFail({ id: existing.body.transaction.id as string });
      expect(transaction.amount).toBe(1234);
      expect(transaction.installmentId).toBeNull();
      expect((await db.driver.createSchemaBuilder().log()).upQueries).toEqual([]);
    } finally {
      await runner.release();
    }
  });
});
