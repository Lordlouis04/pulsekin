// Public aggregate results only. This module has no connection to the simulator.
const keys=['A','B','C','D'],rates=[1,2,4];
const names=['Pulso','+ Forma del pulso y variabilidad','+ ECG y llegada del pulso','+ Presión continua · referencia'];
const policies={level:'Nivel de riesgo',blend:'Nivel y cambio',change:'Cambio personal'};
const fmt=(x,n=1)=>x.toLocaleString('es-ES',{maximumFractionDigits:n,minimumFractionDigits:n});
const pct=x=>fmt(100*x)+' %';
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const count=x=>Number.isInteger(x)&&x>=0;

export function compatibleStudy(s,data){
  if(s?.schema!==1||!s.sourceHash||s.sourceHash!==data?.hashes?.[data.source]||
    s.people!==data.watch.personas||s.windows!==data.watch.ventanas||s.episodes!==data.watch.con_sincope||
    !count(s.episodes)||!s.episodes||s.episodes>s.people||s.horizon!==120||s.quiet!==90||
    s.lead?.[0]!==30||s.lead?.[1]!==300||!Number.isFinite(s.hours)||s.hours<=0)return false;
  return keys.every(k=>Object.keys(policies).every(p=>{
    const row=s.results?.[k]?.[p];
    return unit(row?.auroc_120s)&&rates.every(r=>{
      const a=row[r];
      return a?.positives===s.episodes&&count(a.detected)&&a.detected<=s.episodes&&
        unit(a.sensitivity)&&Math.abs(a.detected/s.episodes-a.sensitivity)<.000051&&
        count(a.false_alarms)&&Number.isFinite(a.fa_h)&&Math.abs(a.false_alarms/s.hours-a.fa_h)<.000051&&
        count(a.negatives_alerted)&&a.negatives_alerted<=s.people-s.episodes&&
        count(a.lead_at_least_60_s)&&a.lead_at_least_60_s<=a.detected&&
        count(a.new_starts)&&a.new_starts>=a.false_alarms+a.detected&&
        (a.detected===0?a.lead_median_s===null:Number.isFinite(a.lead_median_s)&&a.lead_median_s>=30&&a.lead_median_s<=300)&&
        Array.isArray(a.ci95)&&a.ci95.length===2&&a.ci95.every(unit)&&a.ci95[0]<=a.sensitivity&&a.ci95[1]>=a.sensitivity;
    });
  }));
}

export function studyMarkup(s,{policy,profile,rate},compare=true){
  const key=keys[profile],row=s.results[key][policy],a=row[rate];
  const lead=a.lead_median_s;
  const markers=Array.from({length:s.episodes},(_,i)=>`<i class="${i<a.detected?'hit':''}"></i>`).join('');
  return `<div class="study-controls">
    <label>Criterio <select id="study-policy">${Object.entries(policies).map(([v,name])=>
    `<option value="${v}" ${policy===v?'selected':''}>${name}</option>`).join('')}</select></label>
    <div role="group" aria-label="Objetivo de falsas alarmas por hora">Objetivo de falsas/h
      ${rates.map(r=>`<button data-rate="${r}" aria-pressed="${rate===r}">${r}</button>`).join('')}</div>
  </div>
  <div class="study-grid${compare?'':' solo'}">
    <div class="study-card" role="status" aria-atomic="true">
      <span>Perfil ${key} · Aviso entre 30 s y 5 min antes</span>
      <div><strong>${pct(a.detected/s.episodes)}</strong> <b>${a.detected} de ${s.episodes} episodios</b></div>
      <div class="study-dots" aria-hidden="true">${markers}</div>
      <span>IC 95 % · ${a.ci95.map(pct).join(' – ')}</span>
      <div class="study-measures"><span><b>${fmt(a.fa_h,2)}</b> falsas/h</span><span><b>${lead===null?'—':fmt(lead,lead%1?1:0)+' s'}</b> margen mediano</span></div>
    </div>
    ${compare?`<div class="study-list"><div><span>Señales acumuladas</span><span>Falsas/h</span><span>Avisados</span></div>
      ${keys.map((k,i)=>{
        const m=s.results[k][policy][rate];
        return `<button data-signal="${i}" aria-pressed="${i===profile}"><span>${k} · ${names[i]}</span><span>${fmt(m.fa_h,2)}</span><strong>${pct(m.detected/s.episodes)}</strong>
          <i aria-hidden="true"><i style="width:${100*m.detected/s.episodes}%"></i></i></button>`;
      }).join('')}
    </div>`:''}
  </div>
  <p class="study-note"><b>${a.false_alarms} avisos falsos en ${fmt(s.hours,2)} h de control.</b> ${a.negatives_alerted} de ${s.people-s.episodes} personas sin síncope recibieron algún aviso.</p>
  <p class="study-context">Mesa basculante · Instante estimado · ${key==='D'?'La presión también se usó para estimar el instante del síncope.':'Las señales de pulso se reconstruyeron a partir de la presión.'} Sin prueba en muñeca.</p>
  <details class="method"><summary>Cómo se evaluaron los avisos · AUROC del criterio «${policies[policy]}» ${pct(row.auroc_120s)} a 2 min</summary>
    <p>Estudio retrospectivo exploratorio. Los autores identificaron los casos positivos en mesa basculante. El equipo estimó el instante de cada episodio a partir de las señales. Cada punto representa un episodio evaluable, agrupado según recibió aviso o no.</p>
    <p>«Nivel» usa la puntuación del modelo. «Cambio» mide cuánto ha subido frente al historial reciente de esa persona. «Nivel y cambio» promedia ambos. Se exigen dos lecturas seguidas sobre el umbral y 90 s sin actividad para volver a avisar.</p>
    <p>Contamos solo avisos nuevos de 30 a 300 s antes. Los que empiezan más de 5 min antes o en personas sin episodio son falsos. En ${a.lead_at_least_60_s} episodios el primer aviso útil llegó con al menos un minuto de margen. Hubo ${a.new_starts} avisos en total, incluidas repeticiones. La cifra por hora se calcula sobre el tiempo de control. La mediana solo incluye episodios avisados. El objetivo sirve para ajustar el umbral y puede diferir del resultado observado.</p>
    <p>Validación interna por persona en cinco grupos, repetida tres veces. Para cada grupo se ajustan el modelo y los umbrales con los demás. El intervalo de Wilson resume la incertidumbre del recuento. Se exploraron distintas estrategias en la misma cohorte. Falta validación externa.</p>
    <small>v2 · Regresión logística. Resultado v2 muestra la doble comprobación. AUROC v2 y Curvas ROC v2 usan el nivel de riesgo, antes de decidir el aviso.</small>
  </details>`;
}
