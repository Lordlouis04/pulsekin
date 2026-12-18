"""Reproduce the watch_v1 grouped validation. Only aggregate ROC points leave the data directory."""
import json
import os
from tempfile import NamedTemporaryFile

os.environ.setdefault("OMP_NUM_THREADS", "2")
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import StratifiedGroupKFold

from export_world import REPO, TARGET, build, check, number

ROOT = REPO / "ml_v2/data/processed"
OUT = TARGET.with_name("roc.json")


def predictions(x, y, labels, groups):
    # Same parameters, partition seeds and score averaging as watch_experiment.py.
    scores = np.zeros((3, len(y)))
    for seed in range(3):
        folds = StratifiedGroupKFold(5, shuffle=True, random_state=seed)
        for train, test in folds.split(x, labels, groups):
            model = HistGradientBoostingClassifier(
                max_iter=250, learning_rate=0.05, max_leaf_nodes=15, l2_regularization=1.0,
                min_samples_leaf=40, class_weight="balanced", random_state=seed)
            model.fit(x[train], y[train])
            scores[seed, test] = model.predict_proba(x[test])[:, 1]
    return scores.mean(axis=0)


def operating_points(p, y, times, groups, report, row):
    """Apply the reported score cutoffs to individual windows for the ROC.

    Check against the two-window episode rule separately. Its alarms/hour
    and coverage are not the two coordinates on a window-level ROC.
    """
    cuts = np.flatnonzero(groups[1:] != groups[:-1]) + 1
    outside = times > 300
    hours = outside.sum() * 10 / 3600
    points = {}
    for limit in (1, 2, 4):
        threshold = number(report[f"alarma_{limit}fa_h"]["umbral"])
        hit = p >= threshold
        active = hit & np.r_[False, hit[:-1]]
        active[cuts] = False
        starts = active & ~np.r_[False, active[:-1]]
        leads = []
        for ts, events in zip(np.split(times, cuts), np.split(active, cuts)):
            eligible = (ts >= 30) & (ts <= 300)
            # Reproduce watch_v1's boundary convention for a first eligible window.
            if len(events) > 1:
                events[0] = events[1]
            alarms = ts[eligible & events]
            if len(alarms):
                leads.append(alarms[0])
        target = row[str(limit)]
        npos = len(np.unique(groups[np.isfinite(times)]))
        check(round(float((starts & outside).sum() / hours), 2) == target["fa"]
              and round(len(leads) / npos, 3) == target["sens"]
              and (float(np.median(leads)) if leads else None) == target["lead"],
              f"El umbral de {limit}/h no reproduce el informe. Revisar la caché.")
        points[str(limit)] = dict(cut=round(threshold, 6),
                                  fpr=round(float(hit[y == 0].mean()), 6),
                                  tpr=round(float(hit[y == 1].mean()), 6))
    return points


def generate(summary):
    # Only use a trusted cache created locally by our own experiment.
    df = pd.read_pickle(ROOT / "tilt_beats/_features_watch_v1.pkl")
    labels = pd.read_csv(ROOT / "tilt/_labels.csv")
    valid = labels[labels.calidad_ok == 1]
    ends = {r.id: int(r.t_syncope) if r.positive else 3000 for r in valid.itertuples()}
    expected = [(p, t) for p in sorted(ends) for t in range(480, ends[p], 10)]
    check(list(zip(df.id, df["T"])) == expected, "La caché y las etiquetas difieren")
    groups = df.id.to_numpy()
    patients = df.id.isin(valid[valid.positive == 1].id).to_numpy(int)
    times = df.tts.to_numpy()
    check(np.allclose(times, np.where(patients, df.id.map(ends) - df["T"], np.inf)),
          "Cambió el instante de algún episodio")
    result = {}
    report = json.loads((REPO / summary["source"]).read_bytes())
    records = {f"{r['horizonte_s']}/{r['set']}": r for r in report["resultados"]}
    grid = np.linspace(0, 1, 201)
    for key, row in summary["watch"]["rows"].items():
        h, profile = key.split("/")
        y = ((times > 0) & (times <= int(h))).astype(int)
        prefixes = tuple(k+"_" for k in "abcd"[:"ABCD".index(profile)+1])
        x = df[[c for c in df.columns if c.startswith(prefixes)]].to_numpy(float)
        check(x.shape[1] == row["n"], "Han cambiado las variables")
        p = predictions(x, y, patients, groups)
        area = round(float(roc_auc_score(y, p)), 3)
        check(area == row["auc"], f"AUROC distinta en {key}: {area}. Revisar el experimento.")
        fpr, tpr, _ = roc_curve(y, p, drop_intermediate=False)
        # At each FPR budget retain the largest attained sensitivity within it.
        values = tpr[np.searchsorted(fpr, grid, side="right") - 1]
        points = operating_points(p, y, times, groups, records[key], row)
        result[key] = dict(auc=area, tpr=values.round(5).tolist(), points=points)
        print(key, area, flush=True)
    return dict(schema=2, sourceHash=summary["hashes"][summary["source"]], curves=result)


if __name__ == "__main__":
    snapshot = build("ml_v2")
    check(snapshot == json.loads(TARGET.read_text(encoding="utf-8")), "Ejecuta export_world.py antes")
    data = generate(snapshot)
    check(snapshot == build("ml_v2"), "El informe cambió durante el cálculo")
    with NamedTemporaryFile("w", dir=OUT.parent, encoding="utf-8", delete=False) as f:
        json.dump(data, f, allow_nan=False, separators=(",", ":"))
        f.write("\n")
    os.replace(f.name, OUT)
    print("OK", OUT)
