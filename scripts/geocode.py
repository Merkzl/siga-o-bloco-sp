"""Geocodifica o ponto de concentração de cada bloco (primeira rua do trajeto)
e as estações de metrô/trem, usando o Nominatim (OpenStreetMap).

Uso: python3 scripts/geocode.py data/blocos-2027.csv
Respeita o limite de 1 pedido por segundo e guarda tudo em data/geocache.json,
então rodar de novo só busca o que ainda não foi encontrado.
"""
import csv, json, re, sys, time, os, unicodedata
import requests

UA = "BlocoABlocoSP-build/1.0 (https://github.com/merkzl)"
CACHE = os.path.join(os.path.dirname(__file__), "..", "data", "geocache.json")
SP = dict(s=-24.01, n=-23.35, w=-46.83, e=-46.36)
cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
last = [0.0]

def save():
    json.dump(cache, open(CACHE, "w"), ensure_ascii=False, indent=0)

def nominatim(params):
    key = json.dumps(params, sort_keys=True, ensure_ascii=False)
    if key in cache:
        return cache[key]
    wait = 1.1 - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    p = dict(format="jsonv2", addressdetails=1, limit=5, countrycodes="br",
             viewbox=f"{SP['w']},{SP['n']},{SP['e']},{SP['s']}", bounded=1, **params)
    for attempt in range(3):
        try:
            r = requests.get("https://nominatim.openstreetmap.org/search", params=p,
                             headers={"User-Agent": UA}, timeout=30)
            last[0] = time.time()
            r.raise_for_status()
            res = r.json()
            break
        except Exception as ex:
            print("erro", ex, file=sys.stderr)
            time.sleep(5)
    else:
        return None
    cache[key] = res
    return res

ABBR = [
    (r"^(R|Rua)\.?\s+", "Rua "), (r"^(Av|Avenida)\.?\s*", "Avenida "), (r"^(Pça|Pca|Pra|Praça|Praca)\.?\s+", "Praça "),
    (r"^(Al|Alameda)\.?\s+", "Alameda "), (r"^(Tv|Trav|Travessa)\.?\s+", "Travessa "), (r"^(Lgo|Largo)\.?\s+", "Largo "),
    (r"^Vd\.?\s+", "Viaduto "), (r"^Est\.?\s+", "Estrada "),
]
INNER = {"Cel.": "Coronel", "Prof.": "Professor", "Gal.": "General", "Eng.": "Engenheiro", "Dep.": "Deputado",
         "Ver.": "Vereador", "Pe.": "Padre", "Brig.": "Brigadeiro", "Mal.": "Marechal", "Reg.": "Regente",
         "Des.": "Desembargador", "Min.": "Ministro", "Dr.": "Doutor", "Profa.": "Professora", "Cons.": "Conselheiro",
         "Br.": "Barão", "Bsa.": "Baronesa", "Maj.": "Major", "Ten.": "Tenente", "Cap.": "Capitão"}

def clean_seg(s):
    s = re.sub(r"\(.*?\)?$", "", s)
    s = re.sub(r"\(.*?\)", "", s)
    s = re.split(r"\s+(entre|até|ate|x|a|ao|junto)\s+", s, flags=re.I)[0]
    s = s.strip(" .;")
    s = re.sub(r"^Ibirapuera\s*-\s*", "", s)
    for a, b in ABBR:
        s = re.sub(a, b, s, flags=re.I)
    s = " ".join(INNER.get(w, w) for w in s.split())
    return s.strip()

def segments(trajeto):
    t = trajeto.replace(";", ",").replace(" e R.", ", R.").replace(". R.", ", R.")
    parts = [p.strip() for p in re.split(r",", t) if p.strip()]
    out = []
    i = 0
    while i < len(parts):
        seg = parts[i]
        num = None
        if i + 1 < len(parts):
            m = re.match(r"^(\d{1,5})\b", parts[i + 1])
            if m:
                num = m.group(1); i += 1
        m = re.search(r"\b(\d{1,5})\b", seg)
        if not num and m and not re.search(r"(de|Março|Maio|Julho|Abril|Novembro|Setembro|Outubro|Fevereiro|Junho)", seg[m.end():m.end()+12]):
            pass
        c = clean_seg(seg)
        if c and not re.match(r"^\d", c):
            out.append((c, num))
        i += 1
    return out

def inside(lat, lon):
    return SP["s"] < lat < SP["n"] and SP["w"] < lon < SP["e"]

def best(res, want_station=False):
    for r in res or []:
        lat, lon = float(r["lat"]), float(r["lon"])
        if not inside(lat, lon):
            continue
        addr = r.get("address", {})
        if addr.get("city") not in (None, "São Paulo") and addr.get("town") is None and addr.get("city") != "São Paulo":
            continue
        if want_station and r.get("category") not in ("railway", "public_transport"):
            continue
        return r
    return None

def bairro_of(r):
    a = r.get("address", {})
    return a.get("suburb") or a.get("neighbourhood") or a.get("quarter") or a.get("city_district") or ""

