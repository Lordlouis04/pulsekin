import * as T from '../../vendor/three/three.module.js';

// Stylised product models. Dimensions are illustrative and the dial is a fixed example.
const styles={
 miband4: [1.32,2.88,.65,'#30456a','#60789b'],
 galaxy9: [2.94,2.94,1.47,'#fa5c36','#bfccda'],
 apple12: [2.56,2.95,.68,'#86bbb1','#e9c2a8'],
 pixel5: [2.78,2.78,1.39,'#97a9d8','#455470'],
 garmin: [3.04,3.04,1.52,'#284747','#597373'],
 generic: [2.45,2.45,1.22,'#744872','#e3b844']
};

function outline(w,h,r){
  const s=new T.Shape(),x=w/2,y=h/2;
  s.moveTo(-x+r,-y);
  s.lineTo(x-r,-y);s.absarc(x-r,-y+r,r,-Math.PI/2,0);
  s.lineTo(x,y-r);s.absarc(x-r,y-r,r,0,Math.PI/2);
  s.lineTo(-x+r,y);s.absarc(-x+r,y-r,r,Math.PI/2,Math.PI);
  s.lineTo(-x,-y+r);s.absarc(-x+r,-y+r,r,Math.PI,1.5*Math.PI);
  return s;
}

function dial(narrow){
  const cv=document.createElement('canvas');
  cv.width=narrow?280:600;cv.height=600;
  const c=cv.getContext('2d'),x=cv.width/2;
  const bg=c.createLinearGradient(0,0,cv.width,600);
  bg.addColorStop(0,'#274257');bg.addColorStop(.58,'#10192e');bg.addColorStop(1,'#06101b');
  c.fillStyle=bg;c.fillRect(0,0,cv.width,600);
  c.textAlign='center';
  function label(msg,y,size,color){
    c.fillStyle=color;c.font='bold '+size+'px Segoe UI, sans-serif';c.fillText(msg,x,y);
  }
  if(!narrow){
    for(let i=0;i<60;i++){
      c.save();c.translate(x,300);c.rotate(i*Math.PI/30);
      c.fillStyle=i%5?'#5c7686':'#edfbf6';c.fillRect(-2,-277,i%5?3:6,i%5?8:17);c.restore();
    }
  }
  label('PulseKin',135,narrow?38:44,'#ecf7fa');
  label('♥',226,86,'#fc5d64');
  label('76',359,narrow?135:162,'#ffffff');
  label('LPM',408,35,'#61e5d6');
  c.lineWidth=7;c.strokeStyle='#ff6366';c.lineJoin='round';c.lineCap='round';
  c.beginPath();
  const a=narrow?90:154;
  for(const [u,v] of [[-1,0],[-.62,0],[-.44,-13],[-.31,0],[-.15,0],[-.03,-38],[.1,31],[.22,0],[.45,0],[.6,-12],[.72,0],[1,0]])c.lineTo(x+a*u,482+v);
  c.stroke();
  const map=new T.CanvasTexture(cv);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export function makeWatch(id){
  const [w,h,r,band,steel]=styles[id]||styles.generic;
  const g=new T.Group(),narrow=id==='miband4';
  const mat=(color,metalness=.1,roughness=.45)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const rubber=mat(band,0,.7),metal=mat(steel,.36,.25),dark=mat('#152034'),glass=mat('#091021',.2,.25);
  function put(geometry,material,x,y,z){
    const o=new T.Mesh(geometry,material);
    o.position.set(x,y,z);g.add(o);return o;
  }
  function shell(width,height,radius,d,z,material,b=.047){
    const geometry=new T.ExtrudeGeometry(outline(width,height,radius),{depth:d,bevelSize:b,bevelThickness:b,bevelSegments:4,curveSegments:26});
    return put(geometry,material,0,0,z);
  }
  function disk(radius,depth,z,m,x=0,y=0){
    const o=put(new T.CylinderGeometry(radius,radius,depth,64),m,x,y,z);
    o.rotation.x=Math.PI/2;return o;
  }
  // Two curved straps with a soft edge and a row of adjustment holes.
  const bw=narrow?1.06:1.55;
  for(const side of [-1,1]){
    const y=h*.32;
    const ring=outline(bw,.21,.08).getPoints(4);
    const points=[],triangles=[],count=ring.length;
    for(let i=0;i<=64;i++){
      const angle=i*1.95/64;
      for(const q of ring){
        const radius=1.87+q.y;
        const j=points.length/3;
        points.push(q.x,side*(y+radius*Math.sin(angle)),radius*Math.cos(angle)-1.87);
        if(i>0&&j%count)triangles.push(j-count-1,j-count,j,j-count-1,j,j-1);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setIndex(triangles);geo.computeVertexNormals();
    rubber.side=T.DoubleSide;
    put(geo,rubber,0,0,0);
    for(let k=0;k<8;k++){
      const a=.52+k*.174;
      const radius=1.99;
      const detail=side<0?
        disk(.093,.016,radius*Math.cos(a)-1.87,dark,0,side*(y+radius*Math.sin(a))):
        put(new T.BoxGeometry(bw-.24,.034,.027),rubber,0,side*(y+radius*Math.sin(a)),radius*Math.cos(a)-1.87);
      detail.rotation.x=side<0?Math.PI/2+a:-a;
    }
  }
  shell(w,h,r,.49,-.25,metal,.075);
  shell(w-.08,h-.08,r-.04,.08,.28,glass);
  const dw=w-.24,dh=h-.24;
  const display=new T.ShapeGeometry(outline(dw,dh,r-.12),44);
  const p=display.attributes.position,uv=display.attributes.uv;
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/dw+.5,p.getY(i)/dh+.5);
  put(display,new T.MeshBasicMaterial({map:dial(narrow)}),0,0,.413);
  if(!narrow){
    const crown=put(new T.CylinderGeometry(.195,.195,.22,32),metal,w/2+.1,.33,0);
    crown.rotation.z=Math.PI/2;
    put(new T.CylinderGeometry(.202,.202,.04,32),mat('#f05637'),w/2+.14,.33,0).rotation.z=Math.PI/2;
    put(new T.BoxGeometry(.14,.46,.23),dark,w/2+.035,-.44,0);
  }
  const radius=narrow?.55:1;
  disk(radius,.13,-.34,dark);
  disk(radius*.88,.04,-.42,metal);
  disk(radius*.79,.09,-.45,glass);
  const led=new T.MeshBasicMaterial({color:'#3bff97'});
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2;
    disk(radius*.136,.02,-.5,i%2?led:metal,radius*.46*Math.cos(a),radius*.46*Math.sin(a));
  }
  disk(radius*.22,.025,-.505,mat('#286251'));
  return g;
}

export function mount(host,flip,label){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  const canvas=renderer.domElement;
  host.replaceChildren(canvas);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-4,4,4,-4,.1,80);
  camera.position.z=14;
  scene.add(new T.HemisphereLight('#fffdee','#b4daf9',1.8));
  for(const [x,y,z,power] of [[3,5,4,2.65],[-4,3,-4,3.5],[-5,0,2,1.25]]){
    const light=new T.DirectionalLight('#fffaf5',power);light.position.set(x,y,z);scene.add(light);
  }
  let watch,yaw=-.48,tilt=.2,goal=yaw,drag,frame;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function render(){
    cancelAnimationFrame(frame);
    if(!watch)return;
    yaw=reduced.matches||Math.abs(goal-yaw)<.002?goal:yaw+(goal-yaw)*.16;
    watch.rotation.set(tilt,yaw,-.18,'YXZ');
    renderer.render(scene,camera);
    if(goal!==yaw)frame=requestAnimationFrame(render);
    const reverse=Math.cos(yaw)<0;
    flip.textContent=reverse?'↻ Ver esfera':'↻ Ver sensor';
    label.hidden=!reverse;
  }
  function fit(){
    const a=host.clientWidth/host.clientHeight;
    if(!a||!Number.isFinite(a))return;
    camera.top=Math.max(3.82,3.45/a);camera.bottom=-camera.top;
    camera.right=camera.top*a;camera.left=-camera.right;
    camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight,false);render();
  }
  const observer=new ResizeObserver(fit);observer.observe(host);
  flip.hidden=false;
  flip.onclick=()=>{
    const angle=Math.cos(goal)<0?-.48:Math.PI-.24;
    goal=yaw+Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw));tilt=.15;render();
  };
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,start:yaw,tilt};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    goal=yaw=drag.start+(e.clientX-drag.x)*.017;
    tilt=T.MathUtils.clamp(drag.tilt+(e.clientY-drag.y)*.009,-1.2,1.2);render();
  };
  canvas.onlostpointercapture=()=>{drag=null};
  function remove(){
    if(!watch)return;
    scene.remove(watch);
    watch.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}});
    watch=null;
  }
  return {
    set(id){remove();watch=makeWatch(id);scene.add(watch);fit()},
    dispose(){observer.disconnect();cancelAnimationFrame(frame);remove();renderer.dispose();renderer.forceContextLoss()}
  };
}
