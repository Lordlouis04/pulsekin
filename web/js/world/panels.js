import {extra} from './exhibits.js';
import {plazaArt,metroArt,faroArt} from './postcards.js';
import {observatory} from './observatory.js';
import {WATCHES} from '../band/watches.js';

const $=s=>document.querySelector(s);
const number=(n,d=0)=>n.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const buttons=(choices)=>`<div class="choices">${choices.map((x,i)=>
  `<button data-choice="${i}" aria-pressed="${i===0}">${x}</button>`).join('')}</div>`;
function choose(fn){
  const items=[...document.querySelectorAll('[data-choice]')];
  function select(index){
    items.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    fn(index);
  }
  items.forEach((b,i)=>b.onclick=()=>select(i));
  select(0);
}
function spread(art,body){
  return `<div class="spread"><div class="picture">${art}</div><section class="story">${body}</section></div>`;
}
const heading=(kicker,title)=>`<div class="kicker">${kicker}</div><h3>${title}</h3>`;
const output='<div id="response" aria-live="polite"></div>';
function explain(title,body){
  $('#response').innerHTML=`<h4>${title}</h4><p>${body}</p>`;
}

function plaza(root){
  root.innerHTML=spread(plazaArt(),heading('La historia de Lucía','¿Y si nadie la ve caer?')+
    `<p>Son las 23:47. Lucía vuelve a casa bajo la lluvia. En una calle casi vacía, empieza a marearse.</p>`+
    buttons(['Lucía','Andrea','PulseKin'])+output);
  const chapters=[
    ['De camino a casa','Lucía es un personaje ficticio. En el cine puedes comparar qué ocurre con y sin PulseKin. En el Metro probaremos cómo podría ayudarla el reloj en otra situación.'],
    ['La persona que está cerca','Andrea lleva un reloj y puede acudir en su ayuda. Su pulso puede venir del dispositivo, de una grabación o de la demo.'],
    ['Del pulso al aviso','¿Podemos detectar un cambio a tiempo? ¿Y cómo pedimos ayuda si Lucía no responde? Vamos a probar las dos ideas.']
  ];
  choose(i=>{
    $('.picture').dataset.person=i;
    explain(...chapters[i]);
  });
  return extra(root,'cinema');
}

function workshop(root){
  root.innerHTML=spread(`<div class="watchStage">
    <div id="model"><span>Preparando el reloj…</span></div>
    <div class="sample">Arrastra para girar · pulso simulado</div>
    <div id="sensorLabel" hidden>Sensor óptico · pulso</div>
    <button id="flip" hidden>↻ Ver sensor</button></div>`,
    heading('Reloj de Andrea','Del reloj al modelo')+
    `<label class="sr" for="device">Dispositivo de Andrea</label><select id="device">${WATCHES.map(w=>
      `<option value="${w.id}">${w.short}</option>`).join('')}</select>
    <p id="connection"></p>
    <h4>Perfiles del estudio</h4>`+buttons(['A','B','C','D'])+output+
    '<small>Las señales se reconstruyen en laboratorio. Cambiar de reloj aquí solo cambia la ilustración y la guía de conexión.</small>');
  let viewer,active=true;
  const device=$('#device');
  function select(){
    const w=WATCHES[device.selectedIndex];
    const info={
      miband4:'La Mi Band 4 usa su propia clave. La demo puede recibir pulso y pasos.',
      garmin:'Activa la transmisión de frecuencia cardiaca. El simulador recibe el pulso por Bluetooth.',
      generic:'El simulador admite una banda de pecho o un reloj que transmita el pulso por Bluetooth estándar.'
    };
    $('#connection').textContent=info[w.id]||'Para recibir el pulso, el reloj debe emitirlo mediante una app compatible con el servicio Bluetooth de frecuencia cardiaca.';
    viewer?.set(w.id);
  }
  device.onchange=select;
  select();
  const profiles=[
    ['Pulso','Frecuencia cardiaca, cambios recientes y diferencias frente al reposo.'],
    ['A + forma de la onda','Añadimos variabilidad entre latidos, forma de la onda de pulso y respiración estimada.'],
    ['B + electrocardiograma','Medimos el tiempo del pico R del ECG al inicio de la onda de pulso.'],
    ['C + presión continua','Referencia de laboratorio. La presión también interviene al estimar el instante del episodio.']
  ];
  choose(i=>explain(...profiles[i]));
  import('./watch.js').then(({mount})=>{
    if(!active)return;
    viewer=mount($('#model'),$('#flip'),$('#sensorLabel'));
    select();
  }).catch(()=>{
    if(active)$('#model').innerHTML='<p>Vista 3D no disponible. Puedes explorar los dispositivos y perfiles.</p>';
  });
  return ()=>{active=false;viewer?.dispose()};
}

