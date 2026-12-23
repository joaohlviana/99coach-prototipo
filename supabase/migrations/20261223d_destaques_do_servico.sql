-- Destaques do serviço: itens curtos mostrados com um "certo" no perfil. Opcional: sem eles, o site tira os itens do texto.
alter table public.offers add column if not exists highlights text[] check (highlights is null or cardinality(highlights) between 1 and 6);

-- o treinador mudou o texto do serviço: destaques antigos podem ter ficado errados, então saem
create or replace function public.offers_highlights_reset() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.includes is distinct from old.includes and new.highlights is not distinct from old.highlights then new.highlights := null; end if;
  return new;
end $$;
drop trigger if exists offers_highlights_reset on public.offers;
create trigger offers_highlights_reset before update of includes on public.offers for each row execute function public.offers_highlights_reset();
