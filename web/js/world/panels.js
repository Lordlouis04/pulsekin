// Paneles del recorrido. Solo usan magnitudes agregadas validadas por el exportador.
export function panels(data, stops, go) {
const $=s=>document.querySelector(s);
const {watch:w,demo:d={},flow:f}=data||{};
let horizon=120,limit=2;
const num=(n,k=0)=>n.toLocaleString('es-ES',{minimumFractionDigits:k,maximumFractionDigits:k});
const records=()=>Array.from('ABCD',k=>w.rows[horizon+'/'+k]);
const profiles=['Pulso','+ HRV, onda y respiración','+ ECG y tiempo de tránsito','+ Presión continua · ref.'];
const dlg=$('#modal');
function show(name,body){
 $('#modalName').textContent=name;
 $('#details').innerHTML=body;
 if(!dlg.open)dlg.showModal();
 dlg.scrollTop=0;
}
const stats=pairs=>'<div class="stats">'+pairs.map(([n,t])=>'<div><b>'+n+'</b>'+t+'</div>').join('')+'</div>';
const buttons=(s)=>'<button class="blue" data-go="'+s+'">Ir a '+stops[s].title+' →</button>';
const origin=f?'Cohorte corregida':'Cohorte anterior · solo para trazabilidad';
const letters='ABCD';
let profile=1;
function selectProfile(i){
 profile=i;
 const r=records()[i],a=r[limit];
 for(const b of document.querySelectorAll('[data-profile]')){
  b.setAttribute('aria-pressed',String(+b.dataset.profile===profile));
 }
 const metrics=[
   [num(r.auc,3),'AUROC'],
   [num(a.sens*100,1)+' %','Avisos útiles'],
   [num(a.fa,2),'Falsas alarmas/h'],
   [a.lead===null?'—':num(a.lead,1)+' s','Antelación mediana']
 ];
 $('#readout').innerHTML='<b>Perfil '+letters[i]+'</b>'+metrics.map(([v,label])=>
  '<div><strong>'+v+'</strong>'+label+'</div>').join('');
}
function renderResults(){
 const rows=records(), table=$('#plot').hidden;
 $('#plotTitle').textContent=(table?'Avisos por perfil':'AUROC por ventana')+' · '+horizon/60+' min';
 $('#switchView').textContent=table?'Ver gráfica':'Ver tabla';
 $('#plot').innerHTML=rows.map(({auc,ic},i)=>
  '<button class="series" data-profile="'+i+'"><span class="letter">'+letters[i]+'</span><span>'+profiles[i]+'</span>'+
  '<span class="range" aria-hidden="true"><i style="left:'+100*ic[0]+'%;width:'+100*(ic[1]-ic[0])+'%"></i>'+
  '<b style="left:'+100*auc+'%"></b></span><strong>'+num(auc,3)+'</strong>'+
  '<span class="sr"> AUROC, intervalo de confianza del 95 % de '+ic.map(x=>num(x,3)).join(' a ')+'</span></button>'
 ).join('')+'<div class="axis" aria-hidden="true"><span>0</span><span>0,5 · azar</span><span>1</span></div>';
 $('#bodyRows').innerHTML=rows.map((r,i)=>{
  const a=r[limit];
  return '<tr><th scope="row"><button class="rowLabel" data-profile="'+i+'">'+letters[i]+' · '+profiles[i]+'</button></th><td>'+r.n+'</td><td>'+num(r.auc,3)+'</td><td>'+r.ic.map(x=>num(x,3)).join(' – ')+'</td><td>'+num(a.fa,2)+'</td><td><strong>'+num(a.sens*100,1)+' %</strong></td><td>'+(a.lead===null?'—':num(a.lead,1)+' s')+'</td></tr>';
 }).join('');
 selectProfile(profile);
}
function experiment(){
 show('Comparativa de señales',
  '<div class="study"><b>'+origin+'</b> · '+w.personas+' personas · '+w.con_sincope+' con síncope · '+num(w.ventanas)+' ventanas</div>'+
  '<div class="modes"><label>Predicción a <select id="horizon">'+[60,120,300].map(h=>'<option value="'+h+'">'+h/60+' min</option>').join('')+'</select></label>'+
  '<label>Máx. falsas alarmas/h <select id="limit"><option>1</option><option>2</option><option>4</option></select></label><button class="gold" id="switchView">Ver tabla</button></div>'+
  '<div class="plotHead"><h3 id="plotTitle"></h3><span>Elige un perfil para ver sus avisos</span></div><div id="plot"></div>'+
  '<div class="scroll" hidden id="resultsTable" tabindex="0" role="region" aria-label="Tabla de resultados"><table><thead><tr><th>Perfil acumulativo</th><th>Variables</th><th>AUROC</th><th>IC 95 %</th><th>Falsas/h</th><th>Avisados</th><th>Mediana</th></tr></thead><tbody id="bodyRows"></tbody></table></div>'+
  '<div id="readout" role="status" aria-atomic="true"></div>'+
  '<small id="plotNote">Cada punto indica el AUROC y la línea su intervalo de confianza del 95 %. D incluye presión continua como referencia. El límite de falsas alarmas cambia el umbral de aviso y mantiene el AUROC.</small>'+
  '<details class="method"><summary>Método y fuente de los datos</summary>'+
  '<p>Perfiles acumulativos reconstruidos con señales de mesa basculante. La validación agrupa las ventanas por persona. Los intervalos se estiman remuestreando personas.</p>'+
  '<p>El horizonte define qué ventanas aprende a distinguir el modelo. Un aviso útil llega entre 30 y 300 s antes del episodio. La mediana solo incluye episodios avisados. Las falsas alarmas se cuentan fuera de los cinco minutos previos.</p>'+
  '<small>Fuente · '+data.source+' · '+data.hashes[data.source]+' · Resultados exploratorios. El simulador utiliza otro modelo.</small></details>');
 $('#horizon').value=String(horizon);$('#limit').value=String(limit);
 $('#switchView').onclick=()=>{
   $('#plot').hidden=!$('#plot').hidden;
   $('#resultsTable').hidden=!$('#plot').hidden;
   renderResults();
 };
 $('#horizon').onchange=e=>{horizon=+e.target.value;renderResults()};
 $('#limit').onchange=e=>{limit=+e.target.value;renderResults()};
 renderResults();
}
function openStop(i){
 const s=stops[i];
 if(!data && [2,3,5].includes(i)){
   show(s.title,'<p>Faltan los resultados verificados. Vuelve a cargar la página para reintentar. Puedes seguir explorando la isla.</p>'+buttons(4)); return;
 }
 if(i===3){experiment();return}
 const scenes=[
 '<p class="box"><b>Pregunta de apertura</b><br>«Si te desmayaras en el metro, ¿cómo sabrían los demás que necesitas ayuda?»</p>'+
 stats([['Andrea','Persona de referencia. Se indica si el pulso procede del reloj, de un CSV o de la demo.'],['Lucía','Personaje ficticio. Su episodio y sus constantes se generan en el simulador.']])+
 '<p>La isla se recorre en seis paradas. En el ensayo, las flechas cambian de parada y el cronómetro mide el tiempo real. Tú decides cuándo avanzar.</p>'+buttons(1),
 '<h3>El reloj conectado a la demo</h3><p>El selector de Andrea admite la Mi Band 4 con su clave y una segunda vía para pulsómetros Bluetooth estándar. Los perfiles Galaxy, Apple, Pixel y Garmin requieren que el dispositivo emita el pulso por ese servicio.</p>'+
 '<h3>Las señales del experimento</h3><ol><li><b>A · Pulso.</b> Valores y tendencias de frecuencia cardíaca.</li><li><b>B · Smartwatch.</b> Añade variabilidad entre latidos (HRV), forma de la onda y respiración.</li><li><b>C · ECG y onda de pulso.</b> Añade el tiempo entre el pico R y el inicio de la onda.</li><li><b>D · Referencia.</b> Añade presión arterial continua.</li></ol>'+
 '<p class="box">Elegir un reloj en la demo no añade señales al modelo. El estudio reconstruye estos perfiles con señales de laboratorio.</p>'+buttons(2),
 f?'<p>La consulta del equipo a Klemenc y Bosnić permitió detectar que el archivo original correspondía a otra cohorte. La versión corregida incluye el resultado individual de cada prueba.</p>'+
 stats([[f.total,'registros originales · '+f.positives+' positivos'],[f.valid,'válidos · '+f.validPos+' positivos'],[w.personas,'evaluados · '+w.con_sincope+' positivos']])+
 '<p>Se excluyeron '+f.missing+' casos positivos sin instante localizable y '+f.noisy+' registros con ruido. '+(f.early===1?'En otro caso, el episodio ocurrió antes de poder evaluar la primera ventana (segundo 480).':'Casos sin ventana evaluable desde el segundo 480: '+f.early+'.')+'</p>'+
 '<h3>Cómo se hizo la comparación</h3><p>El Excel indica si hubo síncope. Estimamos el instante con las señales. Cada 10 s se genera una ventana. Las cinco particiones mantienen juntas las ventanas de cada persona y repetimos el proceso tres veces.</p>'+
 '<small>'+num(w.ventanas)+' ventanas de análisis. El papel de la presión en la estimación del instante obliga a interpretar D con cautela.</small>'+buttons(3):'<p>Esta copia contiene resultados previos a la corrección. Consulta la serie ml_v2 para preparar la defensa.</p>',
 '',
 '<p class="box"><b>La demo actual se abre aparte.</b> El mundo no conecta el reloj ni envía avisos. El simulador se abre en otra pestaña de este mismo sitio.</p>'+
 '<ol><li>En la demo, identifica la fuente de Andrea. Puedes usar una grabación si el reloj no está disponible.</li><li>Activa el sonido y deja desmarcada la casilla de llamadas y SMS reales para ensayar.</li><li>Pulsa «Modo presentación». Lucía está de pie en el metro. Se suceden el aviso personal, la llamada simulada y la cuenta atrás.</li><li>Tras la locución de nivel 3, Andrea ayuda a Lucía. Espera al cierre y vuelve a esta pestaña para continuar al Faro.</li></ol>'+
 '<a class="button gold" target="_blank" rel="noopener noreferrer" href="./index.html">Abrir el simulador ↗</a>'+
 '<small>El tiempo de ensayo sigue contando mientras la demo está abierta. El guion del simulador tiene su propia pausa.</small>',
 data?'<h3>El motor v0 de la demo</h3><p>Resultados históricos de nivel 1 con al menos 30 s de antelación. El motor conserva el entrenamiento anterior a la corrección del estudio.</p>'+
 stats([[num(100*d.sim,1)+' %','de '+d.simN+' episodios simulados avisados'],[num(100*d.tilt,1)+' %','de '+d.tiltN+' positivos de la cohorte antigua avisados']])+
 '<p>Avisos falsos de nivel 1 por hora en registros sanos del estudio anterior: '+num(d.fa,3)+'. El Observatorio compara otros modelos sobre una muestra diferente.</p>'+
 '<p class="box"><b>Cierre sugerido</b><br>«Hemos probado cómo coordinar los avisos. Ahora debemos comprobar si podemos anticipar episodios reales con suficiente margen y pocas falsas alarmas».</p>'+
 '<small>Prototipo educativo sin validación clínica. Fuente histórica · web/js/model_v0.json · '+data.hashes['web/js/model_v0.json']+'</small>'+buttons(0):''
 ];
 show(s.title,scenes[i]);
}

$('#close').onclick=()=>dlg.close();
$('#details').onclick=e=>{
 const option=e.target.closest('[data-profile]');
 if(option){selectProfile(+option.dataset.profile);return}
 const b=e.target.closest('[data-go]');
 if(b){dlg.close();go(+b.dataset.go)}
};
return {open:openStop, show, reset(){horizon=120;limit=2;profile=1}};
}
