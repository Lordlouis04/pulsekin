import {stops,clock} from './route.js';
import {Rehearsal,budget,phase,remaining,target,splitSeconds} from './timing.js';

const $=s=>document.querySelector(s);
const colors=['#ff9379','#81d5cb','#5fd8a7','#9bbfff','#ffb46e','#baa9ff'];
const previousKey='pulsekin.rehearsal.previous';
const duration=ms=>clock(ms/1000);
const format=n=>Number.isFinite(n)?(100*n).toLocaleString('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1})+' %':'—';
const speakers=['Luis','Andrea','Luis','Luis','Andrea y Luis','Luis y Andrea'];

export function material(data){
  const w=data?.watch,f=data?.flow;
  const cohort=data?`De las ${f.total} personas del estudio corregido, ${w.personas} tienen ventanas evaluables y ${w.con_sincope} tuvieron un síncope.`:'Faltan los resultados. Continúa con el procedimiento y la simulación.';
  const metrics=data?`A 2 min, el AUROC de B es ${format(w.rows['120/B'].auc)} y el de C es ${format(w.rows['120/C'].auc)}. Para valorar la diferencia habría que comparar las predicciones emparejadas.`:'Revisa el informe actualizado antes de comparar los perfiles.';
  return {
    notes:[
      ['Abre el cine de la Plaza y reproduce los 19 segundos. ¿Cómo sabría Andrea qué ha pasado si no vio caer a Lucía?',
       'Presenta a Lucía como personaje ficticio. Andrea llega a la calle después de la caída. En el Metro veremos otra situación con el reloj.',
       'Andrea, ¿qué información nos da tu reloj?'],
      ['Gira el reloj, enseña el sensor y compara A con B. A utiliza el pulso. B incorpora variabilidad, forma de onda y respiración.',
       'Separa el pulso que recibe la demo por Bluetooth de las señales reconstruidas para el estudio.',
       'Luis, ¿con qué datos probamos la idea?'],
      [cohort,'Explica la corrección y la separación por persona. Abre «¿Cómo decide v2?» y explica la doble comprobación. El ejemplo de Lucía en el código ilustra el perfil C con datos sintéticos.',
       'Veamos qué cambia al añadir señales.'],
      [metrics,'En Resultado v2, selecciona el objetivo 4. La doble comprobación mantuvo 30 de 42 aciertos y redujo las falsas alarmas de 147 a 108. Enseña también la media de diez repartos.',
       '¿Qué pasa si Lucía ignora el primer aviso?'],
      ['En Tiempos, muestra la vía independiente de caída y aclara que los intervalos son experimentales. Andrea confirma la señal y el sonido. Si a los 09:40 falta el reloj, usa una grabación o la demo.',
       'Luis inicia el modo presentación. Deja hablar a las voces. Tras la caída, observa cuándo interviene Andrea. Reserva los últimos 50 s para volver.',
       '¿Qué hemos demostrado en el andén?'],
      ['Resume cómo se encadenan los avisos. La escena usa v2 con señales sintéticas. La caída se detecta por movimiento. En el Faro, explica por qué conservamos v2. Ninguna variante mejoró la detección sin aumentar las falsas alarmas.',
       'Samsung investiga si un reloj puede anticipar el síncope. PulseKin explora quién recibe el aviso y cómo puede ayudar. Termina el ensayo antes de abrir el turno de preguntas.',
       'Gracias por acompañarnos. ¿Qué os gustaría ver de nuevo?']
    ],
    questions:[
      ['¿Probasteis cuatro relojes?',1,'Los perfiles A–D representan combinaciones de señales reconstruidas a partir de pruebas en mesa basculante. Las cuatro ilustraciones del Taller corresponden a los perfiles del Observatorio. El dispositivo de Andrea se configura por separado en el simulador.'],
      ['¿Qué corrigieron los autores?',2,cohort+' Los autores sustituyeron el archivo de otra cohorte y facilitaron el resultado individual. El instante del episodio sigue siendo una estimación.'],
      ['¿Cómo separáis entrenamiento y evaluación?',2,'En cada partición mantenemos juntas todas las ventanas de cada persona. Así evaluamos con personas distintas de las que se usaron para ajustar el modelo.','folds','Ver particiones'],
      ['¿AUROC equivale a episodios avisados?',3,'El AUROC mide la capacidad de ordenar las ventanas por riesgo. La columna «Avisados» mide cuántos episodios recibieron aviso con el umbral elegido. La antelación mediana solo incluye esos episodios.','table','Ver tabla de avisos'],
      ['¿Qué aporta el ECG?',3,metrics+' El perfil C añade ECG y tiempo de llegada al perfil B.','ecg','Comparar B y C a 2 min'],
      ['¿Y si Lucía sale sin Wi-Fi ni teléfono?',5,'Proponemos una app con SOS, detección de caídas y voz local. Con LTE, eSIM, plan activo y cobertura podría avisar a su familia. Sin red solo podría pedir ayuda a quienes estén cerca y reintentar el envío después.'],
      ['¿Qué pasa si falla el reloj?',4,'La demo indica la fuente de Andrea. Tras 15 segundos sin lecturas, recurre al CSV cargado o a la señal de demostración. Lucía sigue siendo un personaje simulado.'],
      ['¿Se podría usar fuera de la demo?',5,'El prototipo ilustra cómo coordinar los avisos. Antes de plantear un uso real habría que validarlo con relojes en la vida diaria, medir las falsas alarmas y comprobar la antelación.']
    ]
  };
}

function previous(){
  try{
    const list=JSON.parse(sessionStorage.getItem(previousKey));
    if(Array.isArray(list)&&list.length===stops.length&&list.every(n=>Number.isFinite(n)&&n>=0&&n<=10800000))return list;
  }catch{ /* Private browsing can disable storage. */ }
}

export function defense(data,{jump,finish,begin}){
  const run=new Rehearsal(),desk=$('#desk'),sheet=$('#sheet');
  const content=material(data);
  const title={notes:'Guion del recorrido',times:'Tiempo por parada',questions:'Preguntas del jurado'};
  const initial=$('#start').innerHTML;
  let completed=false,prior=previous(),page='notes',selected=0,lastPaint='';
  const series=stops.map((s,i)=>`<i style="--color:${colors[i]};flex:${s.seconds}"></i>`).join('');
  function renderNotes(){
    sheet.innerHTML=`<div class="cue-grid"><div class="chapters">${stops.map((s,i)=>
      `<button data-index="${i}" style="--color:${colors[i]}"><b>0${i+1}</b>${s.short}<small>${clock(s.seconds)}</small></button>`).join('')}</div>
      <article id="cue"></article></div>`;
    select(selected);
  }
  function select(i){
    selected=i;
    const s=stops[i],cue=$('#cue'),[lead,detail,next]=content.notes[i];
    for(const b of sheet.querySelectorAll('[data-index]'))b.setAttribute('aria-pressed',String(+b.dataset.index===i));
    cue.style.setProperty('--color',colors[i]);
    cue.innerHTML=`<div class="who"><b>${speakers[i]}</b><span>${s.slot}</span></div>
      <h3>${s.question}</h3><p></p><p></p><div class="handover"><small>${i===5?'Cierre':'Dar paso'}</small>${next}</div>
      <button class="blue" data-jump="${i}">Abrir ${s.short} →</button>`;
    const lines=cue.querySelectorAll('p');
    lines[0].textContent=lead;
    lines[1].textContent=detail;
  }
  function renderTimes(){
    const earlier=prior&&splitSeconds(prior);
    sheet.innerHTML=`<div class="timer-head"><strong id="grand-total"></strong><span>Objetivo <b>${clock(target)}</b> · Máximo <b>20:00</b></span></div>
      <div class="meter" aria-hidden="true">${series}<div id="shade"></div></div>
      <table class="splits"><thead><tr><th>Parada</th><th>Previsto</th><th>Este pase</th><th>Diferencia</th>${prior?'<th>Anterior</th>':''}</tr></thead>
      <tbody>${stops.map((s,i)=>`<tr style="--color:${colors[i]}"><th scope="row"><i></i>${s.short}</th><td>${clock(s.seconds)}</td>
        <td></td><td></td>${prior?'<td>'+(prior[i]?clock(earlier[i]):'—')+'</td>':''}</tr>`).join('')}</tbody></table>
      <p class="timing-note">El viaje cuenta en la parada de destino. Las pausas del cronómetro quedan fuera.${prior?' Pase anterior · '+duration(prior.reduce((a,b)=>a+b,0)):''}</p>`;
  }
  function renderQuestions(){
    sheet.innerHTML='<div class="questions">'+content.questions.map(([q,i,,focus='',link],j)=>
      `<details name="jury"><summary><b style="--color:${colors[i]}">0${j+1}</b>${q}</summary><div><p></p><button class="blue" data-jump="${i}" data-focus="${focus}">${link||'Ver '+stops[i].short} →</button></div></details>`).join('')+'</div>';
    sheet.querySelectorAll('p').forEach((p,i)=>p.textContent=content.questions[i][2]);
  }
  function show(next=completed?'questions':'notes'){
    if(!desk.open){selected=run.visit;desk.showModal()}
    page=next;
    $('#desk-title').textContent=title[page];
    for(const b of desk.querySelectorAll('[data-sheet]'))b.setAttribute('aria-pressed',String(b.dataset.sheet===page));
    ({notes:renderNotes,times:renderTimes,questions:renderQuestions})[page]();
    $('#desk-action').textContent=run.active?'Terminar ensayo':completed?'Nuevo ensayo':'Ensayar 15 min';
    $('#to-outro').hidden=!completed||!$('#outro').hidden;
    sheet.scrollTop=0;
    paint(true);
  }
  function paint(force=false){
    const {elapsed,splits,running}=run.snapshot(),i=run.visit;
    const stamp=[Math.floor(elapsed/1000),i,running,run.active,completed].join('/');
    if(!force&&lastPaint===stamp)return;
    lastPaint=stamp;
    const state=phase(elapsed);
    const text=(running?'Ⅱ ':'▶ ')+duration(elapsed);
    const action=running?'Pausar ensayo':'Continuar ensayo';
    $('#script').hidden=!run.active&&!completed;
    const guideTitle=completed?'Preguntas del jurado':'Guion y tiempos';
    $('#script span').textContent=completed?'Preguntas':'Guion';
    $('#script').title=guideTitle+' (G)';
    $('#script').setAttribute('aria-label',guideTitle);
    $('#roomGuide').setAttribute('aria-label',guideTitle);
    for(const id of ['#roomTime','#reset','#desk-clock'])$(id).hidden=!run.active;
    $('#roomGuide').hidden=!run.active&&!completed;
    if(run.active){
      for(const id of ['#start','#roomTime','#desk-clock']){
        const b=$(id);
        b.textContent=text;
        b.title=action+' · '+budget(elapsed);
        b.setAttribute('aria-label',action+' '+duration(elapsed));
        b.dataset.phase=state;
      }
      const diff=stops[i].seconds*1000-splits[i];
      $('#roomGuide span').textContent=speakers[i]+' · '+(diff<0?'+':'')+remaining(diff);
      $('#roomGuide').classList.toggle('over',diff<0);
      $('#roomGuide').title='Guion (G) · '+(diff<0?'Tiempo extra ':'Quedan ')+remaining(diff)+' en '+stops[i].short;
    }else{
      $('#roomGuide span').textContent='Preguntas';
      $('#roomGuide').classList.remove('over');
      $('#roomGuide').title='Preguntas del jurado (G)';
      const b=$('#start');
      b.innerHTML=initial;b.removeAttribute('aria-label');b.removeAttribute('title');delete b.dataset.phase;
    }
    if(!desk.open)return;
    $('#budget').textContent=run.active?budget(elapsed):completed?'Pase terminado · '+duration(elapsed):'15 min de recorrido · 5 de margen';
    $('#budget').dataset.phase=state;
    if(page!=='times')return;
    $('#grand-total').textContent=duration(elapsed);
    $('#shade').style.width=100*Math.max(0,1-elapsed/(target*1000))+'%';
    const seconds=splitSeconds(splits);
    sheet.querySelectorAll('tbody tr').forEach((tr,j)=>{
      const actual=seconds[j],delta=actual-stops[j].seconds;
      const live=run.active&&j===i;
      tr.classList.toggle('live',live);
      tr.cells[2].textContent=splits[j]||live?clock(actual):'—';
      tr.cells[3].textContent=splits[j]||live?(delta>0?'+':delta<0?'−':'')+clock(Math.abs(delta)):'—';
      tr.cells[3].classList.toggle('over',delta>0);
    });
  }
  function start(priorTicket){
    if(completed&&!priorTicket){
      prior=run.snapshot().splits;
      try{sessionStorage.setItem(previousKey,JSON.stringify(prior))}catch{}
    }
    completed=priorTicket?.mode==='review';
    run.begin(priorTicket?4:0,priorTicket);
    if(completed)run.finish();
    paint(true);
  }
  function end(){
    if(!run.active)return;
    desk.close();
    run.finish();completed=true;
    paint(true);finish();
  }
  function toggle(){if(run.active){run.toggle();paint(true)}else begin()}
  $('#roomTime').onclick=$('#start').onclick=$('#desk-clock').onclick=toggle;
  $('#reset').onclick=end;
  $('#roomGuide').onclick=$('#script').onclick=()=>show();
  $('#ask').onclick=()=>show('questions');
  $('#review').onclick=()=>show('times');
  $('#desk-close').onclick=()=>desk.close();
  $('#to-outro').onclick=()=>{desk.close();finish()};
  $('#desk-action').onclick=()=>{if(run.active)end();else{desk.close();begin()}};
  desk.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.sheet)show(b.dataset.sheet);
    if(b.dataset.index!==undefined)select(+b.dataset.index);
    if(b.dataset.jump!==undefined){desk.close();jump(+b.dataset.jump,b.dataset.focus)}
  };
  setInterval(()=>{if(run.since!==null)paint()},250);
  function ticket(){
    return run.active||completed?{mode:completed?'review':'timed',...run.snapshot()}:
      {mode:'free',elapsed:0,running:false};
  }
  return {run,start,end,show,ticket,arrive:i=>{run.arrive(i);paint()}};
}
