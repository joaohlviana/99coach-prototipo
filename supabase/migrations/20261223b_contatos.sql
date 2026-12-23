-- Contato antes de contratar: a pessoa escreve para o treinador, os dois conversam, o treinador pode mandar uma proposta
-- e o acompanhamento só começa quando os DOIS concordam. Contato não é vínculo e não ocupa vaga.
-- As tabelas não são lidas nem escritas direto pelo app: tudo passa pelas funções abaixo, que conferem quem está pedindo.

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  offer_id uuid references public.offers(id) on delete set null,
  status text not null default 'aberto' check (status in ('aberto', 'iniciado', 'encerrado')),
  ready_at timestamptz,                  -- a pessoa disse "Quero começar" (vale para as condições atuais; proposta nova zera)
  close_reason text check (close_reason in ('sem_vaga', 'treinador', 'aluno', 'conta_excluida')),
  closed_at timestamptz,
  blocked_by uuid references auth.users(id) on delete set null,
  link_id uuid references public.links(id) on delete set null,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create unique index if not exists contacts_um_aberto on public.contacts (trainer_id, student_id) where status = 'aberto';
create index if not exists contacts_aluno on public.contacts (student_id, last_at desc);
create index if not exists contacts_treinador on public.contacts (trainer_id, last_at desc);
create index if not exists contacts_oferta on public.contacts (offer_id) where offer_id is not null;
create index if not exists contacts_vinculo on public.contacts (link_id) where link_id is not null;
create index if not exists contacts_bloqueio on public.contacts (blocked_by) where blocked_by is not null;

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts(id) on delete cascade,
  sender uuid references auth.users(id) on delete set null,
  side text not null check (side in ('aluno', 'treinador')),
  kind text not null default 'texto' check (kind in ('texto', 'proposta')),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  proposal jsonb,
  client_id text not null check (char_length(client_id) between 8 and 80),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (contact_id, sender, client_id),
  check ((kind = 'proposta') = (proposal is not null))
);
create index if not exists contact_messages_conversa on public.contact_messages (contact_id, created_at);
create index if not exists contact_messages_autor on public.contact_messages (sender, created_at);

alter table public.contacts enable row level security;
alter table public.contact_messages enable row level security;
revoke all on public.contacts, public.contact_messages from anon, authenticated;

-- denúncia de contato entra na mesma fila das conversas de acompanhamento
alter table public.conversation_reports alter column link_id drop not null;
alter table public.conversation_reports add column if not exists contact_id uuid references public.contacts(id) on delete cascade;
alter table public.conversation_reports drop constraint if exists conversation_reports_uma_origem;
alter table public.conversation_reports add constraint conversation_reports_uma_origem check (num_nonnulls(link_id, contact_id) = 1);
create index if not exists conversation_reports_contato on public.conversation_reports (contact_id) where contact_id is not null;

create or replace function public._contact_side(p_contact uuid) returns text
language sql stable security definer set search_path to '' as $$
  select case when c.student_id = (select auth.uid()) then 'aluno' when t.user_id = (select auth.uid()) then 'treinador' end
    from public.contacts c join public.trainers t on t.id = c.trainer_id where c.id = p_contact
$$;

create or replace function public._contact_guard() returns uuid
language plpgsql stable security definer set search_path to '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Entre para continuar.' using errcode = '28000'; end if;
  if public.is_blocked_user(me) then raise exception 'Sua conta não pode enviar mensagens.' using errcode = '42501'; end if;
  return me;
end $$;

