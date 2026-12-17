"""Exporta solo agregados para el mundo. Python 3, sin dependencias."""
import argparse
import csv
import hashlib
import json
import math
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
TARGET = REPO / "web/data/resultados.json"


def check(ok, message):
    if not ok:
        raise ValueError(message)


def number(x, low=0, high=1):
    check(type(x) in (float, int) and math.isfinite(x) and low <= x <= high,
          f"Valor fuera de rango [{low}, {high}]: {x}")
    return x


def count(x):
    check(type(x) is int and x > 0, f"Se esperaba un recuento positivo: {x}")
    return x


def compare(w):
    cohort = {k: count(w[k]) for k in ("personas", "con_sincope", "ventanas")}
    check(cohort["con_sincope"] <= cohort["personas"] <= cohort["ventanas"], "Muestra incoherente")
    rows = {}
    sizes = {}
    for r in w["resultados"]:
        h, k = count(r["horizonte_s"]), r["set"]
        check(k in list("ABCD") and h in (60, 120, 300), "Perfil u horizonte inesperado")
        key = f"{h}/{k}"
        check(key not in rows, f"Fila repetida: {key}")
        n = count(r["n_var"])
        check(sizes.setdefault(k, n) == n, f"Distintas variables para {k}")
        a, b = r["ic95"]
        check(number(a) <= number(b), f"IC invertido en {key}")
        row = dict(n=n, auc=number(r["auroc"]), ic=[a, b])
        for fa in (1, 2, 4):
            alarm = r[f"alarma_{fa}fa_h"]
            lead = alarm["antelacion_med_s"]
            sensitivity = number(alarm["sens"])
            check((lead is None) == (sensitivity == 0), f"Antelación incoherente en {key}")
            row[str(fa)] = dict(sens=sensitivity, fa=number(alarm["falsas_h"], 0, fa),
                                lead=None if lead is None else number(lead, 30, 300))
        rows[key] = row
    check(len(rows) == 12, "Faltan filas. Se requieren los cuatro perfiles en 60, 120 y 300 s")
    return dict(**cohort, rows=rows)


def sample_flow(path, watch):
    """Recuentos agregados de la revisión. START y STEP proceden de watch_experiment.py."""
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    check(len({r['id'] for r in rows}) == len(rows), "Identificadores duplicados")
    check(all(r['syncope_excel'] in ('0', '1') and r['syncope_excel'] == r['positive']
              and r['calidad_ok'] in ('0','1') for r in rows), "Revisar etiquetas del Excel")
    valid = [r for r in rows if r['calidad_ok'] == '1']
    missing = sum(r['motivo_exclusion'] == 'positivo_sin_momento' for r in rows)
    noisy = sum(r['motivo_exclusion'] == 'ruido' for r in rows)
    check(len(valid) + missing + noisy == len(rows), "Revisar exclusiones de calidad")
    ends = [int(float(r['t_syncope'])) if r['positive']=='1' else 3000 for r in valid]
    included = [r for r,end in zip(valid, ends) if end > 480]
    pos = lambda records: sum(int(r['positive']) for r in records)
    check((len(included), pos(included), sum(len(range(480, end, 10)) for end in ends)) ==
          (watch['personas'], watch['con_sincope'], watch['ventanas']),
          "Las etiquetas y los resultados no cuadran. Revisar la caché y el protocolo de ventanas.")
    return dict(total=len(rows), positives=pos(rows), valid=len(valid), validPos=pos(valid),
                missing=missing, noisy=noisy, early=len(valid)-len(included))


def build(serie):
    source = f"{serie}/reports/watch_v1.json"
    model = "web/js/model_v0.json"
    raw = [(REPO / p).read_bytes() for p in (source, model)]
    watch, m = map(json.loads, raw)
    check(m["version"] == "v0" and m["kind"] == "gb", "Revisar el guion para el nuevo motor")
    g = m["metrics"][m["kind"]]
    check(all(g[k] == m[k] for k in ("t1", "t2")), "Los umbrales del modelo y sus métricas difieren")
    check(g["sim"]["n"] == m["data"]["sim_faints"] and g["tilt"]["n"] == m["data"]["tilt_syncopes"],
          "Las métricas v0 usan otra muestra")
    # Solo se extraen campos agregados conocidos. Nunca se insertan árboles ni registros individuales.
    demo = dict(sim=number(g["sim"]["sens1"]), simN=count(g["sim"]["n"]),
                tilt=number(g["tilt"]["sens1"]), tiltN=count(g["tilt"]["n"]),
                t1=number(m["t1"]), t2=number(m["t2"]), fa=number(g["sanos"]["fa1_h"], 0, 3600))
    summary = compare(watch)
    flow = sample_flow(REPO / serie / 'data/processed/tilt/_labels.csv', summary) if serie == 'ml_v2' else None
    return dict(schema=1, serie=serie, source=source, demo=demo, watch=summary, flow=flow,
                hashes={p: hashlib.sha256(b).hexdigest()[:12] for p, b in zip((source, model), raw)})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--comprobar", action="store_true", help="Comparar sin escribir")
    args = parser.parse_args()
    obj = build("ml_v2")
    content = json.dumps(obj, ensure_ascii=False, allow_nan=False, sort_keys=True, indent=2) + chr(10)
    if not TARGET.exists() or TARGET.read_text(encoding="utf-8") != content:
        check(not args.comprobar, "Actualizar la instantánea del mundo")
        TARGET.parent.mkdir(exist_ok=True)
        with NamedTemporaryFile("w", dir=TARGET.parent, encoding="utf-8", newline=chr(10), delete=False) as f:
            f.write(content)
        os.replace(f.name, TARGET)
    print("OK", TARGET, obj["hashes"])


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError) as exc:
        raise SystemExit(f"No se han actualizado los resultados: {exc}")
