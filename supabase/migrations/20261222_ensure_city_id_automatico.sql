-- cities.id é gerado pelo banco (identity ALWAYS). A função escolhia o número da cidade nova (max(id)+1) e o banco
-- recusava: toda cidade que ainda não existia na tabela falhava, e o perfil ficava sem cidade (sem cidade não publica).
create or replace function public.ensure_city(p_name text, p_uf text)
 returns bigint
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_id bigint; v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); v_uf text := upper(btrim(coalesce(p_uf, ''))); v_slug text; v_base text;
begin
  if auth.uid() is null then raise exception 'sem_sessao'; end if;
  if v_uf not in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO') then raise exception 'uf_invalida'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 or v_name !~ '^[[:alpha:]][[:alpha:] ''’.-]*$' then raise exception 'cidade_invalida'; end if;
  select id into v_id from public.cities where uf = v_uf and name_norm = public.norm(v_name) limit 1;
  if v_id is not null then return v_id; end if;
  perform pg_advisory_xact_lock(hashtext('cities_insert'));
  select id into v_id from public.cities where uf = v_uf and name_norm = public.norm(v_name) limit 1;
  if v_id is not null then return v_id; end if;
  v_base := btrim(regexp_replace(public.norm(v_name), '[^a-z0-9]+', '-', 'g'), '-');
  if v_base = '' then raise exception 'cidade_invalida'; end if;
  v_slug := v_base;
  if exists (select 1 from public.cities where slug = v_slug) then v_slug := v_base || '-' || lower(v_uf); end if;
  if exists (select 1 from public.cities where slug = v_slug) then raise exception 'cidade_invalida'; end if;
  insert into public.cities (slug, name, uf) values (v_slug, v_name, v_uf) returning id into v_id;
  return v_id;
end $function$;
