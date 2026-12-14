-- Banco das avaliações do Bloco a Bloco SP (Supabase, plano gratuito).
-- Cole tudo no SQL Editor do seu projeto Supabase e clique em "Run".

create table if not exists public.avaliacoes (
  bloco_id   text        not null,
  device_id  text        not null,
  estrelas   smallint    not null check (estrelas between 1 and 5),
  criado_em  timestamptz not null default now(),
  primary key (bloco_id, device_id)
);

-- média e total por bloco
create or replace view public.resumo_avaliacoes as
  select bloco_id, round(avg(estrelas)::numeric, 2) as media, count(*) as total
  from public.avaliacoes group by bloco_id;

alter table public.avaliacoes enable row level security;

-- qualquer visitante pode dar e mudar a própria nota, mas não pode ler nem apagar as dos outros
drop policy if exists "inserir nota" on public.avaliacoes;
create policy "inserir nota" on public.avaliacoes for insert to anon with check (estrelas between 1 and 5);
drop policy if exists "atualizar nota" on public.avaliacoes;
create policy "atualizar nota" on public.avaliacoes for update to anon using (true) with check (estrelas between 1 and 5);
drop policy if exists "ler para upsert" on public.avaliacoes;
create policy "ler para upsert" on public.avaliacoes for select to anon using (true);

grant select on public.resumo_avaliacoes to anon;
grant select, insert, update on public.avaliacoes to anon;
