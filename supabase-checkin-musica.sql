-- Check-in dos blocos e votação da música do Carnaval (Siga o Bloco SP).
-- Cole tudo no SQL Editor do projeto Supabase e clique em "Run".
-- Pode rodar de novo sem problema: nada é apagado.

-- =========================================================
-- 1. CHECK-IN: "eu vou" e "eu fui"
-- =========================================================
create table if not exists public.checkins (
  bloco_id   text        not null check (length(bloco_id) between 1 and 20),
  device_id  text        not null check (length(device_id) between 8 and 64),
  tipo       text        not null check (tipo in ('vou', 'fui')),
  criado_em  timestamptz not null default now(),
  primary key (bloco_id, device_id, tipo)
);
-- ninguém lê nem escreve a tabela direto: só pelas funções abaixo
alter table public.checkins enable row level security;

-- quantas pessoas vão e foram, por bloco
create or replace view public.resumo_checkins as
  select bloco_id,
         count(*) filter (where tipo = 'vou') as vou,
         count(*) filter (where tipo = 'fui') as fui
  from public.checkins group by bloco_id;
grant select on public.resumo_checkins to anon;

-- marcar (p_on = true) ou desmarcar (p_on = false)
create or replace function public.marcar_checkin(p_bloco text, p_device text, p_tipo text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_tipo not in ('vou', 'fui') then raise exception 'tipo inválido'; end if;
  if p_on then
    insert into public.checkins (bloco_id, device_id, tipo) values (p_bloco, p_device, p_tipo)
    on conflict do nothing;
  else
    delete from public.checkins where bloco_id = p_bloco and device_id = p_device and tipo = p_tipo;
  end if;
end $$;
revoke all on function public.marcar_checkin(text, text, text, boolean) from public;
grant execute on function public.marcar_checkin(text, text, text, boolean) to anon;

-- =========================================================
-- 2. MÚSICA DO CARNAVAL
-- =========================================================
-- permite ao banco buscar o nome da música no Spotify (ninguém digita o título)
create extension if not exists http with schema extensions;

create table if not exists public.musicas (
  id             bigint generated always as identity primary key,
  spotify_id     text        not null unique check (spotify_id ~ '^[A-Za-z0-9]{22}$'),
  titulo         text        not null,
  artista        text,
  capa           text,
  adicionada_por text,
  oculta         boolean     not null default false,  -- marque true no painel para tirar uma música da lista
  criado_em      timestamptz not null default now()
);
alter table public.musicas enable row level security;

-- um voto por aparelho; votar de novo troca o voto
create table if not exists public.votos_musica (
  device_id  text        primary key check (length(device_id) between 8 and 64),
  musica_id  bigint      not null references public.musicas (id) on delete cascade,
  criado_em  timestamptz not null default now()
);
alter table public.votos_musica enable row level security;

create or replace view public.ranking_musicas as
  select m.id, m.spotify_id, m.titulo, m.artista, m.capa, count(v.device_id) as votos
  from public.musicas m left join public.votos_musica v on v.musica_id = m.id
  where not m.oculta
  group by m.id
  order by votos desc, m.criado_em;
grant select on public.ranking_musicas to anon;

create or replace function public.votar_musica(p_device text, p_musica bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.musicas where id = p_musica and not oculta) then
    raise exception 'música não encontrada';
  end if;
  insert into public.votos_musica (device_id, musica_id) values (p_device, p_musica)
  on conflict (device_id) do update set musica_id = excluded.musica_id, criado_em = now();
end $$;
revoke all on function public.votar_musica(text, bigint) from public;
grant execute on function public.votar_musica(text, bigint) to anon;

-- adiciona uma música pelo código do Spotify, busca nome, artista e capa no próprio Spotify,
-- e já registra o voto de quem adicionou. Devolve o id da música.
create or replace function public.adicionar_musica(p_spotify_id text, p_device text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id bigint; v_oculta boolean; r extensions.http_response; j jsonb;
  v_titulo text; v_capa text; v_artista text; v_desc text;
begin
  if p_spotify_id !~ '^[A-Za-z0-9]{22}$' then raise exception 'link do Spotify inválido'; end if;
  select id, oculta into v_id, v_oculta from public.musicas where spotify_id = p_spotify_id;
  if v_id is not null and v_oculta then raise exception 'essa música não pode entrar na lista'; end if;
  if v_id is null then
    if (select count(*) from public.musicas where adicionada_por = p_device and criado_em > now() - interval '1 day') >= 5 then
      raise exception 'limite de 5 músicas por dia';
    end if;
    r := extensions.http_get('https://open.spotify.com/oembed?url=https://open.spotify.com/track/' || p_spotify_id);
    if r.status <> 200 then raise exception 'música não encontrada no Spotify'; end if;
    j := r.content::jsonb;
    v_titulo := left(j ->> 'title', 120);
    v_capa := j ->> 'thumbnail_url';
    begin  -- o artista vem da página da música; se falhar, fica sem
      r := extensions.http_get('https://open.spotify.com/track/' || p_spotify_id);
      v_desc := substring(r.content from '<meta property="og:description" content="([^"]*)"');
      v_artista := left(split_part(v_desc, ' · ', 1), 120);
      if v_artista = '' then v_artista := null; end if;
    exception when others then v_artista := null;
    end;
    insert into public.musicas (spotify_id, titulo, artista, capa, adicionada_por)
    values (p_spotify_id, v_titulo, v_artista, v_capa, p_device)
    on conflict (spotify_id) do nothing returning id into v_id;
    if v_id is null then select id into v_id from public.musicas where spotify_id = p_spotify_id; end if;
  end if;
  perform public.votar_musica(p_device, v_id);
  return v_id;
end $$;
revoke all on function public.adicionar_musica(text, text) from public;
grant execute on function public.adicionar_musica(text, text) to anon;

-- seu voto atual (para o site marcar o botão certo)
create or replace function public.meu_voto_musica(p_device text)
returns bigint language sql security definer set search_path = public as $$
  select musica_id from public.votos_musica where device_id = p_device;
$$;
revoke all on function public.meu_voto_musica(text) from public;
grant execute on function public.meu_voto_musica(text) to anon;
