"""Etiqueta los tilt tests (síncope sí/no y segundo del síncope) a partir de la señal, porque los ficheros públicos no
traen la etiqueta. Criterio inspirado en el del artículo (caída de la sistólica y/o del pulso), adaptado a que la presión
de muchos ficheros no está calibrada (offset desconocido): la caída de tensión se mide en unidades de la presión de
pulso basal (invariante a escala y offset): (PAS_ref − PAS) / (PAS_base − PAD_base).

v3 (tras revisar tilt_ejemplos.png: la v1 confundía latidos perdidos y huecos de la presión con síncopes; la v2, en
unidades de presión de pulso, no veía síncopes claros porque en los ficheros sin calibrar esa unidad sale inflada):
  - pulso y sistólica suavizados con mediana móvil de 15 s (un latido perdido no cuenta);
  - referencia móvil: máximo de la mediana de 60 s en los 5 min previos (excluyendo los últimos 30 s);
  - caída RELATIVA de la sistólica (PASref − PAS)/PASref (exacta en mmHg; aproximada si el offset no es 0);
  - positivo si durante ≥10 s seguidos, en inclinación (desde 2 min tras inclinar hasta 50 min):
        (caída ≥ 35 % y pulso ≤ 90 % ref)  o  caída ≥ 50 %  o  (pulso ≤ 60 % ref y caída ≥ 20 %)
  - calidad: se ignora un instante si en ±60 s falta >30 % del pulso; y se EXCLUYE el registro (calidad_ok = 0) si
    más del 10 % de los segundos el pulso se aparta >15 lpm de su mediana de 60 s (señal ruidosa, p. ej. 061-1952).
Son etiquetas conservadoras: los positivos son de alta confianza; algún negativo puede ser un síncope no visto.
Salida: ml/data/processed/tilt/_labels.csv y figura ml/reports/tilt_ejemplos.png (8 positivos y 4 negativos al azar).
"""
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

D = Path("ml/data/processed/tilt")
REP = Path("ml/reports"); REP.mkdir(parents=True, exist_ok=True)
TILT_UP, TILT_DOWN, SUSTAIN = 300, 3000, 10
DROP, HR_FRAC, DROP_ALONE, HR_ALONE, DROP_MIN, NOISE_MAX = 0.35, 0.90, 0.50, 0.60, 0.20, 0.10


def roll(a, w, fn="median", mp=None):
    r = pd.Series(a).rolling(w, center=True, min_periods=mp or max(3, w // 3))
    return (r.median() if fn == "median" else r.max()).to_numpy()


def label_one(x):
    raw = x.hr.to_numpy()
    hr = roll(raw, 15)
    sbp = roll(x.sbp.to_numpy(), 15)
    n = len(x)
    hr_b = np.nanmedian(hr[60:290])
    hr60, sbp60 = roll(hr, 60), roll(sbp, 60)
    noise = float(np.nanmean(np.abs(raw[60:TILT_DOWN] - hr60[60:TILT_DOWN]) > 15))
    miss = pd.Series(~np.isfinite(raw)).rolling(121, center=True, min_periods=1).mean().to_numpy()
    run, onset, why, peak = 0, None, "", 0.0
    for t in range(TILT_UP + 120, min(TILT_DOWN, n)):
        lo, hi = max(TILT_UP, t - 300), t - 30
        if miss[t] > 0.3 or not np.isfinite(hr60[lo:hi]).any():
            run = 0; continue
        hf = hr[t] / np.nanmax(hr60[lo:hi])
        sref = np.nanmax(sbp60[lo:hi])
        dr = (sref - sbp[t]) / sref
        hit = (dr >= DROP and hf <= HR_FRAC) or dr >= DROP_ALONE or (hf <= HR_ALONE and dr >= DROP_MIN)
        run = run + 1 if hit else 0
        if run >= SUSTAIN:
            onset = t - SUSTAIN + 1
            why = "tension+pulso" if hf <= HR_FRAC else "tension"
            peak = dr
            break
    return hr, sbp, onset, why, hr_b, noise, peak


labels, series = [], {}
for f in sorted(D.glob("[0-9]*.csv")):
    x = pd.read_csv(f)
    hr, sbp, onset, why, hr_b, noise, drop = label_one(x)
    labels.append({"id": f.stem, "calidad_ok": int(noise <= NOISE_MAX), "ruido": round(noise, 3),
                   "positive": int(onset is not None), "t_syncope": onset,
                   "min_desde_inclinacion": None if onset is None else round((onset - TILT_UP) / 60, 1),
                   "criterio": why, "caida_sbp": round(drop, 2), "hr_base": round(hr_b, 1),
                   "valid_hr": round(float(np.mean(np.isfinite(x.hr))), 3)})
    series[f.stem] = (x.t.to_numpy(), hr, sbp, onset)

L = pd.DataFrame(labels)
L.to_csv(D / "_labels.csv", index=False)
print(f"{len(L)} registros · excluidos por ruido {int((L.calidad_ok == 0).sum())}")
L = L[L.calidad_ok == 1]
pos = L[L.positive == 1]
print(f"{len(L)} válidos · positivos {len(pos)} ({len(pos)/len(L):.0%}) · negativos {len(L) - len(pos)}")
print("minutos desde la inclinación hasta el síncope (mediana, IQR):",
      pos.min_desde_inclinacion.median(), pos.min_desde_inclinacion.quantile([.25, .75]).tolist())
print(pos.criterio.value_counts().to_dict())
print("antes / después de la nitroglicerina (30 min):", int((pos.min_desde_inclinacion < 30).sum()), "/",
      int((pos.min_desde_inclinacion >= 30).sum()))

# figura de comprobación: 8 positivos y 4 negativos al azar (semilla fija)
rng = np.random.default_rng(7)
ids = list(rng.choice(pos.id, min(8, len(pos)), replace=False)) + \
      list(rng.choice(L[L.positive == 0].id, min(4, (L.positive == 0).sum()), replace=False))
fig, axs = plt.subplots(len(ids), 1, figsize=(11, 1.7 * len(ids)), sharex=True)
for ax, i in zip(axs, ids):
    t, hr, sbp, on = series[i]
    ax.plot(t / 60, hr, color="#c0392b", lw=.8)
    ax2 = ax.twinx(); ax2.plot(t / 60, sbp, color="#2c3e50", lw=.6, alpha=.6); ax2.set_yticks([])
    ax.axvspan(TILT_UP / 60, TILT_DOWN / 60, color="#f1c40f", alpha=.08)
    ax.axvline(35, color="#8e44ad", ls=":", lw=.8)
    if on is not None:
        ax.axvline(on / 60, color="k", ls="--"); ax.set_title(f"{i} · síncope a los {on/60:.1f} min", fontsize=8)
    else:
        ax.set_title(f"{i} · sin síncope", fontsize=8)
    ax.set_ylim(30, 160)
axs[-1].set_xlabel("minutos (rojo = pulso; gris = sistólica; amarillo = inclinado; morado = nitroglicerina; negro = síncope)")
fig.tight_layout(); fig.savefig(REP / "tilt_ejemplos.png", dpi=100)
print("figura:", REP / "tilt_ejemplos.png")
