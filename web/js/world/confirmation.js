// Compare the same reconstructed C profile and the same eligible episodes.
const methods=['v2','sustained','supported'];
const names=['Avisos v2','Subida sostenida','Doble comprobación'];
const budgets=[1,2,3,4];
const num=(x,d=0)=>x.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(x,n)=>num(x/n*100,1)+' %';
const count=(n,max=Infinity)=>Number.isInteger(n)&&n>=0&&n<=max;

export async function compatibleConfirmation(d,study,originalText){
  if(!study||d?.schema!==1||d.people!==study.people||d.episodes!==study.episodes||
    d.windows!==study.windows||d.hours!==study.hours||d.halfLife!==20||d.minimum!==.8||
    !Number.isFinite(d.hours)||d.hours<=0||d.episodes<=0||d.people<=d.episodes||
    !count(d.before_2100,d.episodes)||d.groups?.length!==11||!globalThis.crypto?.subtle)return false;
  const bytes=new TextEncoder().encode(originalText.replaceAll('\r\n','\n'));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==d.sourceHash)return false;
  const negatives=d.people-d.episodes;
  return budgets.every(n=>{
    const row=d.rows?.[n],base=row?.v2,ref=study.results.C.change[n];
    if(!base||n!==3&&(!ref||['detected','false_alarms','negatives_alerted','lead_median_s'].some(k=>base[k]!==ref[k])))return false;
    return methods.every(k=>{
      const r=row[k],p=r?.paired;
      return count(r?.detected,d.episodes)&&count(r.false_alarms)&&count(r.negatives_alerted,negatives)&&
        r.negatives_alerted<=r.false_alarms&&count(r.lead_at_least_60_s,r.detected)&&
        (r.detected?Number.isFinite(r.lead_median_s)&&r.lead_median_s>=30&&r.lead_median_s<=300:r.lead_median_s===null)&&
        count(p?.lost,base.detected)&&count(p.gained,d.episodes-base.detected)&&base.detected-p.lost+p.gained===r.detected&&
        count(r.before_2100,Math.min(d.before_2100,r.detected))&&r.detected-r.before_2100<=d.episodes-d.before_2100&&
        count(r.timing?.['-30'],d.episodes)&&Array.isArray(r.checks)&&r.checks.length===10&&
        r.checks.every(v=>Array.isArray(v)&&v.length===3&&count(v[0],d.episodes)&&count(v[1])&&count(v[2],negatives)&&v[2]<=v[1]);
    });
  });
}

export function comparisonRows(data,budget,repeated){
  return methods.map(k=>{
    const r=data.rows[budget][k];
    const mean=i=>r.checks.reduce((sum,c)=>sum+c[i],0)/r.checks.length;
    return repeated?[mean(0),mean(1),mean(2)]:[r.detected,r.false_alarms,r.negatives_alerted];
  });
}

