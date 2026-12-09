"""Experimento «reloj del futuro»: ¿cuánto mejora la predicción del síncope si el reloj mide más cosas?

PulseKin no está atado a la Mi Band 4: apunta a relojes como el Galaxy Watch (PPG multicanal con intervalos latido a
latido, ECG en el reloj, estimación de tensión sin manguito). Con el tilt test de Nova Gorica (pulso, ECG y presión
continua a 200 Hz, 34 síncopes reales) se reconstruye lo que vería cada generación de reloj y se compara con los
mismos modelos, las mismas etiquetas y la misma validación:

  A  Pulsera básica (Mi Band 4)    pulso a 1 Hz: nivel, tendencias, cambio frente a la línea base
  B  Smartwatch actual (PPG)       A + HRV (IBI) + forma de cada pulso (amplitud, subida, anchura, área)
                                   + frecuencia respiratoria (de la modulación del pulso)
  C  Reloj con ECG + PPG           B + tiempo de tránsito del pulso (PTT, del pico R al pie de la onda): sube cuando
                                   baja la tensión; es la base de la tensión sin manguito
  D  Tensión continua sin manguito B/C + sistólica, diastólica y media latido a latido, con tendencias. Hoy ningún
     (futuro)                      reloj la da de forma continua. OJO: las etiquetas salen de la caída de la
                                   sistólica, así que D es en parte circular: es un techo, no un resultado limpio.

Todo relativo a la línea base de cada persona (5 min tumbada), como haría un reloj que conoce a su dueño.
Ventanas cada 10 s desde 3 min tras inclinar; etiqueta = síncope en los próximos H s (H = 120 y 300).
Validación cruzada agrupada por persona (5 × 3 repeticiones). Métricas:
  - AUROC por ventana con IC 95 % (bootstrap por persona)
  - Uso real: alarma = probabilidad ≥ umbral 2 ventanas seguidas. Se fija el umbral para ≤ 1 falsa alarma por hora
    (fuera de los 5 min previos a un síncope, en todos los pacientes) y se mide qué % de síncopes se avisan con
    ≥ 30 s de antelación y con cuánta antelación (mediana).
Salida: ml/reports/watch_v1.json, watch_v1.md (tabla), watch_v1.png
Uso: .venv/Scripts/python ml/watch_experiment.py
"""
import json
import sys
sys.stdout.reconfigure(encoding="utf-8")
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.signal import welch
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedGroupKFold
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

BEATS = Path("ml/data/processed/tilt_beats")
LABELS = Path("ml/data/processed/tilt/_labels.csv")
REP = Path("ml/reports")
CACHE = BEATS / "_features_watch_v1.pkl"
TILT_UP, TILT_DOWN = 300, 3000
START, STEP = TILT_UP + 180, 10
BASE = (60, 290)
MIN_LEAD, PRE = 30, 300
FA_PER_H = 1.0
SEEDS = 3
eps = 1e-6
SIG = ["ibi", "amp", "sys", "dia", "map", "rise", "w50", "area", "ptt"]


def per_second(t, v, n):
    """Mediana por segundo de una señal latido a latido, interpolada (huecos ≤ 10 s)."""
    out = np.full(n, np.nan)
    m = np.isfinite(v)
    s = pd.Series(v[m]).groupby(t[m].astype(int)).median()
    s = s[(s.index >= 0) & (s.index < n)]
    out[s.index.to_numpy()] = s.to_numpy()
    return pd.Series(out).interpolate(limit=10, limit_area="inside").to_numpy()


def slope(y):
    x = np.arange(len(y)); m = np.isfinite(y)
    if m.sum() < 10:
        return np.nan
    return np.polyfit(x[m], y[m], 1)[0] * 60


def hrv(ibi_s):
    if len(ibi_s) < 40:
        return dict(rmssd=np.nan, sdnn=np.nan, pnn50=np.nan, sd12=np.nan)
    d = np.diff(ibi_s); sd1 = np.std(d) / np.sqrt(2); sdnn = np.std(ibi_s)
    sd2 = np.sqrt(max(2 * sdnn ** 2 - sd1 ** 2, eps))
    return dict(rmssd=np.sqrt(np.mean(d ** 2)) * 1000, sdnn=sdnn * 1000, pnn50=np.mean(np.abs(d) > 0.05), sd12=sd1 / sd2)


