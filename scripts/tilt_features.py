"""Features available at the time of each decision, relative to each person's past."""
import numpy as np
import pandas as pd

from tilt_signals import ARCHIVE, CACHE, LABELS, START, STEP, STOP, digest
import tilt_signals
from pathlib import Path


def features(frame):
    # This function receives one person's unlabelled 10-second signal summaries.
    x = frame.set_index("T").drop(columns="id").copy()
    if not x.index.equals(pd.RangeIndex(STEP, x.index[-1] + STEP, STEP)):
        raise ValueError("Non-contiguous bins")
    ref = x.loc[70:290].median()
    for col in ["d_sys", "d_map", "d_dia", "d_sys_sd"]:
        x[col] /= ref.b_amp
    x["b_amp"] /= ref.b_amp
    x["b_flow"] = x.b_amp * x.a_hr
    x["b_power"] = x.b_area * x.b_amp * x.a_hr
    x["d_ratio"] = x.a_hr / x.d_sys
    # Change features use the same units across people, with finite limits on
    # isolated spikes. No backwards fill or interpolation from future samples.
    ref = x.loc[70:290].median().replace(0, np.nan)
    x = (x / ref).clip(.1, 4.).ffill(limit=2)
    upright = x.loc[360:470].median()
    x = x.loc[310:]
    short = x.rolling(3, min_periods=2).median()
    recent = x.rolling(6, min_periods=3).median()
    past = short.shift(3).rolling(24, min_periods=4)
    center = past.median()
    spread = (past.quantile(.75) - past.quantile(.25)).clip(lower=.035)
    values = {
        "base": short,
        "upright": short - upright,
        "d30": short - short.shift(3),
        "d90": short - recent.shift(8),
        "d180": short - center,
        "drop": short - past.max(),
        "rise": short - past.min(),
        "z": ((short - center) / spread).clip(-5., 5.),
        "sd": x.rolling(6, min_periods=3).std(),
        "fast": x - recent.shift(1),
        "slow": recent - upright,
    }
    result = pd.concat([v.add_suffix("_" + k) for k, v in values.items()], axis=1)
    result["a_rate"] = short.a_hr * ref.a_hr
    return result.loc[START:]


def cohort(archive=ARCHIVE):
    hashes = CACHE.with_suffix(".sha256").read_text(encoding="ascii").splitlines()
    if hashes != [digest(p) for p in (archive, Path(tilt_signals.__file__), CACHE)]:
        raise ValueError("Signal cache out of date. Rerun tilt_signals.py.")
    labels = pd.read_csv(LABELS)
    bins = pd.read_csv(CACHE)
    if labels.id.duplicated().any() or set(bins.id) != set(labels.id):
        raise ValueError("Unmatched or duplicate records")
    if not labels.positive.isin([0, 1]).all() or not labels.positive.eq(labels.syncope_excel).all():
        raise ValueError("Outcomes disagree with the source")
    data = []
    grouped = bins.groupby("id")
    for row in labels.query("calidad_ok == 1").sort_values("id").itertuples():
        event = float(row.t_syncope) if row.positive else np.inf
        end = int(event) if row.positive else STOP
        if end <= START:
            continue
        x = features(grouped.get_group(row.id)).loc[:end-1].copy()
        if not x.index.equals(pd.RangeIndex(START, end, STEP)):
            raise ValueError("Missing decisions")
        x["id"] = row.id
        x["tts"] = event - x.index.to_numpy()
        data.append(x.reset_index())
    return pd.concat(data, ignore_index=True), labels
