import * as T from '../../vendor/three/three.module.js';
import {stops} from './route.js';
import {buildIsland} from './island.js';
import {network} from './travel.js';
import {lights} from './dusk.js';
import {mapView,closingView,streetView,threshold,tracking,blend,ease,lensRig,skyDome} from './camera.js';
import {createInterior} from './interiors.js';

// Optional local display, using the frames actually submitted to WebGL.
function monitor(host){
  if(!new URLSearchParams(location.search).has('rendimiento'))return;
  const meter=document.createElement('output');
  meter.style.cssText='position:absolute;top:82px;left:16px;background:#10213bed;color:white;padding:8px 12px;border-radius:12px;font:13px monospace;pointer-events:none';
  host.after(meter);
  let start,frames,calls,shadows,previous;
  return (t,mode,stats,refresh)=>{
    if(previous!==mode||!start){
      start=t;frames=calls=shadows=0;previous=mode;
    }
    if(mode!=='travel')return;
    frames++;calls+=stats.calls;shadows+=Number(refresh);
    if(t-start>=200)meter.textContent='Viaje · '+((frames-1)*1000/(t-start)).toFixed(1)+' fps · '+Math.round(calls/frames)+' dibujos/fotograma · '+shadows+' actualizaciones de sombras';
  };
}

