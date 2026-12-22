import json,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
r=json.load(open('resultados.json',encoding='utf-8')); p=r['prevalencia']; es=lambda x:f'{x:.0f} %'
plt.rcParams['font.family']=['Segoe UI','DejaVu Sans']; ink,mut='#122B40','#5B6B78'
f,a=plt.subplots(figsize=(10,5.8),dpi=180); f.patch.set_facecolor('#FFF8E7'); a.set_facecolor('#FFF8E7')
x=range(len(p)); a.bar(x,[v['pct'] for v in p],.62,color=['#D9483B' if i<2 else '#00796B' for i in x],zorder=2)
for i,v in enumerate(p):
    a.plot([i,i],v['ic'],color=ink,lw=1.6,zorder=3); a.text(i,v['ic'][1]+.8,es(v['pct']),ha='center',fontsize=15,weight='bold',color=ink)
a.set_xticks(list(x),[f"{v['horas']} h\nn = {v['n']:,}".replace(',','.') for v in p],fontsize=11.5,color=ink)
a.set_ylim(0,41); a.set_yticks([0,10,20,30,40],['0 %','10 %','20 %','30 %','40 %'],color=mut); a.grid(axis='y',color='#E3DCC8',lw=.8,zorder=0); a.tick_params(length=0)
for s in a.spines.values(): s.set_visible(False)
f.text(.06,.94,'Quien duerme menos de 6 horas refiere más sensación de desmayo',fontsize=18,weight='bold',color=ink)
f.text(.06,.885,'Adultos que se sintieron mareados o a punto de desmayarse en el último año, según las horas de sueño entre semana',fontsize=11.3,color=mut)
f.text(.06,.03,'5.984 adultos de EE. UU. (20–69 años), NHANES 2021–2023, CDC. Porcentajes ponderados; líneas: intervalo del 95 %. Encuesta: muestra relación,\nno causa. No son desmayos confirmados ni participantes de PulseKin.',fontsize=9.2,color=mut)
f.subplots_adjust(left=.075,right=.975,top=.84,bottom=.215); f.savefig('sueno_y_desmayo.png',facecolor=f.get_facecolor())
