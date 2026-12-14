"""Segunda tentativa para os blocos com local aproximado: buscas mais soltas (sem títulos como Prof., Dr.)."""
import json, os, re, csv, sys, importlib.util
spec = importlib.util.spec_from_file_location("g", os.path.join(os.path.dirname(__file__), "geocode.py"))
g = importlib.util.module_from_spec(spec); spec.loader.exec_module(g)
D = os.path.join(os.path.dirname(__file__), "..", "data")
geo = json.load(open(os.path.join(D, "geo-blocos.json")))
rows = {r["ID 2027"]: r for r in csv.DictReader(open(sys.argv[1], encoding="utf-8"))}
TIT = r"\b(Professor|Professora|Doutor|Coronel|General|Engenheiro|Deputado|Vereador|Padre|Brigadeiro|Marechal|Desembargador|Ministro|Conselheiro|Major|Tenente|Capitão)\b"
fixed = 0
for bid, v in geo.items():
    if not v.get("approx"): continue
    row = rows[bid]; center = g.SUB.get(row["Subprefeitura"].strip())
    for name, num in g.segments(row["Trajeto"])[:4]:
        loose = re.sub(TIT, "", name).replace("  ", " ").strip()
        core = re.sub(r"^(Rua|Avenida|Praça|Travessa|Alameda|Largo|Escadaria)\s+(d[aoe]s?\s+)?", "", loose)
        hit = None
        for q in [loose + ", São Paulo", core + ", " + row["Subprefeitura"].split("/")[0] + ", São Paulo", core + ", São Paulo"]:
            hit = g.near(g.nominatim({"q": q}), center)
            if hit: break
        if hit:
            a = hit.get("address", {})
            geo[bid] = dict(lat=float(hit["lat"]), lng=float(hit["lon"]), bairro=g.bairro_of(hit), via=name,
                            rua=name, num=num or "")
            fixed += 1; print("ok", bid, name, "->", geo[bid]["rua"], geo[bid]["bairro"]); break
    else:
        print("ainda aproximado", bid, row["Bloco"], "|", row["Trajeto"][:60])
g.save()
json.dump(geo, open(os.path.join(D, "geo-blocos.json"), "w"), ensure_ascii=False, indent=0)
print("corrigidos", fixed)
