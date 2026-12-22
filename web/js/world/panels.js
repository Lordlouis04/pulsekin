import {extra} from './exhibits.js';
import {plazaArt,metroArt,faroArt} from './postcards.js';
import {observatory} from './observatory.js';
import {profiles} from './profiles.js';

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

function workshop(root,data,compare){
  root.innerHTML=spread(`<div class="watchStage">
    <div id="model"><span>Preparando el reloj…</span></div>
    <div class="sample">Arrastra para girar · pulso simulado</div>
    <div id="sensorLabel" hidden></div>
    <button id="flip" hidden>↻ Ver sensor</button></div>`,
    heading('Taller · Perfiles del estudio','Cuatro relojes, cuatro perfiles')+
    `<div class="choices watchKeys" aria-label="Perfiles de señales">${profiles.map((p,i)=>
      `<button data-choice="${i}" style="--band:${p.color}" aria-label="Perfil ${p.id} · ${p.title}">${p.id}</button>`).join('')}</div>`+
    output+'<button id="compareWatch" class="gold"></button><small>Los relojes ilustran señales reconstruidas en mesa basculante. No se probaron cuatro relojes comerciales. El simulador recibe el pulso de Andrea por separado.</small>');
  let viewer,active=true,current=0;
  choose(i=>{
    current=i;
    const p=profiles[i],auc=data?.watch.rows['120/'+p.id].auc;
    explain(p.id+' · '+p.title,p.text);
    $('#response').style.borderColor=p.color;
    $('#sensorLabel').textContent=p.sensor;
    $('#compareWatch').hidden=!Number.isFinite(auc);
    $('#compareWatch').textContent='AUROC a 2 min · '+number(100*auc,1)+' %   → Comparar';
    $('#compareWatch').onclick=()=>compare(i);
    viewer?.set(p.id);
  });
  import('./watch.js').then(({mount})=>{
    if(!active)return;
    viewer=mount($('#model'),$('#flip'),$('#sensorLabel'));
    viewer.set(profiles[current].id);
  }).catch(()=>{
    if(active)$('#model').innerHTML='<p>Vista 3D no disponible. Puedes explorar los perfiles.</p>';
  });
  return ()=>{active=false;viewer?.dispose()};
}