export function boot({bus,pins,go,step,modal,reduced,mode,fast}){
  const host=document.querySelector('#view');
  const measure=monitor(host);
  const scene=new T.Scene(),lens=lensRig();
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
  const lighting=lights(scene,sky,sun,level),skyline=skyDome(scene);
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
  const v=new T.Vector3(),ray=new T.Raycaster();
  let width,height,aspect,compact,camera,drag,dirty=true;
  let current,goal,base,flight,stop,inside,exiting=null;
  let pan=0,tilt=0,zoom=1;
  function cut(shot,duration){
    pan=tilt=0;zoom=1;drag=null;
    base=goal=shot;
    flight=current&&duration&&!fast()?{start:performance.now(),from:current,duration}:null;
    if(!flight)current=shot;
    dirty=true;
  }
  function fit(){
    width=host.clientWidth;height=host.clientHeight;aspect=width/height;
    compact=width<760||aspect<1.16;
    renderer.setSize(width,height,false);
    host.parentElement.classList.toggle('compact',compact);
    if(inside)inside.dirty=true;
    const shot=mode()==='closing'?closingView(aspect):mode()==='overview'?mapView(aspect):mode()==='stop'&&stop?
      streetView(stop,aspect,compact):tracking(bus,aspect,mode()==='travel');
    cut(shot,0);
  }
  function depart(shot,ms){
    if(inside){
      inside.stage.dispose();
      inside=null;
      exiting=performance.now();
      if(stop)current=blend(streetView(stop,aspect,compact),threshold(stop,aspect),.39);
    }
    cut(shot,ms);
  }
  function overview(){depart(mapView(aspect),1050);stop=null}
  function closing(){depart(closingView(aspect),1480);stop=null}
  function focus(s){
    depart(streetView(s,aspect,compact),inside?680:920);
    stop=s;
  }
  function follow(){
    depart(tracking(bus,aspect,mode()==='travel'),mode()==='drive'?460:690);
    stop=null;
  }
  function enter(s,direct){
    const instant=direct||fast();
    inside?.stage.dispose();
    const stage=createInterior(s.i,evening);
    stop=s;
    cut(threshold(s,aspect),instant?0:690);
    inside={stage,start:performance.now(),instant,dirty:true};
    exiting=null;
    return !instant;
  }
  function look(dx,dy,scale=1){
    if(!inside)return;
    inside.stage.turn(dx,dy,scale);inside.dirty=true;
  }
  function adjust(){
    flight=null;
    goal={...base,span:base.span*zoom,yaw:base.yaw+pan,
      pitch:T.MathUtils.clamp(base.pitch+tilt,stop ? .06 : .35,1.44)};
    dirty=true;
  }
  function magnify(ratio){
    zoom=T.MathUtils.clamp(zoom*ratio,stop ? .62 : .42,1.55);
    adjust();
  }
  window.addEventListener('resize',fit);
  canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(e.deltaY*.001))},{passive:false});
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,a:pan,p:tilt};
  };
  canvas.onpointermove=e=>{
    if(!drag||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
    pan=drag.a-(e.clientX-drag.x)*.006;
    tilt=(drag.p+(e.clientY-drag.y)*.005);
    adjust();
  };
  canvas.onpointerup=e=>{
    if(drag&&camera&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
      ray.setFromCamera(new T.Vector2(e.clientX/width*2-1,1-e.clientY/height*2),camera);
      const hits=ray.intersectObjects(level.targets,false);
      const hit=ray.intersectObjects(scene.children,true,hits)[0];
      if(hit){
        const s=hit.object.userData.landmark??stops.find(s=>Math.hypot(hit.point.x-s.x,hit.point.z-s.z)<s.r+1);
        if(s)go(s.i);
      }
    }
    drag=null;
  };
  canvas.onlostpointercapture=()=>{drag=null};
  fit();
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  let last=0,painted=0,seconds=0,paused=reduced.matches;
  function setPaused(value){paused=value;dirty=true}
  reduced.addEventListener('change',()=>setPaused(reduced.matches));
  function curtain(amount){
    host.style.setProperty('--passage',amount.toFixed(3));
  }
  function frame(t){
    const gap=Math.max(0,(t-last)/1000);
    const dt=Math.min(mode()==='travel' ? .16 : .06,gap);last=t;
    if(document.hidden||desk.open||modal.open&&!modal.classList.contains('room'))return;
    if(inside){
      const ms=inside.instant||fast()?1220:Math.max(0,t-inside.start);
      if(ms>=610){
        if(!inside.dirty&&ms>=1220&&inside.settled)return;
        curtain(1-ease((ms-610)/310));
        inside.stage.render(renderer,aspect,ease((ms-610)/610));
        inside.dirty=false;inside.settled=ms>=1220;
        return;
      }
      curtain(ease((ms-385)/225));
    }else if(exiting!==null){
      const progress=fast()?1:ease((t-exiting)/305);
      curtain(1-progress);
      if(progress===1)exiting=null;
    }
    if(!modal.open&&!paused)seconds+=Math.min(.15,gap);
    if(mode()==='drive'||mode()==='travel'){
      step(dt,level.barriers);
      if(mode()!=='stop'){
        const target=tracking(bus,aspect,mode()==='travel');
        base=target;
        goal={...goal,x:target.x,y:target.y,z:target.z};
      }
    }
    const driving=mode()==='drive'||mode()==='travel';
    const moved=level.bus.position.x!==bus.x||level.bus.position.z!==bus.z||level.bus.rotation.y!==bus.angle;
    if(!flight&&!dirty&&!moved&&current===goal&&dusk===evening&&(paused||t-painted<40))return;
    painted=t;
    dusk=reduced.matches?evening:T.MathUtils.clamp(dusk+(evening?1:-1)*dt*1.25,0,1);
    lighting(seconds,dusk);
    level.water.uniforms.time.value=seconds;
    if(!modal.open||dirty)level.animateIsland(seconds,bus);
    // The sun direction and the island casters are static. Only the lighting
    // colour changes at dusk. The interiors own their own lights and maps.
    if(!sun.shadow.map)renderer.shadowMap.needsUpdate=true;
    dirty=false;
    level.bus.position.set(bus.x,.08,bus.z);level.bus.rotation.y=bus.angle;
    level.bus.scale.setScalar(mode()==='overview'?1.65:1);
    level.stride(moved ? bus.speed : 0,dt);
    if(fast()){flight=null;current=goal}
    if(flight){
      const progress=ease((t-flight.start)/flight.duration);
      current=blend(flight.from,goal,progress);
      if(progress===1){flight=null;current=goal}
    }else if(current!==goal){
      current=blend(current,goal,1-Math.exp(-dt*(driving?11:14)));
      if(Object.keys(goal).every(k=>Math.abs(goal[k]-current[k])<.0005))current=goal;
    }
    camera=lens(current,aspect);
    skyline(camera,current,dusk);
    level.water.uniforms.haze.value=current.lens;
    stops.forEach((s,i)=>{
      if(pins[i].hidden)return;
      const front=driving?-1:1;
      v.set(s.x,.9,s.z);
      v.x+=Math.sin(current.yaw)*(s.r+1.25)*front;
      v.z+=Math.cos(current.yaw)*(s.r+1.25)*front;
      v.project(camera);
      // Keep the overview label clear of the person below each stop.
      if(mode()==='overview'&&Math.hypot(s.x-bus.x,s.z-bus.z)<12)v.y+=58/height;
      pins[i].style.transform='translate('+Math.round((1+v.x)*width/2)+'px,'+Math.round((1-v.y)*height/2)+'px)';
    });
    const refresh=renderer.shadowMap.needsUpdate;
    renderer.render(scene,camera);
    measure?.(t,mode(),renderer.info.render,refresh);
  }
  const desk=document.querySelector('#desk');
  renderer.setAnimationLoop(frame);
  return {focus,enter,look,follow,route,lines,overview,closing,zoom:magnify,
    setPaused,get paused(){return paused}};
}
