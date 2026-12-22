// AUROC, ROC and risk map of the final model. Public aggregates only.
import {bindCloud,cloudTools,drawScatter} from './scatter.js';
const keys=['A','B','C','D'],horizons=[60,120,300],rates=[1,2,4];
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const count=x=>Number.isInteger(x)&&x>=0;
const num=(x,d=0)=>x.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});

// Position, windows, then nested counts within 1, 2 and 5 minutes. The risk map adds people.
function validCells(cells,grid,windows,before,people){
  if(!Array.isArray(cells)||!cells.length)return false;
  const seen=new Set(),sum=[0,0,0,0];
  for(const c of cells){
    if(c.length!==(people?9:6)||!c.every(count)||c[0]>=grid||c[1]>=grid||!c[2]||c[3]>c[4]||c[4]>c[5]||c[5]>c[2])return false;
    if(people&&[6,7,8].some(i=>c[i]>c[i-3]||c[i]>people))return false;
    seen.add(c[0]+c[1]*grid);
    sum.forEach((_,i)=>{sum[i]+=c[i+2]});
  }
  return seen.size===cells.length&&sum[0]===windows&&(!before||before.every((n,i)=>n===sum[i+1]));
}
export function compatibleV2(d,study,confirmation){
  if(d?.schema!==2||!study||!confirmation||d.sourceHash!==confirmation.sourceHash||d.windows!==study.windows||
    d.horizons?.join()!==horizons.join()||d.before?.length!==3||!d.before.every(n=>count(n)&&n>0))return false;
  if(!horizons.every(h=>keys.every(k=>{
    const r=d.rows?.[h+'/'+k];
    return count(r?.n)&&unit(r.auc)&&(h!==study.horizon||Math.abs(r.auc-study.results[k].level.auroc_120s)<=.00051)&&
      r.ic?.length===2&&r.ic.every(unit)&&r.ic[0]<=r.auc&&r.auc<=r.ic[1]&&
      r.tpr?.length===201&&r.tpr.at(-1)===1&&r.tpr.every((v,i)=>unit(v)&&(!i||r.tpr[i-1]<=v))&&
      rates.every(n=>unit(r.points?.[n]?.fpr)&&unit(r.points[n].tpr));
  })))return false;
  const c=d.cloud;
  return validCells(d.map?.cells,d.map?.grid,d.windows,d.before,study.episodes)&&count(c?.missing)&&
    c.bounds?.length===2&&c.bounds.every(b=>b[0]===0&&b[1]>0)&&
    validCells(c.tsne,c.grid,d.windows,d.before)&&validCells(c.signals,c.grid,d.windows-c.missing);
}

// Same row shape as the first study. Alerts use the personal change rule of v2,
// a single model. The horizon only changes which windows count as positive.
export function v2Rows(d,study,rate,h){
  return keys.map(k=>{
    const a=study.results[k].change[rate],{n,auc,ic,points}=d.rows[h+'/'+k];
    return {n,auc,ic,point:points[rate],alarm:{sens:a.detected/a.positives,fa:a.fa_h,lead:a.lead_median_s}};
  });
}

const kinds=[['risk','Riesgo y subida'],['tsne','t-SNE'],['signals','Pulso y onda']];
export function drawClouds(host,d,state){
  const redraw=()=>drawClouds(host,d,state);
  if(state.kind==='risk'){
    drawMap(host,d,state);
    bindCloud(host,state,redraw);
  }else drawScatter(host,d.cloud,d.rows['120/C'].n,state,{letter:'C',kinds,redraw});
}