function lab(root,{flow:f,watch:w}){
  const stages=[
    [f.total,f.positives,'Pruebas de partida','Klemenc y Bosnić corrigieron la cohorte tras la consulta del equipo. El Excel indica quién tuvo un síncope durante la prueba en mesa basculante.'],
    [f.valid,f.validPos,'Control de calidad',`Excluimos ${f.missing} positivos sin un instante localizable y ${f.noisy} registros con ruido. Estimamos el momento del episodio a partir de las señales.`],
    [w.personas,w.con_sincope,'Primera ventana',`Empezamos a los 480 s y avanzamos cada 10 s. ${f.early===1?'Un episodio ocurrió antes de la primera ventana evaluable.':f.early+' registros quedaron sin ventanas evaluables.'}`],
    [w.ventanas,null,'Validación por persona','En cada ronda, 68 o 69 personas sirven para entrenar y 17 o 18 para evaluar. Las ventanas de una persona van siempre juntas. Repetimos tres veces la validación con cinco grupos.']
  ];
  root.innerHTML=spread(`<div class="cohort"><div id="total"></div><div id="matrix"></div><div id="legend"></div></div>`,
    heading('Mesa basculante','De personas a ventanas')+
    '<p>Sigue la selección de participantes para evaluar v2.</p>'+
    buttons(stages.map(([n])=>number(n)))+output+
    '<button class="blue" id="stepLab"></button><details class="review"><summary>¿Cómo decide v2?</summary><p>Cada 10 segundos, el perfil C combina pulso, onda y ECG. Compara el riesgo actual con el historial de la persona. Para avisar exige dos lecturas seguidas sobre el umbral, una subida sostenida y señales compatibles con una bajada de presión.</p><a href="./simulador.html?modelo=v2" target="_blank" rel="noopener">Probar v2 con señales sintéticas ↗</a></details>');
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
    `<details class="review"><summary>Cardiología · ¿Qué debe decir el reloj?</summary>
    <p>Dos profesionales de cardiología, a través de Innovación en Salud de la UPV, revisaron los mensajes. Propusieron frases cortas, una acción cada vez y evitar dar por hecho el motivo de la caída. Es orientación de diseño, no validación clínica.</p><p><b>Antes de caer.</b> El aviso personal debería priorizar que Lucía se ponga a salvo y pida ayuda.</p>
    <p><b>Al testigo.</b> Si es seguro acercarse, comprueba si responde. Si no responde, llama al 112 sin esperar al reloj ni a la familia. Pon el altavoz y comprueba si respira normalmente. Si no respira con normalidad, inicia la RCP y sigue las instrucciones del 112.</p>
    <p>La cuenta atrás del prototipo sirve para cancelar una alerta automática. No indica cuánto debe esperar un testigo.</p>
    <a target="_blank" rel="noopener" href="https://www.resus.org.uk/professional-library/2025-resuscitation-guidelines/adult-basic-life-support-guidelines">Soporte vital básico · 2025 ↗</a> · <a target="_blank" rel="noopener" href="https://europa.eu/youreurope/citizens/travel/security-and-emergencies/emergency/faq/index_es.htm">112 en Europa ↗</a></details>
    <button id="board" class="gold">▶ Entrar al simulador de ensayo</button>
    <small>El andén usa v2 con características sintéticas de pulso, onda y ECG. El detector de caídas funciona por separado. Las llamadas y SMS del ensayo son simulados.</small><a class="separate" target="_blank" rel="noopener" href="./simulador.html?modelo=v2">Probar ML v2 ↗</a><small>Al volver se conservan el tiempo y los filtros.</small>
    <a class="separate" target="_blank" rel="noopener noreferrer" href="./simulador.html?desde=ensayo">Preparar ensayo en otra pestaña ↗</a>
    <a class="twilio-link" target="_blank" rel="noopener noreferrer" href="https://simulador.pulsekin-35w.pages.dev/">Abrir simulador con Twilio ↗</a>
    <small>Las llamadas y SMS reales requieren activar la opción e introducir el PIN.</small>`);
  const steps=[
    ['Aviso personal','El reloj avisa a Lucía en voz baja. Está pendiente del tren y sigue esperando.'],
    ['Llamada a la familia','Al aumentar el riesgo, PulseKin activa el aviso al contacto familiar.'],
    ['Ayuda en el andén','Si Lucía no responde, Andrea debe llamar al 112 de inmediato. El aviso a la familia va en paralelo. El simulador no marca el 112.']
  ];
  choose(i=>explain(...steps[i]));
  $('#board').onclick=launch;
  return extra(root,'timing');
}

// NHANES 2021-2023, weighted share with light-headedness or a feeling of fainting. See estudio_sueno/RESUMEN.md.
const sleep=[
  ['Menos de 5 h',30.7,26.4,35.3],['5 a 6 h',26.9,21.3,33.3],['6 a 7 h',21,18.2,24.1],['7 a 8 h',16.2,13.3,19.5],
  ['8 a 9 h',16.7,14.7,18.9],['9 a 10 h',19.5,15.6,24],['10 h o más',20.7,16.4,25.7]
];
const sleepChart=()=>`<table class="sleepChart"><caption>Se sintieron mareados o a punto de desmayarse en el último año, según sus horas de sueño entre semana</caption><tbody>${sleep.map(([label,p,low,high],i)=>
  `<tr${i<2?' class="short"':''}><th scope="row">${label}</th><td><span class="track" aria-hidden="true"><i style="width:${p*2.5}%"></i><b style="left:${low*2.5}%;width:${(high-low)*2.5}%"></b></span></td><td><strong>${number(p,1)} %</strong><span class="sr"> Intervalo del 95 %, de ${number(low,1)} % a ${number(high,1)} %</span></td></tr>`).join('')}</tbody></table>`;

