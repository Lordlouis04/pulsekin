"""PulseKin · modelo v0 y UMBRALES DE NIVEL sacados con datos (PLAN §5, pasos 2.2-2.5).

Datos (todo con las mismas características que la web, ver scripts/gen_dataset.mjs y scripts/real_features.mjs):
  - sim    : 3000 episodios del simulador (personas virtuales al azar)          → positivos y negativos
  - tilt   : 114 tilt tests reales (35 síncopes, etiquetados con ml/label_tilt.py) → positivos y negativos REALES
  - dalia  : 15 personas sanas en su día a día (PPG-DaLiA, 36 h)                 → negativos reales (con movimiento)
  - rr     : Holter 24 h de 9 adultos sanos (183 h)                               → negativos reales (sin acelerómetro)
Objetivos: p1 = P(desmayo en ≤180 s) para el nivel 1 y p2 = P(desmayo en ≤60 s) para el nivel 2.
Modelos comparados: reglas v0 (riskV0), regresión logística, gradient boosting (árboles pequeños, exportable a JS).
Validación: 5 particiones agrupadas por PERSONA/registro (nunca la misma persona en entrenamiento y prueba): todas las
métricas son "fuera de la partición" (out-of-fold).
Umbrales: se reproduce la máquina de estados de web/js/levels.js sobre cada secuencia y se barre t1/t2:
  t1 = el que más desmayos avisa con ≥30 s de antelación con ≤ FA1_MAX falsas alarmas/h en datos REALES sanos
  t2 = el que más desmayos avisa con ≥10 s de antelación con ≤ FA2_MAX llamadas falsas/h en datos REALES sanos
Además: detector de caídas (nivel 3) con BITS-2 (328 caídas reales y 656 actividades con reloj).
Salida: web/js/model_v0.json (modelo + umbrales + métricas), ml/reports/*.png, ml/reports/metrics_v0.json, informe_v0.md
Uso: .venv/Scripts/python ml/train_v0.py
"""
import json
import sys
sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
import time
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score, roc_curve, precision_recall_curve
from sklearn.model_selection import GroupKFold

P = Path("ml/data/processed")
REP = Path("ml/reports"); REP.mkdir(parents=True, exist_ok=True)
FEATURES = ["hr10", "hr30", "sd30", "slope30", "slope60", "dropMax", "dBase", "mot10", "mot30", "stillFor", "upright"]
FA1_MAX, FA2_MAX = 0.10, 0.02          # falsas alarmas por hora toleradas (nivel 1 = voz suave; nivel 2 = llamada)
LEAD1, LEAD2 = 30, 10                  # antelación mínima para contar un aviso como útil (s)
SRC_W = {"sim": 0.40, "tilt": 0.30, "dalia": 0.15, "rr": 0.15}   # peso total de cada fuente en el entrenamiento
SEED = 2026
t0 = time.time()

# ------------------------------------------------------------------ datos
sim = pd.read_csv(P / "sim_v0.csv")
sim = sim.assign(source="sim", record="e" + sim.episode.astype(str), assume="")
real = pd.read_csv(P / "real_v0.csv", dtype={"record": str, "assume": str}).fillna({"assume": ""})
cols = ["source", "record", "assume", "t", *FEATURES, "p_rules", "label"]
D = pd.concat([sim[cols], real[cols]], ignore_index=True)
D["group"] = D.source + ":" + D.record
D["seq"] = D.group + ":" + D.assume
# instante del (primer) desmayo de cada secuencia = primera fila con etiqueta 3
faint_t = D[D.label == 3].groupby("seq").t.min()
D["faint_t"] = D.seq.map(faint_t)
D = D[~(D.t >= D.faint_t)].reset_index(drop=True)          # después del desmayo manda el detector de caídas
D["y1"] = D.label.isin([1, 2]).astype(int)
D["y2"] = (D.label == 2).astype(int)
X = D[FEATURES].to_numpy(float)
w = D.source.map(SRC_W) / D.source.map(D.source.value_counts())
w = (w / w.mean()).to_numpy()
# El supuesto "Holter de pie quieta" (24 h, sueño incluido) NO se usa para entrenar: enseñaría que "de pie, quieta y con el
# pulso bajando" es normal. Solo sirve como prueba de estrés (primeras 8 h = de día).
TRAIN = ~((D.source == "rr") & (D.assume == "pie")).to_numpy()
print(f"{len(D)} ventanas · positivos y1 {D.y1.sum()} · y2 {D.y2.sum()} · {D.group.nunique()} personas/registros "
      f"({time.time()-t0:.0f} s)")
