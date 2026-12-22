"""AUROC, ROC and risk map of v2 for the Observatory. Aggregates only, no patient rows."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from tilt_alarm import HORIZON, PROFILES, boundaries, policies, predict, predictors
from tilt_features import cohort
from tilt_signals import ARCHIVE, ROOT

import numpy as np
from scipy.stats import rankdata
from sklearn.metrics import roc_auc_score, roc_curve

SOURCE = ROOT / "web/data/avisos.json"
OUT = SOURCE.with_name("v2.json")
GRID = 10


def interval(y, p, ids, b=1000):
    """Patient bootstrap of fixed out-of-fold scores."""
    rng = np.random.default_rng(20261222)
    parts = np.split(np.arange(len(y)), boundaries(ids)[1:])
    out = []
    for _ in range(b):
        ix = np.concatenate([parts[i] for i in rng.integers(0, len(parts), len(parts))])
        out.append(roc_auc_score(y[ix], p[ix]))
    return np.quantile(out, [.025, .975]).round(3).tolist()


def risk_map(level, change, y, ids):
    # Each axis is the position among all evaluated windows, so every row and column is equally full.
    cx, cy = (np.minimum(GRID - 1, (rankdata(v) - 1) / len(v) * GRID).astype(int) for v in (level, change))
    cells = []
    for r in range(GRID):
        for c in range(GRID):
            m = (cx == c) & (cy == r)
            if m.any():
                cells.append([c, r, int(m.sum()), int((m & y).sum()), len(np.unique(ids[m & y]))])
    return cells


def generate(archive, jobs):
    raw = SOURCE.read_bytes()
    ref = json.loads(raw)
    frame, _ = cohort(archive)
    ids, t = frame.id.to_numpy(), frame.tts.to_numpy()
    y = t <= HORIZON
    grid = np.linspace(0, 1, 201)
    rows = {}
    for key in PROFILES:
        level, _, change = policies(predict(frame, key, jobs)[0].mean(axis=0), ids)
        for name, z in (("level", level), ("change", change)):
            if round(float(roc_auc_score(y, z)), 4) != ref["results"][key][name]["auroc_120s"]:
                raise ValueError(f"{key}/{name} does not reproduce avisos.json")
        fpr, tpr, _ = roc_curve(y, level, drop_intermediate=False)
        rows[key] = dict(n=predictors(frame, key).shape[1], auc=round(float(roc_auc_score(y, level)), 3), ic=interval(y, level, ids),
                         tpr=tpr[np.searchsorted(fpr, grid, side="right") - 1].round(5).tolist())
        print(key, rows[key]["auc"], rows[key]["ic"], flush=True)
        if key == "C":
            cells = risk_map(level, change, y, ids)
    return dict(schema=1, sourceHash=hashlib.sha256(raw.replace(b"\r\n", b"\n")).hexdigest(), horizon=HORIZON,
                windows=len(t), before=int(y.sum()), rows=rows, grid=GRID, map=cells)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    parser.add_argument("--jobs", type=int, default=3)
    args = parser.parse_args()
    data = generate(args.archive, args.jobs)
    with NamedTemporaryFile("w", dir=OUT.parent, encoding="utf-8", delete=False) as tmp:
        json.dump(data, tmp, allow_nan=False, separators=(",", ":"))
        tmp.write("\n")
    os.replace(tmp.name, OUT)
    print("OK", OUT.name)
