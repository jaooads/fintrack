// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import schema from '../../../supabase/fintrack.sql?raw';
import cardInvoice from '../../../supabase/fintrack-02-fatura.sql?raw';

const ana = '00000000-0000-4000-8000-00000000000a';
const bia = '00000000-0000-4000-8000-00000000000b';
let db: PGlite;

/** Executa como a API do Supabase faria para o usuário informado (null = visitante). */
async function as<T = Record<string, unknown>>(
  user: string | null,
  sql: string,
  params?: unknown[],
) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [user ?? '']);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

async function category(user: string, type = 'EXPENSE') {
  const rows = await as<{ id: string }>(
    user,
    'select id from fintrack.categories where type = $1 order by name limit 1',
    [type],
  );
  return rows[0].id;
}

async function savePurchase(
  user: string,
  id: string | null,
  total: number,
  count: number,
  date: string,
) {
  const rows = await as<{ id: string }>(
    user,
    `select fintrack.save_purchase($1, 'Notebook', $2, $3, $4, $5) as id`,
    [id, await category(user), total, count, date],
  );
  return rows[0].id;
}

function installments(user: string, purchase: string) {
  return as<{ id: string; amount: number; due: string; paid_at: Date | null }>(
    user,
    `select id, amount, due_date::text as due, paid_at from fintrack.installments
     where purchase_id = $1 order by number`,
    [purchase],
  );
}

