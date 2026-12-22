const num=n=>n.toLocaleString('es-ES',{useGrouping:'always'});
const pct=(x,n)=>(100*x/n).toLocaleString('es-ES',{maximumFractionDigits:2})+' %';
const horizons=[60,120,300];

export function compatibleScatter(d,data){
  if(!d||d.schema!==1||d.grid!==48||!d.report||d.report!==data.hashes[data.source]||
    !Number.isInteger(d.missing)||d.missing<0||!Array.isArray(d.bounds)||d.bounds.length!==2||
    !d.bounds.every(b=>Array.isArray(b)&&b.length===2&&b[0]===0&&Number.isFinite(b[1])&&b[1]>0))return false;
  return ['tsne','signals'].every(k=>{
    const cells=d[k],seen=new Set();
    if(!Array.isArray(cells)||!cells.length||cells.length>d.grid**2)return false;
    let total=0;
    for(const c of cells){
      if(!Array.isArray(c)||c.length!==6||!c.every(Number.isSafeInteger))return false;
      const [x,y,n,a,b,e]=c,id=x+y*d.grid;
      if(seen.has(id)||x<0||x>=d.grid||y<0||y>=d.grid||n<1||a<0||a>b||b>e||e>n)return false;
      seen.add(id);total+=n;
    }
    return total+(k==='signals'?d.missing:0)===data.watch.ventanas;
  });
}

const control=(name,values,selected)=>values.map(([k,label])=>
  `<button data-cloud="${name}" data-value="${k}" aria-pressed="${selected===k}">${label}</button>`).join('');
export const cloudTools=(kinds,letter,{kind,h})=>`<div class="cloudTools"><div class="choices">${control('kind',kinds,kind)}</div>
    <div class="choices" role="group" aria-label="Horizonte del perfil ${letter}">${control('h',horizons.map(t=>[t,letter+t/60+' · '+t/60+' min']),h)}</div></div>`;
export function bindCloud(host,state,redraw){
  for(const b of host.querySelectorAll('[data-cloud]'))b.onclick=()=>{
    const {cloud,value}=b.dataset;
    state[cloud]=cloud==='h'?+value:value;
    redraw();host.querySelector(`[data-cloud="${cloud}"][aria-pressed=true]`).focus({preventScroll:true});
  };
  host.querySelector('input').onchange=e=>{state.only=e.target.checked;redraw();host.querySelector('input').focus({preventScroll:true})};
}

