"""Gera data/blocos.json e data/estacoes.json a partir da planilha da Prefeitura.

Uso: python3 scripts/build_data.py data/blocos-2027.csv
Antes, rode scripts/geocode.py para ter as coordenadas (data/geo-blocos.json).
"""
import csv, json, re, sys, os, unicodedata

D = os.path.join(os.path.dirname(__file__), "..", "data")
ZONA = {
    "Sé": "C",
    "Butantã": "O", "Lapa": "O", "Pinheiros": "O",
    "Casa Verde": "N", "Freguesia/Brasilândia": "N", "Jaçanã/Tremembé": "N", "Perus": "N",
    "Pirituba/Jaraguá": "N", "Santana/Tucuruvi": "N", "Vila Maria/Vila Guilherme": "N",
    "Campo Limpo": "S", "Capela do Socorro": "S", "Cidade Ademar": "S", "Ipiranga": "S", "Jabaquara": "S",
    "M'Boi Mirim": "S", "Parelheiros": "S", "Santo Amaro": "S", "Vila Mariana": "S",
    "Cidade Tiradentes": "L", "Ermelino Matarazzo": "L", "Guaianases": "L", "Itaim Paulista": "L", "Itaquera": "L",
    "Mooca": "L", "Penha": "L", "S. Miguel Paulista": "L", "São Mateus": "L", "Sapopemba": "L", "Vila Prudente": "L",
}

def norm(s):
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()

def has(text, words):
    t = " " + norm(text) + " "
    return any(w in t for w in words)

SMALL = {"de", "da", "do", "das", "dos", "e", "a", "o", "na", "no", "em", "com", "pra", "para", "ni", "nu", "y", "di", "del"}
KEEP = {"EDM", "BPM", "ABBC", "ONG", "SP", "ZN", "PCD", "TBT", "GR", "ACDEM", "JBAS", "GRCE", "GRCS", "BB", "DJ", "USP", "VDT", "GAMF"}

def fix_case(s):
    if not (s.isupper() or s.islower()):
        return s
    out = []
    for i, w in enumerate(s.split()):
        core = re.sub(r"[^\wÀ-ÿ]", "", w)
        if core.upper() in KEEP:
            out.append(w.upper())
        elif i > 0 and core.lower() in SMALL:
            out.append(w.lower())
        else:
            m = re.search(r"[A-Za-zÀ-ÿ]", w)
            out.append(w[:m.start()] + w[m.start()].upper() + w[m.start()+1:].lower() if m else w)
    return " ".join(out)

def clean_text(s, fixes):
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+,", ",", s)
    s = re.sub(r",(?=\S)", ", ", s)
    s = re.sub(r"\.(?=[A-ZÀ-Ú])", ". ", s)
    for a, b in fixes.items():
        s = s.replace(a, b)
    return s.strip(" ,")

# ---------- categorias ----------
MEGA_LUGAR = ["pedro alvares cabral", "marques de sao vicente, 230", "paulo vi, entre", "faria lima, 4100",
              "helio pellegrino", "laguna, entre", "av. paulista", "av.paulista", "consolacao, 2101", "barao de limeira, 1524"]
MEGA_NOME = ["claudia leitte", "ivete", "timbalada", "carlinhos brown", "saulo", "banda eva", "e o tcham", "baianasystem",
             "alceu", "monobloco", "pabllo", "pocah", "lexa", "dilsinho", "bloco da iza", "ana castela", "baby do brasil", "ne-yo",
             "nattanzinho", "vybbe", "jammil", "alexandre peixe", "pipoca da rainha", "telo", "galo da madrugada",
             "agrada gregos", "bloco vou de taxi", "quintal dos prettos", "forrozin", "fitdance", "mega show", "acadêmicos do baixo augusta",
             "academicos do baixo augusta", "tarado ni voce", "carna lau", "bloco pipoca", "summer eletro", "latinha mix", "bloco beats"]
