import {stops,road,boulevard,parks,shore} from './route.js';
import {panels} from './panels.js';
import {readTicket,saveTicket,metroAt,returnUrl} from './transfer.js';
import {defense} from './defense.js';

const $=s=>document.querySelector(s), modal=$('#modal');
const keys=new Set(), pins=[], radar=$('#radar');
let index=0,mode='overview',engine,trip=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const fastMode=()=>reduced.matches||document.documentElement.classList.contains('instant');
const bus={x:0,z:8,angle:parks[0][2],speed:0};
const originPose={...bus};
const pad=s=>String(s.i+1).padStart(2,'0');
const vector=(c,pts)=>{
 c.beginPath();pts.forEach(([x,z])=>c.lineTo(x,z));c.closePath();
};
const mapTiles=new Map();
function mapBase(n){
 const tile=document.createElement('canvas');
 tile.width=tile.height=n;
 const c=tile.getContext('2d');
 c.setTransform(n/108,0,0,n/108,n/2,n/2);
 c.fillStyle='#56cddd';c.fillRect(-54,-54,108,108);
 c.lineJoin=c.lineCap='round';
 vector(c,shore);c.fillStyle='#9dcf72';c.fill();c.strokeStyle='#ffe2a2';c.lineWidth=4;c.stroke();
 const [ring,avenue]=engine?.lines??[road,boulevard];
 vector(c,ring);c.moveTo(...avenue[0]);avenue.slice(1).forEach(p=>c.lineTo(...p));
 c.lineWidth=3.7;c.strokeStyle='#be8749';c.stroke();c.lineWidth=3;c.strokeStyle='#ffe0a2';c.stroke();
 mapTiles.set(n,tile);
 return tile;
}
function drawMap(el,big=false){
 const c=el.getContext('2d'),n=el.width;
 c.resetTransform();
 c.drawImage(mapTiles.get(n)??mapBase(n),0,0);
 c.setTransform(n/108,0,0,n/108,n/2,n/2);
 c.lineJoin=c.lineCap='round';
 if(trip){
  c.beginPath();c.moveTo(bus.x,bus.z);
  const u=trip.t**2*(3-2*trip.t);
  for(let i=Math.ceil(u*(trip.trace.length-1));i<trip.trace.length;i++){
   const p=trip.trace[i];c.lineTo(p.x,p.z);
  }
  c.strokeStyle='#14665f';c.lineWidth=1.65;c.stroke();
 }
 for(const s of stops){
  const active=index===s.i;
  c.beginPath();c.arc(s.x,s.z,big?4.7:4,0,Math.PI*2);
  c.fillStyle=active?'#ffcd56':'#fff6df';c.fill();c.strokeStyle='#14283f';c.lineWidth=1.2;c.stroke();
  c.fillStyle='#162643';c.font='bold 6px sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(s.i+1,s.x,s.z+.3);
 }
 c.translate(bus.x,bus.z);c.rotate(-bus.angle);
 vector(c,[[0,5],[-3.4,-3],[0,-1.9],[3.4,-3]]);
 c.lineWidth=1.15;c.strokeStyle='#fff';c.stroke();c.fillStyle='#dc3827';c.fill();
}
function go(i,park=true,instant=false){
 index=(i+6)%6;
 talk.arrive(index);
 const s=stops[index];
 keys.clear();bus.speed=0;
 trip=park&&!instant&&!fastMode()?engine?.route(bus,index):null;
 if(trip){
   trip.t=0;
   mode='travel';
   $('#destination').textContent='Hacia '+s.title;
   $('#track').style.transform='scaleX(0)';
   engine.follow();update();return;
 }
 mode='stop';
 if(park)[bus.x,bus.z,bus.angle]=parks[index];
 engine?.focus(s);
 update();
}
function arrive(){
 if(!trip)return;
 Object.assign(bus,trip.pose(1));
 go(index,false);
}
function overview(){
 trip=null;mode='overview';bus.speed=0;keys.clear();engine?.overview();update();
}
function update(){
 const s=stops[index];
 $('#world').dataset.mode=mode;
 $('#outro').hidden=mode!=='closing';
 $('#station').hidden=mode!=='stop';
 $('#peek').hidden=!engine;
 $('#trip').hidden=!trip;
 $('#instructions').hidden=mode==='stop'||!!trip||!engine;
 $('#speed').hidden=mode!=='drive';
 $('#topic').innerHTML='<small>'+pad(s)+' / 06 <span>'+s.slot+'</span></small><h1>'+s.title+'</h1><p>'+s.question+'</p>';
 $('#enter').textContent=s.action;
 pins.forEach((pin,j)=>{
   pin.setAttribute('aria-current',String(j===index));
   pin.hidden=mode==='stop'||!!trip||mode==='drive'&&j!==index;
 });
 drawMap(radar);
}
function atlas(){
 ui.show('Mapa de la isla','<div class="atlas"><canvas id="big" width="640" height="640" aria-label="Plano de los destinos"></canvas><div>'+
 stops.map(s=>'<button class="route" data-go="'+s.i+'" aria-current="'+(s.i===index)+'"><b>'+(s.i+1)+'</b>'+s.title+'<span>'+s.slot+'</span></button>').join('')+
 '</div></div><p>Elige una parada y pulsa E para abrirla. Esc vuelve a la isla.</p><p><b>Nivel 2 · Familia</b> El contacto recibe el aviso.<br><b>Nivel 3 · Emergencia</b> Si la persona no responde, el testigo llama al 112 sin esperar al reloj.</p>');
 const el=$('#big');drawMap(el,true);
 el.onclick=e=>{
  const r=el.getBoundingClientRect();
  const s=closest(((e.clientX-r.left)/r.width-.5)*108,((e.clientY-r.top)/r.height-.5)*108);
  modal.close();go(s.i);
 };
}
function closest(x,z){
 const dist=s=>Math.hypot(s.x-x,s.z-z);
 return stops.reduce((a,b)=>dist(a)<dist(b)?a:b);
}
function openCurrent(explore=false){
 if(mode==='drive'&&Math.hypot(bus.x-stops[index].x,bus.z-stops[index].z)>12){atlas();return}
 const direct=mode!=='stop';
 if(direct)go(index,mode!=='drive',true);
 ui.open(index,direct,explore);
}
function resetDrive(){
 Object.assign(bus,originPose);index=0;overview();
}
const data=await fetch('./data/resultados.json',{cache:'no-cache'}).then(r=>r.json()).then(d=>{
 if(d.schema!==1||d.serie!=='ml_v2'||!d.flow||!d.demo||!d.hashes)throw Error('Datos incompatibles');
 for(const h of [60,120,300])for(const k of 'ABCD'){
   const r=d.watch.rows[h+'/'+k];
   if(!Number.isFinite(r?.auc)||r.ic?.length!==2||![1,2,4].every(n=>Number.isFinite(r[n]?.sens)))throw Error('Faltan resultados');
 }
 return d;
}).catch(e=>{console.warn(e);return null});
const talk=defense(data,{
 begin(){
   if(modal.open)modal.close();
   talk.start();ui.reset();go(0,true,true);
 },
 jump(i,focus){
   if(modal.open&&modal.dataset.room===String(i)&&!focus){
     if(modal.classList.contains('exploring'))$('#resume').click();
     return;
   }
   if(modal.open)modal.close();
   if(i===3&&focus){
     const current=ui.filters();
     ui.restore(focus==='ecg'?{...current,h:120,view:'intervals',profile:2}:{...current,view:'table'});
   }
   go(i,true,true);ui.open(i,true);
   if(focus==='folds')$('#modal [data-choice="3"]')?.click();
 },
 finish(){
   if(modal.open)modal.close();
   trip=null;keys.clear();bus.speed=0;mode='closing';
   engine?.closing();update();$('#outro-title').focus({preventScroll:true});
 }
});
$('#exit-outro').onclick=()=>{overview();$('#script').focus({preventScroll:true})};
const ui=panels(data,stops,go,{
 overview,board,
 finalAction:()=>talk.run.active?talk.end:null,
 enter:(s,direct)=>engine?.enter(s,direct),
 look:(...args)=>engine?.look(...args),
 canLook:()=>!!engine,
 leave:()=>{if(mode==='stop')engine?.focus(stops[index])}
});
function board(){
 const ticket={
   version:1,stop:4,...talk.ticket(),
   savedAt:Date.now(),filters:ui.filters(),instant:document.documentElement.classList.contains('instant'),
   night:$('#dusk').getAttribute('aria-pressed')==='true',paused:engine?.paused===true
 };
 if(!saveTicket(ticket)){
   $('#board').nextElementSibling.textContent='El navegador no ha podido guardar el ensayo. Abre otra pestaña para conservar el tiempo y los filtros aquí.';
   $('#board').parentElement.querySelector('.separate').focus();
   return;
 }
 $('#board').disabled=true;
 history.replaceState(null,'',returnUrl());
 location.assign('./simulador.html?desde=metro');
}
function returnToMetro(){
 if(new URLSearchParams(location.search).get('volver')!=='metro')return;
 const ticket=readTicket(true);
 history.replaceState(null,'','./');
 if(ticket){
   ui.restore(ticket.filters);
   document.documentElement.classList.toggle('instant',ticket.instant);
   cameraMode();
   if(ticket.night)$('#dusk').click();
   engine?.setPaused(reduced.matches||ticket.paused);
   if(ticket.mode!=='free')talk.start(metroAt(ticket));
 }
 if(modal.open)modal.close();
 go(4,true,true);
 ui.open(4,true);
 $('#continue').focus({preventScroll:true});
}
for(const s of stops){
 const b=document.createElement('button');b.className='pin';
 b.innerHTML='<b>'+(s.i+1)+'</b>'+s.short;
 b.setAttribute('aria-label','Viajar a '+s.title);
 b.onclick=()=>go(s.i);
 $('#pins').append(b);pins.push(b);
}
$('#guide').onclick=$('#mini').onclick=atlas;
$('#home').onclick=overview;
$('#plus').onclick=()=>engine?.zoom(.8);
$('#minus').onclick=()=>engine?.zoom(1.25);
$('#prev').onclick=()=>go(index-1);
$('#next').onclick=()=>go(index+1);
$('#enter').onclick=()=>openCurrent();
$('#peek').onclick=()=>openCurrent(true);
$('#skip').onclick=arrive;
$('#results').onclick=()=>openResults('confirmation');
function openResults(view){
 ui.restore({...ui.filters(),view,budget:4,repeated:false});
 go(3,true,true);ui.open(3,true);
};
function cameraMode(){
 const button=$('#cameraMode');
 button.setAttribute('aria-pressed',String(fastMode()));
 button.disabled=reduced.matches;
 button.title=reduced.matches?'Movimiento reducido del sistema':fastMode()?'Activar viajes y transiciones (C)':'Saltar viajes y transiciones (C)';
 if(fastMode()&&trip)arrive();
}
$('#cameraMode').onclick=()=>{
 document.documentElement.classList.toggle('instant');cameraMode();
};
reduced.addEventListener('change',cameraMode);
cameraMode();
$('#help').onclick=()=>{
 ui.show('Explora la Isla del Pulso','<p>Haz clic en los edificios o las etiquetas para acercarte. Pulsa la acción central para abrir su contenido.</p><ol><li><b>W y S</b> permiten caminar y retroceder. <b>A y D</b> cambian de dirección. Usa espacio para frenar.</li><li>Arrastra para girar la cámara, usa la rueda para acercarla y pulsa <b>Esc</b> para ver la isla entera.</li><li><b>M</b> abre el minimapa. Las flechas o las teclas 1 a 6 cambian de destino. <b>E</b> abre la parada.</li><li><b>Ensayar</b> inicia una cuenta ascendente. Tú decides cuándo avanzar. La demo del Metro tiene su propia pausa.</li></ol><button id="recover" class="gold">Volver a la plaza</button>');
 $('#recover').onclick=()=>{modal.close();resetDrive()};
 if(engine){
   $('#details ol').insertAdjacentHTML('beforeend','<li><b>V</b> alterna entre la escena 3D y la ficha. <b>C</b> activa o desactiva los viajes y las transiciones desde la isla.</li>');
   const toggle=document.createElement('button');
   toggle.className='blue';
   toggle.textContent=engine.paused?'Reanudar ambiente (P)':'Pausar ambiente (P)';
   toggle.onclick=()=>{engine.setPaused(!engine.paused);modal.close()};
   $('#details').append(' ',toggle);
 }
 $('#details ol').insertAdjacentHTML('beforeend','<li><b>G</b> abre la guía, los tiempos y las preguntas. Durante el ensayo, <b>Av Pág</b> y <b>Re Pág</b> recorren las fichas. En el Faro, Av Pág cierra el pase.</li>');
};
modal.addEventListener('close',()=>keys.clear());
modal.addEventListener('click',e=>{
 if(e.target!==modal)return;
 const rect=modal.getBoundingClientRect();
 if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)modal.close();
});
function drive(key){
 if(!engine)return;
 keys.add(key);
 if(mode!=='drive'){document.activeElement?.blur();trip=null;mode='drive';engine.follow();update()}
}
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
 const k=e.key.toLowerCase();
 const desk=$('#desk');
 if(k==='g'){e.preventDefault();desk.open?desk.close():talk.show();return}
 if(desk.open)return;
 if(mode==='closing'){
   if(k==='escape')$('#exit-outro').click();
   return;
 }
 if(talk.run.active&&(k==='pagedown'||k==='pageup')&&(!modal.open||modal.classList.contains('room'))){
   e.preventDefault();
   if(k==='pagedown'&&!modal.open){openCurrent();return}
   if(k==='pagedown'&&index===5){talk.end();return}
   if(k==='pageup'&&index===0)return;
   if(modal.open)modal.close();
   go(index+(k==='pagedown'?1:-1),true,true);ui.open(index,true);
   return;
 }
 if(modal.open)return;
 if(['w','a','s','d',' '].includes(k)){
   if(k===' '&&e.target.closest('button'))return;
   e.preventDefault();drive(k);
 }else if(k==='e')openCurrent();
 else if(k==='v'&&engine&&mode==='stop')openCurrent(true);
 else if(k==='c'&&engine)$('#cameraMode').click();
 else if(k==='m')atlas();
 else if(k==='p'&&engine)engine.setPaused(!engine.paused);
 else if(k==='escape')overview();
 else if(k==='arrowleft'||k==='arrowright')go(index+(k==='arrowleft'?-1:1));
 else if(/^[1-6]$/.test(k))go(Number(k)-1);
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{keys.clear();bus.speed=0});
for(const b of document.querySelectorAll('[data-dir]')){
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);drive(b.dataset.dir)};
 b.onlostpointercapture=()=>keys.delete(b.dataset.dir);
}
function step(dt,barriers){
 if(trip){
   trip.t=Math.min(1,trip.t+dt/trip.duration);
   if(trip.t===1||fastMode()){arrive();return}
   Object.assign(bus,trip.pose(trip.t));
   $('#track').style.transform='scaleX('+trip.t+')';
   drawMap(radar);
   return;
 }
 if(mode!=='drive')return;
 const accel=Number(keys.has('w'))-Number(keys.has('s'));
 bus.speed=Math.min(1.95,Math.max(-1.15,bus.speed+accel*dt*9));
 bus.speed*=Math.exp(-dt*(keys.has(' ') ? 12 : accel ? .38 : 2.9));
 bus.angle+=(Number(keys.has('a'))-Number(keys.has('d')))*dt*2.35*(bus.speed<-.1?-1:1);
 const x=bus.x+Math.sin(bus.angle)*bus.speed*dt,z=bus.z+Math.cos(bus.angle)*bus.speed*dt;
 const blocked=(a,b)=>Math.hypot(a/43,b/31)>.845||barriers.some(([cx,cz,r])=>Math.hypot(a-cx,b-cz)<r+1.23);
 if(!blocked(x,z)){bus.x=x;bus.z=z}
 else if(!blocked(x,bus.z))bus.x=x;
 else if(!blocked(bus.x,z))bus.z=z;
 else bus.speed=0;
 const near=closest(bus.x,bus.z);
 if(index!==near.i){index=near.i;update()}
 $('#speed b').textContent=Math.round(3.6*Math.abs(bus.speed));
 drawMap(radar);
}
try{
 const {boot}=await import('./renderer.js');
 engine=boot({bus,pins,step,modal,reduced,mode:()=>mode,fast:fastMode,
   go:i=>mode==='stop'&&index===i?openCurrent():go(i)});
 overview();
}catch(error){
 console.error(error);
 $('#view').hidden=$('#tools').hidden=$('#drive').hidden=true;
 $('#fallback').hidden=false;
 pins.forEach((p,i)=>{
  p.style.left=(50+stops[i].x*1.36)+'%';
  p.style.top=(52+stops[i].z*1.25)+'%';
 });
 update();atlas();
}
$('#loading').hidden=true;
returnToMetro();
if(location.search==='?avisos=1'&&data)openResults('alerts');
if(['?filtros=1','?dispersion=1'].includes(location.search)&&data){
 ui.restore({...ui.filters(),view:location.search==='?filtros=1'?'confirmation':'scatter'});
 go(3,true,true);ui.open(3,true);
}
for(const [query,i] of [['cine',0],['codigo',2],['tiempos',4]]){
 if(location.search==='?'+query+'=1'){
   go(i,true,true);ui.open(i,true);
   document.querySelector('#details [data-extra]')?.click();
 }
}
// A back-forward cache restore brings back the old dialog and its clock.
window.addEventListener('pageshow',e=>{
 if(e.persisted&&new URLSearchParams(location.search).get('volver')==='metro')location.reload();
});
