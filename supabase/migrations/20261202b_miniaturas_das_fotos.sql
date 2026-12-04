-- Miniaturas das fotos de treinador: a função "miniaturas" grava mini/<caminho da foto> no bucket trainer-photos.
-- Aqui ficam o segredo que autoriza a chamada, a lista do que falta fazer e o registro do que falhou.
create table if not exists private.mini_cfg (id boolean primary key default true check (id), token text not null);
insert into private.mini_cfg (token) values (encode(extensions.gen_random_bytes(24), 'hex')) on conflict (id) do nothing;
create table if not exists private.mini_falhas (name text primary key, erro text, at timestamptz not null default now());

create or replace function public.mini_token_ok(p_token text) returns boolean language sql security definer set search_path = '' stable as $$
  select coalesce(length(p_token) >= 32 and exists (select 1 from private.mini_cfg c where c.token = p_token), false);
$$;

-- fotos originais que ainda não têm miniatura (e que não falharam antes)
create or replace function public.mini_pendentes(p_limit integer default 5, p_salto integer default 0) returns setof text language sql security definer set search_path = '' stable as $$
  select o.name from storage.objects o
   where o.bucket_id = 'trainer-photos' and o.name not like 'mini/%'
     and not exists (select 1 from storage.objects m where m.bucket_id = 'trainer-photos' and m.name = 'mini/' || o.name)
     and not exists (select 1 from private.mini_falhas f where f.name = o.name)
   order by o.name offset greatest(0, least(coalesce(p_salto, 0), 500)) limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

create or replace function public.mini_falhou(p_name text, p_erro text) returns void language sql security definer set search_path = '' as $$
  insert into private.mini_falhas (name, erro) values (p_name, left(p_erro, 200)) on conflict (name) do update set erro = excluded.erro, at = now();
$$;

revoke all on function public.mini_token_ok(text), public.mini_pendentes(integer, integer), public.mini_falhou(text, text) from public, anon, authenticated;
grant execute on function public.mini_token_ok(text), public.mini_pendentes(integer, integer), public.mini_falhou(text, text) to service_role;

-- lote: a cada minuto, 12 chamadas em paralelo, cada uma com um trecho diferente da fila (60 fotos por minuto).
-- Depois que a fila zera, as chamadas continuam baratas (não há o que fazer) e pegam as fotos novas.
select cron.schedule('miniaturas-das-fotos', '* * * * *', $$
  select net.http_post(url := 'https://rycaxboqkkiopjdecgld.supabase.co/functions/v1/miniaturas',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-mini-token', (select token from private.mini_cfg)),
    body := jsonb_build_object('salto', k * 5), timeout_milliseconds := 40000)
  from generate_series(0, 11) k
$$);

-- chamadas paralelas não repetem foto: cada uma reserva o que vai fazer (a reserva vale 10 minutos)
create table if not exists private.mini_reserva (name text primary key, at timestamptz not null default now());
alter table private.mini_reserva enable row level security;

create or replace function public.mini_pendentes(p_limit integer default 5, p_salto integer default 0) returns setof text language sql security definer set search_path = '' volatile as $$
  with c as (
    select o.name from storage.objects o
     where o.bucket_id = 'trainer-photos' and o.name not like 'mini/%'
       and not exists (select 1 from storage.objects m where m.bucket_id = 'trainer-photos' and m.name = 'mini/' || o.name)
       and not exists (select 1 from private.mini_falhas f where f.name = o.name)
       and not exists (select 1 from private.mini_reserva r where r.name = o.name and r.at > now() - interval '10 minutes')
     order by o.name offset greatest(0, least(coalesce(p_salto, 0), 500)) limit greatest(1, least(coalesce(p_limit, 5), 20))
  ), ins as (
    insert into private.mini_reserva (name) select name from c
    on conflict (name) do update set at = now() where private.mini_reserva.at <= now() - interval '10 minutes'
    returning name
  )
  select name from ins;
$$;
revoke all on function public.mini_pendentes(integer, integer) from public, anon, authenticated;
grant execute on function public.mini_pendentes(integer, integer) to service_role;

-- foto que derruba a função (pesada demais): depois de 3 tentativas sai da fila, para não travar as vizinhas
alter table private.mini_reserva add column if not exists tentativas integer not null default 1;

create or replace function public.mini_pendentes(p_limit integer default 3, p_salto integer default 0) returns setof text language sql security definer set search_path = '' volatile as $$
  with c as (
    select o.name from storage.objects o
     where o.bucket_id = 'trainer-photos' and o.name not like 'mini/%'
       and not exists (select 1 from storage.objects m where m.bucket_id = 'trainer-photos' and m.name = 'mini/' || o.name)
       and not exists (select 1 from private.mini_falhas f where f.name = o.name)
       and not exists (select 1 from private.mini_reserva r where r.name = o.name and (r.at > now() - interval '10 minutes' or r.tentativas >= 3))
     order by o.name offset greatest(0, least(coalesce(p_salto, 0), 500)) limit greatest(1, least(coalesce(p_limit, 3), 20))
  ), ins as (
    insert into private.mini_reserva (name) select name from c
    on conflict (name) do update set at = now(), tentativas = private.mini_reserva.tentativas + 1 where private.mini_reserva.at <= now() - interval '10 minutes'
    returning name
  )
  select name from ins;
$$;
revoke all on function public.mini_pendentes(integer, integer) from public, anon, authenticated;
grant execute on function public.mini_pendentes(integer, integer) to service_role;

-- 20 chamadas por minuto, 3 fotos cada
select cron.schedule('miniaturas-das-fotos', '* * * * *', $$
  select net.http_post(url := 'https://rycaxboqkkiopjdecgld.supabase.co/functions/v1/miniaturas',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-mini-token', (select token from private.mini_cfg)),
    body := jsonb_build_object('salto', k * 3), timeout_milliseconds := 40000)
  from generate_series(0, 19) k
$$);

-- custo: o agendador só chama a função enquanto houver foto sem miniatura. Depois do lote, nenhuma chamada
-- (as chamadas de função contam na cota do plano); uma foto nova volta a acionar o lote no minuto seguinte.
select cron.schedule('miniaturas-das-fotos', '* * * * *', $$
  select net.http_post(url := 'https://rycaxboqkkiopjdecgld.supabase.co/functions/v1/miniaturas',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-mini-token', (select token from private.mini_cfg)),
    body := jsonb_build_object('salto', k * 3), timeout_milliseconds := 40000)
  from generate_series(0, 19) k
  where exists (select 1 from storage.objects o
                 where o.bucket_id = 'trainer-photos' and o.name not like 'mini/%'
                   and not exists (select 1 from storage.objects m where m.bucket_id = 'trainer-photos' and m.name = 'mini/' || o.name)
                   and not exists (select 1 from private.mini_falhas f where f.name = o.name)
                   and not exists (select 1 from private.mini_reserva r where r.name = o.name and r.tentativas >= 3))
$$);