function lab(root,{flow:f,watch:w}){
  const stages=[
    [f.total,f.positives,'Pruebas de partida','Klemenc y Bosnić corrigieron la cohorte tras la consulta del equipo. El Excel indica quién tuvo un síncope durante la prueba en mesa basculante.'],
    [f.valid,f.validPos,'Control de calidad',`Excluimos ${f.missing} positivos sin un instante localizable y ${f.noisy} registros con ruido. Estimamos el momento del episodio a partir de las señales.`],
    [w.personas,w.con_sincope,'Primera ventana',`Empezamos a los 480 s y avanzamos cada 10 s. ${f.early===1?'Un episodio ocurrió antes de la primera ventana evaluable.':f.early+' registros quedaron sin ventanas evaluables.'}`],
    [w.ventanas,null,'Validación por persona','En cada partición, todas las ventanas de una persona quedan juntas. Usamos cinco grupos y tres repeticiones para evaluar con personas distintas de las de entrenamiento.']
  ];
  root.innerHTML=spread(`<div class="cohort"><div id="total"></div><div id="matrix"></div><div id="legend"></div></div>`,
    heading('Mesa basculante','De personas a ventanas')+
    '<p>Sigue cada paso de la muestra corregida.</p>'+
    buttons(stages.map(([n])=>number(n)))+output+
    '<button class="blue" id="stepLab"></button>');
  const matrix=$('#matrix');
  const cols=Math.ceil(Math.sqrt(f.total*1.65));
  matrix.style.setProperty('--cols',cols);
  function stage(i){
    const [n,pos,title,body]=stages[i];
    $('#total').innerHTML=`<strong>${number(n)}</strong> ${i===3?'ventanas':'personas'}`;
    if(i<3){
      if(!matrix.querySelector('i'))matrix.innerHTML='<i></i>'.repeat(f.total);
      [...matrix.children].forEach((el,j)=>{
        el.className=j<f.positives?(j<pos?'positive':'out'):(j-f.positives<n-pos?'negative':'out');
      });
      $('#legend').innerHTML=`<span><i class="positive"></i>${pos} con síncope</span><span><i class="negative"></i>${n-pos} sin síncope</span>${f.total-n?`<span><i class="out"></i>${f.total-n} fuera</span>`:''}`;
    }else{
      matrix.innerHTML=`<div class="folds">${Array.from({length:5},(_,k)=>`<div><b>Grupo ${k+1}</b>${Array.from({length:5},(_,j)=>`<span class="${k===j?'held':''}"></span>`).join('')}</div>`).join('')}</div>`;
      $('#legend').innerHTML='<span><i class="negative"></i>Entrenamiento</span><span><i class="positive"></i>Evaluación</span><span>Esquema de 1 repetición</span>';
    }
    explain(title,body);
    $('#stepLab').textContent=i===3?'↺ Repetir proceso':stages[i+1][2]+' →';
    $('#stepLab').onclick=()=>$('[data-choice="'+((i+1)%4)+'"]').click();
  }
  choose(stage);
  return extra(root,'pipeline');
}