const plain=[['tsne','t-SNE'],['signals','Pulso y onda']];
export function drawScatter(host,d,variables,state,{letter='B',kinds=plain,redraw=()=>drawScatter(host,d,variables,state)}={}){
  const {kind,h,only}=state,tsne=kind==='tsne',col=3+horizons.indexOf(h);
  const cells=d[kind],total=cells.reduce((s,c)=>s+c[2],0),near=cells.reduce((s,c)=>s+c[col],0);
  const scale=(v,i)=>tsne?String(Math.round(v*100)):(v*d.bounds[i][1]).toLocaleString('es-ES',{maximumFractionDigits:2});
  const axis=tsne?['t-SNE 1','t-SNE 2']:['Pulso / reposo','Amplitud / reposo'];
  const points=cells.filter(c=>!only||c[col]).map(c=>({
    x:67+c[0]/(d.grid-1)*495,y:269-c[1]/(d.grid-1)*249,c
  }));
  host.innerHTML=`${cloudTools(kinds,letter,state)}
    <div class="cloudGrid"><div class="cloudPlot">
    <svg viewBox="-12 0 611 330" tabindex="0" role="group" aria-label="Dispersión agrupada. Usa las flechas para recorrer las zonas.">
      ${[0,.25,.5,.75,1].map(t=>`<path d="M${67+t*495} 20V269M67 ${269-t*249}H562" stroke="#37516b"/>
        <text x="${67+t*495}" y="292">${scale(t,0)}</text><text x="44" y="${274-t*249}">${scale(t,1)}</text>`).join('')}
      <text x="316" y="319">${axis[0]}</text><text transform="translate(5 145) rotate(-90)">${axis[1]}</text>
      ${[...points].sort((a,b)=>a.c[col]-b.c[col]).map(({x,y,c})=>{
        const r=Math.min(3.35,1+Math.log2(1+(only?c[col]:c[2]))*.42)+(only?1.3:0);
        return c[col]?`<rect x="${x-r}" y="${y-r}" width="${r*2}" height="${r*2}" transform="rotate(45 ${x} ${y})" fill="#ffca63" stroke="#12283f" stroke-width=".75"/>`:
          `<circle cx="${x}" cy="${y}" r="${r*.86}" fill="#65d9ce" opacity=".78"/>`;
      }).join('')}
      <circle id="cloudCursor" r="8" fill="none" stroke="white" stroke-width="1.8" visibility="hidden"/>
    </svg><div class="cloudKey"><span ${only?'hidden':''}>Resto de zonas</span><span>Con episodio en ≤ ${h} s</span></div></div>
    <div class="cloudCopy">
      <small>PERFIL ${letter} · ${tsne?variables:'2'} VARIABLES</small>
      <h4>${num(near)} <span>de ${num(total)}</span></h4><p>ventanas preceden a un síncope en ${h} s o menos (${pct(near,total)}).</p>
      <label><input type="checkbox" ${only?'checked':''}> Solo ventanas previas</label>
      <div id="cloudInfo" role="status">Selecciona un punto para explorar las ventanas de esa zona.</div>
      <p>${tsne?'t-SNE acerca patrones similares. Sus ejes no tienen unidades clínicas.':'Cada eje compara la señal con su valor en reposo. 1 indica el mismo valor. Se omiten '+num(d.missing)+' ventanas incompletas.'}</p>
    </div></div>
    <details class="method"><summary>Cómo leer los puntos · método y límites</summary>
    <p>Un punto agrupa ventanas en una cuadrícula de ${d.grid} × ${d.grid}. El tamaño crece con el recuento en escala logarítmica. El ámbar marca zonas con al menos una ventana previa. Varias ventanas pueden corresponder a una persona.</p>
    <p>t-SNE utiliza todo el perfil ${letter} sin etiquetas, con imputación por mediana, estandarización, perplejidad 30 y semilla 17. Sus coordenadas se reescalan de 0 a 100. El segundo gráfico cruza pulso mediano de 30 s y amplitud mediana de 60 s respecto al reposo. Los horizontes solo cambian la etiqueta.</p>
    <p>Esta exploración visual no mide la precisión. Para evaluar el modelo consulta AUROC y los avisos por episodio.</p></details>`;
  bindCloud(host,state,redraw);
  const svg=host.querySelector('svg'),cursor=host.querySelector('#cloudCursor');
  let current=-1;
  function show(i){
    if(current===i||!points.length)return;
    current=i;
    const {x,y,c}=points[i];
    cursor.setAttribute('cx',x);cursor.setAttribute('cy',y);cursor.setAttribute('visibility','visible');
    host.querySelector('#cloudInfo').innerHTML=`<b>Zona (${scale(c[0]/(d.grid-1),0)} · ${scale(c[1]/(d.grid-1),1)})</b><br>${num(c[col])} de ${num(c[2])} ventanas previas (${pct(c[col],c[2])}).`;
  }
  svg.onpointerdown=svg.onpointermove=e=>{
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    let best=225,idx=-1;
    points.forEach(({x,y},i)=>{const dist=(x-p.x)**2+(y-p.y)**2;if(dist<best){best=dist;idx=i}});
    if(idx>=0)show(idx);
  };
  svg.onkeydown=e=>{
    if(!e.key.startsWith('Arrow')||!points.length)return;
    e.preventDefault();const step=['ArrowLeft','ArrowDown'].includes(e.key)?-1:1;
    show(current<0?0:(current+step+points.length)%points.length);
  };
}