def spectral(t_s, ibi_s):
    """LF/HF (log) y frecuencia respiratoria (resp/min) del tacograma: el pico en 0,1-0,5 Hz es la respiración."""
    if len(ibi_s) < 60:
        return np.nan, np.nan
    grid = np.arange(t_s[0], t_s[-1], 0.25)
    if len(grid) < 256:
        return np.nan, np.nan
    x = np.interp(grid, t_s, ibi_s); x = x - np.polyval(np.polyfit(grid, x, 1), grid)
    f, p = welch(x, fs=4, nperseg=256)
    lf = p[(f >= 0.04) & (f < 0.15)].sum(); hf = p[(f >= 0.15) & (f < 0.4)].sum()
    band = (f >= 0.1) & (f <= 0.5)
    return np.log((lf + eps) / (hf + eps)), f[band][np.argmax(p[band])] * 60


def features_for(rid, t_syn):
    z = np.load(BEATS / f"{rid}.npz")
    t, ok = z["t"].astype(float), z["ok"] == 1
    n = int(t[-1]) + 1
    S = {k: per_second(t[ok], z[k].astype(float)[ok], n) for k in SIG}
    S["hr"] = 60 / S["ibi"]
    base = {k: np.nanmedian(v[BASE[0]:BASE[1]]) for k, v in S.items()}
    if not all(np.isfinite(base[k]) for k in ["hr", "amp", "sys", "rise", "area"]):
        return None
    tg, ig = t[ok], z["ibi"].astype(float)[ok]
    bi, bj = np.searchsorted(tg, BASE)
    hv_b = hrv(ig[bi:bj]); lfhf_b, resp_b = spectral(tg[bi:bj], ig[bi:bj])
    end = int(t_syn) if np.isfinite(t_syn) else min(TILT_DOWN, n)
    rel = lambda k, a, b: np.nanmedian(S[k][a:b]) / base[k] if np.isfinite(base[k]) and base[k] else np.nan
    rows = []
    for T in range(START, end, STEP):
        w = lambda k, s: S[k][T - s:T]
        r = dict(id=rid, T=T, tts=(t_syn - T) if np.isfinite(t_syn) else np.inf)
        # ---- A: pulsera básica
        hr = S["hr"]; h5 = pd.Series(hr[max(TILT_UP, T - 300):T]).rolling(30, min_periods=10).mean().max()
        r.update(a_hr10=np.nanmean(w("hr", 10)), a_hr60=np.nanmean(w("hr", 60)), a_rbase=rel("hr", T - 30, T),
                 a_drop5=h5 - np.nanmean(w("hr", 10)), a_sl30=slope(w("hr", 30)), a_sl120=slope(w("hr", 120)),
                 a_sd30=np.nanstd(w("hr", 30)), a_sd120=np.nanstd(w("hr", 120)))
        # ---- B: smartwatch actual (IBI + forma de onda PPG + respiración)
        i, j = np.searchsorted(tg, [T - 120, T]); i3 = np.searchsorted(tg, T - 180)
        hv = hrv(ig[i:j])
        for k, v in hv.items():
            r[f"b_{k}_rel"] = np.log((v + eps) / (hv_b[k] + eps)) if np.isfinite(v) else np.nan
        lh, resp = spectral(tg[i3:j], ig[i3:j])
        r.update(b_lfhf_d=lh - lfhf_b, b_resp=resp, b_resp_d=resp - resp_b)
        for k in ["amp", "rise", "w50", "area"]:
            r[f"b_{k}_rel"] = rel(k, T - 60, T)
            r[f"b_{k}_sl"] = slope(w(k, 120) / base[k])
        amax = pd.Series(S["amp"][max(TILT_UP, T - 300):T]).rolling(60, min_periods=20).median().max()
        r["b_amp_drop5"] = 1 - np.nanmedian(w("amp", 60)) / amax if amax > 0 else np.nan
        # ---- C: PTT (ECG + PPG)
        r.update(c_ptt_rel=rel("ptt", T - 60, T), c_ptt_sl=slope(w("ptt", 120) / base["ptt"]) if np.isfinite(base["ptt"]) else np.nan,
                 c_ptt_sd=np.nanstd(w("ptt", 60)) / base["ptt"] if np.isfinite(base["ptt"]) else np.nan)
        pmin = pd.Series(S["ptt"][max(TILT_UP, T - 300):T]).rolling(60, min_periods=20).median().min()
        r["c_ptt_rise5"] = np.nanmedian(w("ptt", 60)) / pmin - 1 if pmin > 0 else np.nan
        # ---- D: tensión continua (sistólica, diastólica, media)
        for k in ["sys", "dia", "map"]:
            r[f"d_{k}_rel"] = rel(k, T - 30, T)
            r[f"d_{k}_sl60"] = slope(w(k, 60) / base[k])
            r[f"d_{k}_sl300"] = slope(S[k][max(TILT_UP, T - 300):T] / base[k])
            mx = pd.Series(S[k][max(TILT_UP, T - 300):T]).rolling(30, min_periods=10).median().max()
            r[f"d_{k}_drop5"] = 1 - np.nanmedian(w(k, 30)) / mx if mx > 0 else np.nan
        r["d_sys_sd120"] = np.nanstd(w("sys", 120)) / base["sys"]
        rows.append(r)
    return rows