-- abre (ou retoma) o contato com a primeira mensagem
create or replace function public.contact_open(p_slug text, p_body text, p_client_id text, p_offer uuid default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := public._contact_guard(); t public.trainers%rowtype; c public.contacts%rowtype; l uuid; novo boolean := false; b text := trim(coalesce(p_body, ''));
begin
  if not public.is_adult() then raise exception 'A 99Coach atende só maiores de 18 anos.' using errcode = '42501'; end if;
  if char_length(b) not between 1 and 2000 then raise exception 'Escreva sua mensagem (até 2.000 caracteres).' using errcode = '22023'; end if;
  select * into t from public.trainers where slug = p_slug and status = 'publicado';
  if not found or t.user_id is null or public.is_blocked_user(t.user_id) then raise exception 'Este treinador não recebe mensagens por aqui.' using errcode = 'P0002'; end if;
  if t.user_id = me then raise exception 'Este perfil é seu.' using errcode = '22023'; end if;
  select id into l from public.links where trainer_id = t.id and student_id = me and status in ('ativo', 'pausado');
  if l is not null then return jsonb_build_object('outcome', 'vinculo_ativo', 'linkId', l); end if;
  if exists (select 1 from public.contacts where trainer_id = t.id and student_id = me and blocked_by is not null) then
    raise exception 'Não é possível enviar mensagem para este treinador.' using errcode = '42501'; end if;
  -- as aberturas da mesma pessoa entram em fila: o limite do dia não pode ser furado com cliques simultâneos
  perform pg_advisory_xact_lock(hashtextextended('contato:' || me::text, 0));
  select * into c from public.contacts where trainer_id = t.id and student_id = me and status = 'aberto';
  if not found then
    if t.availability = 'sem_vaga' then raise exception 'Este treinador não está aceitando novos alunos agora.' using errcode = '22023'; end if;
    if (select count(*) from public.contacts where student_id = me and created_at > now() - interval '24 hours') >= 10 then
      raise exception 'Você já falou com 10 treinadores hoje. Tente de novo amanhã.' using errcode = '22023'; end if;
    insert into public.contacts (trainer_id, student_id) values (t.id, me) returning * into c;
    novo := true;
  end if;
  if p_offer is not null and exists (select 1 from public.offers where id = p_offer and trainer_id = t.id and status = 'publicada') then
    -- trocar de serviço muda as condições: um "Quero começar" anterior deixa de valer
    update public.contacts set offer_id = p_offer, ready_at = case when offer_id is distinct from p_offer then null else ready_at end where id = c.id;
  end if;
  perform public._contact_add(c.id, me, 'aluno', 'texto', b, null, p_client_id);
  -- quem escreve precisa saber da resposta: liga o aviso por e-mail só para quem nunca escolheu
  insert into public.notice_prefs (user_id, email_on, email_on_at) values (me, true, now()) on conflict (user_id) do nothing;
  if novo then perform public._outbox('contact.opened', c.id::text, '{}'::jsonb, 'contato:' || c.id); end if;
  return jsonb_build_object('outcome', case when novo then 'novo' else 'continua' end, 'contactId', c.id,
    'emailOn', (select email_on from public.notice_prefs where user_id = me));
end $$;

create or replace function public._contact_add(p_contact uuid, p_me uuid, p_side text, p_kind text, p_body text, p_proposal jsonb, p_client_id text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if (select count(*) from public.contact_messages where sender = p_me and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Muitas mensagens em pouco tempo. Aguarde um pouco.' using errcode = '22023'; end if;
  insert into public.contact_messages (contact_id, sender, side, kind, body, proposal, client_id)
  values (p_contact, p_me, p_side, p_kind, trim(p_body), p_proposal, p_client_id) on conflict do nothing;
  -- quem responde já leu o que veio antes
  update public.contact_messages set read_at = now() where contact_id = p_contact and side <> p_side and read_at is null;
  update public.contacts set last_at = now() where id = p_contact;
end $$;

-- trava a conversa e confere que quem chama faz parte dela e que ela ainda aceita mensagem
create or replace function public._contact_lock(p_contact uuid) returns public.contacts
language plpgsql security definer set search_path to '' as $$
declare c public.contacts%rowtype;
begin
  perform public._contact_guard();
  if public._contact_side(p_contact) is null then raise exception 'Conversa não encontrada.' using errcode = '42501'; end if;
  select * into c from public.contacts where id = p_contact for update;
  if c.blocked_by is not null then raise exception 'Conversa bloqueada.' using errcode = '42501'; end if;
  if c.status <> 'aberto' then raise exception 'Esta conversa já foi encerrada.' using errcode = '22023'; end if;
  return c;
end $$;

create or replace function public.contact_send(p_contact uuid, p_body text, p_client_id text, p_proposal jsonb default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.contacts%rowtype := public._contact_lock(p_contact); s text := public._contact_side(p_contact); pr jsonb; preco int; un text; tit text; det text;
begin
  if p_proposal is not null then
    if s <> 'treinador' then raise exception 'Só o treinador envia proposta.' using errcode = '42501'; end if;
    tit := trim(coalesce(p_proposal ->> 'title', '')); det := trim(coalesce(p_proposal ->> 'details', '')); un := p_proposal ->> 'unit';
    if char_length(tit) not between 1 and 120 then raise exception 'Dê um nome à proposta.' using errcode = '22023'; end if;
    if char_length(det) > 1200 then raise exception 'Os detalhes passaram de 1.200 caracteres.' using errcode = '22023'; end if;
    if coalesce(p_proposal ->> 'price_cents', '') !~ '^[0-9]{1,8}$' or (p_proposal ->> 'price_cents')::int < 100 then raise exception 'Informe o valor da proposta.' using errcode = '22023'; end if;
    if un is null or un not in ('mes', 'sessao', 'pagamento_unico') then raise exception 'Informe como o valor é cobrado.' using errcode = '22023'; end if;
    preco := (p_proposal ->> 'price_cents')::int;
    pr := jsonb_build_object('title', tit, 'details', det, 'price_cents', preco, 'unit', un);
    update public.contacts set ready_at = null where id = c.id;
  end if;
  perform public._contact_add(c.id, (select auth.uid()), s, case when pr is null then 'texto' else 'proposta' end, coalesce(nullif(trim(p_body), ''), tit), pr, p_client_id);
  return public.contact_get(c.id);
end $$;

-- a pessoa diz que quer começar nas condições combinadas até aqui
create or replace function public.contact_ready(p_contact uuid, p_body text, p_client_id text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.contacts%rowtype := public._contact_lock(p_contact);
begin
  if public._contact_side(p_contact) <> 'aluno' then raise exception 'Só o aluno pode pedir para começar.' using errcode = '42501'; end if;
  update public.contacts set ready_at = now() where id = c.id;
  perform public._contact_add(c.id, (select auth.uid()), 'aluno', 'texto', coalesce(nullif(trim(p_body), ''), 'Quero começar.'), null, p_client_id);
  return public.contact_get(c.id);
end $$;

-- começa o acompanhamento. Só vale com o sim dos dois lados:
--   aluno: aceita a proposta mais recente do treinador;  treinador: confirma quem já disse "Quero começar".
create or replace function public.contact_start(p_contact uuid, p_message uuid default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.contacts%rowtype; s text := public._contact_side(p_contact); r uuid; o jsonb; ult uuid;
begin
  perform public._contact_guard();
  if s is null then raise exception 'Conversa não encontrada.' using errcode = '42501'; end if;
  select * into c from public.contacts where id = p_contact for update;
  if c.status = 'iniciado' then return jsonb_build_object('outcome', 'vinculo_ativo', 'linkId', c.link_id, 'changed', false); end if;
  c := public._contact_lock(p_contact);
  if s = 'aluno' then
    select id into ult from public.contact_messages where contact_id = c.id and kind = 'proposta' order by created_at desc, id desc limit 1;
    if ult is null or p_message is distinct from ult then raise exception 'Esta proposta mudou. Confira a mais recente.' using errcode = '22023'; end if;
  elsif c.ready_at is null then
    raise exception 'A pessoa ainda não confirmou que quer começar.' using errcode = '22023';
  end if;
  -- pedido antigo em aberto entre os dois é substituído por este acordo
  update public.requests set status = 'cancelado', decided_at = now() where trainer_id = c.trainer_id and student_id = c.student_id and status = 'pendente';
  insert into public.requests (trainer_id, student_id, offer_id, status, decided_at)
  values (c.trainer_id, c.student_id, case when s = 'treinador' then c.offer_id end, 'aceito', now()) returning id into r;
  o := public.activate_accepted_request(r);
  if o ->> 'outcome' = 'capacidade_esgotada' then delete from public.requests where id = r; return o; end if;
  if o ->> 'outcome' = 'vinculo_ativo' then
    update public.contacts set status = 'iniciado', link_id = (o ->> 'linkId')::uuid, closed_at = now(), last_at = now() where id = c.id;
    -- a conversa continua no acompanhamento, com o histórico
    insert into public.messages (link_id, sender, side, body, client_id, created_at, read_at)
    select (o ->> 'linkId')::uuid, m.sender, m.side,
           case when m.kind = 'proposta' then left('Proposta: ' || (m.proposal ->> 'title') || ' · R$ ' || replace(to_char((m.proposal ->> 'price_cents')::numeric / 100, 'FM9999990.00'), '.', ',')
                  || coalesce(nullif(E'\n' || (m.proposal ->> 'details'), E'\n'), ''), 2000) else m.body end,
           'contato:' || m.id, m.created_at, coalesce(m.read_at, now())
      from public.contact_messages m where m.contact_id = c.id on conflict do nothing;
  end if;
  return o;
end $$;

create or replace function public.contact_close(p_contact uuid, p_reason text, p_body text default null, p_client_id text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.contacts%rowtype := public._contact_lock(p_contact); s text := public._contact_side(p_contact);
begin
  if p_reason not in ('sem_vaga', 'treinador', 'aluno') or (s = 'aluno') <> (p_reason = 'aluno') then raise exception 'Motivo inválido.' using errcode = '22023'; end if;
  if p_reason = 'sem_vaga' then
    perform public._contact_add(c.id, (select auth.uid()), s, 'texto', coalesce(nullif(trim(p_body), ''), 'Obrigado pelo contato! No momento estou sem vaga para novos alunos.'), null, coalesce(p_client_id, 'fim:' || c.id));
  end if;
  update public.contacts set status = 'encerrado', close_reason = p_reason, closed_at = now(), ready_at = null where id = c.id;
  return jsonb_build_object('status', 'encerrado');
end $$;

create or replace function public.contact_block(p_contact uuid, p_block boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := (select auth.uid()); b uuid;
begin
  if me is null or public._contact_side(p_contact) is null then raise exception 'Conversa não encontrada.' using errcode = '42501'; end if;
  if p_block then update public.contacts set blocked_by = me where id = p_contact and blocked_by is null;
  else update public.contacts set blocked_by = null where id = p_contact and blocked_by = me; end if;
  select blocked_by into b from public.contacts where id = p_contact;
  return jsonb_build_object('blocked', b is not null, 'byMe', b is not distinct from me);
end $$;

create or replace function public.contact_report(p_contact uuid, p_reason text, p_note text default null) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare r public.conversation_reports%rowtype; me uuid := (select auth.uid());
begin
  if me is null or public._contact_side(p_contact) is null then raise exception 'Conversa não encontrada.' using errcode = '42501'; end if;
  if p_reason not in ('assedio', 'conteudo_improprio', 'golpe_ou_cobranca_por_fora', 'spam', 'outro') then raise exception 'Motivo inválido.' using errcode = '22023'; end if;
  -- uma denúncia aberta por conversa: repetir não enche a fila
  select * into r from public.conversation_reports where contact_id = p_contact and reporter = me and status <> 'encerrada' limit 1;
  if not found then
    insert into public.conversation_reports (contact_id, reporter, reason, note) values (p_contact, me, p_reason, nullif(left(trim(p_note), 1000), '')) returning * into r;
    perform public._outbox('conversation.reported', r.id::text, jsonb_build_object('reason', p_reason), r.id::text);
  end if;
  return jsonb_build_object('report', r.id, 'status', r.status);
end $$;

create or replace function public._contact_json(p_contact uuid, p_side text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', c.id, 'mine', p_side, 'status', c.status, 'closeReason', c.close_reason, 'ready', c.ready_at is not null, 'linkId', c.link_id,
    'who', case when p_side = 'aluno' then t.name else coalesce(pr.display_name, 'Aluno') end,
    'photo', case when p_side = 'aluno' then t.photo_url end, 'slug', t.slug,
    'offer', case when o.id is not null then jsonb_build_object('title', o.title, 'price_cents', o.price_cents, 'unit', o.unit, 'includes', left(coalesce(o.includes, ''), 1200)) end,
    'blocked', c.blocked_by is not null, 'blockedByMe', coalesce(c.blocked_by = (select auth.uid()), false),
    'createdAt', c.created_at, 'lastAt', c.last_at, 'last', left(m.body, 120), 'lastSide', m.side, 'lastKind', m.kind,
    'unread', (select count(*) from public.contact_messages x where x.contact_id = c.id and x.side <> p_side and x.read_at is null))
    from public.contacts c join public.trainers t on t.id = c.trainer_id left join public.profiles pr on pr.id = c.student_id left join public.offers o on o.id = c.offer_id
    left join lateral (select body, side, kind from public.contact_messages x where x.contact_id = c.id order by x.created_at desc, x.id desc limit 1) m on true
   where c.id = p_contact
$$;

create or replace function public.contacts_list() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare me uuid := (select auth.uid()); t uuid; res jsonb;
begin
  if me is null then raise exception 'Entre para continuar.' using errcode = '28000'; end if;
  select id into t from public.trainers where user_id = me limit 1;
  select coalesce(jsonb_agg(public._contact_json(q.id, q.lado) order by q.last_at desc), '[]'::jsonb) into res
    from (select c.id, c.last_at, case when c.student_id = me then 'aluno' else 'treinador' end as lado
            from public.contacts c where c.student_id = me or c.trainer_id = t order by c.last_at desc limit 100) q;
  return res;
end $$;

create or replace function public.contact_get(p_contact uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare s text := public._contact_side(p_contact); ms jsonb;
begin
  if (select auth.uid()) is null or s is null then raise exception 'Conversa não encontrada.' using errcode = '42501'; end if;
  update public.contact_messages set read_at = now() where contact_id = p_contact and side <> s and read_at is null;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'side', m.side, 'kind', m.kind, 'body', m.body, 'proposal', m.proposal, 'at', m.created_at, 'read', m.read_at is not null) order by m.created_at, m.id), '[]'::jsonb)
    into ms from (select * from public.contact_messages where contact_id = p_contact order by created_at desc, id desc limit 300) m;
  return public._contact_json(p_contact, s) || jsonb_build_object('messages', ms);
end $$;

-- só as funções de uso do app ficam abertas, e só para quem entrou
do $$ declare f text; begin
  foreach f in array array['_contact_side(uuid)', '_contact_guard()', '_contact_add(uuid,uuid,text,text,text,jsonb,text)', '_contact_lock(uuid)', '_contact_json(uuid,text)',
    'contact_open(text,text,text,uuid)', 'contact_send(uuid,text,text,jsonb)', 'contact_ready(uuid,text,text)', 'contact_start(uuid,uuid)', 'contact_close(uuid,text,text,text)',
    'contact_block(uuid,boolean)', 'contact_report(uuid,text,text)', 'contacts_list()', 'contact_get(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    if left(f, 1) <> '_' then execute 'grant execute on function public.' || f || ' to authenticated'; end if;
  end loop; end $$;
