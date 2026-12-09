"""Experimento HRV (paso 1): latidos del tilt test de Nova Gorica, uno a uno, leídos directamente del zip.

Para cada registro guarda, por latido detectado en la onda de presión (la señal más parecida al PPG de un reloj):
  t      instante del pico sistólico (s)
  ibi    intervalo con el latido anterior (s)  → variabilidad del pulso (PRV, lo que da un Galaxy Watch como IBI)
  amp    amplitud del pulso = sistólica − diastólica previa (unidades del fichero; se usa siempre relativa a la
         línea base de cada persona, así no importa que muchos ficheros no estén calibrados) → aproxima la amplitud
         del PPG, que cae cuando cae la tensión
  sys    sistólica del latido (misma unidad)
  ok     1 si el latido es limpio (ibi 0,3-2 s y <25 % de diferencia con la mediana de sus 9 vecinos)
y por control, los picos R del ECG1 (para comprobar que el IBI de la presión coincide con el RR del ECG).

Salida: ml/data/processed/tilt_beats/<id>.npz  +  _resumen.csv (concordancia presión-ECG por registro).
Uso: .venv/Scripts/python ml/prep_tilt_beats.py
"""
import io
import re
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.signal import butter, filtfilt, find_peaks

FS = 200
ZIP = Path("ml/data/raw/tilt_novagorica/tilt.zip")
OUT = Path("ml/data/processed/tilt_beats")
OUT.mkdir(parents=True, exist_ok=True)


def pressure_beats(p):
    b, a = butter(3, 8 / (FS / 2), "low")
    pf = filtfilt(b, a, p)
    span = np.percentile(pf, 95) - np.percentile(pf, 5)
    pk, _ = find_peaks(pf, distance=int(0.33 * FS), prominence=max(span * 0.25, 1e-6))
    tr = np.array([pk[i] + np.argmin(pf[pk[i]:pk[i + 1]]) for i in range(len(pk) - 1)])
    sys_ = pf[pk[1:]]
    amp = sys_ - pf[tr]                     # sistólica menos el valle que la precede
    t = pk[1:] / FS
    ibi = np.diff(pk) / FS
    # forma de cada pulso (lo que da la onda del PPG): subida, anchura a media altura y área, desde su valle al siguiente
    n = len(t)
    rise, w50, area, foot, mean_ = (np.full(n, np.nan) for _ in range(5))
    for k in range(n):
        a, p = tr[k], pk[k + 1]
        b = tr[k + 1] if k + 1 < len(tr) else min(len(pf), p + (p - a) * 3)
        seg = pf[a:b] - pf[a]
        if amp[k] <= 0 or len(seg) < 5:
            continue
        # pie = donde la subida pasa del 10 % (más estable que el mínimo)
        up = np.flatnonzero(seg[:p - a + 1] >= 0.1 * amp[k])
        f = a + (up[0] if len(up) else 0)
        foot[k] = f / FS
        rise[k] = (p - f) / FS
        w50[k] = np.count_nonzero(seg >= 0.5 * amp[k]) / FS
        area[k] = seg.sum() / FS / amp[k]   # área normalizada por la amplitud (s): forma, no tamaño
        mean_[k] = pf[a:b].mean()           # presión media del latido (MAP)
    return t, ibi, amp, sys_, pf[tr], rise, w50, area, foot, mean_


def ecg_r(e):
    b, a = butter(3, [5 / (FS / 2), 25 / (FS / 2)], "band")
    ef = filtfilt(b, a, e)
    if abs(ef.min()) > abs(ef.max()):
        ef = -ef
    pk, _ = find_peaks(ef, distance=int(0.33 * FS), height=np.percentile(ef, 98) * 0.45)
    return pk / FS


def clean(ibi):
    med = pd.Series(ibi).rolling(9, center=True, min_periods=3).median().to_numpy()
    return ((ibi > 0.3) & (ibi < 2.0) & (np.abs(ibi - med) / med < 0.25)).astype(np.int8)


rows = []
with zipfile.ZipFile(ZIP) as z:
    import sys
    names = sorted(n for n in z.namelist() if n.endswith(".txt"))
    if len(sys.argv) > 1: names = names[:int(sys.argv[1])]          # prueba rápida con los primeros N
    for name in names:
        rid = Path(name).stem
        raw = z.read(name).decode("latin-1")
        first = raw.split("\n", 8)[:8]
        head = "\n".join(first)
        hdr = next(i for i, l in enumerate(first) if l.strip().lower().startswith("pressure"))
        m = re.search(r"P = ([\d.]+)\*p ([+-]) ([\d.]+)", head)
        a, b = (float(m.group(1)), float(m.group(3)) * (1 if m.group(2) == "+" else -1)) if m else (1.0, 0.0)
        df = pd.read_csv(io.StringIO(raw), sep="\t", skiprows=hdr + 1, header=None, names=["p", "e1", "e2"], engine="c")
        df = df.apply(pd.to_numeric, errors="coerce").dropna()
        if len(df) < FS * 120:
            continue
        t, ibi, amp, sys_, dia, rise, w50, area, foot, map_ = pressure_beats(df["p"].to_numpy() * a + b)
        ok = clean(ibi)
        r = ecg_r(df["e1"].to_numpy())
        # tiempo de tránsito del pulso (PTT): pico R del ECG → pie de la onda. Es lo que usa un reloj con ECG + PPG
        # para estimar la tensión sin manguito. Válido entre 80 y 450 ms.
        jr = np.searchsorted(r, foot) - 1
        ptt = np.where(jr >= 0, foot - r[np.clip(jr, 0, len(r) - 1)], np.nan)
        ptt[(ptt < 0.08) | (ptt > 0.45)] = np.nan
        # concordancia: para cada latido limpio de la presión, RR del ECG más cercano en el tiempo
        rr = np.diff(r); tr = r[1:]
        j = np.clip(np.searchsorted(tr, t), 1, len(tr) - 1)
        rr_near = np.where(np.abs(tr[j] - t) < np.abs(tr[j - 1] - t), rr[j], rr[j - 1])
        diff_ms = np.abs(ibi - rr_near)[ok == 1] * 1000
        np.savez_compressed(OUT / f"{rid}.npz", t=t.astype(np.float32), ibi=ibi.astype(np.float32),
                            amp=amp.astype(np.float32), sys=sys_.astype(np.float32), ok=ok, ecg_r=r.astype(np.float32),
                            dia=dia.astype(np.float32), map=map_.astype(np.float32), rise=rise.astype(np.float32),
                            w50=w50.astype(np.float32), area=area.astype(np.float32), ptt=ptt.astype(np.float32))
        rows.append({"id": rid, "beats": len(t), "ok_frac": round(ok.mean(), 3),
                     "ibi_vs_ecg_ms_mediana": round(float(np.median(diff_ms)), 1),
                     "concuerda_20ms": round(float(np.mean(diff_ms < 20)), 3),
                     "ptt_ok": round(float(np.mean(np.isfinite(ptt))), 3), "ptt_ms_med": round(float(np.nanmedian(ptt)) * 1000, 1)})
        print(rows[-1], flush=True)

pd.DataFrame(rows).to_csv(OUT / "_resumen.csv", index=False)
print("Listo:", len(rows), "registros")
