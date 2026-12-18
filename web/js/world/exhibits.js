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
    steps:[['5 s','Evaluación 1'],['5 s','Evaluación 2'],['N1','Aviso personal']],
    rule:'El motor revisa el nivel cada 5 s. Pide dos puntuaciones consecutivas que alcancen el primer umbral para descartar un pico aislado. Son dos ventanas de 5 s, con 5 s entre las dos evaluaciones.',
    evidence:'El PC-Trial estudió a personas que reconocían los síntomas previos. Motiva dar margen para actuar. La duración de las ventanas es una elección del equipo.',refs:[0,1]
  },
  {
    label:'N2 · Contacto',title:'¿Cuándo avisar a otra persona?',
    steps:[['3 × 5 s','Riesgo alto'],['o 60 s','Desde N1'],['N2','Contacto']],
    rule:'Tres evaluaciones consecutivas sobre el segundo umbral permiten llegar directamente a N2. Otra vía es llevar 60 s en N1 con el primer umbral aún alcanzado al comprobarlo. Se deja más margen para confirmar un aviso a terceros.',
    evidence:'En monitorización hospitalaria, demorar 15 s una alarma de saturación redujo el volumen de avisos. El estudio ilustra el coste de esperar y la reducción de ruido en otro contexto. Los 60 s de PulseKin son una hipótesis de diseño.',refs:[1]
  },
  {
    label:'N3 · Caída',title:'¿Y si la caída llega sin aviso?',
    steps:[['Impacto','Cualquier nivel'],['10 s','Sin movimiento'],['10 s','Para cancelar'],['N3','Ayuda local']],
    rule:'Esta vía funciona desde N0, N1 o N2. Tras detectar un impacto, el motor busca quietud y después permite cancelar la cuenta atrás. Así puede descartar un golpe accidental antes de emitir la petición de ayuda.',
    evidence:'Bagalà et al. detectaron limitaciones al probar algoritmos con caídas reales. Un piloto sobre parada cardiaca con reloj usó 10 s de quietud y estudió la cancelación en 10 s. Su contexto es distinto del síncope y no valida esta secuencia.',refs:[2,3]
  },
  {
    label:'Recuperación',title:'¿Cómo evitar avisos repetidos?',
    steps:[['6 × 5 s','Riesgo bajo'],['−1','Desde N1 o N2'],['5 min','Entre llamadas']],
    rule:'Seis evaluaciones bajas seguidas permiten bajar un nivel. El bloqueo de 5 min limita las repeticiones de N2. En N3 se sale por respuesta o movimiento sostenido, sin esperar los 30 s.',
    evidence:'La investigación sobre carga de alarmas justifica estudiar los avisos repetidos. Los 30 s y los 5 min se eligieron para estabilizar la demo. Queda medir cuántos avisos útiles podrían retrasar.',refs:[1]
  }
];
function timing(host){
  host.innerHTML=`<div class="exTitle"><h3>El tiempo de cada aviso</h3></div>
    <div class="choices">${intervals.map((s,i)=>`<button data-interval="${i}">${s.label}</button>`).join('')}</div>
    <section class="evidence" aria-live="polite"></section>
    <small>Los intervalos de levels.js son parámetros experimentales. No se han validado como tiempos clínicos ni indican cuánto debe esperar un testigo.</small>`;
  const tabs=[...host.querySelectorAll('[data-interval]')];
  tabs.forEach((b,i)=>b.onclick=()=>{
    tabs.forEach(t=>t.setAttribute('aria-pressed',String(t===b)));
    const s=intervals[i];
    host.querySelector('section').innerHTML=`<div class="rungs">${s.steps.map(([time,label])=>`<div><strong>${time}</strong><span>${label}</span></div>`).join('')}</div>
      <div class="ruleText"><div><h4>${s.title}</h4><p>${s.rule}</p></div>
      <div><h4>Qué se ha estudiado</h4><p>${s.evidence}</p>
      ${s.refs.map(k=>`<a href="${articles[k][1]}" target="_blank" rel="noopener noreferrer">${articles[k][0]} ↗</a>`).join('')}</div></div>`;
  });
  tabs[0].click();
}
function cinema(host){
  host.innerHTML=`<video controls playsinline preload="none" poster="./video/anden.jpg" aria-label="Sin PulseKin, corto de Lucía en el andén" aria-describedby="synopsis">
    <source src="./video/lucia.mp4" type="video/mp4">
    <track kind="captions" label="Español" srclang="es" src="./video/lucia.vtt">
    </video>
    <details id="synopsis"><summary>Descripción del corto · 19 s</summary>
      <p>En un andén casi vacío, Lucía pierde el equilibrio y se desploma. Andrea llega más tarde y se detiene. Solo ve a una persona tendida. ¿Está dormida? ¿Qué acaba de ocurrir?</p></details>
    <a href="./video/lucia.mp4" target="_blank" rel="noopener">Ver en otra pestaña ↗</a>`;
}

// Preserve the previous chapter and focus when returning from an exhibit.
export function extra(root,kind){
  const [label,back,render]={
    cinema:['▶ Cine · Sin PulseKin · 19 s','Plaza',cinema],
    pipeline:['〈/〉 Explorar el código','Muestra',pipeline],
    timing:['¿Por qué estos tiempos?','Andén',timing]
  }[kind];
  const story=root.querySelector('.spread');
  const button=document.createElement('button');
  button.className='extraButton';button.dataset.extra=kind;button.textContent=label;
  const target=story.querySelector('.story');
  target.insertBefore(button,story.querySelector('#board'));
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
    panel.querySelector('button').focus({preventScroll:true});
  };
  return pause;
}
