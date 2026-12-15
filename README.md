# Siga o Bloco SP

Guia aberto dos blocos do Carnaval de rua de São Paulo. Instagram: [@sigaobloco.sp](https://instagram.com/sigaobloco.sp). O folião filtra os blocos por zona, bairro, categoria, ritmo e dia, vê tudo num mapa, avalia os blocos com até 5 estrelas e monta o próprio roteiro, com o caminho a pé ou de metrô e trem entre um bloco e outro.

Site estático: HTML, CSS e JavaScript puros, sem etapa de build. Funciona no GitHub Pages.

## Estrutura

| Pasta/arquivo | O que tem |
|---|---|
| `index.html`, `css/`, `js/` | O site |
| `js/config.js` | Configurações: avaliações (Supabase), serviço de rota a pé, mapas de fundo |
| `data/blocos-2027.csv` | Lista da Prefeitura (fonte) |
| `data/correcoes.json` | Correções de erros de digitação do trajeto e de nomes de blocos |
| `data/blocos.json` | Dados que o site usa (gerado) |
| `data/linhas.json` | Linhas de metrô e trem, com as estações em ordem |
| `data/transporte.json` | Linhas + coordenadas das estações (gerado) |
| `scripts/` | Scripts que geram os dados |
| `supabase.sql` | Tabela das avaliações |

## Publicar no GitHub Pages

1. Suba esta pasta para o repositório `bloco-a-bloco-sp`.
2. No GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, escolha `main` e a pasta `/ (root)`.
3. O site fica em `https://sigaobloco.com.br` (domínio próprio, configurado no Registro.br e no arquivo `CNAME`).

## Ligar as avaliações compartilhadas

Sem configuração, as notas ficam só no aparelho de cada pessoa. Para todos verem a mesma média:

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. Em **SQL Editor**, cole o conteúdo de `supabase.sql` e rode.
3. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.
4. Cole as duas em `js/config.js` (`supabaseUrl` e `supabaseAnonKey`) e publique.

A chave *anon* pode ficar pública: as regras do banco só deixam dar ou mudar a própria nota (uma por aparelho).

## Atualizar a lista de blocos

Quando a Prefeitura publicar uma lista nova (mesmas colunas):

```bash
pip install requests
python3 scripts/geocode.py data/blocos-2027.csv      # acha as coordenadas (lento: 1 endereço por segundo)
python3 scripts/build_data.py data/blocos-2027.csv   # gera data/blocos.json e data/transporte.json
```

As categorias e os ritmos são atribuídos pelo nome do bloco, com as listas de palavras de `scripts/build_data.py`. Para corrigir um bloco específico, edite essas listas ou `data/correcoes.json` e rode o build de novo.

## Créditos

Dados dos blocos: Prefeitura de São Paulo. Mapas e endereços: © colaboradores do OpenStreetMap, mapas de fundo © CARTO. Rotas a pé: serviço OSRM da FOSSGIS (routing.openstreetmap.de). Mapa interativo: Leaflet.
