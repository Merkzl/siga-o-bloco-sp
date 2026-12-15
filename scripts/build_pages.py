#!/usr/bin/env python3
"""Gera páginas estáticas para o Google: uma por bloco, por bairro e por dia,
mais o índice /blocos/, sitemap.xml e robots.txt.
Rode a partir da raiz do repositório: python3 scripts/build_pages.py
"""
import json, math, os, re, shutil, unicodedata, datetime
from html import escape as E
from collections import defaultdict, Counter

BASE = "https://sigaobloco.com.br"
HOJE = datetime.date.today().isoformat()
blocos = json.load(open("data/blocos.json"))
transp = json.load(open("data/transporte.json"))

CATS = {"tradicional": "Tradicional", "megabloco": "Megabloco", "tematico": "Temático", "lgbt": "LGBTQIA+",
        "infantil": "Infantil", "afro": "Afro", "mulheres": "Mulheres", "comunidade": "Comunidade"}
RITMOS = {"samba": "Samba e marchinhas", "axe": "Axé", "pagode": "Pagode", "pop": "Pop", "eletronico": "Eletrônica",
          "funk": "Funk e trap", "rock": "Rock", "forro": "Forró", "frevo": "Frevo e maracatu", "reggae": "Reggae",
          "sertanejo": "Sertanejo", "latino": "Latino", "fanfarra": "Fanfarra"}
PERIODOS = {"pre": "Pré-Carnaval", "carnaval": "Carnaval", "pos": "Pós-Carnaval"}
PORTES = {"pequeno": "Pequeno", "medio": "Médio", "grande": "Grande", "mega": "Megabloco"}
ZONAS = {"C": "Centro", "N": "Zona Norte", "S": "Zona Sul", "L": "Zona Leste", "O": "Zona Oeste"}
ORDEM_Z = ["C", "O", "S", "L", "N"]
DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
DIAS_C = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]
MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]


def slugify(t):
    t = unicodedata.normalize("NFD", t)
    t = "".join(c for c in t if not ("̀" <= c <= "ͯ")).lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:80] or "bloco"


def dt(s):
    return datetime.date.fromisoformat(s)


def dia_longo(s):
    d = dt(s); return f"{DIAS[d.weekday()]}, {d.day:02d}/{d.month:02d}"


def dia_extenso(s):
    d = dt(s); return f"{DIAS[d.weekday()].lower()}, {d.day} de {MESES[d.month - 1]}"


def dia_curto(s):
    d = dt(s); return f"{DIAS_C[d.weekday()]} {d.day:02d}/{d.month:02d}"


def hh(h):
    return h.replace(":", "h") if h else ""


# estações (mesma regra do site: até 0,65 km em linha reta)
tipos = defaultdict(set); linhas_da = defaultdict(list)
for l in transp["linhas"]:
    for st in l["stations"]:
        tipos[st].add(l["tipo"]); linhas_da[st].append(l)


def km(a, b):
    t = math.pi / 180; dl = (b[0] - a[0]) * t; dg = (b[1] - a[1]) * t
    x = math.sin(dl / 2) ** 2 + math.cos(a[0] * t) * math.cos(b[0] * t) * math.sin(dg / 2) ** 2
    return 12742 * math.asin(math.sqrt(x))


def perto(b, tipo):
    if b.get("ap"): return None
    best = None
    for n, c in transp["estacoes"].items():
        if tipo not in tipos.get(n, ()): continue
        d = km([b["lat"], b["lng"]], c)
        if not best or d < best[1]: best = (n, d)
    if best and best[1] <= 0.65:
        mins = max(1, round(best[1] * 1.3 / 4.5 * 60))
        ls = [l["nome"] for l in linhas_da[best[0]] if l["tipo"] == tipo]
        return best[0], mins, ls
    return None


