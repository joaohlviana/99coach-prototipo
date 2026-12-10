-- Painel da administração: as consultas de leitura (visão geral, contas, métricas, avaliações, pagamentos, exclusões)
-- passam a exigir só o papel admin. Tudo o que decide ou altera (filas, decisões, bloqueio de conta) continua exigindo
-- a verificação em duas etapas (aal2). Pedido do responsável pelo produto em 10/12/2026.
do $$
declare f regprocedure; d text;
begin
  foreach f in array array[
    'public.admin_overview()'::regprocedure, 'public.admin_users(text,integer)'::regprocedure, 'public.admin_metrics(integer)'::regprocedure,
    'public.admin_reviews(integer)'::regprocedure, 'public.admin_payments(integer)'::regprocedure, 'public.admin_deletions(integer)'::regprocedure]
  loop
    d := pg_get_functiondef(f);
    if position('is_admin(true)' in d) = 0 then continue; end if;
    d := replace(d, 'is_admin(true)', 'is_admin(false)');
    d := replace(d, 'exige papel admin com verificação em duas etapas (aal2)', 'exige papel admin');
    execute d;
  end loop;
end $$;
