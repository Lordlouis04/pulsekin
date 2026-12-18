import * as T from '../../vendor/three/three.module.js';
import {stops,boulevard,shore,parks} from './route.js';
import {streets} from './travel.js';
import {cast} from './life.js';

const PI=Math.PI, tau=2*PI;
const navy='#243450', coral='#fa5943', white='#fff4d8', glass='#326283', sky='#75cddd', yellow='#ffc642', wood='#a05a36';

// One instance batch per shared shape. Positions and dimensions are in metres.
export function buildIsland(scene) {
  let seed=8714;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const cube=new T.BoxGeometry(), stone=new T.DodecahedronGeometry(1), sphere=new T.IcosahedronGeometry(1,1);
  const shapes=new Map(), batches=new Map(), pivot=new T.Object3D();
  const matte=new T.MeshStandardMaterial({roughness:.9,flatShading:true});
  const lamps=[];
  const windows=new T.MeshStandardMaterial({emissive:'#ffbc58',flatShading:true});
  const bulbs=new T.MeshStandardMaterial({emissive:'#ffcf56',flatShading:true});
  const heart=new T.MeshStandardMaterial({emissive:'#fa2d3e',flatShading:true});
  const base=new T.Group();
  scene.add(base);
  const actors=cast(scene);
  let moving=null,landmark=null;
  function animate(x,y,z,update,draw){
    moving=actors.pivot(frame,x,y,z,update,landmark);
    draw();
    moving=null;
  }
  const coachwork=[];
  let frame=new T.Matrix4(), target=null;
  function local(x,y,z,angle,fn){
    const prev=frame;
    frame=frame.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,y,z));
    fn(); frame=prev;
  }
  function put(g,c,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
    pivot.position.set(x,y,z);pivot.rotation.set(rx,ry,rz);pivot.scale.set(w,h,d);pivot.updateMatrix();
    const m=frame.clone().multiply(pivot.matrix);
    if(target){
      if(target===bus&&g===cube){coachwork.push([m,new T.Color(c)]);return}
      const o=new T.Mesh(g,new T.MeshStandardMaterial({color:c,flatShading:true}));
      o.applyMatrix4(m);o.receiveShadow=true;target.add(o);
    }else{
      const material=c==='#ffdf60'?bulbs:c==='#ff374d'?heart:c===sky||c===glass?windows:matte;
      if(moving){moving(g,c,material,m);return}
      if(!batches.has(g))batches.set(g,new Map());
      const variants=batches.get(g);
      if(!variants.has(material))variants.set(material,[]);
      variants.get(material).push([m,new T.Color(c)]);
    }
  }
  const box=(c,...a)=>put(cube,c,...a);
  function cyl(c,x,y,z,r,h,ratio=1,n=12,rx=0,rz=0){
    const id=ratio+'-'+n;
    if(!shapes.has(id))shapes.set(id,new T.CylinderGeometry(ratio,1,1,n));
    put(shapes.get(id),c,x,y,z,r,h,r,rx,0,rz);
  }
  function label(msg,x,y,z,width,height,fg=white,bg=navy,angle=0){
    const cvs=document.createElement('canvas');cvs.width=512;cvs.height=Math.round(512*height/width);
    const ctx=cvs.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,cvs.width,cvs.height);
    ctx.font='900 '+Math.round(cvs.height*.74)+'px Segoe UI, sans-serif';
    ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(msg,256,cvs.height*.47,480);
    const tex=new T.CanvasTexture(cvs);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    const o=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:tex}));
    o.position.set(x,y,z);o.rotation.y=angle;o.updateMatrix();o.applyMatrix4(frame);base.add(o);
  }
  // Polygon terraces around the same coastline used by the minimap.
  function terrace(scale,y,depth,c){
    const outline=new T.Shape(shore.map(([x,z])=>new T.Vector2(x*scale,-z*scale)));
    const geo=new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false});
    geo.rotateX(-PI/2);put(geo,c,0,y-depth,0);
  }
  terrace(1.13,-1.44,.14,'#53dfd1');terrace(1.07,-1.39,.12,'#91ece0');
  terrace(1.025,-1.33,.15,'#dafdec');terrace(1,-.86,.8,'#ffcb83');
  terrace(.974,-.68,.22,'#ffdd9c');terrace(.925,-.19,.74,'#b67750');
  terrace(.93,0,.24,'#95cf67');
  const pts=[];
  function ribbon(curve,samples,width,y,color){
    const pos=[], idx=[];
    samples.forEach((v,i)=>{
      const t=curve.getTangentAt(i/(samples.length-1));
      for(const s of [-1,1])pos.push(v.x+s*t.z*width,y,v.z-s*t.x*width);
      const a=i*2;if(i)idx.push(a-2,a-1,a,a,a-1,a+1);
    });
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
    const m=new T.Mesh(g,new T.MeshStandardMaterial({color,side:T.DoubleSide}));
    m.receiveShadow=true;base.add(m);
  }
  const curves=streets(T);
  for(const curve of curves){
    const ring=curve.closed;
    const samples=curve.getSpacedPoints(ring?260:70);
    pts.push(...samples);
    const offset=ring?0:.003;
    ribbon(curve,samples,2.95,.016+offset,'#dfad70');
    ribbon(curve,samples,2.75,.026+offset,'#ffe2a3');
    ribbon(curve,samples,2.12,.038+offset,'#68667b');
    const n=Math.round(curve.getLength()/2.9);
    for(let i=0;i<n;i++){
      const p=curve.getPointAt(i/n),v=curve.getTangentAt(i/n);
      if(boulevard.some(([x,z],j)=>(j===0||j===boulevard.length-1)&&Math.hypot(p.x-x,p.z-z)<3.15))continue;
      box('#ffedbf',p.x,.052,p.z,.115,.014,1.05,0,Math.atan2(v.x,v.z));
    }
  }
  function lamp(x,z){
    cyl(navy,x,1.22,z,.085,2.44,1,7);cyl(navy,x,.2,z,.2,.4,.7);
    lamps.push([x,z]);
    cyl('#ffdf60',x,2.61,z,.21,.53,1.5,6);cyl(navy,x,2.99,z,.44,.28,0,6);
  }
  function tree(x,z,s=1,pink=false){
    cyl('#844a32',x,1.33*s,z,.26*s,2.65*s,.7,7);
    if(!pink&&rand()<.36){
      for(let j=0;j<3;j++)cyl(['#177d66','#279564','#54b867'][j],x,(2.25+j*1.03)*s,z,(1.59-j*.29)*s,2.85*s,0,7);
    }else{
      const tones=pink?['#ec5870','#ff8190','#ffaea1']:pick([['#22845a','#3aaa58','#82c94d'],['#26865c','#74b94f','#adce48'],['#dc7835','#fa9e3b','#ffc64b']]);
      put(stone,tones[0],x,2.73*s,z,1.75*s,1.48*s,1.55*s,.2,rand()*3);
      put(stone,tones[1],x-.31*s,3.55*s,z-.02,1.73*s,1.57*s,1.63*s,.12,rand()*2);
      put(stone,tones[2],x+.6*s,3.53*s,z+.51*s,1.12*s,1.22*s,1.2*s,rand(),.5);
    }
  }
  function bench(x,z,rot){
    local(x,0,z,rot,()=>{
      for(let n=-1;n<=1;n++)box(wood,0,.54,n*.24,2.4,.15,.19);
      for(const s of [-1,1]){box(navy,s*.82,.28,0,.13,.56,.64);box(navy,s*.82,.87,-.25,.12,.87,.12)}
      box('#d7763b',0,1.1,-.31,2.4,.4,.1);
    });
  }
  function windowRow(x,y,z,n,spacing=1.18){
    for(let i=0;i<n;i++){
      const a=x+(i-(n-1)/2)*spacing;
      box(glass,a,y,z,.79,1.22,.09);box(sky,a,y+.28,z+.052,.73,.47,.045);
      box(white,a,y-.65,z+.06,1,.12,.22);
    }
  }
  function house(x,z,rot,s,col){
    local(x,0,z,rot,()=>{
      box(white,0,s*1.1,0,3.6*s,2.2*s,3*s);
      for(const side of [-1,1])box(col,side*.95*s,s*2.52,0,2.28*s,.3*s,3.52*s,0,0,-side*.44);
      box('#ffc277',.92*s,s*2.87,-.48*s,.46*s,s,.52*s);
      box(glass,0,.61*s,1.51*s,.72*s,1.22*s,.1);
      for(const side of [-1,1])box(sky,side*1.05*s,s*1.23,s*1.52,.62*s,.66*s,.09);
    })
  }
  function plaza(){
    cyl('#f5a456',0,.19,0,4,.32,1,32);
    cyl(white,0,.39,0,3.75,.19,1,32);
    cyl('#3cc2d7',0,.51,0,3.48,.13,1,32);
    cyl('#236883',0,.74,0,1.73,.54,1,16);cyl(white,0,1.07,0,1.9,.25,1,16);
    for(let i=0;i<14;i++){
      const a=tau*i/14;
      const x=2.92*Math.cos(a),z=2.92*Math.sin(a);
      animate(x,.55,z,(jet,t)=>{jet.scale.y=1+.44*Math.sin(3*t+a*3)},()=>{
        cyl('#bafff5',x,.84,z,.095,.59,.53,6);
        put(sphere,'#f1ffff',x,1.22,z,.112,.12,.112);
      });
    }
    const shape=new T.Shape();
    shape.moveTo(0,0);
    shape.bezierCurveTo(-.5,.65,-3.15,2.45,-3.15,4.2);
    shape.bezierCurveTo(-3.15,6.35,-1.1,6.95,0,5.3);
    shape.bezierCurveTo(1.1,6.95,3.15,6.35,3.15,4.2);
    shape.bezierCurveTo(3.15,2.45,.5,.65,0,0);
    const geo=new T.ExtrudeGeometry(shape,{depth:1.04,bevelThickness:.32,bevelSize:.28,bevelSegments:2,curveSegments:7});
    // Decorative double pulse. Never driven by simulated or live health data.
    animate(0,1.21,0,(sculpture,t)=>{
      const phase=t%1.42;
      const beat=Math.exp(-((phase-.22)**2)/.006)+.58*Math.exp(-((phase-.48)**2)/.009);
      sculpture.scale.set(1+.094*beat,1+.061*beat,1+.08*beat);
    },()=>{
      put(geo,'#ff374d',0,1.21,-.5);
      const points=[[-2.65,4.9],[-1.28,4.9],[-.65,6.23],[.25,3.61],[.91,5.37],[1.22,4.9],[2.65,4.9]];
      points.slice(1).forEach(([x,y],i)=>{
        const [a,b]=points[i];
        box('#fffaf1',(x+a)/2,(y+b)/2,.91,Math.hypot(x-a,y-b)+.12,.235,.12,0,0,Math.atan2(y-b,x-a));
      });
    });
    for(const s of [-1,1])bench(s*4.29,1.7,-s*1.12);
  }
  function roof(col){
    box(white,0,1.8,0,7.8,3.4,5.4); box('#f6bb71',0,.34,0,8,.52,5.65);
    box(col,0,3.65,0,8.52,.54,6.18);
    box(creamRoof,0,4,0,7.87,.17,5.59);
    box(navy,0,1.27,2.74,1.55,2.45,.16);
    for(const s of [-1,1]){
      box(glass,s*.356,1.46,2.84,.61,1.77,.07);
      box(yellow,s*.108,1.21,2.92,.063,.49,.11);
    }
    box(creamRoof,0,.13,2.99,2,.19,.61);
    for(const s of [-1,1]){
      windowRow(s*2.46,1.95,2.72,2);
      local(s*3.9,0,0,s*PI/2,()=>windowRow(0,1.89,0,4));
    }
  }
  const creamRoof='#ffe3a3';
  function workshop(){
    roof(coral);
    box(coral,0,2.66,3.12,3,.2,1.38,.22);
    box(navy,0,6.73,0,1.92,5.35,1);
    box('#4b72a2',0,6.73,.54,1.49,5.33,.14);
    box(navy,0,6.8,.56,4.12,3.99,1.24);
    box('#d0f9f1',0,6.8,1.22,3.55,3.39,.14);
    box(coral,2.13,6.8,.42,.3,.86,.8);
    for(let i=0;i<12;i++){
      const a=tau*i/12;
      box(navy,1.43*Math.sin(a),6.8+1.43*Math.cos(a),1.31,.11,.25,.13,0,0,-a);
    }
    for(const [a,len,period] of [[-.85,.89,43200],[.75,1.31,3600],[2.1,1.27,60]]){
      const second=period===60;
      animate(0,6.8,1.4,(hand,t)=>{hand.rotation.z=-a-tau*t/period},()=>{
        box(second?coral:navy,0,6.8+len/2,second?1.52:1.4,second?.073:.18,len,second?.055:.16);
      });
    }
    put(stone,coral,0,6.8,1.55,.24,.24,.15);
  }
  function lab(){
    roof('#007e88');
    for(let i=0;i<3;i++){
      const x=(i-1)*2.1,h=[3,5.7,4][i];
      cyl('#b6ecfa',x,4+h/2,0,.79,h);
      cyl([coral,'#2094c4',yellow][i],x,4+h*.31,0,.82,h*.62);
      cyl(white,x,4+h,0,.98,.41);
      cyl('#52949b',x,4.22+h,0,.72,.05);
      box(white,x-.35,4+h*.47,.72,.12,.46*h,.08);
      for(let j=0;j<4;j++){
        const r=.125+.036*((j+i)%3);
        animate(x,4.28+h,0,(bubble,t)=>{
          const phase=(t*(.33+.046*i)+j*.25+i*.12)%1;
          bubble.position.y=4.28+h+phase*2.9;
          bubble.position.x=stops[2].x+x*Math.cos(stops[2].yaw)+.38*Math.sin(t*2+j*4);
          bubble.scale.setScalar(Math.sin(PI*phase)**.52);
        },()=>put(sphere,j%2?'#e4fffc':'#67edff',x,4.28+h,0,r,r,r));
      }
    }
    label('LAB',0,3.7,3.12,3.04,1.08,white,'#006971');
  }
  function observatory(){
    cyl(white,0,1.95,0,4.34,3.78,1,24);
    cyl('#2e5e9d',0,3.69,0,4.66,.56,1,24);
    for(let i=1;i<18;i++)local(0,0,0,tau*i/18,()=>box(glass,0,2,4.32,.81,1.47,.15));
    box(navy,0,1.48,4.36,1.87,2.77,.25);
    for(const s of [-1,1]){
      box('#396590',s*.43,1.5,4.52,.76,2.55,.09);
      box(yellow,s*.137,1.35,4.66,.08,.56,.14);
    }
    box(yellow,0,2.98,4.66,2.47,.17,1.34);
    box(white,0,.15,4.68,2.3,.24,.89);
    put(sphere,'#4381d6',0,3.71,0,4.07,4.64,4.07);
    animate(0,5.71,0,(tube,t)=>{
      tube.rotation.order='YXZ';
      tube.rotation.y=stops[3].yaw+.98+.61*Math.sin(t*.38);
      tube.rotation.x=.18*Math.sin(t*.64);
    },()=>local(0,5.71,0,0,()=>{
      const point=(d)=>[0,Math.sin(.61)*d,Math.cos(.61)*d];
      cyl(navy,...point(4.5),1.03,5.4,1,12,PI/2-.61);
      cyl(white,...point(5.15),1.14,3.3,1,12,PI/2-.61);
      cyl(coral,...point(6.88),1.37,.68,1,12,PI/2-.61);
      cyl(navy,...point(7.28),1.39,.28,1,12,PI/2-.61);
      cyl(sky,...point(7.47),1.01,.18,1,12,PI/2-.61);
    }));
  }
  function metro(){
    for(const x of [-4,0,4])for(const z of [-3,.72])box(navy,x,1.76,z,.27,3.5,.27);
    box('#d54328',0,3.42,-1,11.4,.58,5.25);
    for(let i=-6;i<=6;i++)box('#ff7646',i*.85,3.8,-1,.78,.28,5.26);
    for(const s of [-1,1])box(navy,s*1.27,5,-.88,.18,2.5,.18);
    box(navy,0,6.08,-.85,3.78,3.63,.65);
    label('M',0,6.1,-.51,3.45,3.3,white,'#2156ac');
    for(const s of [-1,1])box(navy,0,.3,2.56+s*.73,13,.16,.18);
    for(let i=-7;i<=7;i++)box(wood,i*.86,.18,2.56,.35,.17,2.49);
    for(const x of [-2.7,2.7]){
      box(white,x,1.82,2.56,5.18,2.55,2.15);
      box(coral,x,1.12,2.56,5.23,.52,2.2);box(navy,x,2.28,2.56,5.23,1.14,2.19);
      box('#c1cbd2',x,3.14,2.56,4.86,.27,2.08);
      for(const i of [-2,2])box(sky,x+i*.96,2.37,3.67,.77,.71,.08);
      box(navy,x,1.79,3.68,1.74,2.4,.09);
      box('#ffcc50',x,.55,3.76,1.74,.085,.23);
      for(const side of [-1,1]){
        const dx=x+side*.435;
        const home=new T.Vector3(dx,0,3.76).applyMatrix4(frame);
        animate(dx,0,3.76,(door,t)=>{
          const phase=t%13;
          const open=T.MathUtils.smoothstep(phase,1,2.4)-T.MathUtils.smoothstep(phase,7.5,8.9);
          door.position.copy(home);
          door.translateX(side*open*.82);
        },()=>{
          box(white,dx,1.8,3.76,.84,2.3,.09);
          box(coral,dx,1.12,3.82,.84,.52,.06);
          box(sky,dx,2.37,3.82,.59,.73,.06);
        });
      }
      for(let i of [-1,1])cyl(navy,x+i*1.8,.59,3.34,.4,.38,1,10,PI/2);
    }
  }
  function beacon(){
    cyl(navy,0,.45,0,3.19,.73,.94);
    for(let i=0;i<5;i++){
      const r=2.41-i*.22;cyl(i%2?coral:white,0,1.66+1.8*i,0,r,1.801,(r-.22)/r,12);
      if(i%2===0)box(navy,0,1.68+1.8*i,r-.09,.57,.97,.18);
    }
    cyl(navy,0,9.85,0,2.27,.48);
    for(let i=0;i<10;i++)cyl(navy,1.99*Math.cos(i*tau/10),10.53,1.99*Math.sin(i*tau/10),.063,.99);
    cyl(navy,0,11,0,2.1,.105);
    cyl('#ffdf60',0,11.45,0,1.25,2.64);
    cyl(coral,0,13.43,0,1.87,1.58,0);cyl(navy,0,14.78,0,.08,2.26);
    for(let i=0;i<8;i++){
      const x=.12+i*.21;
      animate(x,15.46,0,(strip,t)=>{
        strip.position.z=stops[5].z-x*Math.sin(stops[5].yaw)+x*.126*Math.sin(5.3*t-2.27*x);
        strip.rotation.y=stops[5].yaw+.34*Math.cos(5.3*t-2.27*x);
      },()=>box(coral,x,15.46,0,.242,.88,.09));
    }
  }
  const landmarks=[plaza,workshop,lab,observatory,metro,beacon];
  for(const s of stops){
    local(s.x,0,s.z,s.yaw,()=>{
      cyl('#d69b63',0,.065,0,s.r+.96,.13,1,24);
      cyl('#ffe6ae',0,.14,0,s.r+.7,.11,1,24);
      landmark=s;
      landmarks[s.i]();
      landmark=null;
    });
    for(const side of [-1,1])lamp(s.x+side*(s.r+.36),s.z+2.42);
  }
  // Keep the circuit and every arrival point free of obstacles.
  const barriers=stops.map(s=>[s.x,s.z,s.r]);
  const free=(x,z,r)=>!pts.some(p=>Math.hypot(p.x-x,p.z-z)<r+2.86)
     && !parks.some(([a,b])=>Math.hypot(x-a,z-b-1.6)<r+4.4)
     && !barriers.some(([a,b,c])=>Math.hypot(x-a,z-b)<c+r+.5);
  for(let i=0;i<100;i++){
    const x=rand()*65-32,z=rand()*42-21;
    if(barriers.length>=13||!free(x,z,2.4)||Math.hypot(x/43,z/31)>.79)continue;
    house(x,z,rand()-.5,.8+rand()*.28,pick([coral,'#5586ac',yellow]));
    barriers.push([x,z,2.43]);
  }
  for(let i=0;i<780;i++){
    const x=rand()*80-40,z=rand()*56-28,s=.45+rand()*.64;
    if(Math.hypot(x/43,z/31)>.82||!free(x,z,s*1.25))continue;
    tree(x,z,s,rand()<.28);
    barriers.push([x,z,.79*s]);
  }
  for(let i=0;i<510;i++){
    const x=rand()*80-40,z=rand()*56-28;
    if(Math.hypot(x/43,z/31)>.82||!free(x,z,.1))continue;
    const c=pick(['#71b238','#69b34a','#f7a43c','#ed6769','#fbefa0']);
    for(let n=0;n<3;n++)put(stone,c,x+.25*n,.13,z+rand()*.56,.19,.15,.19);
  }
  for(let i=0;i<115;i++){
    const [x,z]=pick(shore),s=.34+rand()*.92,k=.94+rand()*.086;
    put(stone,pick(['#6c7377','#8d8278','#c07e59']),x*k,-.9,z*k,s,s*.86,s*1.4,rand(),rand());
  }
  // Wooden jetty and moorings
  for(let i=0;i<20;i++){
    box(i%2?'#ca7c45':'#e39453',-4,-.14,25+i*.61,3.8,.26,.56);
    if(i%4===0)for(const s of [-1,1])cyl(wood,-4+s*1.83,-.69,25+i*.61,.18,2.09,1,8);
  }
  const sailShape=new Map();
  function sail(angle,s,moored=false){
    animate(0,0,0,(boat,t)=>{
      const a=angle+t*.033;
      boat.position.set(moored?-1.35:51*Math.cos(a),-1.34+.086*Math.sin(2*t+angle),moored?38.6:43*Math.sin(a));
      boat.rotation.order='YXZ';
      boat.rotation.y=moored?.1*Math.sin(t*.6):Math.atan2(-43*Math.cos(a),-51*Math.sin(a));
      boat.rotation.x=.062*Math.cos(t*1.65+angle);
      boat.rotation.z=.074*Math.sin(t*1.3+angle);
    },()=>{
      cyl(navy,0,.24,0,.95*s,.78*s,1.43,8);
      cyl(white,0,.79*s,0,1.4*s,.4*s,1.1,8);
      cyl(wood,0,3.38*s,0,.066*s,6*s);
      for(const side of [-1,1]){
        const face=new T.Shape([new T.Vector2(.13,1.25),new T.Vector2(2.42,1.25),new T.Vector2(.13,side<0?6.28:5.1)]);
        if(!sailShape.has(side))sailShape.set(side,new T.ExtrudeGeometry(face,{depth:.07,bevelEnabled:false}));
        const g=sailShape.get(side);
        put(g,side<0?white:coral,0,0,0,s,s,1,0,side<0?PI+.24:-.32);
      }
    });
    if(!moored)for(const side of [-1,1]){
      for(let j=0;j<4;j++){
        animate(0,0,0,(foam,t)=>{
          const age=j+((t*.84)%1);
          const a=angle+(t-.64*age)*.033;
          const width=s*(.88+.23*age);
          foam.position.set((51+side*width)*Math.cos(a),-1.529,(43+side*width)*Math.sin(a));
          foam.rotation.y=Math.atan2(-43*Math.cos(a),-51*Math.sin(a))+side*.24;
          foam.scale.setScalar(Math.sin(PI*age/4)**.65);
        },()=>put(sphere,'#c7fcf4',0,0,0,.62,.016,.115));
      }
    }
  }
  sail(0,.98,true);
  for(let i=0;i<5;i++)sail(.44+i*tau/5,[1.22,.81,1.1,.94,1.03][i]);
  for(let i=0;i<650;i++){
    const x=(rand()-.5)*158,z=(rand()-.5)*126;
    if(Math.hypot(x/43,z/31)<1.07)continue;
    box(pick(['#8aeeee','#67d4df','#a5f4ed']),x,-1.51,z,.45+rand()*1.53,.042,.07+rand()*.13);
  }
  // Static geometry shares materials and shadows, including the small gardens.
  for(const [geo,variants] of batches)for(const [material,list] of variants){
    const mesh=new T.InstancedMesh(geo,material,list.length);
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
    mesh.castShadow=mesh.receiveShadow=true;base.add(mesh);
  }
  const water=new T.ShaderMaterial({
    uniforms:{time:{value:0},dusk:{value:0},haze:{value:0}},
    vertexShader:`
      varying vec2 world;
      void main(){
        world=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float time;
      uniform float dusk;
      uniform float haze;
      varying vec2 world;
      void main(){
        float s=length(world/vec2(43.,31.));
        float w=sin(world.x*.66+time*.9)+sin(world.y*.8+time*.45);
        float d=smoothstep(.99,1.95,s+w*.022);
        vec3 color=mix(vec3(.067,.645,.65),vec3(.015,.312,.63),d);
        color=mix(color,mix(vec3(.012,.148,.27),vec3(.008,.018,.105),d),dusk);
        float ripple=sin(world.y*4.6+w*1.35+time);
        color+=.09*smoothstep(.92,1.,ripple)*smoothstep(.3,1.8,w);
        color=mix(color,mix(vec3(.82,.94,.88),vec3(.27,.2,.39),dusk),
                  smoothstep(45.,160.,length(world))*smoothstep(.15,.43,haze));
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
  const sea=new T.Mesh(new T.PlaneGeometry(900,900),water);
  sea.rotation.x=-PI/2;sea.position.y=-1.55;base.add(sea);

  // The shuttle faces +Z. Wheels roll with its travelled distance.
  const bus=new T.Group();scene.add(bus);target=bus;
  box(navy,0,.47,0,1.69,.5,3.11);box(coral,0,.88,0,1.89,.89,3.49);
  box(white,0,1.76,-.07,1.84,1.15,3.22);
  box(glass,0,1.8,1.56,1.61,.78,.08);box(glass,0,1.8,-1.71,1.56,.74,.1);
  box('#ffcf50',0,2.4,0,2,.19,3.47);
  for(const s of [-1,1]){
    for(const z of [-1.12,-.06,1])box('#305079',s*.93,1.82,z,.08,.76,.9);
    box(white,s*.65,.94,1.76,.36,.25,.08);box('#ff2f2c',s*.6,.9,-1.78,.26,.24,.1);
  }
  box(navy,0,.52,1.79,1.92,.17,.16);
  const body=new T.InstancedMesh(cube,matte,coachwork.length);
  coachwork.forEach(([matrix,color],i)=>{body.setMatrixAt(i,matrix);body.setColorAt(i,color)});
  body.receiveShadow=true;
  bus.add(body);
  // Like the other vehicles, only receive the baked island shadows. A soft
  // contact patch follows the wheels without invalidating the whole sun map.
  const contact=new T.Mesh(new T.CircleGeometry(1,24),
    new T.MeshBasicMaterial({color:'#16203a',opacity:.36,transparent:true,depthWrite:false}));
  contact.rotation.x=-PI/2;contact.scale.set(1.38,2.1,1);
  contact.position.set(.13,-.008,-.1);
  contact.raycast=()=>{};
  bus.add(contact);
  const wheels=[];
  for(const x of [-.89,.89])for(const z of [-1.1,1.1]){
    const tire=new T.Group();tire.position.set(x,.44,z);bus.add(tire);target=tire;
    cyl('#1e2635',0,0,0,.45,.32,1,12,0,PI/2);
    cyl(white,0,0,0,.24,.36,1,10,0,PI/2);
    box(navy,0,0,0,.38,.07,.29);wheels.push(tire);
  }
  target=null;
  const tower=[stops[5].x,stops[5].z];
  const motion=actors.finish(curves[0]);
  return {bus,wheels,barriers,water,curves,lamps,windows,heart,bulbs,tower,...motion};
}
