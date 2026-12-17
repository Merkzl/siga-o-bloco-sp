-- Trava contra a mesma música em outra versão (single, álbum, remix, ao vivo).
-- Rode uma vez no SQL Editor do projeto Siga o Bloco, depois do supabase-checkin-musica.sql.

-- "chave" da música: nome sem acentos, sem o que vem entre parênteses ou depois de " - ",
-- mais o primeiro artista. Ex.: "Macetando - Ao Vivo" de "Ivete Sangalo, Ludmilla" vira "macetando|ivetesangalo".
create or replace function public.chave_musica(t text, a text)
returns text language sql immutable as $$
  select
    regexp_replace(translate(lower(
      regexp_replace(regexp_replace(coalesce(t, ''), '\s*[\(\[][^\)\]]*[\)\]]', '', 'g'), '\s+-\s+.*$', '')
    ), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]', '', 'g')
    || '|' ||
    regexp_replace(translate(lower(
      regexp_replace(coalesce(a, ''), '\s*(,|&|\s+e\s+|\s+feat\.?\s+|\s+ft\.?\s+|\s+x\s+).*$', '', 'i')
    ), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]', '', 'g');
$$;

alter table public.musicas add column if not exists chave text;
update public.musicas set chave = public.chave_musica(titulo, artista) where chave is null;
create index if not exists musicas_chave on public.musicas (chave);

create or replace function public.adicionar_musica(p_spotify_id text, p_device text)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id bigint; v_oculta boolean; r extensions.http_response; j jsonb;
  v_titulo text; v_capa text; v_artista text; v_desc text; v_chave text;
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
    begin
      r := extensions.http_get('https://open.spotify.com/track/' || p_spotify_id);
      v_desc := substring(r.content from '<meta property="og:description" content="([^"]*)"');
      v_artista := left(split_part(v_desc, ' · ', 1), 120);
      if v_artista = '' then v_artista := null; end if;
    exception when others then v_artista := null;
    end;
    v_chave := public.chave_musica(v_titulo, v_artista);
    -- a mesma música em outra versão já está na lista? o voto vai pra ela
    select id, oculta into v_id, v_oculta from public.musicas where chave = v_chave order by oculta, criado_em limit 1;
    if v_id is not null and v_oculta then raise exception 'essa música não pode entrar na lista'; end if;
    if v_id is null then
      insert into public.musicas (spotify_id, titulo, artista, capa, adicionada_por, chave)
      values (p_spotify_id, v_titulo, v_artista, v_capa, p_device, v_chave)
      on conflict (spotify_id) do nothing returning id into v_id;
      if v_id is null then select id into v_id from public.musicas where spotify_id = p_spotify_id; end if;
    end if;
  end if;
  perform public.votar_musica(p_device, v_id);
  return v_id;
end $$;
revoke all on function public.adicionar_musica(text, text) from public;
grant execute on function public.adicionar_musica(text, text) to anon;

-- Para conferir se já entrou alguma repetida antes da trava (deve voltar vazio):
select chave, array_agg(titulo || ' — ' || coalesce(artista, '?')) as musicas, array_agg(id) as ids
from public.musicas group by chave having count(*) > 1;
