// Paneles del recorrido. Solo usan magnitudes agregadas validadas por el exportador.
export function panels(data, stops, go) {
const $=s=>document.querySelector(s), ink="#17243d";
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join("");
const path=(a,c,line,n)=>'<path d="'+a+'" fill="'+c+'" stroke="'+line+'" stroke-width="'+n+'" stroke-linecap="round"/>';
const oval=(x,y,r,h,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+h+'" fill="'+c+'"/>';
const text=(x,y,t,size,c=ink)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="'+c+'" font-size="'+size+'" font-weight="800">'+t+'</text>';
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
function renderResults(){
 const rows=records(), ticks=repeat(6,i=>path('M'+(230+i*77)+' 8V158','none','#c7c4b8',1)+text(230+i*77,179,num(i/5,1),13));
 const plot=rows.map(({auc,ic},i)=>{
  const y=25+37*i, x=n=>230+n*385;
  return '<text x="8" y="'+(y+5)+'" font-weight="650" font-size="14" fill="'+ink+'">'+'ABCD'[i]+' · '+profiles[i]+'</text>'+
   path('M'+x(ic[0])+' '+y+'H'+x(ic[1]),'none',i===3?'#68747b':'#287675',4)+
   oval(x(auc),y,7,7,i===3?'#485965':ink)+text(656,y+5,num(auc,3),16);
 }).join('');
 $('#plot').innerHTML='<svg viewBox="0 0 696 188" aria-hidden="true">'+ticks+plot+'</svg>';
 const table=$('#plot').hidden;
 $('#plotTitle').textContent=(table?'Avisos por perfil':'AUROC por ventana')+' · horizonte de '+horizon/60+' min';
 $('#switchView').textContent=table?'Ver gráfica':'Ver tabla';
 $('#bodyRows').innerHTML=rows.map((r,i)=>{
  const a=r[limit];
  return '<tr><th scope="row">'+'ABCD'[i]+' · '+profiles[i]+'</th><td>'+r.n+'</td><td>'+num(r.auc,3)+'</td><td>'+r.ic.map(x=>num(x,3)).join(' – ')+'</td><td>'+num(a.fa,2)+'</td><td><strong>'+num(a.sens*100,1)+' %</strong></td><td>'+(a.lead===null?'—':num(a.lead,1)+' s')+'</td></tr>';
 }).join('');
 $('#readout').textContent='Con el perfil B y el límite de '+limit+' falsas alarmas/h, el '+num(rows[1][limit].sens*100,1)+' % de los episodios tuvo aviso útil. Cambiar el límite modifica el umbral de alarma y deja intacto el AUROC.';

}
function experiment(){
 show('Comparativa de señales',
  '<p><b>'+origin+'</b> · '+w.personas+' personas · '+w.con_sincope+' con síncope · '+num(w.ventanas)+' ventanas. Perfiles reconstruidos a partir de pruebas en mesa basculante.</p>'+
  '<div class="modes"><label>Predicción a <select id="horizon">'+[60,120,300].map(h=>'<option value="'+h+'">'+h/60+' min</option>').join('')+'</select></label>'+
  '<label>Máx. falsas alarmas/h <select id="limit"><option>1</option><option>2</option><option>4</option></select></label><button class="gold" id="switchView">Ver tabla</button></div>'+
  '<h3 id="plotTitle"></h3><div id="plot"></div>'+
  '<div class="scroll" hidden id="resultsTable" tabindex="0" role="region" aria-label="Tabla de resultados"><table><thead><tr><th>Perfil acumulativo</th><th>Variables</th><th>AUROC</th><th>IC 95 %</th><th>Falsas/h</th><th>Avisados</th><th>Mediana</th></tr></thead><tbody id="bodyRows"></tbody></table></div>'+
  '<p class="box" id="readout" aria-live="polite"></p>'+
  '<small id="plotNote">Cada punto indica el AUROC. La línea representa el intervalo de confianza del 95 % calculado por remuestreo de personas. D usa presión continua como referencia.</small>'+
  '<small>El horizonte define qué ventanas aprende a distinguir el modelo. El aviso útil se evalúa aparte, entre 30 y 300 s antes del episodio. La mediana solo incluye avisados. Las falsas alarmas se cuentan fuera de los cinco minutos previos.</small>'+
  '<small>Fuente · '+data.source+' · '+data.hashes[data.source]+' · Validación agrupada por persona. Resultados exploratorios. El simulador utiliza otro modelo.</small>');
 $('#horizon').value=String(horizon);$('#limit').value=String(limit);
 $('#switchView').onclick=()=>{
   $('#plotNote').hidden=$('#plot').hidden=!$('#plot').hidden;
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
 const b=e.target.closest('[data-go]');
 if(b){dlg.close();go(+b.dataset.go)}
};
return {open:openStop, show, reset(){horizon=120;limit=2}};
}
