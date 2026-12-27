-- FinTrack 02: parcelas na fatura do cartão e parcelas já pagas no cadastro.
--
-- Execute uma única vez no SQL Editor, depois de fintrack.sql e antes de publicar o
-- site. Só altera o schema "fintrack". As compras existentes ficam como DIRECT, o
-- comportamento atual, e a versão anterior do site continua funcionando.

begin;

-- DIRECT: pagar a parcela cria uma despesa.
-- CREDIT_CARD: a despesa já está no lançamento manual da fatura, então pagar só muda o status.
alter table fintrack.installment_purchases
  add column payment_method text not null default 'DIRECT',
  add constraint purchases_payment_method check (payment_method in ('DIRECT', 'CREDIT_CARD'));

drop function fintrack.save_purchase(uuid, text, uuid, bigint, integer, date);

create function fintrack.save_purchase(
  p_id uuid,
  p_description text,
  p_category_id uuid,
  p_total_amount bigint,
  p_installment_count integer,
  p_first_due_date date,
  -- Nulo mantém a forma atual da compra (ou DIRECT em uma compra nova).
  p_payment_method text default null,
  -- Só vale no cadastro.
  p_paid_installments integer default 0
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid := p_id;
  v_old fintrack.installment_purchases;
  v_method text;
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
    if p_paid_installments is null
      or p_paid_installments not between 0 and p_installment_count then
      raise exception 'As parcelas pagas não podem superar o total de parcelas.'
        using errcode = 'PT422';
    end if;
    insert into fintrack.installment_purchases
      (user_id, category_id, description, total_amount, installment_count, first_due_date,
       payment_method)
    values
      (v_user, p_category_id, btrim(p_description), p_total_amount, p_installment_count,
       p_first_due_date, coalesce(p_payment_method, 'DIRECT'))
    returning id into v_id;
  else
    select * into v_old from fintrack.installment_purchases
    where id = p_id and user_id = v_user for update;
    if not found then
      raise exception 'Parcelamento não encontrado.' using errcode = 'PT404';
    end if;
    v_method := coalesce(p_payment_method, v_old.payment_method);

    -- Com parcelas pagas, só é possível corrigir de DIRECT para CREDIT_CARD.
    if exists (
      select 1 from fintrack.installments where purchase_id = p_id and paid_at is not null
    ) then
      if (v_old.description, v_old.category_id, v_old.total_amount, v_old.installment_count,
          v_old.first_due_date)
        is distinct from (btrim(p_description), p_category_id, p_total_amount,
                          p_installment_count, p_first_due_date) then
        raise exception 'Reabra as parcelas pagas antes de editar ou excluir este parcelamento.'
          using errcode = 'PT409';
      end if;
      if v_old.payment_method = 'CREDIT_CARD' and v_method = 'DIRECT' then
        raise exception
          'Reabra as parcelas pagas antes de mudar para pagamento por fora da fatura.'
          using errcode = 'PT409';
      end if;
    end if;

    -- A fatura passa a representar a saída: remove só as despesas automáticas das parcelas.
    if v_old.payment_method = 'DIRECT' and v_method = 'CREDIT_CARD' then
      delete from fintrack.transactions
      where user_id = v_user
        and installment_id in (select id from fintrack.installments where purchase_id = p_id);
    end if;

    update fintrack.installment_purchases set
      category_id = p_category_id,
      description = btrim(p_description),
      total_amount = p_total_amount,
      installment_count = p_installment_count,
      first_due_date = p_first_due_date,
      payment_method = v_method
    where id = p_id;
    if (v_old.total_amount, v_old.installment_count, v_old.first_due_date)
      is not distinct from (p_total_amount, p_installment_count, p_first_due_date) then
      return p_id;
    end if;
    delete from fintrack.installments where purchase_id = p_id;
  end if;

  -- Os centavos restantes vão para as primeiras parcelas. Somar meses à data
  -- original ajusta os dias 29 a 31 ao último dia dos meses menores.
  insert into fintrack.installments (user_id, purchase_id, number, amount, due_date, paid_at)
  select
    v_user,
    v_id,
    item.n,
    p_total_amount / p_installment_count
      + case when item.n <= p_total_amount % p_installment_count then 1 else 0 end,
    item.due_date,
    -- O histórico usa o vencimento, para não concentrar pagamentos antigos no mês atual.
    case when p_id is null and item.n <= p_paid_installments
      then least(now(), (item.due_date + time '12:00') at time zone 'America/Sao_Paulo')
    end
  from (
    select n, (p_first_due_date + make_interval(months => n - 1))::date as due_date
    from generate_series(1, p_installment_count) as n
  ) as item;

  return v_id;
end;
$$;

revoke all on function fintrack.save_purchase(uuid, text, uuid, bigint, integer, date, text, integer)
  from public, anon, authenticated;
grant execute on function
  fintrack.save_purchase(uuid, text, uuid, bigint, integer, date, text, integer)
  to authenticated;

create or replace function fintrack.set_installment_paid(p_id uuid, p_paid boolean) returns uuid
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
    if v_purchase.payment_method = 'DIRECT' then
      insert into fintrack.transactions
        (user_id, category_id, installment_id, description, type, amount, date)
      values
        (v_user, v_purchase.category_id, p_id,
         format('%s (%s/%s)', v_purchase.description, v_installment.number,
                v_purchase.installment_count),
         'EXPENSE', v_installment.amount, (now() at time zone 'America/Sao_Paulo')::date);
    end if;
    update fintrack.installments set paid_at = now() where id = p_id;
  elsif not p_paid and v_installment.paid_at is not null then
    delete from fintrack.transactions where installment_id = p_id and user_id = v_user;
    update fintrack.installments set paid_at = null where id = p_id;
  end if;

  return v_purchase.id;
end;
$$;

-- Faz a API do Supabase reconhecer a nova coluna e a nova assinatura.
notify pgrst, 'reload schema';

commit;
