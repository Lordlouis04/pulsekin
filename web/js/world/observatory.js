const profiles=['Pulso','+ HRV, onda y respiración','+ ECG y tiempo de tránsito','+ Presión continua · ref.'];
const colors=['#8263c2','#007574','#d54536','#365ca8'];
const keys='ABCD';
const fmt=(n,d=3)=>n.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const $=s=>document.querySelector(s);

// Never draw a curve for a changed report, even when rounded areas happen to match.
export function compatible(roc,data){
  if(roc?.schema!==1||!data?.hashes?.[data.source]||roc.sourceHash!==data.hashes[data.source])return false;
  return Object.entries(data.watch.rows).every(([key,row])=>{
    const line=roc.curves?.[key],a=line?.tpr;
    if(line?.auc!==row.auc||!Array.isArray(a)||a.length!==201||a.at(-1)!==1)return false;
    if(!a.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=1&&(!i||a[i-1]<=v)))return false;
    const lower=a.slice(0,-1).reduce((sum,v)=>sum+v,0)/200;
    return row.auc>=lower-.00051 && row.auc<=lower+.00551;
  });
}

function rocChart(lines,selected){
  const axes=[0,.25,.5,.75,1].map((v,i)=>{
    const x=52+414*v,y=200-v*182,n=fmt(v,i%2?2:i===2?1:0);
    return `<path stroke="#b8cbc8" d="M${x} 18V200M52 ${y}H466"/>
      <text x="${x}" y="218" text-anchor="middle">${n}</text><text x="44" y="${y+4}" text-anchor="end">${n}</text>`;
  }).join('');
  const paths=[0,1,2,3].sort((a,b)=>(a===selected)-(b===selected)).map(i=>{
    const points=lines[i].map((n,j)=>(52+j*2.07).toFixed(2)+','+(200-182*n).toFixed(2)).join(' ');
    return `<polyline points="52,200 ${points}" stroke="${colors[i]}" stroke-width="${i===selected?3.7:2}" opacity="${i===selected?1:.48}"/>`;
  }).join('');
  return `<svg class="roc" role="img" aria-label="Curvas ROC por ventana. Perfil ${keys[selected]} resaltado" viewBox="0 0 490 245">
    <g class="axisLabels">${axes}<text x="259" y="238" text-anchor="middle">Tasa de falsos positivos</text>
      <text transform="translate(12 109) rotate(-90)" text-anchor="middle">Sensibilidad</text></g>
    <path d="M52 200L466 18" stroke="#718591" stroke-width="1.4" stroke-dasharray="5 6"/>${paths}</svg>`;
}

