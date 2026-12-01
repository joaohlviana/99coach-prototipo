-- O site mandava country = null para treinador do Brasil; como o valor vinha explícito, o padrão 'BR' da coluna não valia
-- e o banco recusava o perfil (not-null). País vazio passa a ser gravado como Brasil, no cadastro e na edição.
create or replace function public.trainers_pais_padrao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.country is null or btrim(new.country) = '' then new.country := 'BR'; end if;
  return new;
end $$;
drop trigger if exists trainers_pais_padrao on public.trainers;
create trigger trainers_pais_padrao before insert or update of country on public.trainers
for each row execute function public.trainers_pais_padrao();
