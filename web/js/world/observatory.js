import {compatibleScatter,drawScatter} from './scatter.js';
import {compatibleConfirmation,confirmationMarkup} from './confirmation.js';
import {compatibleStudy,studyMarkup} from './alerts-study.js';
import {compatibleV2,drawClouds,v2Rows} from './v2-views.js';
import {profiles as inputs} from './profiles.js';
const profiles=inputs.map(p=>p.label);
const colors=inputs.map(p=>p.color);
const keys='ABCD';
const fmt=(n,d=3)=>n.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const $=s=>document.querySelector(s);
const limits=[1,2,4];
const percent=n=>fmt(n*100,1)+' %';
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;

export function comparison(data,curves,h,limit){
  return Array.from(keys,k=>{
    const id=h+'/'+k,row=data.watch.rows[id];
    return {...row,alarm:row[limit],point:curves?.[id]?.points[limit]};
  });
}

// Never draw a curve for a changed report, even when rounded areas happen to match.
export function compatible(roc,data){
  if(roc?.schema!==2||!data?.hashes?.[data.source]||roc.sourceHash!==data.hashes[data.source])return false;
  return Object.entries(data.watch.rows).every(([key,row])=>{
    const line=roc.curves?.[key],a=line?.tpr;
    if(line?.auc!==row.auc||!Array.isArray(a)||a.length!==201||a.at(-1)!==1)return false;
    if(!a.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=1&&(!i||a[i-1]<=v)))return false;
    let prev;
    for(const limit of limits){
      const p=line.points?.[limit];
      if(!p||![p.cut,p.fpr,p.tpr].every(unit))return false;
      if(prev&&(p.cut>prev.cut||p.fpr<prev.fpr||p.tpr<prev.tpr))return false;
      // Allow vertical steps at a grid boundary. The curve samples retain
      // the highest sensitivity at or below each false-positive rate.
      const lo=Math.ceil((p.fpr-.000001)*200)-1,hi=Math.min(200,Math.ceil((p.fpr+.000001)*200));
      if((lo>=0&&a[lo]>p.tpr+.00001)||p.tpr>a[hi]+.00001)return false;
      prev=p;
    }
    const lower=a.slice(0,-1).reduce((sum,v)=>sum+v,0)/200;
    return row.auc>=lower-.00051 && row.auc<=lower+.00551;
  });
}

// Keep a common scale across all limits and profiles of this horizon.
// Both studies side by side. Every figure comes from the loaded reports.
export function headlines(data,c,v2){
  const row=data.watch.rows['120/C'],n=data.watch.con_sincope,a=row[4],r=c?.rows[4].supported;
  const first={hits:Math.round(a.sens*n),n,sens:a.sens,fa:a.fa,lead:a.lead,vars:row.n,auc:row.auc};
  const final=r?{hits:r.detected,n,sens:r.detected/n,fa:r.false_alarms/c.hours,lead:r.lead_median_s,ci:r.ci95,auc:v2?.rows['120/C'].auc,
    mean:r.checks.reduce((s,x)=>s+x[0],0)/r.checks.length/n,meanFa:r.checks.reduce((s,x)=>s+x[1],0)/r.checks.length/c.hours}:null;
  return {first,final};
}
function whyMarkup({first:a,final:b}){
  if(!b)return '';
  const rows=[
    ['Pregunta','¿Qué aporta cada sensor?','¿Cuántos síncopes avisamos a tiempo?'],
    ['Modelo','Gradient Boosting · '+a.vars+' características','Regresión logística regularizada · 155 características'],
    ['Cuándo avisa','El riesgo supera un umbral en dos lecturas','Sube frente al historial de la persona y pasa la doble comprobación'],
    ['Umbral','Elegido sobre las mismas predicciones que se evalúan','Elegido solo con los pacientes de entrenamiento'],
    ...(b.auc?[['AUROC a 2 min',percent(a.auc),percent(b.auc)]]:[]),
    ['Avisados',a.hits+' de '+a.n+' · '+percent(a.sens),b.hits+' de '+b.n+' · '+percent(b.sens)],
    ['Falsas alarmas/h',fmt(a.fa,2),fmt(b.fa,2)],
    ['Antelación mediana',fmt(a.lead,0)+' s',fmt(b.lead,0)+' s']];
  return `<summary>¿Por qué aparecen ${percent(a.sens)} y ${percent(b.sens)}?</summary>
    <p><b>Son dos modelos distintos evaluados con los mismos pacientes.</b> El estudio inicial sirvió para comparar sensores. Después desarrollamos v2 con las señales del perfil C.</p>
    <div class="scroll" tabindex="0" role="region" aria-label="Comparación de los dos estudios"><table><thead><tr><th></th><th>1 · Estudio inicial</th><th>2 · Modelo final v2</th></tr></thead>
    <tbody>${rows.map(([h,x,y])=>`<tr><th scope="row">${h}</th><td>${x}</td><td>${y}</td></tr>`).join('')}</tbody></table></div>
    <p>Perfil C en ambos casos. El inicial, a 2 min y con un máximo de 4 falsas alarmas/h. Cambian varias cosas a la vez, así que la mejora no se puede atribuir a una sola.</p>
    <p><b>El ${percent(b.sens)} es el resultado del primer reparto</b> (IC 95 %, ${b.ci.map(percent).join(' – ')}). En diez repartos adicionales, la media fue del ${percent(b.mean)}, con ${fmt(b.meanFa,2)} falsas alarmas/h. v2 se diseñó con estos mismos pacientes y falta probarlo con otros.</p>`;
}

