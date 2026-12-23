-- Treinador com conta recebe os avisos por e-mail (pedido novo, mensagens de aluno, registros) sem precisar ligar.
-- Quem já tem preferência gravada fica como está; dá para desligar em Avisos da conta.
insert into public.notice_prefs (user_id, email_on, email_on_at)
select distinct t.user_id, true, now() from public.trainers t
where t.user_id is not null and (coalesce(t.origin, '') <> 'importado' or t.claimed_at is not null)
on conflict (user_id) do nothing;

create or replace function public.trainers_avisos_email() returns trigger language plpgsql security definer set search_path to '' as $function$
begin
  if new.user_id is not null and (coalesce(new.origin, '') <> 'importado' or new.claimed_at is not null) then
    insert into public.notice_prefs (user_id, email_on, email_on_at) values (new.user_id, true, now()) on conflict (user_id) do nothing;
  end if;
  return new;
end $function$;
revoke all on function public.trainers_avisos_email() from public, anon, authenticated;

drop trigger if exists trainers_avisos_email on public.trainers;
create trigger trainers_avisos_email after insert or update of user_id, claimed_at on public.trainers
for each row execute function public.trainers_avisos_email();
