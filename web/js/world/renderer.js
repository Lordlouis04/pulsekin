import * as T from '../../vendor/three/three.module.js';
import {stops} from './route.js';
import {buildIsland} from './island.js';
import {network} from './travel.js';
import {lights} from './dusk.js';

export function boot({bus,pins,go,step,modal,reduced,mode}){
  const host=document.querySelector('#view');
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,480);
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const canvas=renderer.domElement;
  host.appendChild(canvas);
  scene.background=new T.Color('#3abacb');
  const sky=new T.HemisphereLight('#fffaff','#e9c2a8',1.64);
  scene.add(sky);
  const sun=new T.DirectionalLight('#fff3db',2.18);
  sun.position.set(-37,60,23);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-52,right:52,top:51,bottom:-51,near:1,far:155});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.0002;sun.shadow.normalBias=.035;sun.shadow.radius=2;
  scene.add(sun);
  const level=buildIsland(scene);
  const lighting=lights(scene,sky,sun,level);
  let dusk=0,evening=0;
  const toggle=document.querySelector('#dusk');
  toggle.onclick=()=>{
    evening=1-evening;
    toggle.setAttribute('aria-pressed',String(!!evening));
    toggle.title=evening?'Volver al día':'Anochecer';
    dirty=true;
  };
  const route=network(T,level.curves);
  const lines=level.curves.map(c=>c.getSpacedPoints(150).map(p=>[p.x,p.z]));
  const aim=new T.Vector3(),eye=new T.Vector3(),v=new T.Vector3(),ray=new T.Raycaster();
  let width,height,aspect,azimuth=0,tilt=.87,distance=75;
  let bearing=0,pitch=.87,span=75,zoom=1,drag,dirty=true;
  function fit(){
    width=host.clientWidth;height=host.clientHeight;aspect=width/height;
    renderer.setSize(width,height,false);
    zoom=1;
    if(mode()==='overview')overview();
    else if(mode()==='stop')span=Math.max(32,26/aspect);
    else span=Math.max(34,30/aspect);
    dirty=true;
  }
  function overview(){
    aim.set(0,0,0);bearing=0;pitch=.88;zoom=1;
    span=Math.max(65,97/aspect);
  }
  function focus(s){
    aim.set(s.x,s.i===5?4.6:1.3,s.z+3);
    bearing=s.yaw+.21;pitch=.57;span=Math.max(32,26/aspect);zoom=1;
    dirty=true;
  }
  function enter(s){
    aim.set(s.x,s.i===5?9:4,s.z);
    bearing=s.yaw;pitch=.28;span=Math.max(12,14/aspect);zoom=1;
    dirty=true;
  }
  function follow(){
    bearing=0;pitch=.79;span=Math.max(34,30/aspect);zoom=1;dirty=true;
  }
  function magnify(ratio){zoom=T.MathUtils.clamp(zoom*ratio,.42,1.55);dirty=true}
  window.addEventListener('resize',fit);
  canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(e.deltaY*.001))},{passive:false});
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,a:bearing,p:pitch};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    bearing=drag.a-(e.clientX-drag.x)*.006;
    pitch=T.MathUtils.clamp(drag.p+(e.clientY-drag.y)*.005,.35,1.44);
    dirty=true;
  };
  canvas.onpointerup=e=>{
    if(drag && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
      ray.setFromCamera(new T.Vector2(e.clientX/width*2-1,1-e.clientY/height*2),camera);
      const hit=ray.intersectObjects(scene.children,true)[0];
      if(hit){
        const s=stops.find(s=>Math.hypot(hit.point.x-s.x,hit.point.z-s.z)<s.r+1);
        if(s)go(s.i);
      }
    }
    drag=null;
  };
  canvas.onlostpointercapture=()=>{drag=null};
  fit();
  distance=span;tilt=pitch;
  // Keep the environment clock independent of the presentation timer and the bus.
  renderer.shadowMap.autoUpdate=false;
  let last=0,painted=0,seconds=0,paused=reduced.matches;
  function setPaused(value){paused=value;dirty=true}
  reduced.addEventListener('change',()=>setPaused(reduced.matches));
  function frame(t){
    const gap=(t-last)/1000;
    const dt=Math.min(mode()==='travel'?.16:.06,gap);last=t;
    if(document.hidden||modal.open&&!modal.classList.contains('room'))return;
    if(!modal.open&&!paused)seconds+=Math.min(.15,gap);
    const driving=mode()==='drive'||mode()==='travel';
    if(driving){
      step(dt,level.barriers);
      if(mode()!=='stop')aim.set(bus.x,1,bus.z-2.6);
    }
    const error=eye.distanceTo(aim)+Math.abs(azimuth-bearing)+Math.abs(tilt-pitch)+Math.abs(distance-span*zoom);
    if(modal.open&&!dirty&&error<.025)return;
    const moved=level.bus.position.x!==bus.x||level.bus.position.z!==bus.z||level.bus.rotation.y!==bus.angle;
    if(!dirty&&!moved&&dusk===evening&&error<.0005&&(paused||t-painted<40))return;
    painted=t;
    dusk=reduced.matches?evening:T.MathUtils.clamp(dusk+(evening?1:-1)*dt*1.25,0,1);
    lighting(seconds,dusk);
    level.water.uniforms.time.value=seconds;
    if(!modal.open||dirty)level.animateIsland(seconds,bus);
    if(moved||dirty)renderer.shadowMap.needsUpdate=true;
    dirty=false;
    level.bus.position.set(bus.x,.08,bus.z);level.bus.rotation.y=bus.angle;
    level.wheels.forEach(w=>w.rotation.x+=bus.speed*dt/.45);
    const smooth=reduced.matches?1:1-Math.exp(-dt*(driving?9:5.7));
    eye.lerp(aim,smooth);
    azimuth+=(bearing-azimuth)*smooth;tilt+=(pitch-tilt)*smooth;
    distance+=(span*zoom-distance)*smooth;
    camera.position.setFromSphericalCoords(175,Math.PI/2-tilt,azimuth).add(eye);
    camera.lookAt(eye);
    camera.top=distance/2;camera.bottom=-camera.top;
    camera.right=camera.top*aspect;camera.left=-camera.right;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    stops.forEach((s,i)=>{
      if(pins[i].hidden)return;
      const front=driving?-1:1;
      v.set(s.x,.9,s.z);
      v.x+=Math.sin(azimuth)*(s.r+1.25)*front;
      v.z+=Math.cos(azimuth)*(s.r+1.25)*front;
      v.project(camera);
      pins[i].style.transform='translate('+Math.round((1+v.x)*width/2)+'px,'+Math.round((1-v.y)*height/2)+'px)';
    });
    renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(frame);
  return {focus,enter,follow,route,lines,overview:()=>{overview();dirty=true},zoom:magnify,
    setPaused,get paused(){return paused}};
}