export function observatory(data){
  let h=120,limit=2,profile=1,view='intervals',curves,waitingForRoc=false;
  if(data)fetch('./data/roc.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(roc=>{
    if(!compatible(roc,data))return;
    curves=roc.curves;
    if(waitingForRoc){
      waitingForRoc=false;view='roc';
      if($('#rocView'))draw();
    }
    if($('#rocView'))$('#rocView').hidden=false;
  }).catch(()=>{ /* The interval plot and table work independently of ROC samples. */ });
  const rows=()=>Array.from(keys,k=>data.watch.rows[h+'/'+k]);
  function readout(){
    const row=rows()[profile],alarm=row[limit];
    const metrics=[
      [fmt(row.auc),'AUROC'],
      [fmt(alarm.sens*100,1)+' %','Episodios avisados'],
      [fmt(alarm.fa,2),'Falsas alarmas/h'],
      [alarm.lead===null?'—':fmt(alarm.lead,1)+' s','Antelación mediana']
    ];
    $('#readout').innerHTML='<b>Perfil '+keys[profile]+'</b>'+metrics.map(([val,label])=>
      `<div><strong>${val}</strong>${label}</div>`).join('');
    for(const b of document.querySelectorAll('[data-profile]'))b.setAttribute('aria-pressed',String(+b.dataset.profile===profile));
    if(view==='roc')$('#curve').innerHTML=rocChart(Array.from(keys,k=>curves[h+'/'+k].tpr),profile);
  }
  function draw(){
    const rr=rows();
    const plot=$('#plot');
    for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));
    plot.className=view;
    if(view==='table'){
      plot.innerHTML=`<div class="scroll" tabindex="0" role="region" aria-label="Tabla de resultados">
      <table><thead><tr><th>Perfil acumulativo</th><th>Variables</th><th>AUROC</th><th>IC 95 %</th><th>Falsas/h</th><th>Avisados</th><th>Mediana</th></tr></thead>
      <tbody>${rr.map((r,i)=>{
        const a=r[limit];
        return `<tr><th scope="row"><button class="rowLabel" data-profile="${i}">${keys[i]} · ${profiles[i]}</button></th>
          <td>${r.n}</td><td>${fmt(r.auc)}</td><td>${r.ic.map(x=>fmt(x)).join(' – ')}</td>
          <td>${fmt(a.fa,2)}</td><td><strong>${fmt(a.sens*100,1)} %</strong></td><td>${a.lead===null?'—':fmt(a.lead,1)+' s'}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    }else{
      const names=rr.map(({auc,ic},i)=>`<button class="series" data-profile="${i}" style="--series:${colors[i]}">
        <span class="letter">${keys[i]}</span><span>${profiles[i]}</span>
        ${view==='intervals'?`<span class="range" aria-hidden="true"><i style="left:${100*ic[0]}%;width:${100*(ic[1]-ic[0])}%"></i>
        <b style="left:${100*auc}%"></b></span>`:''}
        <strong>${fmt(auc)}</strong><span class="sr"> AUROC, intervalo de confianza del 95 % de ${ic.map(x=>fmt(x)).join(' a ')}</span></button>`).join('');
      plot.innerHTML=view==='roc'?`<div id="curve"></div><div class="rocLegend"><b>Perfil · AUROC</b>${names}</div>`:
        names+'<div class="axis" aria-hidden="true"><span>0</span><span>0,5 · azar</span><span>1</span></div>';
    }
    const note={intervals:'Punto e intervalo de confianza del 95 % para el AUROC por ventana.',
      table:'Avisos entre 30 y 300 s antes del episodio. La mediana solo incluye los episodios avisados.',
      roc:'Curvas por ventana con predicciones fuera del entrenamiento. La diagonal indica el azar.'};
    $('#plotNote').textContent=note[view]+' D incluye presión continua como referencia.';
    readout();
  }
  function open(root){
    const w=data.watch;
    root.innerHTML=`<section class="dashboard">
      <div class="dashIntro"><h3>¿Qué aporta cada señal?</h3>
      <span>${w.personas} personas · ${w.con_sincope} con síncope · ${fmt(w.ventanas,0)} ventanas</span></div>
      <div class="modes">
        <div class="choices"><button data-view="intervals">AUROC</button><button data-view="roc" id="rocView" ${curves?'':'hidden'}>Curvas ROC</button><button data-view="table">Tabla</button></div>
        <div class="filters"><label>Predicción a <select id="horizon">${[60,120,300].map(t=>`<option value="${t}">${t/60} min</option>`).join('')}</select></label>
        <label>Máx. falsas alarmas/h <select id="limit"><option>1</option><option>2</option><option>4</option></select></label></div>
      </div>
      <div id="plot"></div>
      <div id="readout" role="status" aria-atomic="true"></div>
      <small id="plotNote"></small>
      <details class="method"><summary>Método y fuente de los datos</summary>
      <p>Perfiles acumulativos reconstruidos con señales de mesa basculante. Cada persona queda en un solo grupo por partición. Los intervalos se estiman remuestreando personas. La presión también interviene al localizar el episodio.</p>
      <p>El horizonte define qué ventanas aprende a distinguir el modelo. El límite de falsas alarmas cambia el umbral de aviso y mantiene el AUROC. Se cuenta un aviso útil entre 30 y 300 s antes del episodio. Las falsas alarmas se cuentan fuera de esos cinco minutos.</p>
      <p>La gráfica ROC resume la sensibilidad alcanzada en 201 puntos. El AUROC se calcula con todas las predicciones. Si cambia el informe, las curvas solo aparecen al recalcularlas.</p>
      <small>Fuente · ${data.source} · ${data.hashes[data.source]} · Resultados exploratorios. El simulador utiliza otro modelo.</small></details>
    </section>`;
    $('#horizon').value=String(h);$('#limit').value=String(limit);
    $('#horizon').onchange=e=>{h=+e.target.value;draw()};
    $('#limit').onchange=e=>{limit=+e.target.value;if(view==='table')draw();else readout()};
    $('.dashboard').onclick=e=>{
      const profileButton=e.target.closest('[data-profile]'),mode=e.target.closest('[data-view]');
      if(profileButton){profile=+profileButton.dataset.profile;readout()}
      if(mode){waitingForRoc=false;view=mode.dataset.view;draw()}
    };
    draw();
  }
  function restore(filters){
    ({h,limit,profile,view}=filters);
    waitingForRoc=view==='roc'&&!curves;
    if(waitingForRoc)view='intervals';
  }
  return {open,restore,filters:()=>({h,limit,profile,view:waitingForRoc?'roc':view}),
    reset:()=>restore({h:120,limit:2,profile:1,view:'intervals'})};
}
