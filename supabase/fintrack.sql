-- FinTrack: schema isolado para um projeto Supabase compartilhado.
--
-- Execute uma única vez no SQL Editor. O script só cria objetos dentro do schema
-- "fintrack": não altera "public", não cria triggers em auth.users e não muda
-- configurações globais. Se o schema já existir, ele falha sem modificar nada.

begin;

create schema fintrack;
grant usage on schema fintrack to authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

-- Os usuários do Supabase Auth são comuns a todos os sistemas do projeto. Esta
-- tabela registra quais deles já entraram no FinTrack.
create table fintrack.accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table fintrack.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  type text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_name_length check (char_length(btrim(name)) between 2 and 60),
  constraint categories_type check (type in ('INCOME', 'EXPENSE')),
  -- Alvo das FKs compostas, que garantem mesmo dono e mesmo tipo.
  constraint categories_owner_type_key unique (id, user_id, type)
);
create unique index categories_user_name_type_key
  on fintrack.categories (user_id, lower(name), type);

create table fintrack.installment_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid not null,
  category_type text not null default 'EXPENSE',
  description text not null,
  total_amount bigint not null,
  installment_count integer not null,
  first_due_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchases_description_length check (char_length(btrim(description)) between 2 and 100),
  constraint purchases_category_type check (category_type = 'EXPENSE'),
  constraint purchases_total check (total_amount between installment_count and 9000000000000),
  constraint purchases_count check (installment_count between 1 and 360),
  constraint purchases_first_due_date check (first_due_date between '1900-01-01' and '9999-12-31'),
  constraint purchases_owner_key unique (id, user_id),
  constraint purchases_category_fk foreign key (category_id, user_id, category_type)
    references fintrack.categories (id, user_id, type)
);
create index purchases_user_idx on fintrack.installment_purchases (user_id, created_at desc);
create index purchases_category_idx on fintrack.installment_purchases (category_id);

create table fintrack.installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  purchase_id uuid not null,
  number integer not null,
  amount bigint not null,
  due_date date not null,
  paid_at timestamptz,
  constraint installments_number check (number between 1 and 360),
  constraint installments_amount check (amount > 0),
  constraint installments_due_date check (due_date between '1900-01-01' and '9999-12-31'),
  constraint installments_purchase_number_key unique (purchase_id, number),
  constraint installments_owner_key unique (id, user_id),
  constraint installments_purchase_fk foreign key (purchase_id, user_id)
    references fintrack.installment_purchases (id, user_id) on delete cascade
);
create index installments_user_idx on fintrack.installments (user_id);

create table fintrack.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  installment_id uuid unique,
  description text not null,
  type text not null,
  amount bigint not null,
  date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transactions_description_length check (char_length(btrim(description)) between 2 and 120),
  constraint transactions_type check (type in ('INCOME', 'EXPENSE')),
  constraint transactions_amount check (amount between 1 and 9000000000000),
  constraint transactions_date check (date between '1900-01-01' and '9999-12-31'),
  constraint transactions_category_fk foreign key (category_id, user_id, type)
    references fintrack.categories (id, user_id, type),
  constraint transactions_installment_fk foreign key (installment_id, user_id)
    references fintrack.installments (id, user_id)
);
create index transactions_user_date_idx
  on fintrack.transactions (user_id, date desc, created_at desc);
create index transactions_category_idx on fintrack.transactions (category_id);

create table fintrack.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  description text not null,
  type text not null,
  amount bigint not null,
  day_of_month integer not null,
  start_date date not null,
  end_date date,
  active boolean not null default true,
  include_in_projection boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_description_length check (char_length(btrim(description)) between 2 and 120),
  constraint recurring_type check (type in ('INCOME', 'EXPENSE')),
  constraint recurring_amount check (amount between 1 and 9000000000000),
  constraint recurring_day check (day_of_month between 1 and 31),
  constraint recurring_dates check (
    start_date between '1900-01-01' and '9999-12-31'
    and (end_date is null or end_date between start_date and '9999-12-31')
  ),
  constraint recurring_category_fk foreign key (category_id, user_id, type)
    references fintrack.categories (id, user_id, type)
);
create index recurring_user_idx on fintrack.recurring_transactions (user_id, created_at desc);
create index recurring_category_idx on fintrack.recurring_transactions (category_id);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create function fintrack.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger categories_touch before update on fintrack.categories
  for each row execute function fintrack.touch_updated_at();
