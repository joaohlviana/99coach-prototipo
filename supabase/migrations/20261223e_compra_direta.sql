-- Compra direta pelo perfil: o aluno escolhe o serviço, paga e o acompanhamento começa, sem esperar o aceite.
-- Reaproveita a cobrança que já existe: a compra nasce como um pedido já aceito (requests.direct) e segue o mesmo
-- caminho de create_checkout, do aviso do Stripe e de _link_from_order.

-- trava de lançamento: desligada para todos, ligada para alguns perfis (teste) ou ligada para todos
create table if not exists private.recursos (nome text primary key, ligado boolean not null default false, slugs text[] not null default '{}', updated_at timestamptz not null default now());
insert into private.recursos (nome) values ('compra_direta') on conflict do nothing;
revoke all on private.recursos from public, anon, authenticated;

alter table public.requests add column if not exists direct boolean not null default false;

-- o fim da assinatura e o reembolso encerram o acompanhamento: os motivos faltavam na lista (o encerramento era recusado)
alter table public.links drop constraint if exists links_ended_reason_check;
alter table public.links add constraint links_ended_reason_check check (ended_reason = any (array['conta_aluno_excluida','conta_treinador_excluida','bloqueio','objetivo_concluido','agenda','financeiro','mudanca','insatisfacao','outro','assinatura_encerrada','compra_reembolsada']));

-- o treinador já pode receber pelo site?
create or replace function public._recebe(p_trainer uuid) returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.trainers t join public.trainer_payment_accounts a on a.trainer_id = t.id
    join private.recursos f on f.nome = 'compra_direta' and (f.ligado or t.slug = any (f.slugs))
    where t.id = p_trainer and t.status = 'publicado' and t.availability is distinct from 'sem_vaga'
      and a.charges_enabled and a.fees_payer = 'account' and a.environment = public._commerce_env() and public._methods(a.capabilities) <> '[]'::jsonb
      and exists (select 1 from public.commerce_policy where market = 'BR' and environment = public._commerce_env() and active))
$$;
revoke all on function public._recebe(uuid) from public, anon, authenticated;
-- campo calculado do perfil público (select=...,recebe)
create or replace function public.recebe(public.trainers) returns boolean language sql stable security definer set search_path to '' as $$ select public._recebe($1.id) $$;
revoke all on function public.recebe(public.trainers) from public;
grant execute on function public.recebe(public.trainers) to anon, authenticated, service_role;

