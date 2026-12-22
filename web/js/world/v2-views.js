// AUROC, ROC and risk map of the final model. Public aggregates only.
const keys=['A','B','C','D'];
const unit=x=>Number.isFinite(x)&&x>=0&&x<=1;
const count=x=>Number.isInteger(x)&&x>=0;
const num=(x,d=0)=>x.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const share=c=>c[3]/c[2];

export function compatibleV2(d,study,confirmation){
  if(d?.schema!==1||!study||!confirmation||d.sourceHash!==confirmation.sourceHash||
    d.horizon!==study.horizon||d.windows!==study.windows||!count(d.before)||!d.before)return false;
  if(!keys.every(k=>{
    const r=d.rows?.[k];
    return count(r?.n)&&Math.abs(r.auc-study.results[k].level.auroc_120s)<=.00051&&
      r.ic?.length===2&&r.ic.every(unit)&&r.ic[0]<=r.auc&&r.auc<=r.ic[1]&&
      r.tpr?.length===201&&r.tpr.at(-1)===1&&r.tpr.every((v,i)=>unit(v)&&(!i||r.tpr[i-1]<=v));
  }))return false;
  const inside=v=>count(v)&&v<d.grid;
  return Array.isArray(d.map)&&d.map.every(c=>c.length===5&&inside(c[0])&&inside(c[1])&&c.every(count)&&
      c[2]>0&&c[3]<=c[2]&&c[4]<=c[3]&&c[4]<=study.episodes)&&
    d.map.reduce((s,c)=>s+c[2],0)===d.windows&&d.map.reduce((s,c)=>s+c[3],0)===d.before;
}

// Same row shape as the first study. Alerts use the personal change rule of v2.
export function v2Rows(d,study,rate){
  return keys.map(k=>{
    const a=study.results[k].change[rate],{n,auc,ic}=d.rows[k];
    return {n,auc,ic,alarm:{sens:a.detected/a.positives,fa:a.fa_h,lead:a.lead_median_s}};
  });
}

const mix=t=>'rgb('+[[62,92,116],[255,206,94]].reduce((a,b)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t)))+')';
export function drawMap(host,d,selected,choose){
  const g=d.grid,base=d.before/d.windows,top=Math.max(...d.map.map(share)),most=Math.max(...d.map.map(c=>c[2]));
  const corner=d.map.find(c=>c[0]===g-1&&c[1]===g-1);
  const x=c=>62+(c+.5)*500/g,y=r=>262-(r+.5)*250/g;
  const at=(c,r)=>d.map.find(v=>v[0]===c&&v[1]===r);
  let now=(selected&&at(...selected))||corner||d.map[0];
  host.innerHTML=`<div class="cloudGrid"><div class="cloudPlot">
    <svg viewBox="-12 0 611 330" tabindex="0" role="group" aria-label="Riesgo de v2 y subida frente al historial personal. Usa las flechas para recorrer las zonas.">
      ${[0,.5,1].map(t=>`<path d="M${62+t*500} 12V262M62 ${262-t*250}H562" stroke="#37516b"/>`).join('')}
      <text x="62" y="284">Bajo</text><text x="312" y="284">Medio</text><text x="556" y="284">Alto</text>
      <text x="312" y="312">Nivel de riesgo</text>
      <text x="38" y="258">Baja</text><text x="38" y="24">Sube</text>
      <text transform="translate(18 137) rotate(-90)">Frente a su historial</text>
      ${d.map.map(c=>`<circle data-c="${c[0]}" data-r="${c[1]}" cx="${x(c[0])}" cy="${y(c[1])}" r="${(2.5+13*Math.sqrt(c[2]/most)).toFixed(1)}" fill="${mix(share(c)/top)}"/>`).join('')}
      <rect id="mapCursor" width="46" height="25" rx="7" fill="none" stroke="white" stroke-width="1.8" pointer-events="none"/>
    </svg><div class="mapKey"><span>0 %</span><i style="background:linear-gradient(90deg,${mix(0)},${mix(1)})"></i><span>${num(100*top)} % previas a un síncope</span></div></div>
    <div class="cloudCopy"><small>PERFIL C · ${d.rows.C.n} VARIABLES</small>
      <div id="mapInfo" role="status"></div>
      <p>Arriba a la derecha, el riesgo es alto y además está subiendo. v2 decide el aviso por la subida.</p>
      <p><b>Tamaño</b>, número de ventanas. <b>Color</b>, proporción previa a un síncope en 2 min o menos.</p></div></div>
    <details class="method"><summary>Cómo leer el gráfico · método y límites</summary>
    <p>Cada ventana se ordena de menor a mayor por su nivel de riesgo y por su subida frente al historial de la persona. Los ejes van en décimas partes, no en unidades clínicas. Cada círculo agrupa las ventanas de una casilla de ${g} × ${g}.</p>
    <p>Las puntuaciones proceden de personas que el modelo no vio al entrenar. Varias ventanas pueden ser de la misma persona y los círculos pequeños tienen pocas, así que su color es poco fiable. El gráfico no aplica el umbral ni la doble comprobación. Para contar episodios avisados consulta Resultado v2.</p></details>`;
  const show=c=>{
    now=c;choose([c[0],c[1]]);
    const cursor=host.querySelector('#mapCursor');
    cursor.setAttribute('x',x(c[0])-23);cursor.setAttribute('y',y(c[1])-12.5);
    host.querySelector('#mapInfo').innerHTML=`<h4>${num(100*share(c),1)} % <span>de ${num(c[2])} ventanas</span></h4>
      <p>${c[3]?`${num(c[3])} preceden a un síncope en 2 min o menos. Vienen de ${c[4]} ${c[4]===1?'persona':'personas'}.`:'Ninguna precede a un síncope en 2 min o menos.'} La media del gráfico es ${num(100*base,1)}\u00a0%.</p>`;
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
