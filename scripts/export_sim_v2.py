"""Refit profile C for the simulator. No per-person data in the web export."""
import tilt_alarm as a
import tilt_confirmation as c
import tilt_features
import numpy as np
import json
from pathlib import Path
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge

f,_=tilt_features.cohort()
t,ids=f.tts.values,f.id.values
x=a.predictors(f,"C")
names=[k for k in f if k.startswith(("a_","b_","c_"))]
y=(t>=a.LEAD)&(t<=a.HORIZON)
use=y|(t>a.PRE)
med=np.nanmedian(x[use],0)
scale=np.maximum(1e-6,np.nanstd(x[use],0))
z=np.nan_to_num((x-med)/scale).clip(-3,3)
lr=a.LogisticRegression(C=6.5/use.sum(),class_weight="balanced",max_iter=300).fit(z[use],y[use])
score=lr.decision_function(z)
assert np.allclose(score,a.fit_score(x,t,np.ones(len(t),bool),np.ones(len(t),bool)))
ix=[names.index(k) for k in c.FEATURES]
target=-f.d_sys_d90.values
valid=np.isfinite(target)
sc=StandardScaler().fit(x[valid][:,ix])
r=c.Ridge(alpha=150).fit(c.clipped(sc.transform(x[valid][:,ix])),target[valid].clip(-.35,.35))
est=r.predict(c.clipped(sc.transform(x[:,ix])))
assert np.allclose(est,c.estimate_change(x[:,ix],target,x[:,ix]))
oof=np.mean([a.crossfit(x,t,ids,s)[0] for s in a.SEEDS],0)
cut=float(a.thresholds(a.changes(oof,ids),t,ids)[-1])
def pack(mu,sd,w,b):
 return dict(mean=mu.tolist(),scale=sd.tolist(),w=w.tolist(),b=float(b))
model=dict(names=names,cut=cut,ix=ix,primary=pack(med,scale,lr.coef_[0],lr.intercept_[0]),support=pack(sc.mean_,sc.scale_,r.coef_,r.intercept_))
# Synthetic transitions between pooled feature centroids.
for key,mask in [('rest',t>300),('rise',(t>=30)&(t<=60))]:
 model[key]=np.nanmean(x[mask],0).tolist()
Path('web/js/model_v2.json').write_text(json.dumps(model,allow_nan=False))
active=c.alarms(score,est,np.full((len(t),4),cut),ids)[4]['supported']
npfile=Path('ml_v2/data/research/v2check.json')
npfile.parent.mkdir(exist_ok=True,parents=True)
npfile.write_text(json.dumps([np.where(np.isnan(x),None,x).tolist(),a.boundaries(ids).tolist(),score.tolist(),est.tolist(),active.tolist(),a.onsets(active,ids).tolist()],allow_nan=False))
print(cut,len(names),active.sum())