beforeAll(async () => {
  db = new PGlite();
  // O mínimo do ambiente Supabase de que o script depende.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    insert into auth.users values ('${ana}'), ('${bia}');
  `);
  await db.exec(schema);
  await db.exec(cardInvoice);
  await as(ana, 'select fintrack.initialize_account()');
  await as(bia, 'select fintrack.initialize_account()');
}, 60_000);

describe('schema fintrack', () => {
  it('cria as categorias padrão uma única vez', async () => {
    const [first] = await as(ana, 'select id from fintrack.categories limit 1');
    await as(ana, 'delete from fintrack.categories where id = $1', [first.id]);
    await as(ana, 'select fintrack.initialize_account()');
    expect(await as(ana, 'select id from fintrack.categories')).toHaveLength(11);
    expect(await as(bia, 'select id from fintrack.categories')).toHaveLength(12);
  });

  it('nega tudo ao visitante sem login', async () => {
    await expect(as(null, 'select * from fintrack.transactions')).rejects.toThrow(/permission/);
    await expect(as(null, 'select fintrack.initialize_account()')).rejects.toThrow(/permission/);
  });

  it('isola os dados entre usuários', async () => {
    const insert = `insert into fintrack.transactions (category_id, description, type, amount, date)
      values ($1, 'Mercado', 'EXPENSE', 5000, '2026-02-01') returning id`;
    const [row] = await as<{ id: string }>(ana, insert, [await category(ana)]);
    const purchase = await savePurchase(ana, null, 10_000, 3, '2026-01-31');
    const [part] = await installments(ana, purchase);

    expect(await as(bia, 'select * from fintrack.transactions')).toHaveLength(0);
    expect(await as(bia, 'select * from fintrack.installments')).toHaveLength(0);
    expect(
      await as(bia, 'update fintrack.transactions set amount = 1 where id = $1 returning id', [
        row.id,
      ]),
    ).toHaveLength(0);
    expect(
      await as(bia, 'delete from fintrack.transactions where id = $1 returning id', [row.id]),
    ).toHaveLength(0);
    // Nem usando a categoria de outra pessoa, nem gravando em nome dela.
    await expect(as(bia, insert, [await category(ana)])).rejects.toThrow(/category_fk/);
    await expect(
      as(
        bia,
        `insert into fintrack.categories (user_id, name, type) values ($1, 'Invasão', 'EXPENSE')`,
        [ana],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(bia, 'select fintrack.set_installment_paid($1, true)', [part.id]),
    ).rejects.toThrow('Parcela não encontrada.');
    await expect(as(bia, 'select fintrack.delete_purchase($1)', [purchase])).rejects.toThrow(
      'Parcelamento não encontrado.',
    );
    await expect(savePurchase(bia, purchase, 500, 1, '2026-01-01')).rejects.toThrow(
      'Parcelamento não encontrado.',
    );
    await expect(as(ana, 'select fintrack.lock_unpaid_purchase($1)', [purchase])).rejects.toThrow(
      /permission/,
    );
  });

  it('distribui centavos e ajusta vencimentos no fim do mês', async () => {
    const rows = await installments(ana, await savePurchase(ana, null, 10_000, 3, '2028-01-31'));
    expect(rows.map((row) => row.amount)).toEqual([3334, 3333, 3333]);
    expect(rows.map((row) => row.due)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31']);
  });

  it('paga uma vez, protege o pagamento e reabre', async () => {
    const purchase = await savePurchase(ana, null, 9000, 3, '2026-05-10');
    const [part] = await installments(ana, purchase);
    const linked = () =>
      as(ana, 'select description from fintrack.transactions where installment_id = $1', [part.id]);

    await as(ana, 'select fintrack.set_installment_paid($1, true)', [part.id]);
    await as(ana, 'select fintrack.set_installment_paid($1, true)', [part.id]);
    expect(await linked()).toEqual([{ description: 'Notebook (1/3)' }]);
    expect(
      await as(ana, 'delete from fintrack.transactions where installment_id = $1 returning id', [
        part.id,
      ]),
    ).toHaveLength(0);
    await expect(savePurchase(ana, purchase, 500, 1, '2026-01-01')).rejects.toThrow(/Reabra/);
    await expect(as(ana, 'select fintrack.delete_purchase($1)', [purchase])).rejects.toThrow(
      /Reabra/,
    );

    await as(ana, 'select fintrack.set_installment_paid($1, false)', [part.id]);
    expect(await linked()).toHaveLength(0);
    await savePurchase(ana, purchase, 500, 2, '2026-01-01');
    expect(await installments(ana, purchase)).toHaveLength(2);
    await as(ana, 'select fintrack.delete_purchase($1)', [purchase]);
    expect(await installments(ana, purchase)).toHaveLength(0);
  });

  it('não cria despesa para parcelas da fatura e registra o histórico pago', async () => {
    const [{ id }] = await as<{ id: string }>(
      ana,
      `select fintrack.save_purchase(null, 'Celular', $1, 900, 3, '2026-01-10', 'CREDIT_CARD', 1) as id`,
      [await category(ana)],
    );
    const [first, second] = await installments(ana, id);
    expect(first.paid_at?.toISOString()).toBe('2026-01-10T15:00:00.000Z');
    expect(second.paid_at).toBeNull();
    await as(ana, 'select fintrack.set_installment_paid($1, true)', [second.id]);
    expect((await installments(ana, id))[1].paid_at).not.toBeNull();
    expect(
      await as(ana, 'select 1 from fintrack.transactions where installment_id = $1', [second.id]),
    ).toHaveLength(0);
  });

  it('corrige uma compra paga para a fatura, mas exige reabrir para voltar', async () => {
    const id = await savePurchase(ana, null, 900, 3, '2026-05-10');
    const [part] = await installments(ana, id);
    await as(ana, 'select fintrack.set_installment_paid($1, true)', [part.id]);
    const change = async (method: string) =>
      as(ana, `select fintrack.save_purchase($1, 'Notebook', $2, 900, 3, '2026-05-10', $3)`, [
        id,
        await category(ana),
        method,
      ]);

    await change('CREDIT_CARD');
    expect(
      await as(ana, 'select 1 from fintrack.transactions where installment_id = $1', [part.id]),
    ).toHaveLength(0);
    expect((await installments(ana, id))[0].paid_at).not.toBeNull();
    await expect(change('DIRECT')).rejects.toThrow(/por fora da fatura/);
    await as(ana, 'select fintrack.set_installment_paid($1, false)', [part.id]);
    await change('DIRECT');
  });

  it('protege categorias em uso e recusa tipos incompatíveis', async () => {
    const id = await category(ana);
    await expect(as(ana, 'delete from fintrack.categories where id = $1', [id])).rejects.toThrow(
      /_fk/,
    );
    await expect(
      as(ana, `update fintrack.categories set type = 'INCOME', name = 'Nova' where id = $1`, [id]),
    ).rejects.toThrow(/_fk/);
    await expect(
      as(
        ana,
        `insert into fintrack.recurring_transactions
           (category_id, description, type, amount, day_of_month, start_date)
         values ($1, 'Aluguel', 'INCOME', 100, 5, '2026-01-01')`,
        [id],
      ),
    ).rejects.toThrow(/category_fk/);
    await expect(
      as(ana, `insert into fintrack.categories (name, type) values ('SAÚDE', 'EXPENSE')`),
    ).rejects.toThrow(/duplicate key/);
  });

  it('remove todos os dados quando o usuário é excluído do Supabase Auth', async () => {
    const [part] = await installments(ana, await savePurchase(ana, null, 900, 3, '2026-05-10'));
    await as(ana, 'select fintrack.set_installment_paid($1, true)', [part.id]);
    await db.query('delete from auth.users where id = $1', [ana]);
    const { rows } = await db.query<{ total: number }>(
      `select (select count(*) from fintrack.transactions where user_id = $1)
            + (select count(*) from fintrack.categories where user_id = $1)
            + (select count(*) from fintrack.installments where user_id = $1) as total`,
      [ana],
    );
    expect(rows[0].total).toBe(0);
  });
});
