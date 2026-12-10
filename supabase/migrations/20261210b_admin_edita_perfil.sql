-- Administração: ler e editar o perfil de treinador de uma conta. Exige papel admin. Cada edição fica registrada em
-- private.admin_edits com quem editou, quais campos mudaram e o antes e depois. Campos controlados pelo serviço
-- (endereço do perfil, plano, relevância, nota) continuam fora do alcance, e o estado do CREF segue a regra de sempre.

create table if not exists private.admin_edits (
  id bigint generated always as identity primary key, actor uuid not null, trainer_id uuid not null,
  campos text[] not null, antes jsonb not null, depois jsonb not null, created_at timestamptz not null default now());
alter table private.admin_edits enable row level security;
create index if not exists admin_edits_trainer_idx on private.admin_edits (trainer_id, created_at desc);

create or replace function public.admin_trainer_get(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare res jsonb;
begin
  if not public.is_admin(false) then raise exception 'exige papel admin' using errcode = '42501'; end if;
  select jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name, 'specialty', t.specialty, 'pitch', t.pitch, 'bio', t.bio,
           'cref', t.cref, 'education', t.education, 'formats', t.formats, 'languages', t.languages, 'status', t.status,
           'country', t.country, 'locality', t.locality, 'city', c.name, 'uf', c.uf, 'updated_at', t.updated_at)
    into res
    from public.trainers t left join public.cities c on c.id = t.city_id
   where t.user_id = p_user order by t.created_at limit 1;
  return res;
end $$;

create or replace function public.admin_trainer_save(p_user uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare t public.trainers; o public.trainers; v_city bigint; v_status text; v_country text; v_fmt text[]; v_lang text[]; mudou text[];
begin
  if not public.is_admin(false) then raise exception 'exige papel admin' using errcode = '42501'; end if;
  select * into o from public.trainers where user_id = p_user order by created_at limit 1 for update;
  if not found then raise exception 'perfil_nao_encontrado' using errcode = 'P0002'; end if;

  v_status := coalesce(nullif(p_patch->>'status', ''), o.status);
  if v_status <> o.status and v_status not in ('rascunho', 'publicado') then raise exception 'status_invalido' using errcode = '22023'; end if;
  v_country := upper(coalesce(nullif(btrim(p_patch->>'country'), ''), o.country));
  if v_country !~ '^[A-Z]{2}$' then raise exception 'pais_invalido' using errcode = '22023'; end if;

  v_fmt := o.formats;
  if p_patch ? 'formats' then v_fmt := array(select distinct x from jsonb_array_elements_text(p_patch->'formats') x where x in ('presencial', 'online')); end if;
  if v_status = 'publicado' and cardinality(v_fmt) = 0 then raise exception 'formato_obrigatorio' using errcode = '22023'; end if;
  v_lang := o.languages;
  if p_patch ? 'languages' then v_lang := array(select distinct x from jsonb_array_elements_text(p_patch->'languages') x where x in ('pt', 'en', 'es')); end if;
  if cardinality(v_lang) = 0 then v_lang := o.languages; end if;

  v_city := o.city_id;
  if v_country <> 'BR' then v_city := null;
  elsif p_patch ? 'city' then
    if nullif(btrim(p_patch->>'city'), '') is null then v_city := null;
    else v_city := public.ensure_city(p_patch->>'city', p_patch->>'uf'); end if;
  end if;

  update public.trainers set
    name      = coalesce(nullif(btrim(p_patch->>'name'), ''), name),
    specialty = case when p_patch ? 'specialty' then nullif(btrim(p_patch->>'specialty'), '') else specialty end,
    pitch     = case when p_patch ? 'pitch' then nullif(btrim(p_patch->>'pitch'), '') else pitch end,
    bio       = case when p_patch ? 'bio' then nullif(btrim(p_patch->>'bio'), '') else bio end,
    cref      = case when p_patch ? 'cref' then nullif(btrim(p_patch->>'cref'), '') else cref end,
    education = case when p_patch ? 'education' then nullif(left(btrim(p_patch->>'education'), 160), '') else education end,
    formats = v_fmt, languages = v_lang, country = v_country, city_id = v_city,
    locality  = case when v_country = 'BR' then null when p_patch ? 'locality' then nullif(left(btrim(p_patch->>'locality'), 120), '') else locality end,
    status = v_status
  where id = o.id returning * into t;

  select array_agg(k order by k) into mudou from (
    select a.key k from jsonb_each(to_jsonb(o)) a join jsonb_each(to_jsonb(t)) b on b.key = a.key
     where a.value is distinct from b.value and a.key not in ('updated_at', 'search_doc', 'search_text', 'published_at', 'version', 'cref_status', 'cref_note')) x;
  if mudou is not null then
    insert into private.admin_edits (actor, trainer_id, campos, antes, depois)
    values ((select auth.uid()), t.id, mudou, to_jsonb(o) - 'search_doc' - 'search_text', to_jsonb(t) - 'search_doc' - 'search_text');
  end if;
  return jsonb_build_object('slug', t.slug, 'status', t.status, 'mudou', coalesce(to_jsonb(mudou), '[]'::jsonb));
end $$;

revoke all on function public.admin_trainer_get(uuid) from public, anon;
revoke all on function public.admin_trainer_save(uuid, jsonb) from public, anon;
grant execute on function public.admin_trainer_get(uuid) to authenticated;
grant execute on function public.admin_trainer_save(uuid, jsonb) to authenticated;