create or replace function public.buy_offer(p_offer uuid) returns jsonb language plpgsql security definer set search_path to '' as $$
declare me uuid := public._contact_guard(); o public.offers%rowtype; t public.trainers%rowtype; q public.requests%rowtype; ord public.orders%rowtype; cp public.coupons%rowtype; total bigint; cap jsonb;
begin
  if not public.is_adult() then return jsonb_build_object('outcome', 'menor_de_idade'); end if;
  if not public._email_ok(me) then return jsonb_build_object('outcome', 'email_nao_confirmado'); end if;
  select * into o from public.offers where id = p_offer and status = 'publicada';
  if not found or o.price_cents is null or o.unit is null then return jsonb_build_object('outcome', 'servico_indisponivel'); end if;
  select * into t from public.trainers where id = o.trainer_id;
  if t.status <> 'publicado' or t.user_id is null or public.is_blocked_user(t.user_id) then return jsonb_build_object('outcome', 'servico_indisponivel'); end if;
  if t.user_id = me then return jsonb_build_object('outcome', 'servico_proprio'); end if;
  if exists (select 1 from public.contacts where trainer_id = t.id and student_id = me and blocked_by is not null) then return jsonb_build_object('outcome', 'servico_indisponivel'); end if;
  if not public._recebe(t.id) then return jsonb_build_object('outcome', 'vendedor_sem_recebimento'); end if;
  perform pg_advisory_xact_lock(hashtextextended('compra:' || me::text || ':' || o.id::text, 0));
  if o.unit = 'mes' and exists (select 1 from public.coaching_subscriptions s where s.trainer_id = t.id and s.student_id = me and s.status = 'ativa') then
    return jsonb_build_object('outcome', 'ja_assinante'); end if;
  if not exists (select 1 from public.links l where l.trainer_id = t.id and l.student_id = me and l.status in ('ativo', 'pausado')) then
    cap := public._capacity(t.id, me);
    if (cap ->> 'used')::int + (cap ->> 'held')::int >= (cap ->> 'limit')::int then return jsonb_build_object('outcome', 'sem_vaga'); end if;
  end if;
  -- compra começada e não paga continua a mesma; se o preço mudou no meio, começa outra
  select * into q from public.requests r where r.student_id = me and r.offer_id = o.id and r.direct and r.status = 'aceito' and r.paid_simulated_at is null
     and not exists (select 1 from public.orders x where x.request_id = r.id and x.status in ('pago', 'estornado')) order by r.created_at desc limit 1 for update;
  if found then
    select * into ord from public.orders where request_id = q.id and status in ('aguardando_pagamento', 'aguardando_confirmacao') limit 1;
    if ord.status = 'aguardando_confirmacao' then return jsonb_build_object('outcome', 'aguardando_confirmacao', 'request', q.id, 'order', ord.id, 'method', ord.payment_method); end if;
    select * into cp from public.coupons where id = q.coupon_id;
    total := case when cp.id is null then o.price_cents else greatest(100, round(o.price_cents * (100 - cp.percent_off) / 100.0)::bigint) end;
    if ord.id is not null and ord.amount_cents <> total then update public.requests set status = 'cancelado' where id = q.id; q := null; cp := null; end if;
  end if;
  if q.id is null then
    insert into public.requests (trainer_id, student_id, offer_id, status, decided_at, direct) values (t.id, me, o.id, 'aceito', now(), true) returning * into q;
    total := o.price_cents;
  end if;
  insert into public.notice_prefs (user_id, email_on, email_on_at) values (me, true, now()) on conflict (user_id) do nothing;
  return jsonb_build_object('outcome', 'ok', 'request', q.id, 'amountCents', total, 'fullCents', o.price_cents, 'coupon', cp.code, 'open', ord.id is not null and q.id = ord.request_id);
end $$;
revoke all on function public.buy_offer(uuid) from public, anon;
grant execute on function public.buy_offer(uuid) to authenticated;

