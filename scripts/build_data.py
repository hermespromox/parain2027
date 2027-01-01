#!/usr/bin/env python3
"""Build the Parain2027 static dataset from official open data.

Sources (downloaded to CACHE_DIR if absent):
- geo.api.gouv.fr/communes       (code, nom, population, département, CP)
- Répertoire national des élus   (fichier des maires, data.gouv.fr / Ministère de l'intérieur)
- Annuaire de l'administration   (mairies, ODS API, service-public.fr)

Output: site/data/communes.json, site/data/meta.json
"""
import csv, io, json, os, sys, urllib.request, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data")
CACHE = os.environ.get("PARAIN2027_CACHE", os.path.join(HERE, "..", ".cache"))
UA = "parain2027-poc/0.1 (site de démonstration)"
GEO = "https://geo.api.gouv.fr/communes?fields=code,nom,population,codeDepartement,codeRegion,codesPostaux"
DEPS = "https://geo.api.gouv.fr/departements?fields=code,nom,region"
RNE = "https://static.data.gouv.fr/resources/repertoire-national-des-elus-1/20261120-104746/elus-maire-mai.csv"
ODS = ("https://api-lannuaire.service-public.fr/api/explore/v2.1/catalog/datasets/"
       "api-lannuaire-administration/exports/csv?where=" + urllib.parse.quote('nom like "Mairie"')
       + "&delimiter=%3B")


def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name)
    if not os.path.exists(p) or os.path.getsize(p) < 1000:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=240) as r:
            data = r.read()
        with open(p, "wb") as f:
            f.write(data)
        print("downloaded", name, len(data), file=sys.stderr)
    return p


def title_fr(s):
    s = (s or "").strip().lower()
    if not s:
        return ""
    small = {"de", "du", "des", "le", "la", "les", "van", "von", "di", "da", "della", "der", "ter"}
    out = []
    for i, w in enumerate(s.replace("’", "'").replace("-", "-").split(" ")):
        parts = []
        for j, h in enumerate(w.split("-")):
            if i == 0 and j == 0:
                parts.append(h[:1].upper() + h[1:])
            elif h in small:
                parts.append(h)
            elif "'" in h:
                a, b = h.split("'", 1)
                parts.append((a[:1].upper() + a[1:]) + "'" + (b[:1].upper() + b[1:]))
            else:
                parts.append(h[:1].upper() + h[1:])
        out.append("-".join(parts))
    return " ".join(out)


def main():
    geo = json.load(open(fetch(GEO, "communes_geo.json"), encoding="utf-8"))
    deps = json.load(open(fetch(DEPS, "departements_geo.json"), encoding="utf-8"))
    regions = {}
    for d in deps:
        regions[d["region"]["code"]] = d["region"]["nom"]
    dept_map = {d["code"]: [d["nom"], d["region"]["code"]] for d in deps}

    # Mayors (RNE)
    txt = open(fetch(RNE, "elus-maire-mai.csv"), "rb").read().decode("utf-8-sig", errors="ignore")
    mayors = {}
    for r in csv.DictReader(io.StringIO(txt), delimiter=";"):
        ci = (r.get("Code de la commune") or "").strip()
        if not ci:
            continue
        mayors[ci] = {
            "m": (title_fr(r.get("Prénom de l'élu")) + " " + title_fr(r.get("Nom de l'élu"))).strip(),
            "s": (r.get("Code sexe") or "").strip(),
            "ds": (r.get("Date de début de la fonction") or "").strip(),
        }

    # Mairie contacts (Annuaire de l'administration)
    contacts = {}
    with open(fetch(ODS, "annuaire_mairies.csv"), encoding="utf-8-sig", errors="ignore") as f:
        for r in csv.DictReader(f, delimiter=";"):
            ci = (r.get("code_insee_commune") or "").strip()
            if not ci:
                continue
            d = contacts.setdefault(ci, {})
            if "e" not in d and (r.get("adresse_courriel") or "").strip():
                d["e"] = r["adresse_courriel"].strip()
            if "f" not in d and (r.get("formulaire_contact") or "").strip():
                d["f"] = r["formulaire_contact"].strip()
            if "w" not in d and (r.get("site_internet") or "").strip():
                try:
                    d["w"] = json.loads(r["site_internet"])[0].get("valeur", "")
                except Exception:
                    pass
            if "a" not in d and (r.get("adresse") or "").strip():
                try:
                    a = json.loads(r["adresse"])[0]
                    line = " ".join(x for x in [a.get("numero_voie"), a.get("complement1"),
                                                a.get("code_postal"), a.get("nom_commune")] if x)
                    d["a"] = line
                except Exception:
                    pass
            if "t" not in d and (r.get("telephone") or "").strip():
                try:
                    d["t"] = json.loads(r["telephone"])[0].get("valeur", "")
                except Exception:
                    pass

    out = []
    for c in geo:
        code = c["code"]
        rec = {"c": code, "n": c["nom"], "p": c.get("population") or 0, "d": c.get("codeDepartement") or ""}
        cps = c.get("codesPostaux") or []
        if cps:
            rec["z"] = cps
        m = mayors.get(code)
        if m:
            rec["m"] = m["m"]
            if m["s"]:
                rec["s"] = m["s"]
            if m["ds"]:
                rec["ds"] = m["ds"]
        rec.update(contacts.get(code, {}))
        out.append(rec)

    by_dept = {}
    index = []
    for r in out:
        d = r["d"]
        by_dept.setdefault(d, {})[r["c"]] = r
        z = (r.get("z") or [""])[0]
        index.append([r["c"], r["n"], r.get("p") or 0, d, z])

    os.makedirs(os.path.join(OUT, "c"), exist_ok=True)
    # clean up obsolete files
    old_all = os.path.join(OUT, "communes.json")
    if os.path.exists(old_all):
        os.remove(old_all)
    json.dump(index, open(os.path.join(OUT, "index.json"), "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    for d, recs in by_dept.items():
        json.dump(recs, open(os.path.join(OUT, "c", d + ".json"), "w", encoding="utf-8"),
                  ensure_ascii=False, separators=(",", ":"))

    meta = {
        "built": "2027-01-01",
        "totals": {
            "communes": len(out),
            "mayors": sum(1 for r in out if r.get("m")),
            "with_email": sum(1 for r in out if r.get("e")),
            "with_contact": sum(1 for r in out if r.get("e") or r.get("f") or r.get("a")),
        },
        "departements": dept_map,
        "regions": regions,
        "sources": {
            "communes": "geo.api.gouv.fr — API Découpage administratif (INSEE)",
            "maires": "Répertoire national des élus — Ministère de l'intérieur, data.gouv.fr (20/11/2026)",
            "contacts": "Annuaire de l'administration — service-public.fr (API ODS)",
        },
    }
    json.dump(meta, open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    print(json.dumps(meta["totals"]), "index.json:", os.path.getsize(os.path.join(OUT, "index.json")), "bytes",
          "| dept files:", len(by_dept), file=sys.stderr)


if __name__ == "__main__":
    main()