function faro(root){
  root.innerHTML=spread(faroArt(),heading('Fin del recorrido','¿Qué hemos demostrado?')+
    '<p>La demo enseña cómo coordinar los avisos. La capacidad de anticipar episodios reales sigue en estudio.</p>'+
    buttons(['Resultados v2','Límites','Futuro'])+output+
    `<details class="review"><summary>¿Por qué elegimos v2?</summary><p>En la primera evaluación, v2 y v2.1 (datos aumentados) anticiparon 30 episodios con 108 falsas alarmas. Con menos variables y más regularización, v2.2 anticipó 24 con 105 falsas alarmas. Al combinar ambos cambios, v2.3 anticipó 25 con 104.</p><p>En diez repartos adicionales de la misma muestra, v2 alcanzó un 63,6 % de detección media, frente al 63,1 %, 57,4 % y 58,1 % de las variantes. Ninguna detectó más episodios sin aumentar las falsas alarmas.</p></details>
    <details class="review"><summary>¿Podría pedir ayuda el reloj sin Wi-Fi?</summary>
    <p><b>Sí, incluso sin llevar el móvil, si el reloj tiene conexión propia.</b> Imagina que Lucía sale a caminar sin teléfono. Proponemos una app instalada en el reloj con un botón SOS, detección local de caídas y mensajes de voz guardados.</p>
    <p><b>Con cobertura móvil.</b> Un reloj con LTE, eSIM y un plan de datos activo podría enviar el aviso a la familia desde la app. En un modelo sin LTE, el móvil podría enviarlo si está cerca, conectado por Bluetooth y con datos.</p>
    <p><b>Sin ninguna red.</b> El reloj aún podría vibrar, emitir una alarma por el altavoz y mostrar instrucciones a quien se acerque. Si Lucía está sola, el aviso remoto no llegaría en ese momento. La app debería indicar «Aviso pendiente» y reintentarlo al recuperar la conexión.</p>
    <p>Es una propuesta para el reloj. El prototipo actual necesita Internet para avisar a distancia.</p>
    <a target="_blank" rel="noopener" href="https://www.samsung.com/es/support/mobile-devices/activar-el-servicio-lte-para-el-samsung-galaxy-watch/">Samsung · Conectividad LTE del Galaxy Watch ↗</a></details>
    <details class="review"><summary>Investigación y próximos pasos</summary>
    <p>En un estudio de Samsung y colaboradores, Lee y su equipo evaluaron a 132 pacientes con un Galaxy Watch6 en mesa basculante. Es investigación en laboratorio, distinta de nuestra muestra de 86 personas. PulseKin explora otra pregunta. Si hay un aviso, ¿quién se entera y cómo puede ayudar?</p>
    <a href="https://pubmed.ncbi.nlm.nih.gov/42077384/" target="_blank" rel="noopener">Estudio de Lee et al. (2026) ↗</a>
    <p><b>Ideas por probar.</b> Mensajes en el idioma del testigo, una voz familiar con permiso, una frase para explicar el episodio, un diario para consulta y umbrales personalizados. Adaptar los avisos a otras emergencias requeriría una evaluación específica.</p></details>
    <details class="review"><summary>¿Se relaciona dormir poco con marearse?</summary>
    <p>En una encuesta de salud de EE. UU. con 5.984 adultos, el <b>28,3 %</b> de quienes duermen menos de 6 horas refirió mareo o sensación de desmayo. Entre quienes duermen de 7 a 9 horas fue el <b>16,8 %</b>.</p>
    ${sleepChart()}
    <p>La línea oscura marca el intervalo del 95 %. La encuesta muestra una relación y no demuestra que dormir poco sea la causa. Tampoco confirma desmayos. PulseKin no usa el sueño. Es un dato que el reloj podría aportar en estudios futuros.</p>
    <a target="_blank" rel="noopener" href="https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/BAQ_L.htm">CDC · NHANES 2021–2023 ↗</a></details>`+
    '<small>Prototipo educativo sin validación clínica. Perfil C · Doble comprobación.</small>');
  choose(i=>{
    if(i===0){
      $('#response').innerHTML=`<div class="pair"><div><strong>71,4 %</strong>30 de 42 síncopes anticipados</div><div><strong>2,45</strong>falsas alarmas por hora de control</div></div>
        <p>En la evaluación inicial con 86 participantes en mesa basculante, el aviso llegó entre 30 segundos y 5 minutos antes del síncope. La mediana fue de 2 min 26 s entre los casos detectados.</p>`;
    }else if(i===1){
      explain('Límites de v2','Al repetir la evaluación con diez repartos distintos de los mismos participantes, la detección media fue del 63,6 % y hubo 2,50 falsas alarmas por hora de control. Falta comprobar el rendimiento en la vida diaria.');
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
  function open(i,direct=false,exploring=false){
    const s=stops[i];
    if(!data&&[2,3,5].includes(i)){
      show(s.title,'<p>Faltan los resultados verificados. Puedes continuar el recorrido.</p><button class="blue" data-go="4">Ir al Metro →</button>');return;
    }
    clear();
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
    cleanup=[()=>plaza(root),()=>workshop(root,data,profile=>{
      obs.restore({h:120,limit:4,view:'intervals',profile});
      dlg.close();go(3,true,true);open(3,true);
    }),()=>lab(root,data),()=>obs.open(root),openMetro,()=>faro(root)][i]();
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