# centro aproximado de cada subprefeitura e raio aceito (km), para descartar ruas homônimas em outra região
SUB = {
    "Sé": (-23.548, -46.636, 5), "Butantã": (-23.575, -46.715, 8), "Lapa": (-23.522, -46.700, 7), "Pinheiros": (-23.570, -46.690, 6),
    "Casa Verde": (-23.505, -46.660, 6), "Freguesia/Brasilândia": (-23.465, -46.690, 8), "Jaçanã/Tremembé": (-23.450, -46.590, 9),
    "Perus": (-23.405, -46.750, 8), "Pirituba/Jaraguá": (-23.470, -46.735, 8), "Santana/Tucuruvi": (-23.480, -46.615, 7),
    "Vila Maria/Vila Guilherme": (-23.510, -46.590, 6), "Campo Limpo": (-23.635, -46.760, 8), "Capela do Socorro": (-23.715, -46.695, 12),
    "Cidade Ademar": (-23.680, -46.650, 7), "Ipiranga": (-23.600, -46.600, 7), "Jabaquara": (-23.640, -46.640, 6),
    "M'Boi Mirim": (-23.690, -46.770, 9), "Parelheiros": (-23.830, -46.730, 16), "Santo Amaro": (-23.635, -46.695, 7),
    "Vila Mariana": (-23.595, -46.640, 6), "Cidade Tiradentes": (-23.590, -46.400, 6), "Ermelino Matarazzo": (-23.500, -46.480, 6),
    "Guaianases": (-23.545, -46.415, 6), "Itaim Paulista": (-23.500, -46.400, 6), "Itaquera": (-23.550, -46.455, 7),
    "Mooca": (-23.550, -46.590, 7), "Penha": (-23.525, -46.535, 7), "S. Miguel Paulista": (-23.495, -46.445, 6),
    "São Mateus": (-23.600, -46.475, 7), "Sapopemba": (-23.600, -46.510, 6), "Vila Prudente": (-23.585, -46.570, 6),
}

def km(a, b):
    import math
    t = math.pi / 180
    x = math.sin((b[0]-a[0])*t/2)**2 + math.cos(a[0]*t)*math.cos(b[0]*t)*math.sin((b[1]-a[1])*t/2)**2
    return 12742 * math.asin(math.sqrt(x))

def near(res, center):
    for r in res or []:
        lat, lon = float(r["lat"]), float(r["lon"])
        if inside(lat, lon) and (center is None or km((lat, lon), center[:2]) <= center[2]):
            return r
    return None

def geocode_street(name, num, center=None, sp=None):
    tries = []
    if num:
        tries.append({"street": f"{num} {name}", "city": "São Paulo", "state": "SP"})
    tries.append({"street": name, "city": "São Paulo", "state": "SP"})
    tries.append({"q": f"{name}, São Paulo"})
    for t in tries:
        r = near(nominatim(t), center)
        if r:
            return r
    return None

def geocode_street_old(name, num):
    tries = []
    if num:
        tries.append({"street": f"{num} {name}", "city": "São Paulo", "state": "SP"})
    tries.append({"street": name, "city": "São Paulo", "state": "SP"})
    tries.append({"q": f"{name}, São Paulo"})
    for t in tries:
        r = best(nominatim(t))
        if r:
            return r
    return None

def main(path):
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    out = {}
    miss = 0
    for n, row in enumerate(rows):
        segs = segments(row["Trajeto"])
        hit = None
        center = SUB.get(row["Subprefeitura"].strip())
        for name, num in segs[:4]:
            hit = geocode_street(name, num, center)
            if hit:
                a = hit.get("address", {})
                road = a.get("road") or a.get("pedestrian") or a.get("square") or ""
                if hit.get("category") in ("place", "leisure", "amenity", "tourism") and hit.get("name"):
                    road = hit["name"]
                out[row["ID 2027"]] = dict(lat=float(hit["lat"]), lng=float(hit["lon"]), bairro=bairro_of(hit), via=name,
                                           rua=road, num=a.get("house_number") or num or "")
                break
        if not hit:
            miss += 1
            c = center or (-23.55, -46.63, 0)
            out[row["ID 2027"]] = dict(lat=c[0], lng=c[1], bairro="", via="", rua="", num="", approx=True)
        if n % 20 == 0:
            save(); print(f"{n}/{len(rows)} sem endereço exato: {miss}", flush=True)
    save()
    json.dump(out, open(os.path.join(os.path.dirname(CACHE), "geo-blocos.json"), "w"), ensure_ascii=False, indent=0)
    print("blocos ok", len(out), "aproximados", miss, flush=True)

    st = json.load(open(os.path.join(os.path.dirname(CACHE), "linhas.json")))
    sout = {}
    for line in st:
        for s in line["stations"]:
            if s in sout:
                continue
            r = best(nominatim({"q": f"Estação {s}, São Paulo"}), want_station=True) or \
                best(nominatim({"q": f"Estação {s}"}), want_station=True)
            if r:
                sout[s] = [round(float(r["lat"]), 6), round(float(r["lon"]), 6)]
            else:
                print("estação não achada:", s, flush=True)
    save()
    json.dump(sout, open(os.path.join(os.path.dirname(CACHE), "geo-estacoes.json"), "w"), ensure_ascii=False, indent=0)
    print("estações ok", len(sout), flush=True)

if __name__ == "__main__":
    main(sys.argv[1])
