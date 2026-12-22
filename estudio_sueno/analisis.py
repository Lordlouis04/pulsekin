"""Sueño y sensación de desmayo en NHANES 2021-2023 (CDC). Análisis fijado antes de ver resultados:
exposición = horas habituales entre semana (SLD012); respuesta = BAQ321D; referencia = 7 a 9 h.
Pesos de entrevista y errores de diseño (estratos y conglomerados, linealización de Taylor)."""
import json, numpy as np, pandas as pd
from scipy import stats
r=lambda f:pd.read_sas(f'datos/{f}.xpt',format='xport')
d=r('DEMO_L').merge(r('BAQ_L')[['SEQN','BAQ321D']],on='SEQN').merge(r('SLQ_L')[['SEQN','SLD012','SLD013']],on='SEQN').merge(r('DPQ_L'),on='SEQN',how='left')
n0=len(d); d=d[d.BAQ321D.isin([1,2])&d.SLD012.notna()&(d.WTINT2YR>0)&d.RIDAGEYR.between(20,69)].copy()
d['y']=(d.BAQ321D==1)*1.; h=d.SLD012
q=[c for c in d if c.startswith('DPQ0') and c!='DPQ030']      # PHQ sin el ítem de sueño
p=d[q].where(d[q].round()<=3); d['phq']=p.sum(axis=1).where(p.notna().all(axis=1)); assert len(q)==8,q
def design(X,y,w,st,psu,logit=True):
    b=np.zeros(X.shape[1])
    for _ in range(40):
        m=1/(1+np.exp(-X@b)) if logit else X@b; v=m*(1-m) if logit else np.ones(len(y))
        A=(X*(w*v)[:,None]).T@X; s=np.linalg.solve(A,X.T@(w*(y-m))); b+=s
        if abs(s).max()<1e-10:break
    U=X*(w*(y-(1/(1+np.exp(-X@b)) if logit else X@b)))[:,None]; M=0;df=0
    for k in np.unique(st):
        t=np.array([U[(st==k)&(psu==j)].sum(0) for j in np.unique(psu[st==k])]); g=len(t); t=t-t.mean(0); M=M+g/(g-1)*t.T@t; df+=g-1
    I=np.linalg.inv(A); return b,I@M@I,df
def run(X,s): return design(np.asarray(X,float),s.y.values,s.WTINT2YR.values,s.SDMVSTRA.values,s.SDMVPSU.values)
bins=[('< 5',h<5),('5–6',(h>=5)&(h<6)),('6–7',(h>=6)&(h<7)),('7–8',(h>=7)&(h<8)),('8–9',(h>=8)&(h<9)),('9–10',(h>=9)&(h<10)),('≥ 10',h>=10)]
out={'n':len(d),'n_original':n0,'casos':int(d.y.sum()),'prevalencia':[]}
# Prevalencia con IC por dominio: la muestra completa conserva el diseño
for name,m in bins:
    m=m.values.astype(float); w=d.WTINT2YR.values*m; b,V,df=design(np.ones((len(d),1)),d.y.values,w,d.SDMVSTRA.values,d.SDMVPSU.values)
    e=stats.t.ppf(.975,df)*V[0,0]**.5; f=lambda x:1/(1+np.exp(-x)); out['prevalencia'].append(dict(horas=name,n=int(m.sum()),casos=int((d.y*m).sum()),pct=100*f(b[0]),ic=[100*f(b[0]-e),100*f(b[0]+e)]))
def cats(s): z=s.SLD012; return {'<6':z<6,'6-7':(z>=6)&(z<7),'>9':z>9}
def model(s,adj):
    X=pd.DataFrame({'c':1.,**cats(s)},index=s.index).astype(float)
    if 'demo' in adj:
        X['mujer']=(s.RIAGENDR==2)*1.; X['edad']=(s.RIDAGEYR-45)/10; X['edad2']=X.edad**2; X['renta']=s.INDFMPIR
        for k in (1,2,4,6,7): X[f'r{k}']=(s.RIDRETH3==k)*1.
    if 'phq' in adj: X['phq']=s.phq
    b,V,df=run(X,s); o={}
    for i,k in enumerate(X.columns):
        if k in('<6','6-7','>9'): e=V[i,i]**.5; t=stats.t.ppf(.975,df); o[k]=dict(OR=np.exp(b[i]),ic=[np.exp(b[i]-t*e),np.exp(b[i]+t*e)],p=2*stats.t.sf(abs(b[i]/e),df))
    return dict(n=len(s),df=df,**o)
c=d.dropna(subset=['INDFMPIR','phq'])
out['modelos']={'sin_ajuste':model(d,''),'demografico':model(d.dropna(subset=['INDFMPIR']),'demo'),'demo_mismos_casos':model(c,'demo'),'mas_animo':model(c,'demo phq'),'sin_ajuste_mismos_casos':model(c,'')}
out['spearman']=dict(zip(('rho','p'),map(float,stats.spearmanr(d.SLD012,d.y))))
k=d[d.SLD012<=8]; out['spearman_hasta_8h']=dict(zip(('rho','p'),map(float,stats.spearmanr(k.SLD012,k.y))))
json.dump(out,open('resultados.json','w',encoding='utf-8'),ensure_ascii=False,indent=1,default=float)
if __name__=='__main__':
    print({a:out[a] for a in('n','n_original','casos','spearman','spearman_hasta_8h')})
    for x in out['prevalencia']: print(x['horas'],x['n'],x['casos'],round(x['pct'],1),[round(v,1) for v in x['ic']])
    for a,m in out['modelos'].items(): print(a,m['n'],m['df'],{k:(round(v['OR'],2),[round(z,2) for z in v['ic']],round(v['p'],4)) for k,v in m.items() if isinstance(v,dict)})
