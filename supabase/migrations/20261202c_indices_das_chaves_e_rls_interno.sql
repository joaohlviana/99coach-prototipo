-- Boas práticas de Postgres (guia do Supabase):
-- 1) toda chave estrangeira com índice na ponta que referencia: junções e exclusões em cascata não varrem a tabela;
-- 2) tabelas do esquema interno com proteção por linha ligada (sem políticas: só as funções do dono leem).
do $$
declare r record;
begin
  for r in
    select format('create index if not exists %I on public.%I (%s)',
             left(c.conrelid::regclass::text || '_' || (select string_agg(a.attname, '_' order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) || '_fk_idx', 63),
             (select relname from pg_class where oid = c.conrelid),
             (select string_agg(quote_ident(a.attname), ', ' order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum)) as cmd
      from pg_constraint c join pg_namespace n on n.oid = c.connamespace
     where c.contype = 'f' and n.nspname = 'public'
       and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indpred is null and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] = c.conkey)
  loop
    execute r.cmd;
  end loop;
end $$;

alter table private.mini_cfg enable row level security;
alter table private.mini_falhas enable row level security;
alter table private.legado_sync enable row level security;
