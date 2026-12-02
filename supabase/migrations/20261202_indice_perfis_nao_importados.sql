-- A cada visita o site pergunta "quais perfis foram publicados por quem se cadastrou?" (origin = 'cadastro').
-- Sem índice, o banco lia os 39,9 mil perfis para devolver zero ou poucos (22 ms, 4.476 blocos lidos).
-- Com este índice, que cobre só os não importados: 0,08 ms e 5 blocos. Já aplicado em produção.
create index if not exists trainers_nao_importados_idx on public.trainers (origin, published_at desc) where origin <> 'importado';
analyze public.trainers;