print(D.groupby("source")[["y1", "y2"]].agg(["sum", "count"]))

MED = np.nanmedian(X, axis=0)
Xi = np.where(np.isnan(X), MED, X)
MU, SD = Xi.mean(0), Xi.std(0) + 1e-9


def make(kind):
    if kind == "lr":
        return LogisticRegression(C=1.0, max_iter=2000)
    return HistGradientBoostingClassifier(max_depth=3, max_iter=150, learning_rate=0.08, l2_regularization=1.0,
                                          min_samples_leaf=200, random_state=SEED)


def fit(kind, Xtr, y, wtr):
    m = make(kind)
    if kind == "lr":
        m.fit((np.where(np.isnan(Xtr), MED, Xtr) - MU) / SD, y, sample_weight=wtr)
    else:
        m.fit(Xtr, y, sample_weight=wtr)
    return m


def proba(kind, m, Xte):
    if kind == "lr":
        return m.predict_proba((np.where(np.isnan(Xte), MED, Xte) - MU) / SD)[:, 1]
    return m.predict_proba(Xte)[:, 1]


# ------------------------------------------------------------------ out-of-fold
gkf = GroupKFold(n_splits=5)
folds = list(gkf.split(X, D.y1, D.group))
OOF = {}
for kind in ["lr", "gb"]:
    for tgt in ["y1", "y2"]:
        o = np.zeros(len(D))
        for tr, te in folds:
            tr = tr[TRAIN[tr]]
            m = fit(kind, X[tr], D[tgt].to_numpy()[tr], w[tr])
            o[te] = proba(kind, m, X[te])
        OOF[(kind, tgt)] = o
        print(f"{kind} {tgt}: AUROC {roc_auc_score(D[tgt], o):.3f} · AUPRC {average_precision_score(D[tgt], o):.3f} "
              f"({time.time()-t0:.0f} s)")
OOF[("rules", "y1")] = OOF[("rules", "y2")] = D.p_rules.to_numpy()
np.savez_compressed(P / "oof_v0.npz", **{f"{k}_{t}": v for (k, t), v in OOF.items()})

# ------------------------------------------------------------------ máquina de estados (copia de levels.js, niveles 0-2)
seq_index = {k: g.index.to_numpy() for k, g in D.sort_values(["seq", "t"]).groupby("seq", sort=False)}
T = D.t.to_numpy(); FT = D.faint_t.to_numpy(); TL = T.tolist()


def replay(p1, p2, t1, t2, idx):
    """Devuelve (n_avisos_1, n_llamadas_2, nivel por ventana) de una secuencia."""
    level, s1, s2, low, l1s, last_call = 0, 0, 0, 0, 0, -1e9   # l1s=0 igual que null en JS
    n1 = n2 = 0
    lev = np.zeros(len(idx), dtype=np.int8)
    for j, i in enumerate(idx.tolist()):
        t = TL[i]; h1 = p1[i] >= t1; h2 = p2[i] >= t2
        s1 = s1 + 1 if h1 else 0; s2 = s2 + 1 if h2 else 0; low = 0 if h1 else low + 1
        can = t - last_call >= 300
        if level < 2 and s2 >= 3 and can:
            if level == 0: n1 += 1
            level = 2; last_call = t; n2 += 1
        elif level == 0 and s1 >= 2:
            level = 1; l1s = t; n1 += 1
        elif level == 1 and h1 and t - l1s >= 60 and can:
            level = 2; last_call = t; n2 += 1
        elif level > 0 and low >= 6:
            level -= 1; low = 0
        lev[j] = level
    return n1, n2, lev


