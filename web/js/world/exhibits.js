import {pipeline} from './pipeline.js';

const articles=[
  ['PC-Trial · Pródromos y síncope vasovagal','https://pubmed.ncbi.nlm.nih.gov/17045903/'],
  ['Monitorización continua · Demora y carga de alarmas','https://pubmed.ncbi.nlm.nih.gov/36042845/'],
  ['Bagalà et al. · Detección de caídas reales','https://pubmed.ncbi.nlm.nih.gov/22615890/'],
  ['Estudio piloto · Tiempo para cancelar una alerta','https://pmc.ncbi.nlm.nih.gov/articles/PMC12835406/']
];
const intervals=[
  {
    label:'N1 · Lucía',title:'¿Por qué confirmar la señal?',
    steps:[['10 s','Entre lecturas'],['2','Cambios altos'],['N1','Doble comprobación']],
    rule:'v2 evalúa cada 10 s. Dos cambios consecutivos sobre el umbral, una media sostenida y una tendencia estimada de caída de presión permiten iniciar un aviso. Para rearmar el aviso hacen falta 90 s sin actividad del detector.',
    evidence:'El PC-Trial estudió a personas que reconocían los síntomas previos. Motiva dar margen para actuar. La duración de las ventanas es una elección del equipo.',refs:[0,1]
  },
  {
    label:'N2 · Contacto',title:'¿Cuándo avisar a otra persona?',
    steps:[['N1','Aviso personal'],['60 s','Riesgo persistente'],['N2','Contacto']],
    rule:'Desde N1, v2 comprueba el riesgo cada 10 s. El aviso al contacto requiere 60 s continuos de confirmación. Si una lectura falla, el tiempo vuelve a cero. El aviso familiar es una regla de la demo. No se ha evaluado clínicamente.',
    evidence:'En monitorización hospitalaria, demorar 15 s una alarma de saturación redujo el volumen de avisos. El estudio ilustra el coste de esperar y la reducción de ruido en otro contexto. Los tiempos de PulseKin son una hipótesis de diseño.',refs:[1]
  },
  {
    label:'N3 · Caída',title:'¿Y si la caída llega sin aviso?',
    steps:[['Impacto','Cualquier nivel'],['10 s','Sin movimiento'],['10 s','Para cancelar'],['N3','Ayuda local']],
    rule:'Esta vía funciona desde N0, N1 o N2. Tras detectar un impacto, el motor busca quietud y después permite cancelar la cuenta atrás. Si Andrea encuentra a Lucía sin respuesta, la guía del reloj le indica llamar al 112 sin esperar al temporizador.',
    evidence:'Bagalà et al. detectaron limitaciones al probar algoritmos con caídas reales. Un piloto sobre parada cardiaca con reloj usó 10 s de quietud y estudió la cancelación en 10 s. Su contexto es distinto del síncope y no valida esta secuencia.',refs:[2,3]
  },
  {
    label:'Recuperación',title:'¿Cómo evitar avisos repetidos?',
    steps:[['3 × 10 s','Riesgo bajo'],['−1','Desde N1 o N2'],['5 min','Entre llamadas']],
    rule:'Al sentarse o tumbarse, tres evaluaciones seguidas sin confirmación permiten bajar un nivel. De pie se mantiene el aviso aunque baje la puntuación. El bloqueo de 5 min limita las repeticiones de N2. En N3 se sale por respuesta o movimiento sostenido, sin esperar los 30 s.',
    evidence:'La investigación sobre carga de alarmas justifica estudiar los avisos repetidos. Los 30 s y los 5 min se eligieron para estabilizar la demo. Queda medir cuántos avisos útiles podrían retrasar.',refs:[1]
  }
];
function timing(host){
  host.innerHTML=`<div class="exTitle"><h3>El tiempo de cada aviso</h3></div>
    <div class="choices">${intervals.map((s,i)=>`<button data-interval="${i}">${s.label}</button>`).join('')}</div>
    <section class="evidence" aria-live="polite"></section>
    <small>Los intervalos son experimentales. No se han validado como tiempos clínicos ni indican cuánto debe esperar un testigo.</small>`;
  const tabs=[...host.querySelectorAll('[data-interval]')];
  tabs.forEach((b,i)=>b.onclick=()=>{
    tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
    const s=intervals[i];
    host.querySelector('section').innerHTML=`<div class="rungs" data-stage="${i}">${s.steps.map(([time,label],j)=>`
      ${j?`<span class="join">${i===1&&j===1?'o':i===3&&j===2?'+':'→'}</span>`:''}
      <div><strong>${time}</strong><span>${label}</span></div>`).join('')}</div>
      <div class="ruleText"><div><h4>${s.title}</h4><p>${s.rule}</p></div>
      <div><h4>Qué se ha estudiado</h4><p>${s.evidence}</p>
      ${s.refs.map(k=>`<a href="${articles[k][1]}" target="_blank" rel="noopener noreferrer">${articles[k][0]} ↗</a>`).join('')}</div></div>`;
  });
  tabs[0].click();
}
function cinema(host,watch=false){
  const selector=document.createElement('div');
  selector.className='choices';
  selector.style.width='100%';
  ['Sin PulseKin','Con PulseKin'].forEach((name,i)=>{
    const b=document.createElement('button');
    b.textContent=name;b.setAttribute('aria-pressed',String(Boolean(i)===watch));
    b.onclick=()=>{
      if(Boolean(i)===watch)return;
      host.querySelector('video').pause();cinema(host,!watch);
      host.querySelector('[aria-pressed=true]').focus();
    };
    selector.append(b);
  });
  host.innerHTML=`<div class="screen"><video controls playsinline preload="none" poster="./video/noche.jpg" aria-label="Sin PulseKin, Lucía de camino a casa" aria-describedby="synopsis">
    <source src="./video/lucia.mp4" type="video/mp4">
    <track kind="captions" label="Español" srclang="es" src="./video/lucia.vtt">
    </video>
    <button class="cover" aria-label="Reproducir Sin PulseKin, 19 segundos">
      <span class="cinemaTag">23:47 · De camino a casa</span>
      <strong>Sin PulseKin</strong>
      <span class="startFilm"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#play"/></svg>Reproducir · 19 s</span>
    </button></div>
    <details id="synopsis"><summary>Descripción del corto · 19 s</summary>
      <p>De noche, bajo la lluvia, Lucía se marea y cae en una calle casi vacía. Un peatón cree que está durmiendo y pasa de largo. Andrea se acerca y se arrodilla junto a ella. ¿Y si alguien hubiera recibido el aviso antes?</p></details>
    <a href="./video/lucia.mp4" target="_blank" rel="noopener">Ver en otra pestaña ↗</a>`;
  host.prepend(selector);
  const video=host.querySelector('video'),cover=host.querySelector('.cover');
  if(watch){
    video.querySelector('source').src='./video/reloj.mp4';
    video.querySelector('track').src='./video/reloj.vtt';
    video.poster='./video/reloj.jpg';video.setAttribute('aria-label','Con PulseKin');
    video.load();
    cover.style.backgroundImage='linear-gradient(90deg,#100f32ec,transparent),url(./video/reloj.jpg)';
    cover.querySelector('strong').textContent='Con PulseKin';
    cover.querySelector('.startFilm').lastChild.textContent='Reproducir · 25 s';
    cover.setAttribute('aria-label','Reproducir Con PulseKin');
    host.querySelector('summary').textContent='Descripción del corto · 25 s';
    host.querySelector('details p').textContent='El reloj de Lucía pide ayuda. El primer peatón se detiene y su madre recibe una llamada. La escena resume los tiempos de la simulación.';
    host.querySelector('a').href='./video/reloj.mp4';
  }
  video.tabIndex=-1;
  cover.onclick=()=>{
    video.play().catch(()=>{
      cover.hidden=true;video.tabIndex=0;
      video.focus({preventScroll:true});
    });
  };
  video.onplay=()=>{
    const focused=document.activeElement===cover;
    cover.hidden=true;video.tabIndex=0;
    if(focused)video.focus({preventScroll:true});
  };
  video.onended=()=>{
    cover.hidden=false;video.tabIndex=-1;
    cover.querySelector('.startFilm').lastChild.textContent='Ver de nuevo';
    cover.setAttribute('aria-label','Volver a reproducir '+cover.querySelector('strong').textContent);
    if(document.activeElement===video)cover.focus({preventScroll:true});
  };
}