export function confirmationMarkup(d,{budget,repeated}){
  const n=d.episodes,negative=d.people-n,group=d.rows[budget],b=group.v2,c=group.supported;
  const rows=comparisonRows(d,budget,repeated);
  const [[,fa0,neg0],,[hits,fa,neg]]=rows;
  const digits=repeated?1:0,reduce=fa0-fa;
  const lead=r=>r.lead_median_s===null?'—':num(r.lead_median_s,r.lead_median_s%1?1:0)+' s';
  const fewer=c.checks.filter((r,i)=>r[1]<b.checks[i][1]).length;
  const held=c.checks.filter((r,i)=>r[0]>=b.checks[i][0]).length;
  const worst=Math.max(...rows.map(r=>r[1]),1);
  const label=reduce<0?'más':'menos';
  const amount=fa0?pct(Math.abs(reduce),fa0):num(Math.abs(reduce),digits);
  const description=repeated?
    `En ${fewer} de 10 repartos hubo menos avisos falsos. En ${held} de 10 se avisaron tantos episodios como en v2 o más.`:
    `${c.paired.lost||c.paired.gained?`Se pierden ${c.paired.lost} episodios de v2 y se recuperan ${c.paired.gained}.`:'Se avisan los mismos episodios que en v2.'} Margen mediano entre los avisados, de ${lead(b)} a ${lead(c)}.`;
  return `<div class="study-controls confirm-controls">
    <div role="group" aria-label="Objetivo de calibración de v2">Objetivo · falsas/h ${budgets.map(x=>
      `<button data-budget="${x}" aria-pressed="${x===budget}">${x}</button>`).join('')}</div>
    <div role="group" aria-label="Repartos de pacientes">
      <button data-repeat="0" aria-pressed="${!repeated}">Original</button>
      <button data-repeat="1" aria-pressed="${repeated}">Media de 10 repartos</button>
    </div>
  </div>
  <div class="confirm-grid">
    <div class="confirm-card" role="status" aria-atomic="true">
      <span>Perfil C · Pulso reconstruido y ECG</span>
      <strong>${amount} ${label}</strong>
      <b>${num(fa0,digits)} → ${num(fa,digits)} avisos falsos</b>
      <span>${num(d.hours,2)} h de control${repeated?' por reparto':''}</span>
      <div><b>${pct(hits,n)} avisados</b>
        <span>${num(hits,digits)} de ${n} episodios${repeated?' de media':''}</span></div>
    </div>
    <div class="confirm-list">
      <div><span>Criterio</span><span>Avisados</span><span>Falsas/h</span></div>
      ${rows.map(([h,f],i)=>`<div><b>${names[i]}</b><span>${pct(h,n)}</span><b>${num(f/d.hours,2)}</b>
        <i aria-hidden="true"><i style="width:${100*f/worst}%"></i></i></div>`).join('')}
      <span>Las barras comparan las falsas alarmas por hora.</span>
    </div>
  </div>
  <p class="study-note"><b>Personas sin síncope que recibieron algún aviso${repeated?' de media':''} · ${num(neg0,digits)} → ${num(neg,digits)} de ${negative}.</b> ${description}</p>
  <p class="study-context">Mesa basculante · Validación interna · Sin prueba en muñeca. ${repeated?'Se reutilizan los mismos participantes.':'Cambia a la media de 10 repartos para comprobar la estabilidad.'}</p>
  <details class="method"><summary>Cómo se filtran los avisos y qué cambia al estimar el instante</summary>
    <p>Se compara el criterio «Cambio personal» del perfil C a igual umbral de partida. El objetivo sirve para calibrar v2 en los grupos de entrenamiento. Las tasas de la derecha son las observadas. El objetivo 3 añade una referencia intermedia.</p>
    <p>«Subida sostenida» exige que la media exponencial del cambio de riesgo alcance el 80 % del umbral, con una semivida de 20 s. «Doble comprobación» exige además que el pulso y el ECG indiquen una posible bajada de presión. El estimador aprendió con la presión de otras personas. El AUROC de la puntuación original no cambia.</p>
    <p>Cuenta un aviso nuevo entre 30 y 300 s antes del episodio estimado. En el reparto original, v2 avisó ${b.lead_at_least_60_s} episodios con un minuto o más de margen y la doble comprobación avisó ${c.lead_at_least_60_s}. Si se adelanta 30 s el instante estimado, los recuentos con el margen habitual pasan a ${b.timing['-30']} y ${c.timing['-30']}.</p>
    <p>En el reparto original, la doble comprobación avisó ${c.before_2100} de ${d.before_2100} episodios antes del minuto 35 de la prueba y ${c.detected-c.before_2100} de ${n-d.before_2100} a partir de ese momento. Los grupos se definen por el instante estimado del síncope. El modelo no utiliza el minuto de la prueba como predictor.</p>
    <p>Se exploraron alternativas en la misma cohorte. Los diez repartos adicionales cambian los grupos de entrenamiento y evaluación. Cada reparto promedia tres validaciones por persona. El simulador y su versión con Twilio aplican la doble comprobación a señales sintéticas. Estas cifras proceden solo de los pacientes reales.</p>
  </details>`;
}