export function detailWidth(lines){
  const max=Math.max(...lines.flatMap(line=>limits.map(l=>line.points[l].fpr)));
  return Math.min(1,Math.max(1,Math.ceil(max*10))/10);
}
const tick=value=>fmt(100*value,Math.round(1000*value)%10?1:0)+'%';
function rocChart(lines,selected,point,zoom,shown=[0,1,2,3]){
  const width=detailWidth(shown.map(i=>lines[i])),end=zoom?width:1;
  const axes=[0,.25,.5,.75,1].map(v=>{
    const x=52+414*v,y=200-v*182;
    return `<path stroke="#b8cbc8" d="M${x} 18V200M52 ${y}H466"/>
      <text x="${x}" y="218" text-anchor="middle">${tick(v*end)}</text><text x="44" y="${y+4}" text-anchor="end">${tick(v)}</text>`;
  }).join('');
  const paths=[...shown].sort((a,b)=>(a===selected)-(b===selected)).map(i=>{
    // Include all three exact points, even between two of the 201 grid samples.
    const samples=lines[i].tpr.slice(0,Math.round(200*end)+1).map((tpr,j)=>({fpr:j/200,tpr}));
    // The v2 rule is not a cutoff on its risk curve, so its points stay off the line.
    if('cut' in lines[i].points[1])samples.push(...Object.values(lines[i].points));
    samples.sort((a,b)=>a.fpr-b.fpr||a.tpr-b.tpr);
    const points=samples.map(p=>(52+p.fpr*414/end).toFixed(2)+','+(200-182*p.tpr).toFixed(2)).join(' ');
    return `<polyline points="52,200 ${points}" stroke="${colors[i]}" stroke-width="${i===selected?3.7:2}" opacity="${i===selected?1:.48}"/>`;
  }).join('');
  const x=52+414*point.fpr/end,y=200-182*point.tpr;
  const info='Falsos positivos '+percent(point.fpr)+' · Sensibilidad '+percent(point.tpr);
  return `<svg class="roc" role="img" aria-label="Curvas ROC por ventana hasta ${tick(end)} de falsos positivos. Perfil ${keys[selected]}. ${info}" viewBox="-12 0 508 245">
    <g class="axisLabels">${axes}<text x="259" y="238" text-anchor="middle">Tasa de falsos positivos</text>
      <text transform="translate(-1 109) rotate(-90)" text-anchor="middle">Sensibilidad</text></g>
    <path d="M52 200L466 ${200-182*end}" stroke="#718591" stroke-width="1.4" stroke-dasharray="5 6"/>${paths}
    <g class="operating" transform="translate(${x} ${y})">
      <path d="M${52-x} 0H0V${200-y}" stroke="#162843" stroke-dasharray="3 4" stroke-width="1.8"/>
      <circle r="10" fill="white"/><circle r="7" stroke-width="3" stroke="#18253f" fill="#ffce5e"/>
    </g></svg><div class="curve-foot"><div class="point-label">${info}</div>
    ${width<1?`<button id="zoom-roc" aria-pressed="${zoom}" title="Cambiar la escala de falsos positivos">
    <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="M15 15L22 22M6 10h8${zoom?'':'M10 6v8'}"/></svg>
    ${zoom?'Ver todo':'0–'+tick(width)}</button>`:''}</div>`;
}