// Preserve the previous chapter and focus when returning from an exhibit.
export function extra(root,kind){
  const [label,back,render]={
    cinema:['Cine · Con y sin PulseKin','Plaza',cinema],
    pipeline:['Explorar el código','Muestra',pipeline],
    timing:['¿Por qué estos tiempos?','Andén',timing]
  }[kind];
  const story=root.querySelector('.spread');
  const button=document.createElement('button');
  button.className='extraButton';button.dataset.extra=kind;button.textContent=label;
  const icons={cinema:'<use href="#play"/>',pipeline:'<path d="m7 6-5 6 5 6m10-12 5 6-5 6m-3-15-4 18"/>',
    timing:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'};
  button.insertAdjacentHTML('afterbegin',`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[kind]}</svg>`);
  const target=story.querySelector('.story');
  if(kind==='pipeline'){
    const actions=document.createElement('div');
    actions.className='labActions';target.append(actions);
    actions.append(story.querySelector('#stepLab'),button);
  }else target.insertBefore(button,story.querySelector(kind==='cinema'?'.choices':'#board'));
  let panel;
  function pause(){panel?.querySelector('video')?.pause()}
  button.onclick=()=>{
    story.hidden=true;
    if(!panel){
      panel=document.createElement('section');
      panel.className='exhibit '+kind;
      panel.innerHTML=`<div class="exTop"><button>← ${back}</button><span>${label}</span></div><div class="exBody"></div>`;
      root.append(panel);
      panel.querySelector('button').onclick=()=>{
        pause();panel.hidden=true;story.hidden=false;button.focus();
      };
      render(panel.querySelector('.exBody'));
    }
    panel.hidden=false;root.scrollTop=0;
    (panel.querySelector('.cover:not([hidden])')||panel.querySelector('button')).focus({preventScroll:true});
  };
  return pause;
}
