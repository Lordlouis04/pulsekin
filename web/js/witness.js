import * as audio from "./audio.js";
import {getLang} from "./i18n.js";

// The observer selects a teaching scenario. No breathing inference or telephony.
export function witnessGuide(app) {
  const panel = document.createElement("dialog");
  panel.id = "witness";
  panel.setAttribute("aria-labelledby","witness-title");
  document.body.append(panel);
  let seen = false;
  const say = (es,en) => getLang()==="en" ? en : es;
  // The scene clock and its audio bus pause while the watch guides the witness.
  let clip;
  function silence(){
    if (clip) { clip.pause(); clip=null; }
  }
  function show(id, title, text, actions) {
    silence();
    panel.innerHTML = `<header class="watch-head"><span aria-hidden="true">⌚</span>
      <b>${say("Reloj de Lucía","Lucía’s watch")} · PulseKin</b>
      <button type="button" class="listen"></button></header>
      <small>${say("SIMULACIÓN · SIN LLAMADA REAL","SIMULATION · NO REAL CALL")}</small>
      <h2 tabindex="-1" id="witness-title">${title}</h2><p>${text}</p><div></div>`;
    for (const [label, action] of actions) {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = action;
      panel.querySelector("div").append(button);
    }
    const button=panel.querySelector(".listen");
    const sound=clip=new Audio("audio/tts/"+getLang()+"/"+id+".mp3");
    function label(){
      button.textContent=sound.paused ? say("▶ Escuchar","▶ Listen") : say("Ⅱ Pausa","Ⅱ Pause");
    }
    function play(){
      sound.play().catch(()=>{button.textContent=say("Reintentar","Retry");});
    }
    sound.onplay=sound.onpause=sound.onended=label;
    button.onclick=()=>sound.paused ? play() : sound.pause();
    label();
    if(audio.state.enabled) play();
    if (!panel.open) panel.showModal();
    panel.querySelector("h2").focus();
  }
  function finish() {
    silence(); panel.close();
    app.pres.stop({userStop:true});
    app.reset();
    app.setSpeed(1);
    app.setPaused(true);
  }
  panel.oncancel = e => { e.preventDefault(); finish(); };
  function choose() {
    show("n3_testigos",say("¡Ayuda! Soy el reloj de Lucía","Help! I’m Lucía’s watch"),
      say("Pregúntale en voz alta si se encuentra bien. Si no responde…",
          "Ask her loudly if she is OK. If she does not respond…") +
      "<strong>"+say("Llama ya al 112 y pon el altavoz.","Call 112 now and use speakerphone.")+"</strong>"+
      say("Mientras conectan, comprueba si respira con normalidad. Si solo boquea o no respira normalmente, inicia la RCP de inmediato.",
          "While connecting, check for normal breathing. If she is only gasping or not breathing normally, start CPR immediately.")+
      "<em>"+say("Lucía no responde. ¿Qué observa Andrea?","Lucía is unresponsive. What does Andrea observe?")+"</em>",
      [[say("No respira o solo boquea","Not breathing or only gasping"),cpr],
       [say("Respira con normalidad","Breathing normally"),monitor]]);
  }
  function monitor() {
    show("n3_vigilar",say("Vigila su respiración","Monitor her breathing"),
      say("Quédate con Lucía y sigue las instrucciones del 112. Si deja de respirar con normalidad, inicia la RCP de inmediato.",
          "Stay with Lucía and follow the 112 dispatcher’s instructions. If she stops breathing normally, start CPR immediately."),
      [[say("Seguir con la escena","Continue scene"),()=>{
        silence(); panel.close();
        app.alerts.log(say("Andrea llama al 112 y vigila la respiración (simulación)","Andrea calls 112 and monitors breathing (simulation)"));
        app.setPaused(false);
      }],[say("Deja de respirar con normalidad","Breathing becomes abnormal"),cpr]]);
  }
  function cpr() {
    show("n3_rcp",say("Inicia la RCP ahora","Start CPR now"),
      say("Mantén el 112 en altavoz y sigue sus instrucciones.",
          "Keep 112 on speaker and follow the dispatcher’s instructions.")+
      "<strong>"+say("Comprime fuerte y rápido en el centro del pecho. Haz de 100 a 120 compresiones por minuto.",
          "Push hard and fast in the centre of the chest at 100 to 120 compressions per minute.")+"</strong>"+
      say("Pide a otra persona que traiga un desfibrilador (DEA). Enciéndelo y sigue sus indicaciones en cuanto llegue.",
          "Ask someone else to bring an AED. Switch it on and follow its prompts as soon as it arrives."),
      [[say("Finalizar el ensayo","End scenario"),finish],[say("Probar el otro caso","Try the other case"),choose]]);
  }
  return {
    get guided(){return seen;},
    start() {
      if(seen || app.lucia.s.conscious) return;
      seen=true;
      audio.stopVoices();
      app.setPaused(true);
      choose();
    },
    reset(){seen=false;silence(); panel.close();}
  };
}
