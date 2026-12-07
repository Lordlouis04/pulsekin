"""Tilt test de Nova Gorica (Klemenc et al., Front. Neuroinform. 2026) -> pulso y tensión por segundo.

Cada fichero: cabecera ':fecha, Colin V3.0 scaled [P = a*p + b]', columnas pressure / ECG1 / ECG2 a 200 Hz, ~55 min.
Protocolo (artículo): 0-5 min tumbado (estabilización), 5-35 min inclinado 65° (pasiva), nitroglicerina al final de la
pasiva, 35-50 min inclinado (provocada), 50-55 min tumbado (final).

El pulso se saca de los picos sistólicos de la onda de presión (más limpia que el ECG) y se comprueba con el ECG.
Salida: ml/data/processed/tilt/<id>.csv con t, hr, sbp, dbp, (mmHg si la cabecera trae calibración) y un resumen.
Uso: .venv/Scripts/python ml/prep_tilt.py
"""
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.signal import butter, filtfilt, find_peaks

FS = 200
RAW = Path("ml/data/raw/tilt_novagorica")
OUT = Path("ml/data/processed/tilt")
OUT.mkdir(parents=True, exist_ok=True)


def beats_from_pressure(p):
    b, a = butter(3, 8 / (FS / 2), "low")
    pf = filtfilt(b, a, p)
    span = np.percentile(pf, 95) - np.percentile(pf, 5)
    peaks, _ = find_peaks(pf, distance=int(0.33 * FS), prominence=max(span * 0.25, 1e-6))
    return pf, peaks


def beats_from_ecg(e):
    b, a = butter(3, [5 / (FS / 2), 25 / (FS / 2)], "band")
    ef = filtfilt(b, a, e)
    if abs(ef.min()) > abs(ef.max()):
        ef = -ef
    peaks, _ = find_peaks(ef, distance=int(0.33 * FS), height=np.percentile(ef, 98) * 0.45)
    return peaks


def per_second(times, values, n_sec):
    out = np.full(n_sec, np.nan)
    idx = times.astype(int)
    for s in range(n_sec):
        v = values[idx == s]
        if len(v):
            out[s] = np.median(v)
    return pd.Series(out).interpolate(limit=5).to_numpy()


rows = []
for f in sorted(RAW.glob("*.txt")):
    with f.open(encoding="latin-1") as fh:
        first = [fh.readline() for _ in range(8)]
    head = "".join(first)
    hdr_line = next(i for i, l in enumerate(first) if l.strip().lower().startswith("pressure"))
    m = re.search(r"P = ([\d.]+)\*p ([+-]) ([\d.]+)", head)
    a, b = (float(m.group(1)), float(m.group(3)) * (1 if m.group(2) == "+" else -1)) if m else (1.0, 0.0)
    calibrated = not (a == 1.0 and b == 0.0)
    df = pd.read_csv(f, sep="\t", skiprows=hdr_line + 1, header=None, names=["p", "e1", "e2"], encoding="latin-1", engine="c")
    df = df.apply(pd.to_numeric, errors="coerce").dropna()
    if len(df) < FS * 120:
        rows.append({"id": f.stem, "minutes": len(df) / FS / 60, "ok": False})
        continue
    p = df["p"].to_numpy() * a + b
    pf, pk = beats_from_pressure(p)
    tb = pk / FS
    rr = np.diff(tb)
    hr_beat = 60 / rr
    good = (hr_beat > 25) & (hr_beat < 200)
    n_sec = int(len(df) / FS)
    hr = per_second(tb[1:][good], hr_beat[good], n_sec)
    sbp = per_second(tb, pf[pk], n_sec)
    # diastólica: mínimo entre latidos
    troughs = np.array([pk[i] + np.argmin(pf[pk[i]:pk[i + 1]]) for i in range(len(pk) - 1)])
    dbp = per_second(troughs / FS, pf[troughs], n_sec)
    # control con ECG: pulso por ECG en los primeros 5 min
    ek = beats_from_ecg(df["e1"].to_numpy()[: FS * 300])
    hr_ecg = 60 * FS / np.median(np.diff(ek)) if len(ek) > 10 else np.nan
    pd.DataFrame({"t": np.arange(n_sec), "hr": np.round(hr, 1), "sbp": np.round(sbp, 1), "dbp": np.round(dbp, 1)}).to_csv(OUT / f"{f.stem}.csv", index=False)
    rows.append({"id": f.stem, "minutes": round(n_sec / 60, 1), "ok": True, "calibrated": calibrated,
                 "hr_base": round(np.nanmedian(hr[:300]), 1), "hr_ecg_base": round(hr_ecg, 1),
                 "sbp_base": round(np.nanmedian(sbp[:300]), 1)})
    print(f.stem, rows[-1], flush=True)

pd.DataFrame(rows).to_csv(OUT / "_resumen.csv", index=False)
print("Listo:", len(rows), "ficheros")
