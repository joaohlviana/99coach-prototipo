-- Formação declarada pelo treinador (curso e instituição), mostrada no perfil público como "declarada pelo treinador".
alter table public.trainers add column if not exists education text check (education is null or char_length(education) <= 160);
