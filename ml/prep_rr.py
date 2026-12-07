"""RR Interval Time Series from Healthy Subjects (PhysioNet, Holter 24 h, ODC-By) -> pulso por segundo.

Sirve para medir FALSAS ALARMAS POR HORA en gente sana durante un día normal (incluida la noche). No trae
acelerómetro ni postura: se evalúa en dos supuestos (quieta de pie = cota pesimista; sentada = realista).
Solo adultos (≥ 18 años según patient-info.csv). Limpieza: RR de 300-2000 ms y sin saltos > 25 % respecto a la
mediana local (latidos ectópicos o artefactos).
Salida: ml/data/processed/rr/<id>.csv con t, hr.
Uso: .venv/Scripts/python ml/prep_rr.py
"""
from pathlib import Path

import numpy as np
import pandas as pd

RAW = Path("ml/data/raw/rr_healthy/rr-interval-time-series-from-healthy-subjects-1.0.0")
OUT = Path("ml/data/processed/rr"); OUT.mkdir(parents=True, exist_ok=True)

info = pd.read_csv(RAW / "patient-info.csv")
info.columns = ["file", "age", "sex"]
adults = info[pd.to_numeric(info.age, errors="coerce") >= 18]
rows = []
for _, r in adults.iterrows():
    f = RAW / f"{int(r.file):03d}.txt"
    if not f.exists():
        f = RAW / f"{int(r.file)}.txt"
    if not f.exists():
        continue
    rr = pd.to_numeric(pd.read_csv(f, header=None)[0], errors="coerce").to_numpy(float)
    t_beat = np.cumsum(np.nan_to_num(rr)) / 1000.0                 # el tiempo avanza aunque el latido sea malo
    med = pd.Series(rr).rolling(21, center=True, min_periods=5).median().to_numpy()
    ok = (rr >= 300) & (rr <= 2000) & (np.abs(rr - med) <= 0.25 * med)
    n = int(t_beat[-1])
    idx = t_beat[ok].astype(int); idx = idx[idx < n]
    hr_b = 60000.0 / rr[ok][: len(idx)]
    s = np.bincount(idx, weights=hr_b, minlength=n); c = np.bincount(idx, minlength=n)
    hr = np.where(c > 0, s / np.maximum(c, 1), np.nan)
    hr = pd.Series(hr).interpolate(limit=5).to_numpy()
    pd.DataFrame({"t": np.arange(n), "hr": np.round(hr, 1)}).to_csv(OUT / f"{f.stem}.csv", index=False)
    rows.append({"id": f.stem, "age": r.age, "sex": r.sex, "hours": round(n / 3600, 1),
                 "valid": round(float(np.mean(np.isfinite(hr))), 3), "hr_median": round(float(np.nanmedian(hr)), 1)})
    print(rows[-1], flush=True)
pd.DataFrame(rows).to_csv(OUT / "_resumen.csv", index=False)
print("Listo:", len(rows), "adultos,", round(sum(r["hours"] for r in rows)), "horas")
