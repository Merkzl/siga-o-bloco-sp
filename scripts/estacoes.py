"""Completa as coordenadas das estações que a busca 'Estação X' não achou."""
import json, os, sys, importlib.util
spec = importlib.util.spec_from_file_location("g", os.path.join(os.path.dirname(__file__), "geocode.py"))
g = importlib.util.module_from_spec(spec); spec.loader.exec_module(g)
D = os.path.join(os.path.dirname(__file__), "..", "data")
est = json.load(open(os.path.join(D, "geo-estacoes.json")))
lines = json.load(open(os.path.join(D, "linhas.json")))
def ok(r):
    return (r.get("category") == "railway" and r.get("type") in ("station", "halt", "stop")) or \
           (r.get("category") == "public_transport" and r.get("type") in ("station", "stop_area")) or \
           (r.get("category") == "building" and r.get("type") == "train_station")
def find(s):
    vars_ = [s, s.replace("-", " - "), s.split("-")[0], "Estação " + s.split("-")[0], s.split("-")[-1]]
    for v in vars_:
        for r in g.nominatim({"q": v}) or []:
            lat, lon = float(r["lat"]), float(r["lon"])
            if g.inside(lat, lon) and ok(r):
                return [round(lat, 6), round(lon, 6)]
    return None
for ln in lines:
    for s in ln["stations"]:
        if s not in est:
            c = find(s)
            if c: est[s] = c
            else: print("faltou:", s)
g.save()
json.dump(est, open(os.path.join(D, "geo-estacoes.json"), "w"), ensure_ascii=False, indent=0)
# conferência: distância entre estações seguidas
for ln in lines:
    ss = [s for s in ln["stations"] if s in est]
    for a, b in zip(ss, ss[1:]):
        d = g.km(est[a], est[b])
        if d > 4.5 or d < 0.25: print(f"conferir {ln['id']}: {a} -> {b} = {d:.1f} km")
print("estações:", len(est))
