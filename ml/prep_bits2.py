"""BITS-2 (caídas y actividades diarias con reloj inteligente) -> resumen por ensayo para calibrar el detector de caídas
del nivel 3 con datos reales.

Cada CSV mezcla sensores en filas (columna 6: acc = aceleración lineal, acg = con gravedad, gyro, mgm) en m/s².
Las marcas de tiempo vienen redondeadas (formato 2.92E+12), así que solo se usan el orden y la magnitud: pico del
movimiento dinámico |‖a‖/g − 1| (lo mismo que 'motion' en features.js) y, tras el pico, si se queda quieto.
Salida: ml/data/processed/bits2_resumen.csv (kind fall/adl, user, trial, peak_g, n, still_after).
Uso: .venv/Scripts/python ml/prep_bits2.py
"""
from pathlib import Path

import numpy as np
import pandas as pd

RAW = Path("ml/data/raw/bits2/Dataset")
G = 9.81
rows = []
for f in sorted(RAW.glob("*/user*/*.csv")):
    x = pd.read_csv(f, header=0, names=["t", "x", "y", "z", "a", "s"], dtype=str)
    for c in "xyz":
        x[c] = pd.to_numeric(x[c], errors="coerce")
    g = x[x.s == "acg"].dropna(subset=["x", "y", "z"])
    if len(g) < 5:
        continue
    dyn = np.abs(np.sqrt(g.x ** 2 + g.y ** 2 + g.z ** 2).to_numpy() / G - 1)
    k = int(np.argmax(dyn))
    tail = dyn[k + max(3, (len(dyn) - k) // 4):]
    rows.append({"kind": f.parent.parent.name, "user": f.parent.name, "trial": f.stem, "n": len(g),
                 "peak_g": round(float(dyn.max()), 3), "p95_g": round(float(np.percentile(dyn, 95)), 3),
                 "still_after": round(float(np.median(tail)), 3) if len(tail) >= 5 else np.nan})
R = pd.DataFrame(rows)
R.to_csv("ml/data/processed/bits2_resumen.csv", index=False)
print(R.groupby("kind")[["peak_g", "still_after"]].describe().T.round(2))