function metro(root,launch){
  root.innerHTML=spread(metroArt(),heading('Andén 05 · Simulación','El tren está llegando')+
    '<p>Lucía lleva un rato de pie. Hace calor y el reloj detecta un cambio de pulso.</p>'+
    buttons(['Nivel 1','Nivel 2','Nivel 3'])+output+
    `<button id="board" class="gold">▶ Entrar al simulador de ensayo</button>
    <small>El ensayo empieza en pausa. Llamadas y SMS simulados. Al volver se conservan el tiempo y los filtros.</small>
    <a class="separate" target="_blank" rel="noopener noreferrer" href="./simulador.html?desde=ensayo">Preparar ensayo en otra pestaña ↗</a>
    <a class="twilio-link" target="_blank" rel="noopener noreferrer" href="https://simulador.pulsekin-35w.pages.dev/">Abrir simulador con Twilio ↗</a>
    <small>Las llamadas y SMS reales requieren activar la opción e introducir el PIN.</small>`);
  const steps=[
    ['Aviso personal','El reloj avisa a Lucía en voz baja. Está pendiente del tren y sigue esperando.'],
    ['Llamada a la familia','Al aumentar el riesgo, PulseKin activa el aviso al contacto familiar.'],
    ['Ayuda en el andén','Tras la caída y la cuenta atrás, se oye la petición de ayuda. Andrea acude y la familia recibe otro aviso.']
  ];
  choose(i=>explain(...steps[i]));
  $('#board').onclick=launch;
  return extra(root,'timing');
}

function faro(root,{demo:d,hashes}){
  root.innerHTML=spread(faroArt(),heading('Fin del recorrido','¿Qué hemos demostrado?')+
    '<p>La demo enseña cómo coordinar los avisos. La capacidad de anticipar episodios reales sigue en estudio.</p>'+
    buttons(['Demo v0','Límites','Futuro'])+output+
    '<small>Prototipo educativo sin validación clínica. Motor histórico v0 · '+hashes['web/js/model_v0.json']+'</small>');
  choose(i=>{
    if(i===0){
      $('#response').innerHTML=`<div class="pair"><div><strong>${number(100*d.sim,1)} %</strong>${d.simN} episodios simulados</div><div><strong>${number(100*d.tilt,1)} %</strong>${d.tiltN} positivos del estudio anterior</div></div>
        <p>Porcentaje de episodios con aviso de nivel 1 al menos 30 s antes.</p>`;
    }else if(i===1){
      explain('Dos evaluaciones distintas',`El motor v0 registró ${number(d.fa,3)} falsas alarmas/h en registros sanos del estudio anterior. El Observatorio evalúa otros modelos sobre la cohorte corregida.`);
    }else{
      explain('Próxima prueba','Evaluar el sistema con datos de relojes en la vida diaria y medir cuántos avisos llegan a tiempo y cuántos interrumpen sin motivo.');
    }
  });
}