CAT_RULES = {
    "infantil": ["infantil", "kids", "miuda", "nenem", "crianca", "pequenos", " ere!", "fraldinha", "pintadinho", "turminha",
                 "jatobazinhos", "amiguinhos", "charanguinha", "tomojuntinho", "urubozinho", "sainha de chita", "maria maluquinha",
                 "berco eletrico", "amorikids", "rock'n kids", "gente miuda", "joaquins"],
    "lgbt": ["minhoqueens", "caminhoneira", "sapatao", "pabllo", "bixa", "pride", "pepita", "hormonios", "perdi foi tudo",
             "big bear", "agrada gregos", "siriricando", "diversidade", "madonna", "gaga", "batekoo", "vacas profanas"],
    "afro": ["afro", "afoxe", "ilu oba", "orun", "kalifa", "zumbiido", "afrika", "dandarayo", "batuquedum", "mae africa",
             "vovo zulma", "pretas", "carnablack", "samba reggae", "candombe", "batekoo", "omi aiye", "tambor brasil", "baque"],
    "mulheres": ["feminista", "mulheres", "empreendedoras", "obscenicas", "danadas", "amigas do vinho", "las lobas",
                 "filhas da lua", "manas", "pagu", "coleguinhas", "danietes"],
    "comunidade": ["associacao", "comunidade", "quebrada", "periferia", "favela", "g.r.", "grcs", "grces", "grce", "grcsaes",
                   "g.r.b.r.c", "ong ", "velha guarda", "uniao dos bairros", "moradia", "acao voluntaria", "solidarios",
                   "conecta neuro", "60mais", "viva a paz", "arte transforma"],
    "tematico": ["ritaleena", "gal ", "gal)", "gal total", "cecilias e buarques", "filhos de gil", "mulheres de chico", "toca raul",
                 "raulzito", "beatles", "samby", "madonna", "gaga", "eduardo e monica", "tarado ni voce", "explode coracao",
                 "bollywood", "otaku", "emo", "sabbath", "sargentelli", "benjores", "chacrinha", "carmen", "anos 80", "retro",
                 "tbt", "klezmer", "wadaiko", "boliviano", "pifanos", "fofao", "jamelao", "menino de ouro", "billboard",
                 "clube do bolinha", "era hard", "chorando no bacalhau", "night to remember", "bonecoes", "bonequins",
                 "salete campari", "77", "punk", "x-men", "pedal", "dog club", "caramelo", "chama o sindico", "vou chamar o sindico",
                 "bloco do sindico", "casa de alice", "secos e suados", "bloco tom", "tim maia", "teatro", "otaku"],
}
RITMO_RULES = [
    ("rock", ["rock", "punk", "heavy", "sabbath", "emo", "era hard", "raul", "grone"]),
    ("funk", ["funk", "trap", "baile do jamaica", "paredao", "embrazando"]),
    ("eletronico", ["eletro ", "eletronic", "edm", "psy", "beats", "techno", "house", "wav3", "pvtee", "summer eletro",
                    "tecnomacumba", "liquidificador", "fritae", "carnavibe", "ultra"]),
    ("forro", ["forro", "baiao", "xamego", "xote", "zabumb"]),
    ("frevo", ["frevo", "maracatu", "pifanos", "galo da madrugada", "alceu", "bloco de pedra", "galo"]),
    ("reggae", ["reggae", "kaya", "jah ", "jah e", "roots", "mensageiros"]),
    ("sertanejo", ["sertanej", "vaqueiros", "ana castela", "telo", "boteco"]),
    ("latino", ["latin", "bolivian", "sudaca", "mexico", "besame", "candombe", "las lobas", "calle", "subete", "chutas",
                "cholitas", "santa no soy", "peron"]),
    ("axe", ["axe", "bahia", "baiana", "timbalada", "eva", "praieiro", "jammil", "bell ", "brown", "saulo", "tcham", "peixe",
             "claudia leitte", "ivete", "olodum", "trio eletrico", "pipoca", "samba reggae", "baby do brasil", "muricoca"]),
    ("pop", ["pop", "lexa", "pabllo", "pocah", "iza", "gaga", "madonna", "anos 80", "tbt", "retro", "ne-yo", "bollywood",
             "fitdance", "sasha", "samby", "eduardo e monica", "night to remember", "dance", "emo"]),
    ("pagode", ["pagode", "dilsinho", "quintal dos prettos", "sambao", "nattanzinho", "vybbe"]),
    ("fanfarra", ["fanfarra", "charanga", "orquestra", "banda ", "xaranga", "skaravana", "klezmer", "metais"]),
]

def categorias(nome, trajeto):
    cats = []
    t = " " + norm(nome) + " "
    if any(w in norm(trajeto) for w in MEGA_LUGAR) or any(w in t for w in MEGA_NOME):
        cats.append("megabloco")
    for c, words in CAT_RULES.items():
        if any(w in t for w in words):
            cats.append(c)
    if "infantil" in cats and "megabloco" in cats and not any(w in t for w in MEGA_NOME):
        cats.remove("megabloco")
    if not cats or cats == ["comunidade"]:
        cats.append("tradicional")
    return cats

def ritmo(nome):
    t = " " + norm(nome) + " "
    for r, words in RITMO_RULES:
        if any(w in t for w in words):
            return r
    return "samba"

# ---------- porte (estimado: a lista da Prefeitura não informa público) ----------
GRANDE_LUGAR = ["av. ipiranga", "av. são luís", "av. sao luis", "av. são luis", "av. são joão", "r. da consolação",
                "augusta, 1300", "henrique schaumann, 567", "frederico hermann", "lgo. do arouche", "largo do arouche",
                "pça. da república", "pça.da república", "caetano álvares", "r. treze de maio", "r. 13 de maio",
                "pateo do collegio", "pateo do colegio", "largo do paissandu"]