L = pd.read_csv(LABELS)
L = L[(L.calidad_ok == 1) & L.id.isin({p.stem for p in BEATS.glob("*.npz")})]
if CACHE.exists():
    D = pd.read_pickle(CACHE)
else:
    rows = []
    for _, x in L.iterrows():
        rows += features_for(x.id, x.t_syncope if x.positive == 1 else np.nan) or []
    D = pd.DataFrame(rows).sort_values(["id", "T"]).reset_index(drop=True)
    D.to_pickle(CACHE)
pos_ids = set(L[L.positive == 1].id)
D["pos_patient"] = D.id.isin(pos_ids).astype(int)
print(f"ventanas {len(D)} · personas {D.id.nunique()} · con síncope {D[D.pos_patient == 1].id.nunique()}", flush=True)

cols = lambda *pre: [c for c in D.columns if c[:2] in pre]
SETS = {"A": ("Pulsera básica (Mi Band 4)", cols("a_")),
        "B": ("Smartwatch actual: PPG + HRV + respiración", cols("a_", "b_")),
        "C": ("Reloj con ECG + PPG (PTT)", cols("a_", "b_", "c_")),
        "D": ("Tensión continua sin manguito (futuro, ref.)", cols("a_", "b_", "c_", "d_"))}

ids = D.id.to_numpy(); tts = D.tts.to_numpy()
starts = np.flatnonzero(np.r_[True, ids[1:] != ids[:-1]]); bounds = list(zip(starts, np.r_[starts[1:], len(D)]))


def oof(cols, y):
    X = D[cols].to_numpy(float); P = np.zeros((SEEDS, len(D)))
    for s in range(SEEDS):
        for tr, te in StratifiedGroupKFold(5, shuffle=True, random_state=s).split(X, D.pos_patient, ids):
            m = HistGradientBoostingClassifier(max_iter=250, learning_rate=0.05, max_leaf_nodes=15, l2_regularization=1.0,
                                               min_samples_leaf=40, class_weight="balanced", random_state=s).fit(X[tr], y[tr])
            P[s, te] = m.predict_proba(X[te])[:, 1]
    return P.mean(0)


def alarms(p, thr):
    """Por paciente: falsas alarmas (fuera de los 5 min previos) y antelación del primer aviso dentro de ellos."""
    fa, hours, leads, npos = 0, 0.0, [], 0
    for a, b in bounds:
        on = p[a:b] >= thr
        al = on[1:] & on[:-1]
        ev = np.flatnonzero(al & ~np.r_[False, al[:-1]]) + 1          # comienzos de alarma
        tt = tts[a:b]
        out = tt > PRE
        fa += int(np.sum(out[ev])); hours += out.sum() * STEP / 3600
        if np.isfinite(tt[0]):
            npos += 1
            inside = ev[(tt[ev] <= PRE) & (tt[ev] >= MIN_LEAD)]
            # también cuenta una alarma que empezó antes y sigue activa al entrar en los 5 min previos
            k = np.flatnonzero((tt <= PRE) & (tt >= MIN_LEAD))
            on_in = k[al[np.clip(k - 1, 0, len(al) - 1)]] if len(k) else k
            if len(on_in):
                leads.append(float(tt[on_in[0]]))
    return fa / hours, len(leads) / npos, (float(np.median(leads)) if leads else None)