def lead(lev, idx, k, margin):
    f = FT[idx[0]]
    ts = T[idx]
    j = np.searchsorted(ts, f - margin, side="right") - 1
    if j < 0 or lev[j] < k:
        return np.nan
    while j > 0 and lev[j - 1] >= k:
        j -= 1
    return f - ts[j]


HEALTHY = [s for s in seq_index if s.startswith(("dalia:", "rr:")) and not s.endswith(":pie")]
HEALTHY_PIE = [s for s in seq_index if s.startswith("rr:") and s.endswith(":pie")]
for s in HEALTHY_PIE:
    seq_index[s] = seq_index[s][T[seq_index[s]] < 8 * 3600]
TILT_NEG = [s for s in seq_index if s.startswith("tilt:") and np.isnan(FT[seq_index[s][0]])]
FAINT = {src: [s for s in seq_index if s.startswith(src + ":") and not np.isnan(FT[seq_index[s][0]])] for src in ["sim", "tilt"]}
hours = lambda seqs: sum(len(seq_index[s]) for s in seqs) * 5 / 3600
H_HEALTHY, H_PIE, H_TNEG = hours(HEALTHY), hours(HEALTHY_PIE), hours(TILT_NEG)
print(f"Horas sanas reales {H_HEALTHY:.0f} (+{H_PIE:.0f} en supuesto 'de pie') · tilt negativos {H_TNEG:.0f} h · "
      f"desmayos sim {len(FAINT['sim'])} · síncopes tilt {len(FAINT['tilt'])}")


def evaluate(p1, p2, t1, t2):
    r = {}
    p1, p2 = list(map(float, p1)), list(map(float, p2))
    for name, seqs, H in [("sanos", HEALTHY, H_HEALTHY), ("sanos_pie", HEALTHY_PIE, H_PIE), ("tilt_neg", TILT_NEG, H_TNEG)]:
        a = np.array([replay(p1, p2, t1, t2, seq_index[s])[:2] for s in seqs])
        r[name] = {"fa1_h": a[:, 0].sum() / H, "fa2_h": a[:, 1].sum() / H}
    for src, seqs in FAINT.items():
        L1, L2 = [], []
        for s in seqs:
            idx = seq_index[s]; _, _, lev = replay(p1, p2, t1, t2, idx)
            L1.append(lead(lev, idx, 1, LEAD1)); L2.append(lead(lev, idx, 2, LEAD2))
        L1, L2 = np.array(L1), np.array(L2)
        r[src] = {"sens1": float(np.mean(~np.isnan(L1))), "sens2": float(np.mean(~np.isnan(L2))),
                  "lead1_med": float(np.nanmedian(L1)) if (~np.isnan(L1)).any() else None,
                  "lead2_med": float(np.nanmedian(L2)) if (~np.isnan(L2)).any() else None, "n": len(seqs)}
    return r


def pick(kind):
    p1 = OOF[(kind, "y1")]; p2 = OOF[(kind, "y2")]
    grid = np.round(np.arange(0.05, 0.96, 0.05), 2)
    # t1: con t2 = 1 (sin nivel 2 por p2) — el nivel 2 por "aviso ignorado" sí cuenta en fa2
    rows1 = []
    for t1 in grid:
        r = evaluate(p1, p2, t1, 1.01)
        rows1.append({"t1": t1, "fa1_h": r["sanos"]["fa1_h"], "sens1": (r["sim"]["sens1"] + r["tilt"]["sens1"]) / 2,
                      "sens1_sim": r["sim"]["sens1"], "sens1_tilt": r["tilt"]["sens1"]})
    S1 = pd.DataFrame(rows1)
    ok = S1[S1.fa1_h <= FA1_MAX]
    t1 = float(ok.sort_values(["sens1", "t1"], ascending=[False, True]).t1.iloc[0]) if len(ok) else float(grid[-1])
    rows2 = []
    for t2 in grid:
        r = evaluate(p1, p2, t1, t2)
        rows2.append({"t2": t2, "fa2_h": r["sanos"]["fa2_h"], "sens2": (r["sim"]["sens2"] + r["tilt"]["sens2"]) / 2,
                      "sens2_sim": r["sim"]["sens2"], "sens2_tilt": r["tilt"]["sens2"]})
    S2 = pd.DataFrame(rows2)
    ok = S2[S2.fa2_h <= FA2_MAX]
    t2 = float(ok.sort_values(["sens2", "t2"], ascending=[False, True]).t2.iloc[0]) if len(ok) else float(grid[-1])
    return t1, t2, S1, S2