create trigger purchases_touch before update on fintrack.installment_purchases
  for each row execute function fintrack.touch_updated_at();
create trigger transactions_touch before update on fintrack.transactions
  for each row execute function fintrack.touch_updated_at();
create trigger recurring_touch before update on fintrack.recurring_transactions
  for each row execute function fintrack.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: cada usuário só enxerga e altera as próprias linhas.
-- O papel "anon" (visitante sem login) não recebe nenhum acesso.
-- ---------------------------------------------------------------------------

alter table fintrack.accounts enable row level security;
alter table fintrack.categories enable row level security;
alter table fintrack.installment_purchases enable row level security;
alter table fintrack.installments enable row level security;
alter table fintrack.transactions enable row level security;
alter table fintrack.recurring_transactions enable row level security;

create policy own_rows on fintrack.categories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on fintrack.recurring_transactions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Parcelamentos são somente leitura; a escrita passa pelas funções abaixo.
create policy own_rows on fintrack.installment_purchases for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_rows on fintrack.installments for select to authenticated
  using (user_id = (select auth.uid()));

-- Lançamentos gerados por parcelas só mudam ao pagar ou reabrir a parcela.
create policy read_own on fintrack.transactions for select to authenticated
  using (user_id = (select auth.uid()));
create policy insert_manual on fintrack.transactions for insert to authenticated
  with check (user_id = (select auth.uid()) and installment_id is null);
create policy update_manual on fintrack.transactions for update to authenticated
  using (user_id = (select auth.uid()) and installment_id is null)
  with check (user_id = (select auth.uid()) and installment_id is null);
create policy delete_manual on fintrack.transactions for delete to authenticated
  using (user_id = (select auth.uid()) and installment_id is null);

revoke all on all tables in schema fintrack from public, anon, authenticated;
grant select, insert, update, delete
  on fintrack.categories, fintrack.transactions, fintrack.recurring_transactions
  to authenticated;
grant select on fintrack.installment_purchases, fintrack.installments to authenticated;

-- ---------------------------------------------------------------------------
-- Funções. Usam SECURITY DEFINER, portanto sempre filtram por auth.uid().
-- Os códigos PT4xx viram o status HTTP da resposta da API do Supabase.
-- ---------------------------------------------------------------------------

-- Idempotente: cria as categorias padrão só no primeiro acesso ao FinTrack.
create function fintrack.initialize_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Sessão inválida.' using errcode = 'PT401';
  end if;

  insert into fintrack.accounts (user_id) values (v_user) on conflict do nothing;
  if not found then
    return;
  end if;

  insert into fintrack.categories (user_id, name, type)
  select v_user, item.name, item.type
  from (values
    ('Salário', 'INCOME'), ('Freelance', 'INCOME'), ('Outros', 'INCOME'),
    ('Alimentação', 'EXPENSE'), ('Transporte', 'EXPENSE'), ('Moradia', 'EXPENSE'),
    ('Educação', 'EXPENSE'), ('Lazer', 'EXPENSE'), ('Saúde', 'EXPENSE'),
    ('Assinaturas', 'EXPENSE'), ('Eletrônicos', 'EXPENSE'), ('Outros', 'EXPENSE')
  ) as item (name, type);
end;
$$;

-- Bloqueia a compra até o fim da transação e recusa se houver parcela paga.
create function fintrack.lock_unpaid_purchase(p_id uuid)
returns fintrack.installment_purchases
language plpgsql security definer set search_path = '' as $$
declare
  v_purchase fintrack.installment_purchases;
begin
  select * into v_purchase from fintrack.installment_purchases
  where id = p_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'Parcelamento não encontrado.' using errcode = 'PT404';
  end if;
  if exists (
    select 1 from fintrack.installments where purchase_id = p_id and paid_at is not null
  ) then
    raise exception 'Reabra as parcelas pagas antes de editar ou excluir este parcelamento.'
      using errcode = 'PT409';
  end if;
  return v_purchase;
end;
$$;

