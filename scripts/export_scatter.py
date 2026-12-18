"""Generate two aggregate plots for the corrected watch cohort. Run locally."""
import json
import os
from tempfile import NamedTemporaryFile

os.environ.setdefault("OMP_NUM_THREADS", "3")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import numpy as np
import pandas as pd
from sklearn.manifold import TSNE
from sklearn.preprocessing import StandardScaler

from export_world import REPO, TARGET, build, check

OUT = TARGET.with_name("dispersion.json")
ROOT = REPO / "ml_v2/data/processed"
GRID = 48


def bins(xy, times):
    # Publish only grid positions and counts. No record keys or patient traces.
    x, y = np.floor(np.clip(xy, 0, 1) * (GRID - 1) + .5).astype(int).T
    cells, idx = np.unique(y * GRID + x, return_inverse=True)
    counts = [np.bincount(idx, weights=w).astype(int)
              for w in [np.ones(len(times)), *(times <= h for h in (60, 120, 300))]]
    return np.column_stack([cells % GRID, cells // GRID, *counts]).tolist()


def generate(summary):
    check(summary == json.loads(TARGET.read_bytes()), "Actualiza resultados.json primero")
    # Only use a trusted cache created by watch_experiment.py.
    df = pd.read_pickle(ROOT / "tilt_beats/_features_watch_v1.pkl")
    labels = pd.read_csv(ROOT / "tilt/_labels.csv")
    ends = {r.id: int(r.t_syncope) if r.positive else 3000
            for r in labels[labels.calidad_ok == 1].itertuples()}
    check(list(zip(df.id, df["T"])) == [(p, t) for p in sorted(ends) for t in range(480, ends[p], 10)],
          "Las etiquetas y la caché difieren")
    pos = df.id.isin(labels[labels.positive == 1].id)
    times = df.tts.to_numpy()
    watch = summary["watch"]
    check(len(df) == watch["ventanas"] and df.id.nunique() == watch["personas"]
          and df.id[pos].nunique() == watch["con_sincope"]
          and np.allclose(times, np.where(pos, df.id.map(ends) - df["T"], np.inf)),
          "Cohorte incompatible")
    features = df[[c for c in df if c.startswith(("a_", "b_"))]].replace([np.inf, -np.inf], np.nan)
    check(features.shape[1] == watch["rows"]["60/B"]["n"] and features.notna().any().all(),
          "Revisar las variables de B")
    # Labels and times never enter the embedding. All horizons share the same positions.
    x = StandardScaler().fit_transform(features.fillna(features.median()))
    embedding = TSNE(n_components=2, init="pca", learning_rate="auto", perplexity=30,
                     max_iter=1000, random_state=17).fit_transform(x)
    embedding = (embedding - embedding.min(axis=0)) / np.ptp(embedding, axis=0)
    pairs = features[["a_rbase", "b_amp_rel"]].to_numpy()
    valid = np.isfinite(pairs).all(axis=1)
    bounds = [[0, float(np.ceil(max(1, hi) * 2) / 2)] for hi in pairs[valid].max(axis=0)]
    check((pairs[valid] >= 0).all(), "Revisar escala de las señales")
    return dict(schema=1, report=summary["hashes"][summary["source"]], grid=GRID,
                tsne=bins(embedding, times), signals=bins(pairs[valid] / np.array(bounds)[:, 1], times[valid]),
                bounds=bounds, missing=int((~valid).sum()))


if __name__ == "__main__":
    data = generate(build("ml_v2"))
    with NamedTemporaryFile("w", dir=OUT.parent, encoding="utf-8", delete=False) as f:
        json.dump(data, f, allow_nan=False, separators=(",", ":"))
    os.replace(f.name, OUT)
    print("OK", OUT, len(data["tsne"]), len(data["signals"]))
