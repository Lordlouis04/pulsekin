"""¿Da mejores umbrales un ENSAMBLE de modelos que el gradient boosting solo? (ML v0, mismo protocolo que train_v0.py)

Reutiliza las predicciones fuera de partición guardadas por train_v0.py (ml/data/processed/oof_v0.npz), los mismos datos,
la misma máquina de estados y la misma forma de elegir t1/t2 (máxima sensibilidad con ≤0,1 avisos falsos/h y ≤0,02
llamadas falsas/h en datos reales sanos). Ensambles probados:
  media      media de probabilidades logística + boosting (voto blando)
  rangos     media de rangos (percentiles) de logística + boosting: no depende de la calibración de cada uno
  gb+reglas  media de boosting y el riesgo de las reglas v0
  stacking   regresión logística sobre [reglas, logística, boosting], entrenada con validación cruzada agrupada por
             persona (las mismas 5 particiones) → sin fuga de información
Salida: ml/reports/ensemble_v0.json y una tabla por pantalla.
Uso: .venv/Scripts/python ml/ensemble_v0.py
"""
import json
import re
from pathlib import Path

src = Path("ml/train_v0.py").read_text(encoding="utf-8")
src = src.split("# ------------------------------------------------------------------ elegir modelo")[0]
# no reentrenar: cargar las predicciones guardadas
i = src.index("# ------------------------------------------------------------------ out-of-fold")
j = src.index("# ------------------------------------------------------------------ máquina de estados")
load = '''gkf = GroupKFold(n_splits=5)
folds = list(gkf.split(X, D.y1, D.group))
_z = np.load(P / "oof_v0.npz")
OOF = {tuple(k.split("_")): _z[k] for k in _z.files}
'''
src = src[:i] + load + src[j:]
src = src.replace('for kind in ["rules", "lr", "gb"]:\n    t1, t2, S1, S2 = pick(kind)', 'for kind in KINDS:\n    t1, t2, S1, S2 = pick(kind)')
src = re.sub(r'RESULTS\["rules_fixed"\][^\n]*\n', '', src)
src = re.sub(r'print\(json.dumps\(RESULTS\[kind\][^\n]*\n', '', src)

pre, post = src.split("RESULTS, SWEEPS = {}, {}")
ns = {}
exec(compile(pre, "train_v0_prefix", "exec"), ns)

np, D, OOF, folds = ns["np"], ns["D"], ns["OOF"], ns["folds"]
from scipy.stats import rankdata
from sklearn.linear_model import LogisticRegression

rk = lambda v: rankdata(v) / len(v)
for t in ["y1", "y2"]:
    lr, gb, ru = OOF[("lr", t)], OOF[("gb", t)], OOF[("rules", t)]
    OOF[("media", t)] = (lr + gb) / 2
    OOF[("rangos", t)] = (rk(lr) + rk(gb)) / 2
    OOF[("gb+reglas", t)] = (gb + ru) / 2
    Z = np.column_stack([ru, np.log(lr + 1e-6), np.log(gb + 1e-6)])
    st = np.zeros(len(D)); y = D[t].to_numpy(); TR = ns["TRAIN"]
    for tr, te in folds:
        tr = tr[TR[tr]]
        m = LogisticRegression(max_iter=1000).fit(Z[tr], y[tr], sample_weight=ns["w"][tr])
        st[te] = m.predict_proba(Z[te])[:, 1]
    OOF[("stacking", t)] = st

ns["KINDS"] = ["gb", "media", "rangos", "gb+reglas", "stacking"]
exec(compile("RESULTS, SWEEPS = {}, {}" + post, "train_v0_sweep", "exec"), ns)
R = ns["RESULTS"]
score = lambda r: (r["sim"]["sens1"] + r["tilt"]["sens1"] + r["sim"]["sens2"] + r["tilt"]["sens2"]) / 4
print("\nmodelo      t1/t2       AUROC  AUROC tilt  avisa sim N1/N2  avisa tilt N1/N2  falsas/h sanos N1/N2  nota")
for k in ns["KINDS"]:
    r = R[k]
    print(f"{k:10s}  {r['t1']:.2f}/{r['t2']:.2f}  {r['auroc_y1']:.3f}  {r['auroc_y1_tilt']:.3f}       "
          f"{r['sim']['sens1']:.0%}/{r['sim']['sens2']:.0%}          {r['tilt']['sens1']:.0%}/{r['tilt']['sens2']:.0%}"
          f"           {r['sanos']['fa1_h']:.3f}/{r['sanos']['fa2_h']:.3f}          {score(r):.3f}")
json.dump({k: R[k] for k in ns["KINDS"]}, open("ml/reports/ensemble_v0.json", "w", encoding="utf-8"),
          ensure_ascii=False, indent=1, default=float)
