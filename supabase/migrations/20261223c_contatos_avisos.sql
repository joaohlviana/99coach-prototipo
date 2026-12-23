-- Contatos (parte 2): denúncias de contato na fila da equipe, conta excluída fecha e apaga o que a pessoa escreveu,
-- e avisos (mensagem nova, proposta, lembrete de 48 h e início). Altera funções que já existiam.

-- fila de denúncias: agora também com contatos
create or replace function public.admin_report_queue()
 returns table(report_id uuid, status text, reason text, note text, created_at timestamp with time zone, reporter_side text, reporter_name text, reported_user uuid, reported_name text, reported_blocked boolean, trainer_slug text, message_body text, open_reports_against integer)
 language plpgsql stable security definer set search_path to '' as $function$
begin
  if not public.is_admin(true) then raise exception 'exige papel admin com verificação em duas etapas (aal2)' using errcode = '42501'; end if;
  return query
  with x as (
    select r.id, r.status, r.reason, r.note, r.created_at, r.reporter, r.message_id, r.contact_id, t.slug,
           coalesce(l.student_id, c.student_id) as aluno, case when r.reporter = coalesce(l.student_id, c.student_id) then t.user_id else coalesce(l.student_id, c.student_id) end as alvo
      from public.conversation_reports r
      left join public.links l on l.id = r.link_id
      left join public.contacts c on c.id = r.contact_id
      join public.trainers t on t.id = coalesce(l.trainer_id, c.trainer_id)
  )
  select x.id, x.status, x.reason, x.note, x.created_at, case when x.reporter = x.aluno then 'aluno' else 'treinador' end,
         pr.display_name, x.alvo, po.display_name, po.blocked_at is not null, x.slug,
         coalesce((select m.body from public.messages m where m.id = x.message_id),
                  (select m.body from public.contact_messages m where m.contact_id = x.contact_id and m.sender = x.alvo order by m.created_at desc limit 1)),
         (select count(*)::int from x o where o.status <> 'encerrada' and o.id <> x.id and o.alvo = x.alvo)
    from x left join public.profiles pr on pr.id = x.reporter left join public.profiles po on po.id = x.alvo
   where x.status in ('recebida', 'em_revisao')
   order by x.created_at, x.id;
end $function$;

-- conta excluída: fecha as conversas; o texto que a pessoa escreveu sai
do $$ declare d text; begin
  select pg_get_functiondef('public._revoke_effects(uuid)'::regprocedure) into d;
  if position('public.contacts' in d) = 0 then
    d := replace(d, '  delete from public.favorites where user_id = p_user;',
      E'  update public.contacts set status = ''encerrado'', close_reason = ''conta_excluida'', closed_at = now(), ready_at = null\n   where status = ''aberto'' and (student_id = p_user or trainer_id = tid);\n  delete from public.favorites where user_id = p_user;');
    execute d;
  end if;
  select pg_get_functiondef('public._erase_identity(uuid)'::regprocedure) into d;
  if position('contact_messages' in d) = 0 then
    d := replace(d, '  update public.profiles set display_name', E'  update public.contact_messages set body = ''Mensagem apagada'', proposal = case when kind = ''proposta'' then ''{}''::jsonb end where sender = p_user;\n  update public.profiles set display_name');
    execute d;
  end if;
  select pg_get_functiondef('public.set_notice_prefs(text[],boolean)'::regprocedure) into d;
  if position('''contato''' in d) = 0 then execute replace(d, 'array[''mensagem'',', 'array[''mensagem'',''contato'','); end if;
  -- avisos: mensagem nova no contato, lembrete ao treinador e aviso ao aluno quando passam 48 h sem resposta
  select pg_get_functiondef('public._notices_for(uuid)'::regprocedure) into d;
  if position('public.contacts' in d) = 0 then
    d := replace(d, E'    union all\n    select ''pedido'', null, ''treinador''', E'    union all
    select ''contato'', c.id::text, case when c.student_id = u then ''aluno'' else ''treinador'' end, case when c.student_id = u then tr.name else coalesce(pr.display_name, ''Aluno'') end,
           max(m.created_at), count(*)::int,
           case when bool_or(m.kind = ''proposta'') then ''proposta'' when c.student_id <> u and not exists (select 1 from public.contact_messages y where y.contact_id = c.id and y.side = ''treinador'') then ''novo'' else ''resposta'' end
      from public.contacts c join public.trainers tr on tr.id = c.trainer_id left join public.profiles pr on pr.id = c.student_id
      join public.contact_messages m on m.contact_id = c.id and m.read_at is null and m.created_at > since and m.side <> case when c.student_id = u then ''aluno'' else ''treinador'' end
     where (c.student_id = u or c.trainer_id = t) and c.blocked_by is null and c.status <> ''iniciado''
     group by c.id, c.student_id, tr.name, pr.display_name
    union all
    select ''contato'', c.id::text, case when c.student_id = u then ''aluno'' else ''treinador'' end, case when c.student_id = u then tr.name else coalesce(pr.display_name, ''Aluno'') end,
           ult.created_at + interval ''48 hours'', 1, case when c.student_id = u then ''sem_resposta'' else ''lembrete'' end
      from public.contacts c join public.trainers tr on tr.id = c.trainer_id left join public.profiles pr on pr.id = c.student_id
      join lateral (select m.side, m.created_at from public.contact_messages m where m.contact_id = c.id order by m.created_at desc, m.id desc limit 1) ult on true
     where (c.student_id = u or c.trainer_id = t) and c.status = ''aberto'' and c.blocked_by is null and ult.side = ''aluno''
       and ult.created_at between since and now() - interval ''48 hours''
    union all
    select ''contato'', c.link_id::text, case when c.student_id = u then ''aluno'' else ''treinador'' end, case when c.student_id = u then tr.name else coalesce(pr.display_name, ''Aluno'') end, c.closed_at, 1, ''inicio''
      from public.contacts c join public.trainers tr on tr.id = c.trainer_id left join public.profiles pr on pr.id = c.student_id
     where (c.student_id = u or c.trainer_id = t) and c.status = ''iniciado'' and c.closed_at > since
    union all\n    select ''pedido'', null, ''treinador''');
    if position('public.contacts' in d) = 0 then raise exception 'ponto de inserção não encontrado em _notices_for'; end if;
    execute d;
  end if;
end $$;