-- Cria (p_id nulo) ou edita uma compra e gera o cronograma na mesma transação.
create function fintrack.save_purchase(
  p_id uuid,
  p_description text,
  p_category_id uuid,
  p_total_amount bigint,
  p_installment_count integer,
  p_first_due_date date
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := p_id;
  v_old fintrack.installment_purchases;
begin
  if v_user is null then
    raise exception 'Sessão inválida.' using errcode = 'PT401';
  end if;
  if not exists (
    select 1 from fintrack.categories
    where id = p_category_id and user_id = v_user and type = 'EXPENSE'
  ) then
    raise exception 'Selecione uma categoria de despesa.' using errcode = 'PT422';
  end if;
  if p_total_amount < p_installment_count then
    raise exception 'Cada parcela deve ter pelo menos um centavo.' using errcode = 'PT422';
  end if;

  if p_id is null then
    insert into fintrack.installment_purchases
      (user_id, category_id, description, total_amount, installment_count, first_due_date)
    values
      (v_user, p_category_id, btrim(p_description), p_total_amount, p_installment_count,
       p_first_due_date)
    returning id into v_id;
  else
    v_old := fintrack.lock_unpaid_purchase(p_id);
    update fintrack.installment_purchases set
      category_id = p_category_id,
      description = btrim(p_description),
      total_amount = p_total_amount,
      installment_count = p_installment_count,
      first_due_date = p_first_due_date
    where id = p_id;
    if (v_old.total_amount, v_old.installment_count, v_old.first_due_date)
      is not distinct from (p_total_amount, p_installment_count, p_first_due_date) then
      return p_id;
    end if;
    delete from fintrack.installments where purchase_id = p_id;
  end if;

  -- Os centavos restantes vão para as primeiras parcelas. Somar meses à data
  -- original ajusta os dias 29 a 31 ao último dia dos meses menores.
  insert into fintrack.installments (user_id, purchase_id, number, amount, due_date)
  select
    v_user,
    v_id,
    n,
    p_total_amount / p_installment_count
      + case when n <= p_total_amount % p_installment_count then 1 else 0 end,
    (p_first_due_date + make_interval(months => n - 1))::date
  from generate_series(1, p_installment_count) as n;

  return v_id;
end;
$$;

create function fintrack.delete_purchase(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform fintrack.lock_unpaid_purchase(p_id);
  delete from fintrack.installment_purchases where id = p_id and user_id = auth.uid();
end;
$$;

-- Paga ou reabre uma parcela junto com a despesa vinculada. Repetir a mesma
-- operação é seguro: o bloqueio da compra impede pagamentos duplicados.
create function fintrack.set_installment_paid(p_id uuid, p_paid boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_purchase fintrack.installment_purchases;
  v_installment fintrack.installments;
begin
  select p.* into v_purchase
  from fintrack.installment_purchases p
  where p.user_id = v_user
    and p.id = (select i.purchase_id from fintrack.installments i where i.id = p_id)
  for update;
  -- Lida depois do bloqueio para enxergar o que outra transação confirmou.
  select * into v_installment from fintrack.installments
  where id = p_id and user_id = v_user;
  if v_purchase.id is null or v_installment.id is null then
    raise exception 'Parcela não encontrada.' using errcode = 'PT404';
  end if;

  if p_paid and v_installment.paid_at is null then
    insert into fintrack.transactions
      (user_id, category_id, installment_id, description, type, amount, date)
    values
      (v_user, v_purchase.category_id, p_id,
       format('%s (%s/%s)', v_purchase.description, v_installment.number,
              v_purchase.installment_count),
       'EXPENSE', v_installment.amount, (now() at time zone 'America/Sao_Paulo')::date);
    update fintrack.installments set paid_at = now() where id = p_id;
  elsif not p_paid and v_installment.paid_at is not null then
    delete from fintrack.transactions where installment_id = p_id and user_id = v_user;
    update fintrack.installments set paid_at = null where id = p_id;
  end if;

  return v_purchase.id;
end;
$$;

revoke all on all functions in schema fintrack from public, anon, authenticated;
grant execute on function
  fintrack.initialize_account(),
  fintrack.save_purchase(uuid, text, uuid, bigint, integer, date),
  fintrack.delete_purchase(uuid),
  fintrack.set_installment_paid(uuid, boolean)
to authenticated;

commit;