GRANDE_NOME = ["ritaleena", "jegue eletrico", "bastardo", "esfarrapado", "domingo ela nao vai", "minhoqueens", "ilu oba",
               "explode coracao", "siga bem caminhoneira", "charanga do franca", "bloco 77", "baixo augusta", "acadêmicos do baixo augusta",
               "kaya na gandaia", "cecilias e buarques", "filhos de gil", "unidos do swing", "pagu", "saia de chita",
               "vai quem que", "sargento pimenta", "mulheres de chico", "bloco do fico", "amigos da vila mariana",
               "banda redonda", "banda do trem eletrico", "cordao do sanatorio", "xaranga da pompeia", "salete campari",
               "eletro afro muricoca", "bixa pare", "afro pioneiros", "samby", "toca raul", "carimbolando", "orquestra voadora"]

def porte(nome, trajeto, cats, hi, hf):
    t, tr = " " + norm(nome) + " ", norm(trajeto)
    if "megabloco" in cats:
        return "mega"
    if any(w in t for w in GRANDE_NOME) or any(norm(w) in tr for w in GRANDE_LUGAR):
        return "grande"
    curto = ("ida e volta" in tr or "vai e volta" in tr or re.search(r"\d+\s*(ao|a)\s*\d+", tr) and tr.count(",") <= 1
             or tr.count(",") == 0 or "infantil" in cats)
    try:
        h = (int(hf[:2]) * 60 + int(hf[3:])) - (int(hi[:2]) * 60 + int(hi[3:]))
    except Exception:
        h = 240
    if curto or h <= 120:
        return "pequeno"
    return "medio"

def hhmm(s):
    s = s.strip()
    return s if re.match(r"^\d\d:\d\d$", s) else ""

def main(path):
    fixes = json.load(open(os.path.join(D, "correcoes.json")))
    geo = json.load(open(os.path.join(D, "geo-blocos.json")))
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    out = []
    for r in rows:
        bid = r["ID 2027"].strip()
        g = geo.get(bid)
        if not g:
            continue
        nome = fixes["nomes"].get(bid) or fix_case(re.sub(r"\s+", " ", r["Bloco"]).strip().strip('"'))
        trajeto = clean_text(r["Trajeto"], fixes["trajeto"])
        d, m, y = r["Data desfile"].strip().split("/")
        per = {"Pré Carnaval": "pre", "Período Carnaval": "carnaval", "Pós Carnaval": "pos"}.get(r["Período"].strip(), "carnaval")
        rua = g.get("rua") or ""
        local = (rua + (", " + g["num"] if g.get("num") and rua else "")) if rua else trajeto.split(",")[0]
        hc, hi, hf = hhmm(r["Horário Início Concentração"]), hhmm(r["Horário Início Desfile"]), hhmm(r["Horário Término Desfile"])
        if hc == "00:00":
            hc = hi
        out.append(dict(
            id=bid, n=nome, sp=r["Subprefeitura"].strip().replace("S. Miguel", "São Miguel"), z=ZONA[r["Subprefeitura"].strip()],
            ba=g.get("bairro") or r["Subprefeitura"].strip(), d=f"{y}-{m}-{d}", p=per, t=trajeto, l=local,
            hc=hc, hi=hi, hf=hf, lat=round(g["lat"], 6), lng=round(g["lng"], 6), ap=1 if g.get("approx") else 0,
            c=fixes.get("categorias", {}).get(bid) or categorias(nome, r["Trajeto"]),
            r=fixes.get("ritmos", {}).get(bid) or ritmo(nome)))
        b = out[-1]
        # o circuito do Ibirapuera vira um "bairro" próprio no site
        if re.match(r"\s*ibirapuera\b", trajeto, re.I) or "pedro álvares cabral" in local.lower():
            b["ba"] = "Ibirapuera"
        b["pt"] = fixes.get("portes", {}).get(bid) or porte(nome, r["Trajeto"], b["c"], hi, hf)
    out.sort(key=lambda b: (b["d"], b["hc"], b["n"]))
    json.dump(out, open(os.path.join(D, "blocos.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    from collections import Counter
    print("blocos:", len(out), "de", len(rows))
    print("categorias:", Counter(c for b in out for c in b["c"]))
    print("ritmos:", Counter(b["r"] for b in out))
    print("portes:", Counter(b["pt"] for b in out))
    print("aproximados:", sum(b["ap"] for b in out))

    est = json.load(open(os.path.join(D, "geo-estacoes.json")))
    manual = json.load(open(os.path.join(D, "estacoes-manual.json"))) if os.path.exists(os.path.join(D, "estacoes-manual.json")) else {}
    est.update(manual)
    lines = json.load(open(os.path.join(D, "linhas.json")))
    for ln in lines:
        ln["stations"] = [s for s in ln["stations"] if s in est]
    json.dump({"linhas": lines, "estacoes": est}, open(os.path.join(D, "transporte.json"), "w"), ensure_ascii=False, separators=(",", ":"))

if __name__ == "__main__":
    main(sys.argv[1])