RESULTS, SWEEPS = {}, {}
for kind in ["rules", "lr", "gb"]:
    t1, t2, S1, S2 = pick(kind)
    RESULTS[kind] = {"t1": t1, "t2": t2, **evaluate(OOF[(kind, "y1")], OOF[(kind, "y2")], t1, t2),
                     "auroc_y1": roc_auc_score(D.y1, OOF[(kind, "y1")]), "auprc_y1": average_precision_score(D.y1, OOF[(kind, "y1")]),
                     "auroc_y1_tilt": roc_auc_score(D.y1[D.source == "tilt"], OOF[(kind, "y1")][D.source == "tilt"])}
    SWEEPS[kind] = (S1, S2)
    print(f"[{kind}] t1={t1} t2={t2} ({time.time()-t0:.0f} s)")
    print(json.dumps(RESULTS[kind], indent=1, default=float))
# reglas con sus umbrales de siempre (0.35 / 0.7), como referencia
RESULTS["rules_fixed"] = {"t1": 0.35, "t2": 0.7, **evaluate(D.p_rules.to_numpy(), D.p_rules.to_numpy(), 0.35, 0.7)}

# ------------------------------------------------------------------ elegir modelo
def score(r):  # sensibilidad media (sim + tilt real) de ambos niveles, con las falsas alarmas ya acotadas
    return (r["sim"]["sens1"] + r["tilt"]["sens1"] + r["sim"]["sens2"] + r["tilt"]["sens2"]) / 4
best = max(["lr", "gb"], key=lambda k: score(RESULTS[k]))
print("Mejor modelo:", best, {k: round(score(RESULTS[k]), 3) for k in ["rules", "lr", "gb"]})

# ------------------------------------------------------------------ detector de caídas (BITS-2)
B = pd.read_csv(P / "bits2_resumen.csv")
yb = (B.kind == "fall").astype(int)
fall_rows = []
for thr in [1.0, 1.5, 2.0, 2.5, 3.0]:
    for still in [0.05, 0.1, 0.2, 9]:
        pred = (B.peak_g > thr) & (B.still_after.fillna(9) <= still)
        fall_rows.append({"peak_g": thr, "still_max": still, "sens": pred[yb == 1].mean(), "spec": 1 - pred[yb == 0].mean()})
FALL = pd.DataFrame(fall_rows)
FALL["youden"] = FALL.sens + FALL.spec - 1
print(FALL.sort_values("youden", ascending=False).head(8).round(3))
fall_now = FALL[(FALL.peak_g == 1.5) & (FALL.still_max == 0.1)].iloc[0].to_dict()

# ------------------------------------------------------------------ modelo final (todos los datos) y exportación
def export_gb(m):
    trees = []
    for it in m._predictors:
        nd = it[0].nodes
        trees.append({"f": nd["feature_idx"].tolist(), "th": [float(x) for x in nd["num_threshold"]],
                      "l": nd["left"].tolist(), "r": nd["right"].tolist(), "leaf": nd["is_leaf"].astype(int).tolist(),
                      "v": [round(float(x), 6) for x in nd["value"]], "nl": nd["missing_go_to_left"].astype(int).tolist()})
    return {"type": "gb", "base": float(np.ravel(m._baseline_prediction)[0]), "trees": trees}


def gb_js_like(spec, x):  # comprobación: misma cuenta que hará model.js
    s = spec["base"]
    for tr in spec["trees"]:
        n = 0
        while not tr["leaf"][n]:
            v = x[tr["f"][n]]
            n = (tr["l"][n] if tr["nl"][n] else tr["r"][n]) if np.isnan(v) else (tr["l"][n] if v <= tr["th"][n] else tr["r"][n])
        s += tr["v"][n]
    return 1 / (1 + np.exp(-s))