def at_fa(p, target=FA_PER_H):
    best = None
    for thr in np.unique(np.quantile(p, np.linspace(0.80, 0.9999, 300))):
        fah, sens, lead = alarms(p, thr)
        if fah <= target:
            return dict(umbral=float(thr), falsas_h=round(fah, 2), sens=round(sens, 3), antelacion_med_s=lead)
        best = dict(umbral=float(thr), falsas_h=round(fah, 2), sens=round(sens, 3), antelacion_med_s=lead)
    return best


def auc_ci(y, p, B=300):
    rng = np.random.default_rng(0); u = np.unique(ids); idx = {i: np.flatnonzero(ids == i) for i in u}; v = []
    for _ in range(B):
        sel = np.concatenate([idx[i] for i in rng.choice(u, len(u))])
        if y[sel].min() != y[sel].max():
            v.append(roc_auc_score(y[sel], p[sel]))
    return [round(float(np.percentile(v, 2.5)), 3), round(float(np.percentile(v, 97.5)), 3)]


res = []
for H in (60, 120, 300):
    y = ((tts > 0) & (tts <= H)).astype(int)
    for k, (name, cs) in SETS.items():
        p = oof(cs, y)
        r = dict(horizonte_s=H, set=k, senales=name, n_var=len(cs), auroc=round(roc_auc_score(y, p), 3),
                 ic95=auc_ci(y, p), **{f"alarma_{fa:g}fa_h": at_fa(p, fa) for fa in (1, 2, 4)})
        res.append(r); print(json.dumps(r, ensure_ascii=False), flush=True)

REP.mkdir(exist_ok=True)
json.dump(dict(ventanas=len(D), personas=int(D.id.nunique()), con_sincope=len(pos_ids & set(D.id)), resultados=res),
          open(REP / "watch_v1.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

lines = ["| Reloj | Variables | AUROC 1 min | AUROC 2 min | AUROC 5 min | Avisados ≥30 s antes (≤1 / 2 / 4 falsas alarmas/h) | Antelación mediana (≤2 FA/h) |",
         "|---|---|---|---|---|---|---|"]
for k in SETS:
    R = {H: next(r for r in res if r["set"] == k and r["horizonte_s"] == H) for H in (60, 120, 300)}
    au = " | ".join(f"{R[H]['auroc']:.2f} ({R[H]['ic95'][0]:.2f}–{R[H]['ic95'][1]:.2f})" for H in (60, 120, 300))
    best = max(R.values(), key=lambda r: r["alarma_2fa_h"]["sens"])
    se = " / ".join(f"{best[f'alarma_{fa}fa_h']['sens']:.0%}" for fa in (1, 2, 4))
    ld = best["alarma_2fa_h"]["antelacion_med_s"]
    lines.append(f"| {k} · {R[300]['senales']} | {R[300]['n_var']} | {au} | {se} (modelo de {best['horizonte_s']} s) | {ld if ld is not None else '–'} s |")
(REP / "watch_v1.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))

fig, ax = plt.subplots(figsize=(9, 4.2))
xs = np.arange(len(SETS)); cl = ["#8A94A6", "#5B7BA8", "#1F7A73", "#D9472B"]
for off, H, a in ((-0.27, 60, 1.0), (0, 120, 0.75), (0.27, 300, 0.5)):
    rr = [next(r for r in res if r["set"] == k and r["horizonte_s"] == H) for k in SETS]
    ax.bar(xs + off, [r["auroc"] for r in rr], 0.26, color=cl, alpha=a, label=f"síncope en ≤{H // 60} min")
    for x, r in zip(xs + off, rr):
        ax.plot([x, x], r["ic95"], color="k", lw=1); ax.text(x, r["ic95"][1] + 0.01, f"{r['auroc']:.2f}", ha="center", fontsize=8)
ax.set_xticks(xs); ax.set_xticklabels(["A Mi Band", "B smartwatch\nPPG+HRV", "C ECG+PPG\n(PTT)", "D tensión\ncontinua (ref.)"], fontsize=8)
ax.set_ylim(0.45, 1.0); ax.axhline(0.5, color="#ccc", lw=.8); ax.set_ylabel("AUROC"); ax.legend(fontsize=8)
ax.set_title("Predicción de síncope real según lo que mide el reloj (tilt test, validación por persona)")
fig.tight_layout(); fig.savefig(REP / "watch_v1.png", dpi=110)
print("Listo")
