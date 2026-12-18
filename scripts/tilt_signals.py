"""Causal 10-second summaries for the offline PulseKin tilt experiment.

Run from the repo root. Keep the private waveform cache under ignored ml_v2/data.
The detector fixes calibration from the supine prefix, then uses a bounded right
context. A pulse is released only after the next peak is confirmed.
"""
import argparse
import hashlib
import io
import os
import re
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from scipy.signal import butter, find_peaks, sosfilt

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "ml_v2/data"
ARCHIVE = ROOT.parent / "data_raw/tilt_v2_2026-12-17/tilt_v2.zip"
LABELS = DATA / "processed/tilt/_labels.csv"
CACHE = DATA / "research/tilt_bins_v2.csv"
FS, STEP, START, STOP = 200, 10, 480, 3000
GUARD = FS // 2
BASE = slice(60 * FS, 290 * FS)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def read_record(archive, name):
    with zipfile.ZipFile(archive) as z:
        raw = z.read(name).decode("latin-1")
    lines = raw.split("\n", 8)[:8]
    hdr = next(i for i, line in enumerate(lines) if line.strip().lower().startswith("pressure"))
    m = re.search(r"P = ([\d.]+)\*p ([+-]) ([\d.]+)", "\n".join(lines))
    a, b = (float(m[1]), float(m[3]) * (1 if m[2] == "+" else -1)) if m else (1., 0.)
    df = pd.read_csv(io.StringIO(raw), sep="\t", skiprows=hdr + 1, header=None,
                     names=["p", "e1", "e2"], nrows=FS * STOP + 2)
    df = df.apply(pd.to_numeric, errors="coerce").dropna()
    return df.p.to_numpy(float) * a + b, df.e1.to_numpy(float)


def peaks(x, **kwargs):
    # No scipy distance pruning (a future, taller peak can suppress a past one).
    candidates = find_peaks(x, wlen=2 * GUARD + 1, plateau_size=(1, 10), **kwargs)[0]
    accepted = []
    for k in candidates:
        if k + GUARD >= len(x):
            break
        if not accepted or k - accepted[-1] >= int(.33 * FS):
            accepted.append(k)
    return np.asarray(accepted, dtype=int)


def bins(p, ecg):
    """No clock, label, event metadata or recording length as a predictor."""
    if len(p) < START * FS or len(p) != len(ecg):
        raise ValueError("Invalid source length")
    y = sosfilt(butter(3, 8, fs=FS, output="sos"), p)
    span = np.ptp(np.percentile(y[BASE], [5, 95]))
    pk = peaks(y, prominence=max(.18 * span, 1e-6))
    if len(pk) < 10:
        raise ValueError("Insufficient calibration beats")
    r_signal = sosfilt(butter(3, [5, 25], btype="bandpass", fs=FS, output="sos"), ecg)
    if abs(r_signal[BASE].min()) > abs(r_signal[BASE].max()):
        r_signal *= -1
    r = peaks(r_signal, height=np.percentile(r_signal[BASE], 98) * .45)
    # The previous and next trough bound a complete pulse.
    valleys = np.array([a + np.argmin(y[a:b]) for a, b in zip(pk, pk[1:])])
    a, b, top = valleys[:-1], valleys[1:], pk[1:-1]
    ibi = np.diff(pk)[:-1] / FS
    amp = np.maximum(y[top] - y[a], 1e-8)
    dur = b - a
    ind = np.arange(a[0], b[-1])
    owner = np.repeat(np.arange(len(a)), dur)
    pulse = (y[ind] - y[a[owner]]) / amp[owner]
    cut = a - a[0]
    foot = np.minimum.reduceat(np.where(pulse >= .1, ind, len(p)), cut)
    foot = np.minimum(foot, top)
    width = np.add.reduceat((pulse >= .5).astype(float), cut) / FS
    shape = np.add.reduceat(pulse, cut) / dur
    slope = np.maximum.reduceat(np.diff(pulse, append=0.), cut) * FS
    arrival = np.full(len(a), np.nan)
    if len(r):
        j = np.searchsorted(r, foot) - 1
        delay = (foot - r[j]) / FS
        valid = (j >= 0) & (delay >= .06) & (delay <= .45)
        arrival[valid] = delay[valid]
    med = pd.Series(ibi).rolling(9, min_periods=3).median().to_numpy()
    clean = (ibi > .3) & (ibi < 2) & (abs(ibi - med) < .25 * med)
    # [T-10,T) contains only pulses whose full context was available before T.
    end = ((pk[2:] + GUARD) // (STEP * FS) + 1) * STEP
    beats = pd.DataFrame(dict(
        a_hr=60 / ibi, b_dibi=abs(np.diff(ibi, prepend=np.nan)),
        b_amp=amp, b_rise=(top - foot) / FS, b_w50=width, b_shape=shape,
        b_area=shape * dur / FS, b_slope=slope, c_pat=arrival,
        d_sys=y[top], d_dia=y[a], d_map=y[a] + shape * amp,
    ), index=end).loc[clean]
    groups = beats.groupby(level=0)
    out = groups.median()
    out["b_hr_sd"] = groups.a_hr.std()
    out["b_amp_cv"] = groups.b_amp.std() / out.b_amp
    out["c_pat_sd"] = groups.c_pat.std()
    out["d_sys_sd"] = groups.d_sys.std()
    return out.reindex(pd.RangeIndex(STEP, len(p) // FS + 1, STEP, name="T"))


def extract(archive, name):
    frame = bins(*read_record(archive, name)).reset_index()
    frame.insert(0, "id", Path(name).stem)
    return frame


def build(archive, jobs):
    # Cache the signals independently of inclusion criteria or timing labels.
    with zipfile.ZipFile(archive) as z:
        names = sorted(n for n in z.namelist() if n.lower().endswith(".txt"))
    frames = Parallel(n_jobs=jobs, prefer="threads", verbose=5)(
        delayed(extract)(archive, name) for name in names)
    data = pd.concat(frames, ignore_index=True)
    if data.id.nunique() != len(names) or data.duplicated(["id", "T"]).any():
        raise ValueError("Duplicate record")
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    tmp = CACHE.with_suffix(".tmp")
    data.to_csv(tmp, index=False)
    os.replace(tmp, CACHE)
    CACHE.with_suffix(".sha256").write_text(
        "\n".join(map(digest, [archive, Path(__file__), CACHE])), encoding="ascii")
    print(f"{len(names)} recordings cached locally")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, default=ARCHIVE)
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args()
    build(args.archive, args.jobs)