# slugs iguais aos do site (js/app.js): repetidos ganham o id no fim
cont = Counter(slugify(b["n"]) for b in blocos)
for b in blocos:
    s = slugify(b["n"]); b["slug"] = s if cont[s] == 1 else f"{s}-{b['id']}"
    b["key"] = (b["d"], b["hc"] or "99", b["n"])
for b in blocos:
    b["_m"] = perto(b, "Metrô"); b["_t"] = perto(b, "Trem")
bairros = defaultdict(list)
for b in blocos: bairros[b["ba"]].append(b)
bairro_slug = {ba: slugify(ba) for ba in bairros}
zona_do_bairro = {ba: Counter(x["z"] for x in l).most_common(1)[0][0] for ba, l in bairros.items()}
dias = defaultdict(list)
for b in blocos: dias[b["d"]].append(b)

LOGO = ('<svg class="logo" viewBox="0 0 100 100" aria-hidden="true"><path d="M70 22H40a14 14 0 0 0 0 28h20a14 14 0 0 1 0 28H28" '
        'fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>'
        '<circle cx="76" cy="22" r="10" fill="#FFB70A"/><circle cx="24" cy="78" r="10" fill="#1E2235"/></svg>')
CSS = """*{box-sizing:border-box}body{margin:0;background:#FFF9EF;color:#1E2235;font:400 17px/1.55 Figtree,system-ui,sans-serif}
a{color:#C81D5B}h1,h2,.brand{font-family:Lexend,Figtree,sans-serif;letter-spacing:-.02em}
header{background:#E3266A;color:#FFF6E6}header .in{max-width:860px;margin:0 auto;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.brand{display:flex;align-items:center;gap:10px;color:#FFF6E6;text-decoration:none;font-weight:800;font-size:22px}.brand b{color:#1E2235}.logo{width:38px;height:38px;color:#FFF6E6}
.ig{color:#FFF6E6;font-weight:700;text-decoration:none;font-size:15px}
main{max-width:860px;margin:0 auto;padding:18px 20px 40px}.crumbs{font-size:14px;color:#5B5F77;margin:4px 0 14px}.crumbs a{color:#5B5F77}
h1{font-size:clamp(32px,7vw,52px);line-height:1.05;margin:6px 0 10px}h2{font-size:24px;margin:34px 0 10px}
.tags{display:flex;flex-wrap:wrap;gap:6px}.tag{background:#1E2235;color:#fff;border-radius:999px;padding:3px 12px;font-size:14px;font-weight:700}
.when{font-weight:800;color:#C81D5B;font-size:19px;margin:0}
.times{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:16px 0}.times div{background:#FFEFD6;border-radius:14px;padding:10px 14px}.times small{display:block;color:#5B5F77}.times b{font-size:24px;font-family:Lexend,sans-serif}
dl{display:grid;grid-template-columns:150px 1fr;gap:8px 14px;margin:14px 0}dt{color:#5B5F77;font-weight:700}dd{margin:0}
.btns{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0}.btn{display:inline-flex;align-items:center;min-height:46px;padding:0 20px;border-radius:999px;background:#E3266A;color:#fff;font-weight:800;text-decoration:none}.btn.alt{background:#fff;color:#1E2235;border:2px solid #EADDC6}
ul.list{list-style:none;padding:0;margin:0;display:grid;gap:8px}ul.list li{background:#fff;border:1px solid #EADDC6;border-radius:14px;padding:10px 14px}ul.list a{font-weight:800;color:#1E2235;text-decoration:none}ul.list span{display:block;color:#5B5F77;font-size:15px}
.cols{columns:2 220px;column-gap:24px}.cols a{display:block;padding:3px 0}
.note{font-size:14px;color:#5B5F77;margin-top:30px}
footer{border-top:1px solid #EADDC6;padding:20px;text-align:center;font-size:14px;color:#5B5F77}footer a{font-weight:800}
@media(max-width:560px){dl{grid-template-columns:1fr}dt{margin-top:6px}.times b{font-size:20px}}"""


