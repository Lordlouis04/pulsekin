"""AUROC, ROC and scatter plots of v2 for the Observatory. Aggregates only, no patient rows.

v2 is a single model trained 30-120 s before the episode. The three horizons only
change which windows count as preceding an episode. They never refit the model.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from joblib import Parallel, delayed

from tilt_alarm import (POLICIES, PROFILES, RATES, boundaries, confirmed, evaluate, policies,
                        predict, predictors)
from tilt_features import cohort
from tilt_signals import ARCHIVE, ROOT

import numpy as np
from scipy.stats import rankdata
from sklearn.manifold import TSNE
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.preprocessing import StandardScaler

SOURCE = ROOT / "web/data/avisos.json"
OUT = SOURCE.with_name("v2.json")
HORIZONS = (60, 120, 300)
MAP, GRID = 10, 48


def interval(y, p, ids, b=1000):
    """Patient bootstrap of fixed out-of-fold scores."""
    rng = np.random.default_rng(20261222)
    parts = np.split(np.arange(len(y)), boundaries(ids)[1:])
    out = []
    for _ in range(b):
        ix = np.concatenate([parts[i] for i in rng.integers(0, len(parts), len(parts))])
        out.append(roc_auc_score(y[ix], p[ix]))
    return np.quantile(out, [.025, .975]).round(3).tolist()


def count(cx, cy, size, t, ids=None):
    """Grid position, windows, windows within each horizon and, optionally, people behind them."""
    cells = []
    where = cy * size + cx
    for k in np.unique(where):
        m = where == k
        row = [int(k % size), int(k // size), int(m.sum()), *(int((t[m] <= h).sum()) for h in HORIZONS)]
        if ids is not None:
            row += [len(np.unique(ids[m & (t <= h)])) for h in HORIZONS]
        cells.append(row)
    return cells


def spread(xy):
    return np.floor(np.clip(xy, 0, 1) * (GRID - 1) + .5).astype(int).T


def clouds(frame, level, change, t, ids):
    # Each risk axis is the position among all evaluated windows, so every row and column is equally full.
    rank = [np.minimum(MAP - 1, (rankdata(v) - 1) / len(v) * MAP).astype(int) for v in (level, change)]
    x = predictors(frame, "C")
    x = np.where(np.isfinite(x), x, np.nan)
    x = np.where(np.isnan(x), np.nanmedian(x, axis=0), x)
    # Neither labels nor times enter the embedding.
    z = TSNE(n_components=2, init="pca", learning_rate="auto", perplexity=30, max_iter=1000,
             random_state=17, n_jobs=4).fit_transform(StandardScaler().fit_transform(x))
    z = (z - z.min(axis=0)) / np.ptp(z, axis=0)
    pairs = frame[["a_hr_base", "b_amp_base"]].to_numpy(float)
    ok = np.isfinite(pairs).all(axis=1)
    bounds = [[0, float(np.ceil(max(1, hi) * 2) / 2)] for hi in pairs[ok].max(axis=0)]
    return dict(map=dict(grid=MAP, cells=count(*rank, MAP, t, ids)),
                cloud=dict(grid=GRID, tsne=count(*spread(z), GRID, t),
                           signals=count(*spread(pairs[ok] / np.array(bounds)[:, 1]), GRID, t[ok]),
                           bounds=bounds, missing=int((~ok).sum())))


def profile(frame, key, ref, t, ids, jobs):
    scores, cuts = predict(frame, key, jobs)
    level, _, change = policies(scores.mean(axis=0), ids)
    cuts = cuts.mean(axis=0)[:, POLICIES.index("change")]
    for name, z in (("level", level), ("change", change)):
        if round(float(roc_auc_score(t <= 120, z)), 4) != ref["results"][key][name]["auroc_120s"]:
            raise ValueError(f"{key}/{name} does not reproduce avisos.json")
    active = {r: confirmed(change, ids) >= cuts[:, k] for k, r in enumerate(RATES)}
    for r, a in active.items():
        got, old = evaluate(a, t, ids)[0], ref["results"][key]["change"][str(r)]
        if (got["detected"], got["false_alarms"]) != (old["detected"], old["false_alarms"]):
            raise ValueError(f"{key}/{r} does not reproduce avisos.json")
    rows = {}
    grid = np.linspace(0, 1, 201)
    for h in HORIZONS:
        y = t <= h
        fpr, tpr, _ = roc_curve(y, level, drop_intermediate=False)
        rows[f"{h}/{key}"] = dict(
            n=predictors(frame, key).shape[1], auc=round(float(roc_auc_score(y, level)), 3),
            ic=interval(y, level, ids),
            tpr=tpr[np.searchsorted(fpr, grid, side="right") - 1].round(5).tolist(),
            # Share of windows where the personal change rule is active. Not a cutoff on this curve.
            points={str(r): dict(fpr=round(float(a[~y].mean()), 6), tpr=round(float(a[y].mean()), 6))
                    for r, a in active.items()})
    return rows, level, change


def generate(archive, jobs):
    raw = SOURCE.read_bytes()
    ref = json.loads(raw)
    frame, _ = cohort(archive)
    ids, t = frame.id.to_numpy(), frame.tts.to_numpy()
    rows = {}
    # The solver releases the lock, so the profiles share one small thread pool.
    done = Parallel(n_jobs=jobs, prefer="threads")(delayed(profile)(frame, k, ref, t, ids, 1) for k in PROFILES)
    for part, _, _ in done:
        rows.update(part)
    _, level, change = done[PROFILES.index("C")]
    return dict(schema=2, sourceHash=hashlib.sha256(raw.replace(b"\r\n", b"\n")).hexdigest(),
                horizons=HORIZONS, windows=len(t), before=[int((t <= h).sum()) for h in HORIZONS],
                rows=rows, **clouds(frame, level, change, t, ids))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args()
    data = generate(args.archive, args.jobs)
    with NamedTemporaryFile("w", dir=OUT.parent, encoding="utf-8", delete=False) as tmp:
        json.dump(data, tmp, allow_nan=False, separators=(",", ":"))
        tmp.write("\n")
    os.replace(tmp.name, OUT)
    print("OK", OUT.name)
