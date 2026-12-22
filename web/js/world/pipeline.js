import {Subject,LUCIA} from '../sim/physio.js';
import {FeatureWindow} from '../features.js';
import {LevelEngine,loadV2,CONTACT_DELAY} from '../levels.js';

const duration=450;
const fmt=(x,n=1)=>x.toLocaleString('es-ES',{maximumFractionDigits:n});
const clock=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
const titles=['Seguimiento','Aviso personal','Aviso al contacto','Ayuda local'];

export function replay(model,sit){
  const person=new Subject(LUCIA,{seed:7}),signal=new FeatureWindow({baseline:LUCIA.hrBase});
  const engine=new LevelEngine({model});
  person.setHeat(true);
  const frames=[],steps=[];
  for(let t=1;t<=duration;t++){
    const o=person.step(1);
    person.drain();
    signal.push(o.t,o.hr,o.motion,o.upright);
    const f=signal.compute(o.t);
    const events=engine.update(o.t,{...f,load:o.L},o.motion);
    for(const e of events)if(e.type==='level'){
      if(sit&&!steps.length&&e.level===1)person.sit();
      steps.push({t,level:e.level});
    }
    frames.push({hr:o.hr,mean:f.hr30,p:engine.p,sample:engine.reading,elapsed:engine.contactProgress(t),
      countdown:!!engine.countdown,level:engine.level});
  }
  return {frames,steps};
}

const snippets=[
  ['features.js','Cada segundo llega una muestra. Para suavizar las oscilaciones del pulso calculamos la media de los últimos 30 segundos disponibles.',
   'signal.push(o.t, o.hr, o.motion, o.upright);\nconst f = signal.compute(o.t);'],
  ['v2.mjs','Δ indica cuánto cambia la puntuación respecto al historial reciente de Lucía. No es un porcentaje. Cada 10 s se comprueban el umbral, la subida sostenida y la tendencia de presión.',
   'const {delta, active} = stepC(vector);'],
  ['levels.js','N2 requiere 60 s seguidos de riesgo confirmado desde N1. Si una lectura no confirma el riesgo, la cuenta se reinicia. La detección de caídas funciona por separado.',
   'const events = engine.update(o.t, {...f,load:o.L}, o.motion);']
];
export async function pipeline(host){
  host.innerHTML='<p>Preparando el ejemplo de Lucía…</p>';
  let model;
  try{model=await loadV2()}catch{
    host.textContent='El modelo de la demo no está disponible. Puedes volver a la muestra del estudio.';return;
  }
  if(!host.isConnected)return;
  const cases=[replay(model,false),replay(model,true)];

  host.innerHTML=`<div class="exTitle"><h3>Lucía · v2 · Perfil C</h3><div class="choices"><button data-case="0">Sigue de pie</button><button data-case="1">Se sienta al aviso</button></div></div>
    <div class="trace">
      <div class="traceTop"><span>Pulso simulado · lpm</span><output id="stamp"></output></div>
      <div class="traceLines">
      <svg viewBox="0 0 900 92" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#75edce" stop-opacity=".35"/><stop offset="1" stop-color="#75edce" stop-opacity="0"/></linearGradient></defs>
        <path stroke="#365169" d="M0 13H900M0 43H900M0 73H900"/>
        <path id="pulseFill" fill="url(#wash)"/>
        <path id="wave" stroke="#75edce" stroke-width="2.4"/><path id="needle" stroke="#ffcb64" stroke-width="2"/></svg>
        <i id="pulseMarker"></i><span>120</span><span>80</span><span>40</span></div>
      <input type="range" min="1" max="${duration}" aria-label="Segundo simulado">
      <div id="events"></div></div>
    <div class="circuit">${['Señal','Modelo v2','Decisión'].map((s,i)=>`<button data-chip="${i}"><small>0${i+1} / ${s}</small><strong></strong><span></span></button>`).join('')}</div>
    <div class="codeTray" aria-live="polite"><div><b></b><pre></pre></div><p></p></div>
    <small>Señales sintéticas · La postura y la carga de Lucía modulan 155 características de pulso, onda y ECG. Sin llamadas reales. Los resultados del estudio están en el Observatorio.</small>`;
  const $=s=>host.querySelector(s),range=$('input'),chips=[...host.querySelectorAll('[data-chip]')];
  let selected=0;
  const y=hr=>103-.75*hr;
  function show(t){
    const f=cases[selected].frames[t-1];
    range.value=t;range.setAttribute('aria-valuetext',clock(t));
    $('#stamp').textContent=clock(t)+' / '+clock(duration);
    $('#needle').setAttribute('d','M'+(t-1)*900/(duration-1)+' 0v92');
    $('#pulseMarker').style.left=(t-1)*100/(duration-1)+'%';
    $('#pulseMarker').style.top=y(f.hr)*100/92+'%';
    const changes=cases[selected].steps.filter(e=>e.t<=t);
    const status=!f.sample?'Esperando lectura':f.sample.active?'Riesgo confirmado':f.p>=model.cut?'Sin confirmar':'Bajo el umbral';
    const progress=f.elapsed!==null ? 'Riesgo persistente · '+f.elapsed+'/'+CONTACT_DELAY+' s' : null;
    const values=[
      [f.hr+' lpm','Media reciente · '+fmt(f.mean)+' lpm'],
      [f.sample?'Δ '+fmt(f.p,3):'—','Umbral '+fmt(model.cut,3)+' · '+status],
      [f.countdown?'Cuenta atrás':'Nivel '+f.level,progress ?? titles[f.level]+(changes.length?' desde '+clock(changes.at(-1).t):'')]
    ];
    chips.forEach((b,i)=>{
      b.querySelector('strong').textContent=values[i][0];
      b.querySelector('span').textContent=values[i][1];
    });
    chips[1].querySelector('small').textContent='02 / v2 · Cambio de riesgo';
    if(f.level===2) chips[2].querySelector('span').textContent='60 s confirmados · Aviso '+clock(changes.at(-1).t);
    for(const b of host.querySelectorAll('[data-sec]'))b.setAttribute('aria-pressed',String(t===+b.dataset.sec));
  }
  range.oninput=()=>show(+range.value);
  function select(index){
    selected=index;
    for(const b of host.querySelectorAll('[data-case]'))b.setAttribute('aria-pressed',String(index===+b.dataset.case));
    const {frames,steps}=cases[index];
    const line=frames.map((f,i)=>(i?'L':'M')+(i*900/(duration-1)).toFixed(2)+' '+y(f.hr)).join('');
    $('#wave').setAttribute('d',line);
    $('#pulseFill').setAttribute('d',line+'V92H0Z');
    $('#events').innerHTML=steps.map(e=>`<button data-sec="${e.t}">${clock(e.t)} → N${e.level}</button>`).join('');
    for(const b of host.querySelectorAll('[data-sec]'))b.onclick=()=>show(+b.dataset.sec);
    show(+range.value);
  }
  for(const b of host.querySelectorAll('[data-case]'))b.onclick=()=>select(+b.dataset.case);
  chips.forEach((button,i)=>button.onclick=()=>{
    chips.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    const [file,text,code]=snippets[i];
    $('.codeTray b').textContent=file;
    $('.codeTray pre').textContent=code;
    $('.codeTray p').textContent=text;
  });
  range.value=cases[0].steps.find(e=>e.level===2)?.t??180;
  select(0);chips[1].click();
}
