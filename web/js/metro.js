// The Metro reads the existing engine's events. Its clock only measures the talk.
import {clock as format} from './world/route.js';
import {readTicket,saveTicket,elapsedAt,metroAt,returnUrl} from './world/transfer.js';
import {phase} from './world/timing.js';
import {getLang,t} from './i18n.js';
import {clock} from './clock.js';
import * as audio from './audio.js';

const $=s=>document.querySelector(s);
export const practice=document.documentElement.classList.contains('practice');
const fromIsland=new URLSearchParams(location.search).get('desde')==='metro';

function talkClock(){
  const ticket=fromIsland&&readTicket(),button=$('#speech-clock');
  if(!ticket||ticket.mode!=='timed')return;
  button.hidden=false;
  function paint(){
    const label=t(ticket.running?'stop_clock':'resume_clock');
    const elapsed=elapsedAt(ticket);
    const text=format(elapsed/1000);
    button.dataset.phase=phase(elapsed);
    button.textContent=(ticket.running?'Ⅱ ':'▶ ')+text;
    button.title=label;
    button.setAttribute('aria-label',label+' '+text);
    button.setAttribute('aria-pressed',String(!ticket.running));
  }
  button.onclick=()=>{
    Object.assign(ticket,metroAt(ticket));
    ticket.running=!ticket.running;
    saveTicket(ticket);
    paint();
  };
  paint();
  setInterval(paint,500);
}

export function mountMetro(app){
  const back=$('#to-island');
  if(location.hostname==='simulador.pulsekin-35w.pages.dev')back.href='https://pulsekin-35w.pages.dev/';
  else if(fromIsland)back.href=returnUrl();
  let leaving=false;
  function leave(){
    if(leaving)return;
    leaving=true;
    app.pres.stop();
    app.setPaused(true);
    app.alerts.reset();
    audio.disable();
    app.stage.renderer.setAnimationLoop(null);
    app.andrea.disconnect().catch(()=>{});
  }
  back.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    e.preventDefault();
    if(app.andrea.rec){
      if(app.view.on)app.view.toggle(false);
      $('#band-box').open=true;
      if(practice)$('#show-settings').click();
      $('#band-msg').textContent=getLang()==='es'?'Guarda la grabación antes de salir.':'Save the recording before leaving.';
      $('#band-rec').focus();
      return;
    }
    leave();
    const ref=document.referrer&&new URL(document.referrer);
    if(fromIsland&&ref&&ref.origin===location.origin&&['/','/index.html'].includes(ref.pathname)&&history.length>1){
      history.back();
    }else location.replace(back.href);
  });
  window.addEventListener('pagehide',leave);
  // A restored simulator must never continue a previous alarm or re-send anything.
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  if(!practice)return;

  talkClock();
  // Keep the messages below the stage on small screens, away from the faces.
  const narrow=matchMedia('(max-width:900px)');
  const notices=document.createElement('div');
  notices.id='notices';
  $('#scene').after(notices);
  const placeNotices=()=>{(narrow.matches?notices:$('#scene')).append($('#phone'),$('#sms'))};
  narrow.addEventListener('change',placeNotices);
  placeNotices();
  const panel=$('#panel'),monitor=$('#show-monitor'),settings=$('#show-settings');
  function layout(advanced){
    panel.classList.toggle('settings',advanced);
    settings.setAttribute('aria-pressed',String(advanced));
    monitor.setAttribute('aria-pressed',String(!advanced));
    panel.scrollTop=0;
  }
  settings.onclick=()=>layout(true);
  monitor.onclick=()=>layout(false);
  $('#setup-watch').onclick=()=>{
    layout(true);
    $('#band-box').open=true;
    $('#band-box summary').focus();
  };
  const phases=[...document.querySelectorAll('#episode li')],status=$('#episode-phase');
  let ended=false,cancelled=false,last='';
  function refresh(event){
    if(event==='start')layout(false);
    if(event==='reset'||event==='start'||event==='new')ended=cancelled=false;
    if(event==='recovered')ended=true;
    if(event==='cancel')cancelled=true;
    const level=app.engine.level;
    const [active,label]=ended?[3,'phase_end']:cancelled?[-1,'phase_cancel']:
      app.engine.countdown?[1,'phase_count']:level===3?[2,'phase_help']:app.fallen?[1,'phase_fall']:
      level?[level-1,'level']:[-1,clock.paused?'standby':'waiting'];
    const sig=[getLang(),active,label,level,app.history.length===0].join('/');
    if(last===sig)return;
    last=sig;
    panel.classList.toggle('no-data',!app.history.length);
    status.textContent=label==='level'?t(label)+' '+level:t(label);
    phases.forEach((item,i)=>{
      item.className=i===active?'current':i<active?'done':'';
      if(i===active)item.setAttribute('aria-current','step');
      else item.removeAttribute('aria-current');
    });
  }
  app.metro=refresh;
  refresh();
}
