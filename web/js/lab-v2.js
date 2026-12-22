import {scenario} from "./v2.mjs";
import {getLang} from "./i18n.js";
import {clock} from "./clock.js";

export function mountV2(app){
  const button=document.querySelector("#open-v2");
  const dialog=document.createElement("dialog");
  dialog.id="lab-v2";
  document.body.append(dialog);
  let timer, paused;
  dialog.onclose=()=>{clearInterval(timer);timer=null;app.setPaused(paused)};
  button.onclick=async()=>{
    paused=clock.paused;
    app.setPaused(true);
    const tr=(es,en)=>getLang()==="en"?en:es;
    dialog.innerHTML=`<form method="dialog"><button aria-label="${tr('Cerrar','Close')}">×</button></form>
      <small>PULSEKIN / ${tr('PERFIL','PROFILE')} C</small>
      <h2>${tr("Alerta temprana","Early warning")} · v2</h2>
      <p>${tr("Pulso, onda y ECG sintéticos. Una lectura cada 10 s. La escena de Lucía queda en pausa. No se envían avisos.","Synthetic pulse, waveform and ECG. One reading every 10 s. The main scene is paused. No messages are sent.")}</p>
      <section>…</section>`;
    dialog.showModal();
    const box=dialog.querySelector("section");
    let m;
    try{
      const response=await fetch("./js/model_v2.json");
      if(!response.ok) throw Error();
      m=await response.json();
    }catch{box.textContent=tr("No se pudo cargar v2.","Could not load v2.");return}
    if(!dialog.open || !box.isConnected)return;
    box.innerHTML=`<select aria-label="${tr('Sesión','Session')}">
      <option value="rise">${tr('Subida sostenida','Sustained rise')}</option>
      <option value="brief">${tr('Pico aislado','Isolated spike')}</option>
      <option value="stable">${tr('Señal estable','Stable signal')}</option></select>
      <p>${tr("Cambio personal · línea discontinua = umbral","Personal change · dashed line = threshold")} (${m.cut.toFixed(3)})</p>
      <svg viewBox="0 0 480 156" width="100%" aria-hidden="true"></svg>
      <input type="range" min="0" max="30" aria-label="${tr('Tiempo','Time')}">
      <strong role="status"></strong><p id="v2-detail"></p>
      <button type="button" class="pill"></button>`;
    const q=s=>box.querySelector(s), slider=q("input"), play=q("button");
    let rows;
    function draw(){
      const i=+slider.value, r=rows[i], onset=rows.findIndex(x=>x.onset);
      const y=x=>80-x*32;
      const pts=rows.slice(0,i+1).map((v,j)=>[10+j*15,y(v.delta)].join(",")).join(" ");
      q("svg").innerHTML=`<path d="M10 80H460" stroke="#688794"/><path d="M10 ${y(m.cut)}H460" stroke="#ffca55" stroke-dasharray="6 4"/>
        <polyline fill="none" stroke="#54e2ce" stroke-width="3" points="${pts}"/>
        ${onset>=0&&i>=onset?`<circle cx="${10+15*onset}" cy="${y(rows[onset].delta)}" r="6" fill="#ffca55"/>`:""}`;
      q("strong").textContent=i*10+" s · "+(onset>=0&&i>=onset?tr("Aviso en ","Alert at ")+onset*10+" s":tr("Sin aviso","No alert"));
      q("#v2-detail").textContent=tr("Cambio ","Change ")+r.delta.toFixed(2)+tr(" · Media "," · Average ")+r.average.toFixed(2)+tr(" · Tendencia de caída de presión "," · Falling pressure trend ")+(r.estimate>0?tr("sí","yes"):"no");
      play.textContent=timer?tr("Pausa","Pause"):tr("Reproducir","Play");
    }
    function stop(){clearInterval(timer);timer=null;draw()}
    q("select").onchange=()=>{rows=scenario(m,q("select").value);slider.value=30;stop()};
    slider.oninput=stop;
    play.onclick=()=>{
      if(timer)return stop();
      if(+slider.value===30)slider.value=0;
      timer=setInterval(()=>{slider.stepUp();if(+slider.value===30)stop();else draw()},260);
      draw();
    };
    q("select").onchange();
  };
  if(new URLSearchParams(location.search).get("modelo")==="v2")button.click();
}