def page(path, title, desc, body, crumbs=None, jsonld=None, og_title=None):
    url = f"{BASE}{path}"
    cr = ""
    if crumbs:
        cr = '<nav class="crumbs" aria-label="Você está em">' + " › ".join(f'<a href="{h}">{E(t)}</a>' if h else E(t) for t, h in crumbs) + "</nav>"
    ld = f'<script type="application/ld+json">{json.dumps(jsonld, ensure_ascii=False)}</script>' if jsonld else ""
    html = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:title" content="{E(og_title or title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE}/assets/compartilhar.png">
<meta name="theme-color" content="#E3266A">
<link rel="icon" href="/assets/logo-s.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lexend:wght@800&family=Figtree:wght@400;700;800&display=swap" rel="stylesheet">
<style>{CSS}</style>
{ld}
<script data-goatcounter="https://sigaobloco.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head>
<body>
<header><div class="in"><a class="brand" href="/">{LOGO}<span>Siga o Bloco <b>SP</b></span></a><a class="ig" href="https://instagram.com/sigaobloco.sp" rel="noopener">@sigaobloco.sp</a></div></header>
<main>{cr}
{body}
<p class="note">Dados da lista preliminar de blocos do Carnaval de rua 2027 divulgada pela Prefeitura de São Paulo. Horários e trajetos podem mudar: confira o canal oficial do bloco antes de sair.</p>
</main>
<footer><a href="/">sigaobloco.com.br</a> · monte seu roteiro com o caminho a pé e de metrô · <a href="/blocos/">todos os blocos</a> · <a href="https://instagram.com/sigaobloco.sp" rel="noopener">@sigaobloco.sp</a></footer>
</body>
</html>
"""
    d = path.strip("/")
    os.makedirs(d, exist_ok=True)
    open(os.path.join(d, "index.html"), "w").write(html)


def item(b, mostra_dia=True, mostra_bairro=True):
    partes = []
    if mostra_dia: partes.append(dia_curto(b["d"]))
    if b["hc"]: partes.append(f'{hh(b["hc"])} a {hh(b["hf"])}' if b["hf"] else hh(b["hc"]))
    partes.append(b["l"] + (f' · {b["ba"]}' if mostra_bairro else ""))
    return f'<li><a href="/bloco/{b["slug"]}/">{E(b["n"])}</a><span>{E(" · ".join(partes))}</span></li>'


for pasta in ("bloco", "bairro", "dia", "blocos"):
    shutil.rmtree(pasta, ignore_errors=True)

# ---------- páginas de bloco ----------
for b in blocos:
    porte = PORTES.get(b["pt"], "")
    tags = [CATS[c] for c in b["c"] if c in CATS] + [RITMOS.get(b["r"], "")]
    trans = []
    for tipo, x in (("Metrô", b["_m"]), ("CPTM", b["_t"])):
        if x: trans.append(f'{tipo} {x[0]} ({", ".join(x[2])}) · {x[1]} min a pé')
    gm = f'https://www.google.com/maps/dir/?api=1&destination={b["lat"]},{b["lng"]}&travelmode=transit'
    mesmo_dia = sorted([x for x in bairros[b["ba"]] if x["d"] == b["d"] and x is not b], key=lambda x: x["key"])[:8]
    outros = sorted([x for x in bairros[b["ba"]] if x["d"] != b["d"]], key=lambda x: x["key"])[:8]
    horario = f'concentração às {hh(b["hc"])}' if b["hc"] else ""
    desc = (f'{b["n"]} sai na {dia_extenso(b["d"])} de 2027 ({PERIODOS[b["p"]]}), {horario} em {b["l"]}, {b["ba"]}. '
            f'Veja horários, trajeto e como chegar de metrô.').replace(", ,", ",")
    body = f"""<div class="tags">{''.join(f'<span class="tag">{E(t)}</span>' for t in tags if t)}</div>
<h1>{E(b["n"])}</h1>
<p class="when">{E(dia_longo(b["d"]))} · {PERIODOS[b["p"]]} 2027</p>
<div class="times"><div><small>Concentração</small><b>{hh(b["hc"]) or "–"}</b></div><div><small>Desfile</small><b>{hh(b["hi"]) or "–"}</b></div><div><small>Término</small><b>{hh(b["hf"]) or "–"}</b></div></div>
<dl>
<dt>Concentração</dt><dd>{E(b["l"])}{" (local aproximado)" if b.get("ap") else ""}</dd>
<dt>Trajeto</dt><dd>{E(b["t"])}</dd>
<dt>Bairro</dt><dd><a href="/bairro/{bairro_slug[b["ba"]]}/">{E(b["ba"])}</a> · {ZONAS[b["z"]]} · Subprefeitura {E(b["sp"])}</dd>
<dt>Ritmo</dt><dd>{E(RITMOS.get(b["r"], ""))}</dd>
<dt>Porte</dt><dd>{porte} (estimado)</dd>
{f'<dt>Perto do bloco</dt><dd>{E(" · ".join(trans))}</dd>' if trans else ''}
</dl>
<div class="btns"><a class="btn" href="/#bloco-{b["id"]}">Ver no site e montar roteiro</a><a class="btn alt" href="{gm}" rel="noopener">Como chegar ↗</a><a class="btn alt" href="/dia/{b["d"]}/">Todos os blocos do dia</a></div>
"""
    if mesmo_dia:
        body += f'<h2>Mais blocos em {E(b["ba"])} no mesmo dia</h2><ul class="list">{"".join(item(x, False, False) for x in mesmo_dia)}</ul>'
    if outros:
        body += f'<h2>Outros dias em {E(b["ba"])}</h2><ul class="list">{"".join(item(x, True, False) for x in outros)}</ul>'
    ev = {"@context": "https://schema.org", "@type": "Event", "name": b["n"],
          "description": desc, "eventStatus": "https://schema.org/EventScheduled",
          "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode", "isAccessibleForFree": True,
          "image": [f"{BASE}/assets/compartilhar.png"], "url": f"{BASE}/bloco/{b['slug']}/",
          "location": {"@type": "Place", "name": b["l"],
                       "address": {"@type": "PostalAddress", "streetAddress": b["l"], "addressLocality": "São Paulo",
                                   "addressRegion": "SP", "addressCountry": "BR"}}}
    if b["hc"]: ev["startDate"] = f'{b["d"]}T{b["hc"]}:00-03:00'
    else: ev["startDate"] = b["d"]
    if b["hf"]: ev["endDate"] = f'{b["d"]}T{b["hf"]}:00-03:00'
    if not b.get("ap"): ev["location"]["geo"] = {"@type": "GeoCoordinates", "latitude": b["lat"], "longitude": b["lng"]}
    crumbs = [("Início", "/"), ("Blocos", "/blocos/"), (b["ba"], f'/bairro/{bairro_slug[b["ba"]]}/'), (b["n"], None)]
    page(f'/bloco/{b["slug"]}/', f'{b["n"]} 2027: data, horário e trajeto | Siga o Bloco SP', desc, body, crumbs, ev,
         og_title=f'{b["n"]} · {dia_longo(b["d"])}')

# ---------- páginas de bairro ----------
for ba, l in bairros.items():
    l = sorted(l, key=lambda x: x["key"])
    por_dia = defaultdict(list)
    for x in l: por_dia[x["d"]].append(x)
    body = f'<h1>Blocos em {E(ba)} no Carnaval 2027</h1><p class="when">{len(l)} {"bloco" if len(l) == 1 else "blocos"} · {ZONAS[zona_do_bairro[ba]]}</p>'
    for d in sorted(por_dia):
        body += f'<h2>{E(dia_longo(d))} · {PERIODOS[por_dia[d][0]["p"]]}</h2><ul class="list">{"".join(item(x, False, False) for x in por_dia[d])}</ul>'
    body += '<div class="btns"><a class="btn" href="/">Montar meu roteiro</a></div>'
    desc = f'Os {len(l)} blocos do Carnaval de rua 2027 em {ba}, São Paulo: datas, horários de concentração e locais. Monte seu roteiro no Siga o Bloco SP.'
    page(f'/bairro/{bairro_slug[ba]}/', f'Blocos em {ba} no Carnaval 2027 | Siga o Bloco SP', desc, body,
         [("Início", "/"), ("Blocos", "/blocos/"), (ba, None)])

# ---------- páginas de dia ----------
for d, l in dias.items():
    l = sorted(l, key=lambda x: x["key"])
    body = f'<h1>Blocos de {E(dia_extenso(d))} no Carnaval de rua de SP</h1><p class="when">{PERIODOS[l[0]["p"]]} 2027 · {len(l)} {"bloco" if len(l) == 1 else "blocos"}</p>'
    pz = defaultdict(list)
    for x in l: pz[x["z"]].append(x)
    for z in ORDEM_Z:
        if pz[z]:
            body += f'<h2>{ZONAS[z]} · {len(pz[z])}</h2><ul class="list">{"".join(item(x, False, True) for x in pz[z])}</ul>'
    body += '<div class="btns"><a class="btn" href="/">Montar meu roteiro</a></div>'
    desc = f'Os {len(l)} blocos do Carnaval de rua de São Paulo na {dia_extenso(d)} de 2027, por região, com horário e local de concentração.'
    page(f'/dia/{d}/', f'Blocos de {dia_longo(d)} · Carnaval de rua SP 2027 | Siga o Bloco SP', desc, body,
         [("Início", "/"), ("Blocos", "/blocos/"), (dia_longo(d), None)])

# ---------- índice /blocos/ ----------
body = '<h1>Todos os blocos do Carnaval de rua de SP 2027</h1><p class="when">780 blocos, do pré ao pós-Carnaval</p><h2>Por dia</h2><ul class="list">'
for d in sorted(dias):
    body += f'<li><a href="/dia/{d}/">{E(dia_longo(d))}</a><span>{PERIODOS[dias[d][0]["p"]]} · {len(dias[d])} {"bloco" if len(dias[d]) == 1 else "blocos"}</span></li>'
body += '</ul>'
for z in ORDEM_Z:
    bs = sorted([ba for ba in bairros if zona_do_bairro[ba] == z])
    if bs:
        body += f'<h2>{ZONAS[z]}</h2><div class="cols">' + "".join(f'<a href="/bairro/{bairro_slug[ba]}/">{E(ba)} ({len(bairros[ba])})</a>' for ba in bs) + '</div>'
body += '<div class="btns"><a class="btn" href="/">Montar meu roteiro</a></div>'
page('/blocos/', 'Todos os blocos do Carnaval de rua de SP 2027 por dia e bairro | Siga o Bloco SP',
     'Lista completa dos 780 blocos do Carnaval de rua de São Paulo 2027, por dia e por bairro, com horários e locais de concentração.',
     body, [("Início", "/"), ("Blocos", None)])

# ---------- sitemap e robots ----------
urls = ["/", "/blocos/"] + [f"/dia/{d}/" for d in sorted(dias)] + [f"/bairro/{bairro_slug[ba]}/" for ba in sorted(bairros)] + [f'/bloco/{b["slug"]}/' for b in blocos]
sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
sm += [f"<url><loc>{BASE}{u}</loc><lastmod>{HOJE}</lastmod></url>" for u in urls]
sm.append("</urlset>")
open("sitemap.xml", "w").write("\n".join(sm) + "\n")
open("robots.txt", "w").write(f"User-agent: *\nAllow: /\n\nSitemap: {BASE}/sitemap.xml\n")
print(len(blocos), "blocos,", len(bairros), "bairros,", len(dias), "dias,", len(urls), "URLs")