-- o que o comprador vê depois de pagar
create or replace function public.my_purchase(p_order uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('order', o.id, 'status', o.status, 'access', o.access, 'method', o.payment_method, 'description', o.description, 'amountCents', o.amount_cents, 'unit', o.unit,
      'slug', t.slug, 'trainer', t.name, 'offer', o.offer_id, 'linkId', l.id, 'prep', l.prep)
    from public.orders o join public.trainers t on t.id = o.trainer_id
    left join lateral (select k.id, k.prep from public.links k where k.trainer_id = o.trainer_id and k.student_id = o.buyer_id and k.status in ('ativo', 'pausado') order by k.created_at desc limit 1) l on true
   where o.id = p_order and o.buyer_id = (select auth.uid())
$$;
revoke all on function public.my_purchase(uuid) from public, anon;
grant execute on function public.my_purchase(uuid) to authenticated;

-- a página de pagamento volta para a tela da compra quando ela veio do perfil
create or replace function public.srv_checkout_context(p_intent uuid, p_buyer uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('order', o.id, 'intent', i.id, 'status', i.status, 'orderStatus', o.status, 'sellerAccount', o.seller_account, 'amountCents', o.amount_cents, 'currency', o.currency,
         'description', o.description, 'applicationFeeCents', (o.amount_cents * o.platform_fee_bps) / 10000, 'feeBps', o.platform_fee_bps, 'session', o.checkout_session,
         'methods', public._methods(a.capabilities), 'chargesEnabled', a.charges_enabled, 'environment', o.environment,
         'recurring', (o.unit = 'mes' and o.request_id is not null), 'expiresAt', i.expires_at, 'direct', coalesce(r.direct, false), 'slug', t.slug)
    from public.checkout_intents i join public.orders o on o.id = i.order_id join public.trainers t on t.id = o.trainer_id left join public.requests r on r.id = o.request_id
    left join public.trainer_payment_accounts a on a.account_id = o.seller_account
   where i.id = p_intent and o.buyer_id = p_buyer
$$;

-- reembolso total de um serviço: encerra o acompanhamento que nasceu dessa compra
create or replace function public.orders_refund_ends_link() returns trigger language plpgsql security definer set search_path to '' as $$
declare l uuid;
begin
  for l in update public.links set status = 'encerrado', ended_at = now(), ended_reason = 'compra_reembolsada'
     where request_id = new.request_id and status in ('ativo', 'pausado') returning id loop
    perform public._outbox('relationship.ended', l::text, jsonb_build_object('reason', 'compra_reembolsada', 'order', new.id), 'refend:' || new.id);
  end loop;
  return new;
end $$;
revoke all on function public.orders_refund_ends_link() from public, anon, authenticated;
drop trigger if exists orders_refund_ends_link on public.orders;
create trigger orders_refund_ends_link after update of status on public.orders for each row
  when (new.status = 'estornado' and old.status is distinct from 'estornado' and new.request_id is not null) execute function public.orders_refund_ends_link();

-- avisos: o treinador sabe da compra; o aluno não recebe "pedido aceito" de uma compra direta. Métricas de resposta
-- contam só pedidos que o treinador de fato respondeu.
do $$
declare d text; a text;
begin
  d := pg_get_functiondef('public._notices_for(uuid)'::regprocedure);
  if position('''compra''' in d) = 0 then
    a := 'where r.student_id = u and r.status in (''aceito'', ''recusado'') and r.decided_at > since';
    if position(a in d) = 0 then raise exception 'avisos: trecho de pedido não encontrado'; end if;
    d := replace(d, a, a || ' and not r.direct
    union all
    select ''compra'', lk.id::text, ''treinador'', coalesce(pr.display_name, ''Alguém''), o.paid_at, 1, o.description
      from public.orders o join public.requests r on r.id = o.request_id and r.direct left join public.profiles pr on pr.id = o.buyer_id left join lk on lk.id = (select k.id from public.links k where k.trainer_id = o.trainer_id and k.student_id = o.buyer_id and k.status in (''ativo'', ''pausado'') limit 1)
     where o.trainer_id = t and o.status = ''pago'' and o.paid_at > since and not exists (select 1 from public.coaching_subscriptions s where s.id = o.subscription_id and s.first_order <> o.id)');
    execute d;
  end if;
  -- compra direta sem pagamento nunca vira acompanhamento de graça, mesmo que o treinador deixe de receber pelo site
  d := pg_get_functiondef('public.activate_accepted_request(uuid)'::regprocedure);
  if position('r.direct and' in d) = 0 then
    a := 'select * into o from public.offers where id = r.offer_id;';
    if position(a in d) = 0 then raise exception 'ativação: trecho não encontrado'; end if;
    d := replace(d, a, 'if r.direct and not exists (select 1 from public.orders x where x.request_id = r.id and x.status = ''pago'') then return jsonb_build_object(''outcome'', ''pagamento_necessario''); end if;
  ' || a);
    execute d;
  end if;
  d := pg_get_functiondef('public.trainer_metrics(timestamptz,timestamptz)'::regprocedure);
  if position('not r.direct' in d) = 0 then
    d := replace(d, 'from public.requests r where r.trainer_id = t and', 'from public.requests r where r.trainer_id = t and not r.direct and');
    if position('not r.direct' in d) = 0 then raise exception 'métricas: trecho não encontrado'; end if;
    execute d;
  end if;
end $$;
