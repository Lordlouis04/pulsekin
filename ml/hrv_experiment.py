"""Experimento HRV (paso 2): ¿predice mejor el desmayo un reloj que mide la variabilidad del pulso (Galaxy Watch) que una
pulsera que solo da el pulso (Mi Band 4)? Con los 35 síncopes reales del tilt test de Nova Gorica.

Misma población, mismas etiquetas, mismos modelos y misma validación; solo cambian las señales:
  A  pulso            pulso a 1 Hz (lo que da la Mi Band 4): niveles, tendencias, cambio frente a su línea base
  B  + HRV            A + variabilidad latido a latido (IBI, lo que da el Galaxy Watch): RMSSD, SDNN, pNN50, SD1/SD2, LF/HF
  C  + amplitud PPG   B + amplitud de cada pulso relativa a su línea base (lo que mide la forma de onda del PPG)
  D  + sistólica      C + sistólica relativa. REFERENCIA: un reloj no la mide de forma continua y las etiquetas se
                      sacaron de ella (label_tilt.py), así que es un techo optimista, no un resultado.

Ventanas cada 10 s mientras la persona está inclinada (desde 3 min después de inclinar). Etiqueta: 1 si el síncope
llega en los próximos 5 min (como el estudio de Samsung). En los pacientes con síncope se corta en el síncope.
Validación cruzada agrupada por paciente (5 particiones × 5 repeticiones): nunca se evalúa a alguien con quien se
entrenó. Línea base personal = primeros 5 min tumbado (lo que aprendería un reloj de su dueño).

Métricas:
  - AUROC por ventana (con IC 95 % por bootstrap de pacientes)
  - por paciente, como Samsung: un paciente se marca si salta la alarma (p ≥ umbral 2 ventanas seguidas). Con
    síncope = acierto si salta en los 5 min previos (y al menos 30 s antes); sin síncope = falsa alarma si salta.
    Se da la especificidad con el umbral que consigue un 90 % de sensibilidad (Samsung: 90 % / 64 %) y la antelación.
Salida: ml/reports/hrv_v1.md, hrv_v1.json, hrv_roc_v1.png, hrv_ejemplo_v1.png
Uso: .venv/Scripts/python ml/hrv_experiment.py [horizonte_s=300]   (60, 120, 300)
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.signal import welch
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

BEATS = Path("ml/data/processed/tilt_beats")
LABELS = Path("ml/data/processed/tilt/_labels.csv")
REP = Path("ml/reports")
TILT_UP, TILT_DOWN = 300, 3000
START = TILT_UP + 180          # 3 min tras inclinar (se descarta la respuesta inicial al ponerse de pie)
import sys
STEP, MIN_LEAD = 10, 30
HORIZON = int(sys.argv[1]) if len(sys.argv) > 1 else 300   # antelación pedida (s)
TAG = f"v1_h{HORIZON}"
CACHE = BEATS / "_features.pkl"
BASE = (60, 290)               # línea base tumbado
SEEDS = 5
eps = 1e-6


# ---------------------------------------------------------------- características
def hr_1hz(t, ibi, ok, n):
    """Pulso por segundo como lo daría una pulsera (media de los latidos limpios de cada segundo, interpolado)."""
    hr = np.full(n, np.nan)
    sec = t.astype(int)
    good = ok == 1
    s = pd.Series(60 / ibi[good]).groupby(sec[good]).mean()
    s = s[(s.index >= 0) & (s.index < n)]
    hr[s.index.to_numpy()] = s.to_numpy()
    return pd.Series(hr).interpolate(limit=10).to_numpy()


def slope(y):
    x = np.arange(len(y)); m = np.isfinite(y)
    if m.sum() < 10:
        return np.nan
    return np.polyfit(x[m], y[m], 1)[0] * 60          # por minuto


def hrv(ibi_s):
    """Índices de HRV sobre intervalos limpios (s)."""
    if len(ibi_s) < 40:
        return dict(rmssd=np.nan, sdnn=np.nan, pnn50=np.nan, sd12=np.nan)
    d = np.diff(ibi_s)
    sd1 = np.std(d) / np.sqrt(2)
    sdnn = np.std(ibi_s)
    sd2 = np.sqrt(max(2 * sdnn ** 2 - sd1 ** 2, eps))
    return dict(rmssd=np.sqrt(np.mean(d ** 2)) * 1000, sdnn=sdnn * 1000, pnn50=np.mean(np.abs(d) > 0.05), sd12=sd1 / sd2)


def lfhf(t_s, ibi_s):
    if len(ibi_s) < 60:
        return np.nan
    grid = np.arange(t_s[0], t_s[-1], 0.25)                     # tacograma remuestreado a 4 Hz
    if len(grid) < 256:
        return np.nan
    x = np.interp(grid, t_s, ibi_s); x = x - np.polyval(np.polyfit(grid, x, 1), grid)
    f, p = welch(x, fs=4, nperseg=256)
    lf = p[(f >= 0.04) & (f < 0.15)].sum(); hf = p[(f >= 0.15) & (f < 0.4)].sum()
    return np.log((lf + eps) / (hf + eps))


def features_for(rid, t_syn):
    z = np.load(BEATS / f"{rid}.npz")
    t, ibi, amp, sys_, ok = z["t"].astype(float), z["ibi"].astype(float), z["amp"].astype(float), z["sys"].astype(float), z["ok"]
    n = int(t[-1]) + 1
    hr = hr_1hz(t, ibi, ok, n)
    good = ok == 1
    tg, ig, ag, sg = t[good], ibi[good], amp[good], sys_[good]

    def seg(a, b):
        i, j = np.searchsorted(tg, a), np.searchsorted(tg, b)
        return slice(i, j)
    bs = seg(*BASE)
    hr_b = np.nanmedian(hr[BASE[0]:BASE[1]])
    hv_b = hrv(ig[bs]); lfhf_b = lfhf(tg[bs], ig[bs])
    amp_b = np.median(ag[bs]) if bs.stop - bs.start > 20 else np.nan
    sys_b = np.median(sg[bs]) if bs.stop - bs.start > 20 else np.nan
    if not (np.isfinite(hr_b) and np.isfinite(amp_b)):
        return None
    amp60 = pd.Series(ag).rolling(60, min_periods=20).median().to_numpy()      # por latido, para el máximo reciente
    end = int(t_syn) if np.isfinite(t_syn) else min(TILT_DOWN, n)
    rows = []
    for T in range(START, end, STEP):
        h10, h30, h60 = (np.nanmean(hr[T - w:T]) for w in (10, 30, 60))
        hr5 = pd.Series(hr[max(TILT_UP, T - 300):T]).rolling(30, min_periods=10).mean().max()
        r = dict(id=rid, T=T, tts=(t_syn - T) if np.isfinite(t_syn) else np.inf,
                 # ---- A: pulso a 1 Hz
                 a_hr10=h10, a_hr60=h60, a_dbase=h30 - hr_b, a_rbase=h30 / hr_b, a_drop5=hr5 - h10,
                 a_sl30=slope(hr[T - 30:T]), a_sl120=slope(hr[T - 120:T]), a_sd30=np.nanstd(hr[T - 30:T]),
                 a_sd120=np.nanstd(hr[T - 120:T]))
        # ---- B: variabilidad latido a latido (120 s; LF/HF con 180 s)
        s120, s180 = seg(T - 120, T), seg(T - 180, T)
        hv = hrv(ig[s120])
        for k, v in hv.items():
            r[f"b_{k}"] = v
            r[f"b_{k}_rel"] = np.log((v + eps) / (hv_b[k] + eps)) if np.isfinite(v) else np.nan
        lh = lfhf(tg[s180], ig[s180]); r["b_lfhf"] = lh; r["b_lfhf_d"] = lh - lfhf_b
        # ---- C: amplitud del pulso relativa (forma de onda del PPG)
        s60 = seg(T - 60, T)
        a_now = np.median(ag[s60]) if s60.stop - s60.start > 10 else np.nan
        i5, j5 = np.searchsorted(tg, max(TILT_UP, T - 300)), s60.stop
        a_max5 = np.nanmax(amp60[i5:j5]) if j5 > i5 else np.nan
        r.update(c_amp_rel=a_now / amp_b, c_amp_drop5=1 - a_now / a_max5 if a_max5 > 0 else np.nan,
                 c_amp_sl=slope(np.interp(np.arange(T - 120, T), tg[s120], ag[s120]) / amp_b) if s120.stop - s120.start > 20 else np.nan)
        # ---- D: sistólica relativa (referencia)
        s_now = np.median(sg[s60]) if s60.stop - s60.start > 10 else np.nan
        r.update(d_sys_rel=s_now / sys_b)
        rows.append(r)
    return rows


# ---------------------------------------------------------------- datos
L = pd.read_csv(LABELS)
L = L[L.calidad_ok == 1]
avail = {p.stem for p in BEATS.glob("*.npz")}
L = L[L.id.isin(avail)]
if CACHE.exists():
    D = pd.read_pickle(CACHE)
else:
    rows = []
    for _, x in L.iterrows():
        rr = features_for(x.id, x.t_syncope if x.positive == 1 else np.nan)
        if rr:
            rows += rr
    D = pd.DataFrame(rows)
    D.to_pickle(CACHE)
D["y"] = ((D.tts > 0) & (D.tts <= HORIZON)).astype(int)
pos_ids = set(L[L.positive == 1].id)
D["pos_patient"] = D.id.isin(pos_ids).astype(int)
print(f"ventanas {len(D)} · pacientes {D.id.nunique()} (con síncope {D[D.pos_patient == 1].id.nunique()}) · "
      f"ventanas positivas {D.y.sum()}", flush=True)

SETS = {
    "A · pulso (Mi Band)": [c for c in D if c.startswith("a_")],
    "B · + HRV (Galaxy Watch, IBI)": [c for c in D if c[:2] in ("a_", "b_")],
    "C · + amplitud del pulso (PPG)": [c for c in D if c[:2] in ("a_", "b_", "c_")],
    "D · + sistólica (referencia)": [c for c in D if c[:2] in ("a_", "b_", "c_", "d_")],
}
MODELS = {
    "logística": lambda s: make_pipeline(StandardScaler(), LogisticRegression(C=0.3, max_iter=2000, class_weight="balanced")),
    "gradient boosting": lambda s: HistGradientBoostingClassifier(max_iter=200, learning_rate=0.05, max_leaf_nodes=15,
                                                                  l2_regularization=1.0, class_weight="balanced", random_state=s),
}


def oof(cols, make):
    X = D[cols].to_numpy(float); y = D.y.to_numpy(); g = D.id.to_numpy()
    pat_y = D.groupby("id").pos_patient.first()
    P = np.zeros((SEEDS, len(D)))
    for s in range(SEEDS):
        cv = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=s)
        for tr, te in cv.split(X, D.pos_patient, g):
            Xtr, Xte = X[tr], X[te]
            med = np.nanmedian(Xtr, axis=0)
            Xtr = np.where(np.isfinite(Xtr), Xtr, med); Xte = np.where(np.isfinite(Xte), Xte, med)
            m = make(s).fit(Xtr, y[tr])
            P[s, te] = m.predict_proba(Xte)[:, 1]
    return P.mean(0)


def patient_eval(p, thr):
    """Alarma = p ≥ thr 2 ventanas seguidas. Devuelve (sensibilidad, especificidad, antelaciones de los acertados)."""
    D2 = D.assign(p=p)
    hits, leads, fas = 0, [], 0
    npos = nneg = 0
    for rid, x in D2.groupby("id", sort=False):
        a = (x.p.to_numpy() >= thr).astype(int)
        al = np.flatnonzero(a[1:] & a[:-1]) + 1
        if x.pos_patient.iloc[0]:
            npos += 1
            tts = x.tts.to_numpy()[al]
            early = al[tts > 300]                     # alarma antes de los 5 min previos = falsa
            good = al[(tts <= 300) & (tts >= MIN_LEAD)]
            if len(good) and not len(early):
                hits += 1; leads.append(float(tts[(tts <= 300) & (tts >= MIN_LEAD)].max()))
        else:
            nneg += 1
            fas += int(len(al) > 0)
    return hits / npos, 1 - fas / nneg, leads


def at_sensitivity(p, target=0.90):
    best = None
    for thr in np.unique(np.quantile(p, np.linspace(0.5, 0.9995, 400)))[::-1]:
        se, sp, leads = patient_eval(p, thr)
        if se >= target:
            return dict(thr=float(thr), sens=se, spec=sp, lead_med=float(np.median(leads)) if leads else None)
        best = dict(thr=float(thr), sens=se, spec=sp, lead_med=float(np.median(leads)) if leads else None)
    return best


def best_balanced(p):
    out = None
    for thr in np.unique(np.quantile(p, np.linspace(0.5, 0.9995, 400))):
        se, sp, leads = patient_eval(p, thr)
        if out is None or se + sp > out["sens"] + out["spec"]:
            out = dict(thr=float(thr), sens=se, spec=sp, lead_med=float(np.median(leads)) if leads else None)
    return out


def auc_ci(p, B=300, seed=0):
    rng = np.random.default_rng(seed)
    ids = D.id.unique(); idx = {i: np.flatnonzero(D.id.to_numpy() == i) for i in ids}
    y = D.y.to_numpy(); vals = []
    for _ in range(B):
        sel = np.concatenate([idx[i] for i in rng.choice(ids, len(ids))])
        if y[sel].min() != y[sel].max():
            vals.append(roc_auc_score(y[sel], p[sel]))
    return [float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5))]


res, curves = [], {}
for sname, cols in SETS.items():
    for mname, make in MODELS.items():
        p = oof(cols, make)
        auc = roc_auc_score(D.y, p)
        r = dict(senales=sname, modelo=mname, n_variables=len(cols), auroc=round(auc, 3),
                 auroc_ic95=[round(v, 3) for v in auc_ci(p)], sens90=at_sensitivity(p), equilibrado=best_balanced(p))
        res.append(r); curves[(sname, mname)] = p
        print(json.dumps(r, ensure_ascii=False), flush=True)

# ---------------------------------------------------------------- informe
REP.mkdir(exist_ok=True)
json.dump(dict(ventanas=len(D), pacientes=int(D.id.nunique()), con_sincope=int(D[D.pos_patient == 1].id.nunique()),
               horizonte_s=HORIZON, resultados=res), open(REP / f"hrv_{TAG}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

fig, ax = plt.subplots(1, 2, figsize=(11, 4.4))
colors = ["#7f8c8d", "#2980b9", "#27ae60", "#c0392b"]
for k, (sname, _) in enumerate(SETS.items()):
    for mname, ls in (("gradient boosting", "-"), ("logística", ":")):
        fpr, tpr, _ = roc_curve(D.y, curves[(sname, mname)])
        a = next(r["auroc"] for r in res if r["senales"] == sname and r["modelo"] == mname)
        ax[0].plot(fpr, tpr, ls, color=colors[k], lw=1.6 if ls == "-" else 1, label=f"{sname.split('·')[0]}{mname[:8]} {a:.2f}")
ax[0].plot([0, 1], [0, 1], color="#ccc", lw=.8); ax[0].set_xlabel("falsos positivos"); ax[0].set_ylabel("verdaderos positivos")
ax[0].set_title(f"ROC por ventana · síncope en los próximos {HORIZON} s"); ax[0].legend(fontsize=7, loc="lower right")
gb = [r for r in res if r["modelo"] == "gradient boosting"]
names = [r["senales"].split(" · ")[0] for r in gb]
ax[1].bar(names, [r["auroc"] for r in gb], color=colors)
for i, r in enumerate(gb):
    lo, hi = r["auroc_ic95"]; ax[1].plot([i, i], [lo, hi], color="k", lw=1)
    ax[1].text(i, hi + 0.01, f"{r['auroc']:.2f}", ha="center", fontsize=9)
ax[1].axhline(0.5, color="#ccc", lw=.8); ax[1].set_ylim(0.4, 1.0)
ax[1].set_xticks(range(len(names))); ax[1].set_xticklabels(["A pulso\n(Mi Band)", "B +HRV\n(Galaxy W.)", "C +amplitud\nPPG", "D +sistólica\n(referencia)"], fontsize=8)
ax[1].set_title("AUROC (gradient boosting) con IC 95 %")
fig.tight_layout(); fig.savefig(REP / f"hrv_roc_{TAG}.png", dpi=110)

# ejemplo: un paciente con síncope, probabilidad A frente a C
ex = D[D.pos_patient == 1].groupby("id").size().idxmax()
m = D.id == ex
fig, ax = plt.subplots(figsize=(10, 3))
tt = (D["T"][m] - TILT_UP) / 60
for sname, c in (("A · pulso (Mi Band)", "#7f8c8d"), ("C · + amplitud del pulso (PPG)", "#27ae60")):
    ax.plot(tt, curves[(sname, "gradient boosting")][m.to_numpy()], color=c, label=sname)
ts = (L.set_index("id").t_syncope[ex] - TILT_UP) / 60
ax.axvline(ts, color="k", ls="--", label="síncope"); ax.axvspan(ts - HORIZON / 60, ts, color="#f1c40f", alpha=.15, label="ventana a predecir")
ax.set_xlabel("minutos desde la inclinación"); ax.set_ylabel("probabilidad"); ax.legend(fontsize=8); ax.set_title(f"Paciente {ex}")
fig.tight_layout(); fig.savefig(REP / f"hrv_ejemplo_{TAG}.png", dpi=110)
print("Listo")