export function panels(data,stops,go,{overview,enter,leave,canLook,look,board,finalAction}){
  const dlg=$('#modal'),root=$('#details'),obs=observatory(data);
  const scene=$('#panorama'),surface=$('#look'),explore=$('#explore');
  function fullScene(on){
    if(on)root.querySelector('video')?.pause();
    dlg.classList.remove('entering');
    scene.hidden=!on;
    dlg.classList.toggle('exploring',on);
    dlg.setAttribute('aria-labelledby',on?'place':'modalName');
    (on?$('#resume'):explore).focus({preventScroll:true});
  }
  explore.onclick=()=>fullScene(true);
  $('#resume').onclick=()=>fullScene(false);
  $('#near').onclick=()=>look(0,0,.88);
  $('#far').onclick=()=>look(0,0,1.14);
  let prev;
  surface.onpointerdown=e=>{
    surface.setPointerCapture(e.pointerId);
    prev=e;
  };
  surface.onpointermove=e=>{
    if(!prev||!surface.hasPointerCapture(e.pointerId)||prev.pointerId!==e.pointerId)return;
    look(e.clientX-prev.clientX,e.clientY-prev.clientY);
    prev=e;
  };
  surface.onlostpointercapture=()=>{prev=null};
  surface.onwheel=e=>{e.preventDefault();look(0,0,Math.exp(e.deltaY*.001))};
  dlg.addEventListener('keydown',e=>{
    if(explore.hidden||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('input,textarea,select'))return;
    if(e.key.toLowerCase()==='v'&&!e.repeat){
      e.preventDefault();fullScene(scene.hidden);
    }else if(!scene.hidden){
      const move={ArrowRight:[-20,0],ArrowLeft:[20,0],ArrowUp:[0,14],ArrowDown:[0,-14],'+':[0,0,.9],'-':[0,0,1.1]}[e.key];
      if(move){e.preventDefault();look(...move)}
    }
  });
  dlg.addEventListener('cancel',e=>{
    if(!scene.hidden){e.preventDefault();fullScene(false)}
  });
  dlg.addEventListener('animationend',e=>{
    if(e.animationName==='revealPanel')dlg.classList.remove('entering');
  });
  let cleanup;
  function clear(){
    intro.pause();
    cleanup?.();cleanup=null;
    root.replaceChildren();
    dlg.className='';
    scene.hidden=explore.hidden=true;
    dlg.setAttribute('aria-labelledby','modalName');
    delete dlg.dataset.room;
  }
  function show(name,body){
    clear();
    $('#modalName').textContent=name;
    root.innerHTML=body;
    if(!dlg.open)dlg.showModal();
    dlg.scrollTop=0;
  }
  const intro=new Audio();
  const narrated=new Set();
  root.addEventListener('play',()=>intro.pause(),true);
  dlg.addEventListener('close',()=>{if(!dlg.open)intro.pause()});
  function open(i,direct=false,exploring=false){
    const s=stops[i];
    if(!data&&[2,3,5].includes(i)){
      show(s.title,'<p>Faltan los resultados verificados. Puedes continuar el recorrido.</p><button class="blue" data-go="4">Ir al Metro →</button>');return;
    }
    clear();
    intro.pause();
    if(!narrated.has(i)){
      intro.src='./audio/isla'+i+'.mp3';
      intro.play().then(()=>narrated.add(i)).catch(()=>{});
    }
    const cinematic=enter(s,direct);
    dlg.className=cinematic&&!exploring?'room entering':'room';
    explore.hidden=!canLook();
    $('#place').textContent=s.title;
    dlg.dataset.room=i;
    $('#modalName').textContent=s.title;
    $('#ordinal').textContent='0'+(i+1);
    $('#slot').textContent=s.slot;
    $('#progress').innerHTML=stops.map((stop,j)=>`<i class="${j<=i?'passed':''}"></i>`).join('');
    const finish=i===5&&finalAction();
    $('#continue').textContent=finish?'Cerrar y pasar a preguntas →':i===5?'Vista general  ↗':stops[i+1].title+'  →';
    $('#continue').onclick=()=>{dlg.close();if(finish)finish();else if(i===5)overview();else go(i+1)};
    const openMetro=()=>metro(root,board);
    cleanup=[()=>plaza(root),()=>workshop(root),()=>lab(root,data),()=>obs.open(root),openMetro,()=>faro(root,data)][i]();
    dlg.showModal();
    if(exploring&&!explore.hidden)fullScene(true);
    root.scrollTop=0;
  }
  $('#close').onclick=()=>dlg.close();
  $('#back').onclick=()=>dlg.close();
  dlg.addEventListener('close',()=>{
    if(dlg.open)return;
    if(dlg.classList.contains('room'))leave();
    clear();
  });
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-go]');
    if(b){dlg.close();go(+b.dataset.go)}
  });
  return {open,show,reset:obs.reset,filters:obs.filters,restore:obs.restore};
}
