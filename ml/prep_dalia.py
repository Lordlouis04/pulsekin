"""PPG-DaLiA (Reiss et al. 2019, CC BY 4.0) -> pulso y movimiento por segundo, como los daría una pulsera.

Cada S*.pkl trae: label = pulso de referencia (ECG de pecho) en ventanas de 8 s cada 2 s, activity (4 Hz) y la
señal de muñeca (Empatica E4): ACC a 32 Hz en unidades de 1/64 g.
Los .pkl se leen con un Unpickler RESTRINGIDO (solo numpy y tipos básicos): un pickle descargado podría ejecutar código.
Salida: ml/data/processed/dalia/S<n>.csv con t, hr, motion (g), activity, upright.
Uso: .venv/Scripts/python ml/prep_dalia.py
"""
import pickle
from pathlib import Path

import numpy as np
import pandas as pd

RAW = Path("ml/data/raw/ppg_dalia/PPG_FieldStudy")
OUT = Path("ml/data/processed/dalia")
OUT.mkdir(parents=True, exist_ok=True)

ALLOWED = {("numpy.core.multiarray", "_reconstruct"), ("numpy._core.multiarray", "_reconstruct"),
           ("numpy", "ndarray"), ("numpy", "dtype"), ("numpy.core.multiarray", "scalar"), ("numpy._core.multiarray", "scalar")}


class SafeUnpickler(pickle.Unpickler):
    def find_class(self, module, name):
        if (module, name) in ALLOWED:
            mod = __import__(module, fromlist=[name])
            return getattr(mod, name)
        raise pickle.UnpicklingError(f"bloqueado: {module}.{name}")


ACT = {0: "transicion", 1: "sentado", 2: "escaleras", 3: "futbolin", 4: "bici", 5: "conducir", 6: "comer", 7: "caminar", 8: "trabajar"}
UPRIGHT = {2, 3, 7}

for d in sorted(RAW.glob("S*"), key=lambda p: int(p.name[1:])):
    pk = d / f"{d.name}.pkl"
    if not pk.exists():
        continue
    with pk.open("rb") as fh:
        data = SafeUnpickler(fh, encoding="latin1").load()
    hr_w = np.asarray(data["label"]).ravel()                      # una ventana cada 2 s, centrada en 2k+4 s
    t_hr = np.arange(len(hr_w)) * 2 + 4
    acc = np.asarray(data["signal"]["wrist"]["ACC"])               # ya viene en g en el .pkl
    act = np.asarray(data["activity"]).ravel()                    # 4 Hz
    n = int(min(len(acc) / 32, len(act) / 4, t_hr[-1]))
    t = np.arange(n)
    hr = np.interp(t, t_hr, hr_w)
    mag = np.linalg.norm(acc[: n * 32], axis=1).reshape(n, 32)
    motion = np.abs(mag - 1.0).mean(axis=1)                       # |a| sin gravedad, media por segundo
    a = act[: n * 4].reshape(n, 4)[:, 0].astype(int)
    pd.DataFrame({"t": t, "hr": hr.round(1), "motion": motion.round(4), "activity": [ACT.get(x, "?") for x in a],
                  "upright": [int(x in UPRIGHT) for x in a]}).to_csv(OUT / f"{d.name}.csv", index=False)
    print(d.name, n, "s", f"hr {np.median(hr):.0f}", f"motion caminando {np.median(motion[a == 7]) if (a == 7).any() else float('nan'):.3f}", flush=True)
print("Listo")