const mix=t=>'rgb('+[[62,92,116],[255,206,94]].reduce((a,b)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t)))+')';
function drawMap(host,d,state){
  const {h,only}=state,k=horizons.indexOf(h),col=3+k,g=d.map.grid,min=h/60+' min';
  const cells=d.map.cells.filter(c=>!only||c[col]),size=only?col:2;
  const share=c=>c[col]/c[2],base=d.before[k]/d.windows,top=Math.max(...cells.map(share)),most=Math.max(...cells.map(c=>c[size]));
  const x=c=>62+(c+.5)*500/g,y=r=>262-(r+.5)*250/g;
  const at=(c,r)=>cells.find(v=>v[0]===c&&v[1]===r);
  let now=at(...(state.cell??[g-1,g-1]))||cells[0];
  host.innerHTML=`${cloudTools(kinds,'C',state)}<div class="cloudGrid"><div class="cloudPlot">
    <svg viewBox="-12 0 611 330" tabindex="0" role="group" aria-label="Riesgo de v2 y subida frente al historial personal. Usa las flechas para recorrer las zonas.">
      ${[0,.5,1].map(t=>`<path d="M${62+t*500} 12V262M62 ${262-t*250}H562" stroke="#37516b"/>`).join('')}
      <text x="62" y="284">Bajo</text><text x="312" y="284">Medio</text><text x="556" y="284">Alto</text>
      <text x="312" y="312">Nivel de riesgo</text>
      <text x="38" y="258">Baja</text><text x="38" y="24">Sube</text>
      <text transform="translate(18 137) rotate(-90)">Frente a su historial</text>
      ${cells.map(c=>`<circle data-c="${c[0]}" data-r="${c[1]}" cx="${x(c[0])}" cy="${y(c[1])}" r="${(2.5+13*Math.sqrt(c[size]/most)).toFixed(1)}" fill="${mix(share(c)/top)}"/>`).join('')}
      <rect id="mapCursor" width="46" height="25" rx="7" fill="none" stroke="white" stroke-width="1.8" pointer-events="none"/>
    </svg><div class="mapKey"><span>0 %</span><i style="background:linear-gradient(90deg,${mix(0)},${mix(1)})"></i><span>${num(100*top)} % previas a un síncope</span></div></div>
    <div class="cloudCopy"><small>PERFIL C · ${d.rows['120/C'].n} VARIABLES</small>
      <div id="mapInfo" role="status"></div>
      <label><input type="checkbox" ${only?'checked':''}> Solo ventanas previas</label>
      <p>Arriba a la derecha, el riesgo es alto y además está subiendo. v2 decide el aviso por la subida.</p>
      <p><b>Tamaño</b>, número de ventanas${only?' previas':''}. <b>Color</b>, proporción previa a un síncope en ${min} o menos.</p></div></div>
    <details class="method"><summary>Cómo leer el gráfico · método y límites</summary>
    <p>Cada ventana se ordena de menor a mayor por su nivel de riesgo y por su subida frente al historial de la persona. Los ejes van en décimas partes, no en unidades clínicas. Cada círculo agrupa las ventanas de una casilla de ${g} × ${g}.</p>
    <p>Las puntuaciones proceden de personas que el modelo no vio al entrenar. Varias ventanas pueden ser de la misma persona y los círculos pequeños tienen pocas, así que su color es poco fiable. El gráfico no aplica el umbral ni la doble comprobación. v2 es un único modelo. Cambiar los minutos solo cambia qué ventanas se cuentan como previas. Para contar episodios avisados consulta Resultado v2.</p></details>`;
  const show=c=>{
    now=c;state.cell=[c[0],c[1]];
    const cursor=host.querySelector('#mapCursor');
    cursor.setAttribute('x',x(c[0])-23);cursor.setAttribute('y',y(c[1])-12.5);
    host.querySelector('#mapInfo').innerHTML=`<h4>${num(100*share(c),1)} % <span>de ${num(c[2])} ventanas</span></h4>
      <p>${c[col]?`${num(c[col])} preceden a un síncope en ${min} o menos. Vienen de ${c[col+3]} ${c[col+3]===1?'persona':'personas'}.`:`Ninguna precede a un síncope en ${min} o menos.`} La media del gráfico es ${num(100*base,1)}\u00a0%.</p>`;
  };
  const svg=host.querySelector('svg');
  svg.onclick=e=>{const t=e.target.closest('[data-c]');if(t)show(at(+t.dataset.c,+t.dataset.r))};
  svg.onkeydown=e=>{
    const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];
    if(!step)return;
    e.preventDefault();e.stopPropagation();
    let [c,r]=now;
    do{c+=step[0];r+=step[1]}while(c>=0&&r>=0&&c<g&&r<g&&!at(c,r));
    if(at(c,r))show(at(c,r));
  };
  show(now);
}