def export_lr(m):
    return {"type": "lr", "med": MED.round(6).tolist(), "mu": MU.round(6).tolist(), "sd": SD.round(6).tolist(),
            "coef": m.coef_[0].round(6).tolist(), "b": float(m.intercept_[0])}


final = {}
for tgt in ["y1", "y2"]:
    m = fit(best, X[TRAIN], D[tgt].to_numpy()[TRAIN], w[TRAIN])
    final[tgt] = export_gb(m) if best == "gb" else export_lr(m)
    if best == "gb":
        rs = np.random.default_rng(1).choice(len(X), 300, replace=False)
        err = max(abs(gb_js_like(final[tgt], X[i]) - m.predict_proba(X[i:i + 1])[0, 1]) for i in rs)
        print(f"export {tgt}: error máx vs sklearn {err:.2e}")
        assert err < 1e-4

R = RESULTS[best]
model = {
    "version": "v0", "trained": time.strftime("%Y-%m-%d"), "features": FEATURES, "kind": best,
    "p1": final["y1"], "p2": final["y2"], "t1": R["t1"], "t2": R["t2"],
    "fall": {"peak_g": 1.5, "still_g": 0.1, "bits2_sens": round(fall_now["sens"], 3), "bits2_spec": round(fall_now["spec"], 3)},
    "metrics": {k: RESULTS[k] for k in ["rules_fixed", "rules", "lr", "gb"]},
    "data": {"windows": int(len(D)), "healthy_hours": round(H_HEALTHY, 1), "sim_faints": len(FAINT["sim"]),
             "tilt_syncopes": len(FAINT["tilt"]), "tilt_records": int(D[D.source == "tilt"].group.nunique())},
}
Path("web/js/model_v0.json").write_text(json.dumps(model, default=float, separators=(",", ":")))
Path(REP / "metrics_v0.json").write_text(json.dumps({k: v for k, v in model.items() if k not in ("p1", "p2")}, default=float, indent=1))
print("modelo →", "web/js/model_v0.json", f"{Path('web/js/model_v0.json').stat().st_size/1024:.0f} KB")

# ------------------------------------------------------------------ figuras
C = {"rules": "#7f8c8d", "lr": "#2980b9", "gb": "#c0392b"}
NAME = {"rules": "reglas v0", "lr": "regresión logística", "gb": "gradient boosting"}
fig, ax = plt.subplots(1, 3, figsize=(14, 4.2))
for k in ["rules", "lr", "gb"]:
    for a, (sel, tt) in zip(ax[:2], [(np.ones(len(D), bool), "todas las fuentes"), ((D.source == "tilt").to_numpy(), "solo tilt real")]):
        fpr, tpr, _ = roc_curve(D.y1[sel], OOF[(k, "y1")][sel])
        a.plot(fpr, tpr, color=C[k], label=f"{NAME[k]} (AUC {roc_auc_score(D.y1[sel], OOF[(k, 'y1')][sel]):.2f})")
        a.set_title(f"ROC desmayo ≤180 s · {tt}", fontsize=10)
    pr, rc, _ = precision_recall_curve(D.y1, OOF[(k, "y1")])
    ax[2].plot(rc, pr, color=C[k], label=NAME[k])
for a in ax[:2]:
    a.plot([0, 1], [0, 1], ":", color="#bbb"); a.set_xlabel("falsos positivos"); a.set_ylabel("verdaderos positivos"); a.legend(fontsize=8)
ax[2].set_xlabel("recall"); ax[2].set_ylabel("precisión"); ax[2].set_title("Precisión-recall ≤180 s", fontsize=10); ax[2].legend(fontsize=8)
fig.tight_layout(); fig.savefig(REP / "roc_pr_v0.png", dpi=110); plt.close(fig)