export function observatory(data){
  let h=120,limit=4,profile=2,view='confirmation',curves,waitingForRoc=false,zoom=false;
  let study=null,ready=false,confirmation=null,checked=false,v2=null;
  const experiment={budget:4,repeated:false};
  const cloud={kind:'tsne',h:60,only:false},cloud2={kind:'risk',h:120,only:false};
  let scatter,loaded=false;
  // The final model uses profile C. The other profiles stay behind a second tab.
  let all=false;
  if(data)fetch('./data/dispersion.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(d=>{
    if(compatibleScatter(d,data))scatter=d;
  }).catch(()=>{}).finally(()=>{
    loaded=true;
    if(view==='scatter'&&$('#study'))draw();
  });
  const settings={policy:'change',profile:2,rate:4};
  if(data)fetch('./data/avisos.json',{cache:'no-cache'}).then(r=>r.ok?r.text():'').then(async text=>{
    const s=JSON.parse(text);
    if(!compatibleStudy(s,data))return;
    study=s;ready=true;
    if(view==='alerts'&&$('#study'))draw();
    const d=await fetch('./data/confirmacion.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null);
    if(await compatibleConfirmation(d,study,text))confirmation=d;
    const e=await fetch('./data/v2.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null);
    if(compatibleV2(e,study,confirmation))v2=e;
    if($('#why'))compare();
  }).catch(()=>{}).finally(()=>{
    checked=true;ready=true;
    if($('#study')&&(view==='confirmation'||second()||(view==='alerts'&&!study)))draw();
  });
  if(data)fetch('./data/roc.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(roc=>{
    if(!compatible(roc,data))return;
    curves=roc.curves;
    if($('#rocView'))$('#rocView').hidden=false;
    if(waitingForRoc){
      waitingForRoc=false;view='roc';
      if($('#rocView'))draw();
    }else if($('#rocView'))readout();
  }).catch(()=>{ /* The interval plot and table work independently of ROC samples. */ });
  // Views ending in 2 belong to the final model and never read the first study.
  const second=()=>view.endsWith('2');
  const shown=()=>second()&&!all?[2]:[0,1,2,3];
  const active=()=>second()&&!all?2:profile;
  // v2 does not use estimated respiration.
  const name=i=>second()&&i===1?'+ variabilidad y forma de la onda':profiles[i];
  const rows=()=>second()?v2Rows(v2,study,limit,h):comparison(data,curves,h,limit);
  function compare(){
    const both=headlines(data,confirmation,v2),b=both.final;
    $('#finalFigure').innerHTML=b?`<strong>${percent(b.sens)}</strong> avisados · ${fmt(b.fa,2)} falsas/h<small>Media de 10 repartos · ${percent(b.mean)}</small>`:'';
    $('#why').innerHTML=whyMarkup(both);
    $('#why').hidden=!b;
  }
  function readout(){
    if(['alerts','confirmation','scatter','map2'].includes(view)||(second()&&!v2))return;
    const picked=active(),row=rows()[picked],{alarm,point}=row;
    const metrics=[
      point&&'cut' in point?[fmt(point.cut),'Umbral de aviso']:[percent(row.auc),'AUROC'],
      [percent(alarm.sens),'Episodios avisados'],
      [fmt(alarm.fa,2),'Falsas alarmas/h'],
      [alarm.lead===null?'—':fmt(alarm.lead,1)+' s','Antelación mediana']
    ];
    $('#readout').innerHTML='<b>Perfil '+keys[picked]+'<span>'+(second()?'Objetivo '+limit+'/h · sin doble comprobación':'Límite '+limit+'/h')+'</span></b>'+metrics.map(([val,label])=>
      `<div><strong>${val}</strong>${label}</div>`).join('');
    for(const b of document.querySelectorAll('[data-profile]'))b.setAttribute('aria-pressed',String(+b.dataset.profile===picked));
    if(view==='roc')$('#curve').innerHTML=rocChart(Array.from(keys,k=>curves[h+'/'+k]),profile,point,zoom);
    if(view==='roc2')$('#curve').innerHTML=rocChart(Array.from(keys,k=>v2.rows[h+'/'+k]),picked,point,zoom,shown());
  }
  function draw(){
    const plot=$('#plot'),final=second(),missing=final&&!v2;
    for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));
    for(const box of document.querySelectorAll('.studyBox'))box.classList.toggle('current',!!box.querySelector('[data-view][aria-pressed=true]'));
    $('#profileTabs').hidden=!(view==='alerts'||(final&&view!=='map2'));
    for(const b of $('#profileTabs').querySelectorAll('button'))b.setAttribute('aria-pressed',String((b.dataset.all==='1')===all));
    const experimental=view==='alerts'||view==='confirmation'||view==='scatter'||view==='map2'||missing;
    for(const node of document.querySelectorAll('.dashboard .filters,#plot,#readout,#plotNote,#legacyMethod'))node.hidden=experimental;
    $('#study').hidden=!experimental;
    if(final)$('#legacyMethod').hidden=true;
    $('#v2Method').hidden=!final||experimental;
    $('#limitLabel').textContent=final?'Objetivo de falsas/h':'Máx. falsas alarmas/h';
    $('.dashIntro h3').textContent=experimental?'Modelo final v2 · ¿Cuántos episodios avisamos?':'Estudio inicial · ¿Qué aporta cada señal?';
    if(view==='scatter'){
      $('.dashIntro h3').textContent='Estudio inicial · ¿Dónde se mezclan las señales?';
      if(scatter)drawScatter($('#study'),scatter,data.watch.rows['120/B'].n,cloud);
      else $('#study').textContent=loaded?'Falta la dispersión de este informe. Las demás vistas siguen disponibles.':'Cargando la dispersión…';
      return;
    }
    if(missing){
      $('#study').textContent=checked?'Faltan las curvas de v2 para este informe. Las demás vistas siguen disponibles.':'Cargando las curvas de v2…';
      return;
    }
    if(view==='map2'){
      $('.dashIntro h3').textContent='Modelo final v2 · ¿Dónde se concentra el riesgo?';
      drawClouds($('#study'),v2,cloud2);
      return;
    }
    if(view==='confirmation'){
      $('.dashIntro h3').textContent='Modelo final v2 · ¿Cuántas falsas alarmas evitamos?';
      $('#study').innerHTML=confirmation?confirmationMarkup(confirmation,experiment):
        (checked?'Estos filtros no están disponibles para el informe actual. Consulta Avisos v2.':'Cargando la comparación…');
      return;
    }
    if(experimental){
      $('#study').innerHTML=study?studyMarkup(study,all?settings:{...settings,profile:2},all):
        (ready?'Los avisos no están disponibles para este informe. Consulta las otras pestañas.':'Cargando los avisos…');
      return;
    }
    const rr=rows(),shape=view.replace('2','');
    if(final)$('.dashIntro h3').textContent='Modelo final v2 · ¿Cómo ordena el riesgo?';
    plot.className=shape;
    if(shape==='table'){
      plot.innerHTML=`<div class="scroll" tabindex="0" role="region" aria-label="Tabla de resultados">
      <table><thead><tr><th>Perfil acumulativo</th><th>Variables</th><th>AUROC</th><th>IC 95 %</th><th>Falsas/h</th><th>Avisados</th><th>Mediana</th></tr></thead>
      <tbody>${shown().map(i=>{
        const r=rr[i],a=r.alarm;
        return `<tr><th scope="row"><button class="rowLabel" data-profile="${i}">${keys[i]} · ${name(i)}</button></th>
          <td data-field="Variables">${r.n}</td><td data-field="AUROC">${percent(r.auc)}</td><td data-field="IC 95 %">${r.ic.map(percent).join(' – ')}</td>
          <td data-field="Falsas/h">${fmt(a.fa,2)}</td><td data-field="Avisados"><strong>${percent(a.sens)}</strong></td><td data-field="Mediana">${a.lead===null?'—':fmt(a.lead,1)+' s'}</td></tr>`;
      }).join('')}${final?checkedRow():''}</tbody></table></div>`;
    }else{
      const names=shown().map(i=>{const {auc,ic,alarm}=rr[i];return `<button class="series" data-profile="${i}" style="--series:${colors[i]}">
        <span class="letter">${keys[i]}</span><span>${name(i)}</span>
        ${shape==='intervals'?`<span class="range" aria-hidden="true"><i style="left:${100*ic[0]}%;width:${100*(ic[1]-ic[0])}%"></i>
        <b style="left:${100*auc}%"></b></span>`:''}
        <strong class="auc">${percent(auc)}</strong><span class="sr"> AUROC, intervalo de confianza del 95 % de ${ic.map(percent).join(' a ')}</span>
        <span class="coverage" aria-hidden="true"><i style="width:${100*alarm.sens}%"></i></span>
        <strong class="covered">${percent(alarm.sens)}<span class="sr"> de episodios avisados</span></strong></button>`}).join('');
      const head=`<div class="metric-head"><span>Perfil</span><span>AUROC${shape==='intervals'?' · IC 95 %':''}</span><span>${rateLabel()}</span></div>`;
      plot.innerHTML=shape==='roc'?`<div id="curve"></div><div class="rocLegend">${head}${names}</div>`:
        head+names+'<div class="scales" aria-hidden="true"><span>0 %<i>50 % · azar</i>100 %</span><span>0 %<i>50 %</i>100 %</span></div>';
    }
    const note={intervals:'El AUROC es el porcentaje de veces que una ventana previa a un síncope recibe más riesgo que una de control. El 50 % equivale al azar. El límite de falsas alarmas cambia el umbral y la proporción de episodios avisados.',
      table:'El AUROC se mantiene al cambiar el límite. La mediana solo incluye episodios con aviso entre 30 y 300 s antes.',
      roc:'El punto amarillo marca el umbral elegido. Al cambiar el límite se mueve el punto sobre la misma curva ROC.',
      intervals2:'El AUROC es el porcentaje de veces que una ventana previa a un síncope recibe más riesgo que una de control. El 50 % equivale al azar. Al cambiar los minutos cambia el AUROC, pero no los avisados, porque v2 es un único modelo. Los avisados se cuentan antes de la doble comprobación.',
      table2:'v2 avisa cuando el riesgo sube frente al historial de la persona. La última fila es el modelo final completo. Los intervalos se estiman remuestreando personas.',
      roc2:'El punto amarillo es la regla de aviso de v2. No cae sobre la curva porque decide por la subida personal y la curva mide el nivel de riesgo.'};
    $('#plotNote').textContent=note[view];
    readout();
  }
  function rateLabel(){return 'Avisados · '+(second()?'objetivo ':'≤ ')+limit+'/h'}
  function checkedRow(){
    const r=confirmation.rows[limit].supported,c=v2.rows[h+'/C'];
    return `<tr><th scope="row">C + doble comprobación · modelo final</th><td data-field="Variables">${c.n}</td><td data-field="AUROC">${percent(c.auc)}</td>
      <td data-field="IC 95 %">${c.ic.map(percent).join(' – ')}</td><td data-field="Falsas/h">${fmt(r.false_alarms/confirmation.hours,2)}</td>
      <td data-field="Avisados"><strong>${percent(r.detected/r.positives)}</strong></td><td data-field="Mediana">${r.lead_median_s===null?'—':fmt(r.lead_median_s,1)+' s'}</td></tr>`;
  }
  function open(root){
    const w=data.watch,{first}=headlines(data);
    root.innerHTML=`<section class="dashboard">
      <div class="dashIntro"><h3>¿Qué aporta cada señal?</h3>
      <span>${w.personas} personas · ${w.con_sincope} con síncope · ${fmt(w.ventanas,0)} ventanas</span></div>
      <div class="modes">
        <section class="studyBox" aria-labelledby="firstStudy"><h4 id="firstStudy">1 · Estudio inicial <span>Elegir los sensores</span></h4>
          <p><strong>${percent(first.sens)}</strong> avisados · ${fmt(first.fa,2)} falsas/h<small>Perfil C · 2 min · máx. 4 falsas/h</small></p>
          <div class="choices"><button data-view="intervals">AUROC inicial</button><button data-view="roc" id="rocView" ${curves?'':'hidden'}>Curvas ROC</button><button data-view="table">Tabla</button><button data-view="scatter">Dispersión</button></div></section>
        <section class="studyBox" aria-labelledby="finalStudy"><h4 id="finalStudy">2 · Modelo final v2 <span>El que usa la demo</span></h4>
          <p id="finalFigure"></p>
          <div class="choices"><button data-view="confirmation">Resultado v2</button><button data-view="alerts">Avisos v2</button><button data-view="intervals2">AUROC v2</button><button data-view="roc2">Curvas ROC v2</button><button data-view="table2">Tabla v2</button><button data-view="map2">Dispersión v2</button></div>
          <div id="profileTabs" role="group" aria-label="Perfiles de v2"><button data-all="0">Perfil C · elegido</button><button data-all="1">Comparar perfiles</button></div></section>
        <details class="method" id="why" hidden></details>
        <div class="filters"><label id="horizonLabel">Predicción a <select id="horizon">${[60,120,300].map(t=>`<option value="${t}">${t/60} min</option>`).join('')}</select></label>
        <div id="limit" role="group" aria-label="Falsas alarmas por hora"><span id="limitLabel">Máx. falsas alarmas/h</span>
          ${limits.map(n=>`<button data-limit="${n}" aria-pressed="${n===limit}">${n}</button>`).join('')}</div></div>
      </div>
      <div id="study" hidden></div>
      <div id="plot"></div>
      <div id="readout" role="status" aria-atomic="true"></div>
      <small id="plotNote"></small>
      <details class="method review"><summary>Revisión académica · ¿Cómo se justifican las metas?</summary>
      <p>La dirección del curso pidió explicar el origen de las metas iniciales del 90 % de detección y una falsa alarma al día. Eran aspiraciones del equipo. No se han validado como objetivos clínicos.</p>
      <p>Con 90 % de sensibilidad aún se perdería uno de cada diez episodios. El AUROC mide la ordenación del riesgo por ventana. Para evaluar la ayuda contamos episodios avisados, tiempo de margen y falsas alarmas por persona y hora.</p>
      <p>En el primer reparto con doble comprobación se anticiparon 30 de 42 episodios. Hubo 108 falsas alarmas en 44,075 horas de control. Una prueba de inclinación no permite estimar una jornada de uso cotidiano.</p>
      <p>Cardiología señaló que una vibración y una llamada innecesaria tienen costes distintos. En una prueba de uso diario mediríamos por separado los episodios perdidos, las falsas alarmas por usuario y la proporción de avisos acertados.</p></details>
      <details class="method" id="v2Method" hidden><summary>Método y fuente de los datos de v2</summary>
      <p>Una regresión logística por perfil, entrenada con ventanas de 30 a 120 s antes del episodio. Cada persona se evalúa con modelos que no la vieron al entrenar. Los intervalos se estiman remuestreando personas.</p>
      <p>En el estudio inicial se entrenó un modelo para cada horizonte. En v2 los minutos solo cambian qué ventanas se cuentan como previas al calcular el AUROC y la curva. El objetivo de falsas alarmas cambia el umbral de aviso.</p>
      <p>El punto de la curva ROC cuenta ventanas con la regla de aviso activa, sin la doble comprobación. Los episodios avisados y las falsas alarmas por hora se cuentan por inicio de aviso. Son unidades distintas.</p></details>
      <details class="method" id="legacyMethod"><summary>Método y fuente de los datos</summary>
      <p>Perfiles acumulativos reconstruidos con señales de mesa basculante. Cada persona queda en un solo grupo por partición. Los intervalos se estiman remuestreando personas. La presión también interviene al localizar el episodio.</p>
      <p>El horizonte define qué ventanas aprende a distinguir el modelo. El límite de falsas alarmas cambia el umbral de aviso y mantiene el AUROC. Se cuenta un aviso útil entre 30 y 300 s antes del episodio. Las falsas alarmas se cuentan fuera de esos cinco minutos.</p>
      <p>El perfil D incluye presión continua como referencia. Las curvas resumen 201 puntos por perfil. El AUROC y el punto elegido se calculan con las predicciones por ventana fuera del entrenamiento.</p>
      <p>El eje horizontal mide la proporción de ventanas negativas que supera el umbral. Para contar alarmas por hora se exigen dos ventanas seguidas y se cuenta el inicio de cada alarma. Son unidades distintas.</p>
      <small>Fuente · ${data.source} · ${data.hashes[data.source]} · Resultados exploratorios. El simulador utiliza el modelo final v2.</small></details>
    </section>`;
    $('#horizon').value=String(h);
    $('#horizon').onchange=e=>{h=+e.target.value;draw()};
    $('#limit').onclick=e=>{
      const b=e.target.closest('[data-limit]');
      if(!b||limit===+b.dataset.limit)return;
      limit=+b.dataset.limit;
      for(const item of $('#limit').querySelectorAll('button'))item.setAttribute('aria-pressed',String(item===b));
      if(view.startsWith('table')){draw();return}
      const rr=rows();
      $('#plot .metric-head span:last-child').textContent=rateLabel();
      $('#plot').querySelectorAll('.series').forEach(item=>{
        const {sens}=rr[+item.dataset.profile].alarm;
        item.querySelector('.coverage i').style.width=100*sens+'%';
        item.querySelector('.covered').firstChild.data=percent(sens);
      });
      readout();
    };
    $('#study').onchange=e=>{
      if(e.target.id!=='study-policy')return;
      settings.policy=e.target.value;
      draw();$('#study-policy').focus({preventScroll:true});
    };
    $('.dashboard').onclick=e=>{
      const filter=e.target.closest('[data-repeat],[data-budget]');
      if(filter){
        const field=filter.hasAttribute('data-repeat')?'repeat':'budget';
        const value=+filter.dataset[field];
        if(field==='repeat')experiment.repeated=!!value;
        else experiment.budget=value;
        draw();$('#study [data-'+field+'="'+value+'"]').focus({preventScroll:true});
        return;
      }
      const control=e.target.closest('[data-rate],[data-signal]');
      if(control){
        const field=control.hasAttribute('data-rate')?'rate':'signal';
        const value=+control.dataset[field];
        settings[field==='rate'?'rate':'profile']=value;
        draw();$('#study [data-'+field+'="'+value+'"]').focus({preventScroll:true});
        return;
      }
      const scope=e.target.closest('[data-all]');
      if(scope){all=scope.dataset.all==='1';if(!all)profile=settings.profile=2;draw();return}
      if(e.target.closest('#zoom-roc')){
        zoom=!zoom;readout();$('#zoom-roc')?.focus({preventScroll:true});return;
      }
      const profileButton=e.target.closest('[data-profile]'),mode=e.target.closest('[data-view]');
      if(profileButton){profile=+profileButton.dataset.profile;readout()}
      if(mode){waitingForRoc=false;view=mode.dataset.view;draw()}
    };
    compare();draw();
  }
  function restore(filters){
    zoom=false;all=false;
    ({h,limit,profile,view}=filters);
    Object.assign(cloud,{kind:'tsne',h:60,only:false},view==='scatter'&&filters.cloud);
    Object.assign(cloud2,{kind:'risk',h:120,only:false},view==='map2'&&filters.cloud);
    if(view==='confirmation')Object.assign(experiment,{budget:filters.budget??4,repeated:filters.repeated===true});
    waitingForRoc=view==='roc'&&!curves;
    if(waitingForRoc)view='intervals';
  }
  return {open,restore,filters:()=>({h,limit,profile,view:waitingForRoc?'roc':view,...(view==='confirmation'?experiment:{}),...(view==='scatter'?{cloud:{...cloud}}:{}),...(view==='map2'?{cloud:{kind:cloud2.kind,h:cloud2.h,only:cloud2.only}}:{})}),
    reset:()=>restore({h:120,limit:4,profile:2,view:'confirmation'})};
}
