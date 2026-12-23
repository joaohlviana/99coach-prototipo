-- Tempo de experiência declarado pelo treinador, em destaque no perfil público.
alter table public.trainers add column if not exists experience text check (experience is null or char_length(experience) <= 80);