S1, S2 = SWEEPS[best]
fig, ax = plt.subplots(1, 2, figsize=(12, 4))
ax[0].plot(S1.t1, S1.sens1_sim, "-o", ms=3, label="desmayos avisados (sim)")
ax[0].plot(S1.t1, S1.sens1_tilt, "-o", ms=3, label="síncopes avisados (tilt real)")
a2 = ax[0].twinx(); a2.plot(S1.t1, S1.fa1_h, "--", color="#c0392b", label="falsas alarmas/h (sanos reales)")
a2.axhline(FA1_MAX, color="#c0392b", lw=.6, ls=":"); a2.set_ylabel("falsas alarmas / h", color="#c0392b")
ax[0].axvline(R["t1"], color="k", lw=1); ax[0].set_title(f"Nivel 1 · t1 = {R['t1']} (≥{LEAD1} s antes)", fontsize=10)
ax[0].set_xlabel("umbral t1"); ax[0].legend(fontsize=8, loc="lower left")
ax[1].plot(S2.t2, S2.sens2_sim, "-o", ms=3, label="desmayos (sim)")
ax[1].plot(S2.t2, S2.sens2_tilt, "-o", ms=3, label="síncopes (tilt real)")
b2 = ax[1].twinx(); b2.plot(S2.t2, S2.fa2_h, "--", color="#c0392b"); b2.axhline(FA2_MAX, color="#c0392b", lw=.6, ls=":")
b2.set_ylabel("llamadas falsas / h", color="#c0392b")
ax[1].axvline(R["t2"], color="k", lw=1); ax[1].set_title(f"Nivel 2 · t2 = {R['t2']} (≥{LEAD2} s antes)", fontsize=10)
ax[1].set_xlabel("umbral t2"); ax[1].legend(fontsize=8, loc="lower left")
fig.tight_layout(); fig.savefig(REP / "umbrales_v0.png", dpi=110); plt.close(fig)

# ------------------------------------------------------------------ compromiso en síncopes reales (tilt)
TRADE = []
for k in ["rules", best]:
    for t1 in sorted({0.05, 0.1, 0.2, RESULTS[k]["t1"]}):
        r = evaluate(OOF[(k, "y1")], OOF[(k, "y2")], t1, 1.01)
        TRADE.append({"modelo": NAME_SHORT[k] if (NAME_SHORT := {"rules": "reglas", "lr": "logística", "gb": "boosting"}) else k,
                      "t1": t1, "tilt_avisados": r["tilt"]["sens1"], "antelacion": r["tilt"]["lead1_med"],
                      "fa_tilt_sin_sincope": r["tilt_neg"]["fa1_h"], "fa_sanos": r["sanos"]["fa1_h"], "fa_pie": r["sanos_pie"]["fa1_h"]})
pos_t = (D.source == "tilt").to_numpy() & (D.y1 == 1).to_numpy(); neg_t = (D.source == "tilt").to_numpy() & (D.y1 == 0).to_numpy()
QT = {k: (np.median(OOF[(k, "y1")][pos_t]), np.median(OOF[(k, "y1")][neg_t])) for k in ["rules", "lr", "gb"]}

# ------------------------------------------------------------------ informe
def row(k):
    r = RESULTS[k]
    f = lambda x: "–" if x is None else f"{x:.0f}"
    return (f"| {NAME.get(k, 'reglas v0 (0.35/0.7 a mano)')} | {r['t1']} / {r['t2']} | {r['sanos']['fa1_h']:.3f} / {r['sanos']['fa2_h']:.3f} | "
            f"{r['sanos_pie']['fa1_h']:.2f} / {r['sanos_pie']['fa2_h']:.2f} | {r['sim']['sens1']:.0%} / {r['sim']['sens2']:.0%} | "
            f"{r['tilt']['sens1']:.0%} / {r['tilt']['sens2']:.0%} | {f(r['tilt']['lead1_med'])} / {f(r['tilt']['lead2_med'])} s | "
            f"{r['tilt_neg']['fa1_h']:.2f} |")
md = f"""# Modelo v0 · resultados (generado por ml/train_v0.py el {model['trained']})

Datos: {len(D)} ventanas de 5 s · {len(FAINT['sim'])} desmayos simulados · {len(FAINT['tilt'])} síncopes reales en
{model['data']['tilt_records']} tilt tests · {H_HEALTHY:.0f} h de personas sanas reales (PPG-DaLiA + Holter).
Validación cruzada agrupada por persona (5 particiones). Restricción: ≤ {FA1_MAX} avisos falsos/h y ≤ {FA2_MAX}
llamadas falsas/h en las horas sanas reales.

| modelo | t1 / t2 | falsas/h N1 / N2 (sanos) | ídem supuesto "de pie quieta" | avisados sim N1 / N2 | avisados tilt N1 / N2 | antelación tilt (mediana) | N1/h tilt sin síncope |
|---|---|---|---|---|---|---|---|
{row('rules_fixed')}
{row('rules')}
{row('lr')}
{row('gb')}

AUROC (≤180 s): reglas {RESULTS['rules']['auroc_y1']:.3f} · logística {RESULTS['lr']['auroc_y1']:.3f} · boosting {RESULTS['gb']['auroc_y1']:.3f}
(solo tilt real: {RESULTS['rules']['auroc_y1_tilt']:.3f} · {RESULTS['lr']['auroc_y1_tilt']:.3f} · {RESULTS['gb']['auroc_y1_tilt']:.3f}).

**Elegido: {NAME[best]}, t1 = {R['t1']}, t2 = {R['t2']}** (exportado a web/js/model_v0.json).

Detector de caídas (nivel 3) en BITS-2 (reloj real, 328 caídas / 656 actividades): pico > 1,5 g y quieto (<0,1 g) después
→ sensibilidad {fall_now['sens']:.0%}, especificidad {fall_now['spec']:.0%}. Mejores combinaciones:

{chr(10).join(f'- pico > {r.peak_g} g, quieto < {r.still_max} g → sens {r.sens:.0%}, espec {r.spec:.0%}' for r in FALL.sort_values('youden', ascending=False).head(5).itertuples())}

## Síncopes reales (tilt): lo que la muñeca puede y no puede ver

Mediana de p en ventanas ≤180 s antes del síncope vs. resto del tilt: reglas {QT['rules'][0]:.2f} vs {QT['rules'][1]:.2f} ·
logística {QT['lr'][0]:.2f} vs {QT['lr'][1]:.2f} · boosting {QT['gb'][0]:.2f} vs {QT['gb'][1]:.2f} (AUROC ≈ 0,64 en los tres).
Con solo pulso y movimiento de muñeca, el síncope real en mesa basculante apenas se distingue de un tilt sin síncope: la
tensión cae ANTES que el pulso y la pulsera no mide tensión. Las reglas "avisan" muchos síncopes reales solo porque avisan
casi siempre que alguien está quieto de pie:

| modelo | t1 | síncopes tilt avisados ≥30 s antes | antelación mediana | avisos/h tilt sin síncope | avisos/h sanos | avisos/h de pie (día) |
|---|---|---|---|---|---|---|
{chr(10).join(f"| {r['modelo']} | {r['t1']} | {r['tilt_avisados']:.0%} | {'–' if r['antelacion'] is None else f'{r[chr(97)+chr(110)+chr(116)+chr(101)+chr(108)+chr(97)+chr(99)+chr(105)+chr(111)+chr(110)]:.0f} s'} | {r['fa_tilt_sin_sincope']:.2f} | {r['fa_sanos']:.2f} | {r['fa_pie']:.2f} |" for r in TRADE)}

Conclusión: el modelo elegido prioriza no molestar a gente sana (≤{FA1_MAX} avisos/h medidos en datos reales) y funciona
con el patrón fisiológico que modela el simulador; para avisar síncopes reales con antelación hace falta otra señal
(tensión, PPG de la forma de onda) o datos del propio paciente → siguiente paso: dataset de PPG de muñeca antes de
síncopes reales y calibración personal con la grabación de Andrea.

Notas honestas:
- Las etiquetas del tilt salen de la señal (caída de tensión + pulso), no del médico; son conservadoras.
- El Holter no tiene acelerómetro: "sanos" asume sentada (realista); "de pie quieta" es la cota pesimista.
- En el tilt el paciente está inmóvil e inclinado 45 min con nitroglicerina: avisos en "tilt sin síncope" no son
  necesariamente falsos (muchos tienen presíncope).
- Figuras: roc_pr_v0.png, umbrales_v0.png, tilt_ejemplos.png.
"""
Path(REP / "informe_v0.md").write_text(md, encoding="utf-8")
print(md)
print(f"Total {time.time()-t0:.0f} s")
