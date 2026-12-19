// The camera passes through a landmark into a small, independent set.
// All six share one renderer. Only the current set owns GPU resources.
import * as T from '../../vendor/three/three.module.js';
import {profiles} from './profiles.js';
import {makeWatch} from './watch.js';

const {PI,cos,sin}=Math,tau=PI*2;
const ink='#1d304b',white='#fff1d3',gold='#ffbb38',coral='#f04e40',
  teal='#08777e',aqua='#57d6c6',wood='#c57244',iron='#455874',mint='#b2e4d7';
const sides=[-1,1];

export function createInterior(index,dusk){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.08,110);
  const dark=index===3?1:dusk;
  scene.background=new T.Color('#7fdaff').lerp(new T.Color('#262651'),dark);
  const sun=new T.DirectionalLight(new T.Color('#fff3d4').lerp(new T.Color('#bbcaff'),dark),2.1-.65*dark);
  sun.position.set(-5,9,6);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:28});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias=.018;sun.shadow.bias=-.0002;
  scene.add(sun,new T.HemisphereLight('#fff8f1','#dbb8b2',1.68-.71*dark));
  function light(color,x,y,z,power,range=10){
    const l=new T.PointLight(color,power,range);
    l.position.set(x,y,z);scene.add(l);
  }

  // Group copies of the same primitive and colour into a single draw call.
  const shapes={box:new T.BoxGeometry(),cyl:new T.CylinderGeometry(1,1,1,32),
    orb:new T.SphereGeometry(1,20,14),ring:new T.TorusGeometry(1,.044,8,56)};
  const groups=new Map(),tmp=new T.Object3D();
  function add(shape,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const key=shape+c;
    if(!groups.has(key))groups.set(key,{shape,c,instances:[]});
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);
    tmp.rotation.set(rx,ry,rz,'YXZ');tmp.updateMatrix();
    groups.get(key).instances.push(tmp.matrix.clone());
  }
  const box=(...args)=>add('box',...args);
  const orb=(c,x,y,z,w,h=w,d=w,...rot)=>add('orb',c,x,y,z,w,h,d,...rot);
  const cyl=(c,x,y,z,r,h,...rot)=>add('cyl',c,x,y,z,r,h,r,...rot);
  const ring=(c,x,y,z,r,rx=0)=>add('ring',c,x,y,z,r,r,r,rx);
  function bar(c,a,b,r=.04){
    const [x,y,z]=a,[u,v,w]=b;
    const axis=new T.Vector3(u-x,v-y,w-z),length=axis.length();
    const angle=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0,1,0),axis.normalize()),'YXZ');
    cyl(c,(x+u)/2,(y+v)/2,(z+w)/2,r,length,angle.x,angle.y,angle.z);
  }
  function line(c,points,r){
    points.slice(1).forEach((p,i)=>bar(c,points[i],p,r));
  }
  // An exclamation mark denotes a self-lit surface.
  function batch(){
    for(const {shape,c,instances} of groups.values()){
      const lit=c.startsWith('!');
      const mat=lit?new T.MeshBasicMaterial({color:c.slice(1)}):
        new T.MeshStandardMaterial({color:c,roughness:.65,metalness:c===iron ? .3 : .04});
      const mesh=new T.InstancedMesh(shapes[shape],mat,instances.length);
      instances.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.castShadow=mesh.receiveShadow=!lit;
      scene.add(mesh);
    }
    groups.clear();
  }
  function sign(text,x,y,z,w,h,bg=ink,fg=white){
    const cv=document.createElement('canvas');
    cv.height=128;cv.width=Math.round(128*w/h);
    const ctx=cv.getContext('2d');
    ctx.fillStyle=bg;ctx.fillRect(0,0,cv.width,128);
    ctx.font='900 83px Segoe UI, sans-serif';ctx.fillStyle=fg;ctx.textAlign='center';
    ctx.fillText(text,cv.width/2,93,cv.width*.91);
    const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
    const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    plane.position.set(x,y,z);scene.add(plane);
  }
  function floor(c,trim){
    box(c,0,-.17,0,42,.33,28);
    for(let i=-10;i<=10;i++)box(trim,i*2,0,0,.022,.005,28);
    for(let i=-5;i<=7;i++)box(trim,0,0,i*1.35,42,.005,.022);
  }
  function pot(x,y,z,s=1){
    cyl(coral,x,y+.31*s,z,.38*s,.62*s);
    cyl(white,x,y+.59*s,z,.43*s,.13*s);
    cyl(wood,x,y+.66*s,z,.37*s,.02);
    for(let j=0;j<9;j++){
      const a=j*2.39,b=.2+j*.125;
      orb(['#008962','#41a556','#87ca60'][j%3],x+.5*s*sin(a)*sin(b),y+s*(.7+.5*cos(b)),
        z+.5*s*cos(a)*sin(b),s*.17,s*.67,.083*s,b,a);
    }
  }
  function clock(x,y,z){
    cyl(ink,x,y,z,.77,.15,PI/2);cyl(white,x,y,z+.09,.69,.07,PI/2);
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      box(ink,x+.56*cos(a),y+.56*sin(a),z+.14,.12,.038,.03,0,0,a);
    }
    line(ink,[[x-.22,y+.18,z+.19],[x,y,z+.19],[x+.34,y+.28,z+.19]],.035);
    orb(coral,x,y,z+.2,.075);
  }
  function pendant(x,y,z,col){
    cyl(ink,x,y+2,z,.028,4);
    cyl(col,x,y,z,.33,.32);cyl(col,x,y-.16,z,.57,.12);
    cyl('!#ffefaf',x,y-.23,z,.51,.05);
  }
  function pulse(x,y,z,s,color){
    // Decorative logo only, never a trace of patient data.
    line(color,[[-2,0],[-.85,0],[-.44,.64],[.08,-.83],[.58,.35],[.85,0],[2,0]]
      .map(([u,v])=>[x+u*s,y+v*s,z]),s*.07);
  }
  function people(x,z,red){
    const shirt=red?coral:teal,skin=red?'#ed9c6d':'#ffc490',hair=red?'#52283a':ink;
    const dir=red?1:-1;
    for(const s of sides){
      const a=x+s*.197;
      cyl(iron,a,.67,z,.164,1.08);orb(white,a,.14,z+.084,.185,.14,.3);
      bar(shirt,[x+s*.364,1.93,z],[x+s*.546,1.52,z],.146);
      bar(skin,[x+s*.55,1.55,z],[x+s*.54,1.13,z+.134],.114);
      orb(skin,x+s*.54,1.12,z+.14,.128,.16,.13);
      if(!red&&s<0){
        cyl(ink,x+s*.54,1.28,z+.11,.141,.15,-.28);
        orb(ink,x+s*.54,1.28,z+.22,.118,.123,.064);
        orb('!#62fff3',x+s*.54,1.28,z+.274,.052,.054,.013);
      }
    }
    cyl(shirt,x,1.5,z,.423,.91);
    orb(shirt,x,1.93,z,.447,.27,.424);
    cyl(skin,x,2.2,z,.192,.33);
    orb(hair,x,2.56,z-.163,.559,.678,.49);
    orb(skin,x,2.66,z+.04,.52,.528,.512);
    orb(hair,x,2.984,z,.548,.316,.535);
    orb(hair,x-.272*dir,2.955,z+.378,.33,.159,.168,0,0,.54*dir);
    if(red){orb(gold,x-.3,3.237,z,.18,.09,.18);orb(hair,x-.362,3.395,z,.23)}
    for(const s of sides){
      const dx=x+dir*.112+s*.183;
      orb(ink,dx,2.69,z+.542-(s===dir ? .066 : 0),.043,.08,.037);
      if(!red){
        ring(ink,dx,2.69,z+.579,.149);
        bar(ink,[dx+s*.149,2.69,z+.579],[x+s*.489,2.71,z+.024],.017);
      }
      orb(skin,x+s*.51,2.59,z,.1,.132,.093);
      orb(gold,x+s*.531,2.473,z+.04,.049);
    }
    if(!red)box(ink,x-.112,2.701,z+.579,.092,.03,.029);
    line('#853645',[[x+dir*.12-.084,2.511,z+.53],[x+dir*.12,2.484,z+.53],[x+dir*.12+.084,2.511,z+.51]],.017);
    bar(ink,[x-.31*dir,2.077,z+.23],[x-.2*dir,1.076,z+.391],.053);
    box(gold,x-.357*dir,1.64,z-.293,.48,.93,.55);
  }

  function plaza(){
    floor('#eeb788','#c98e69');
    for(let i=-5;i<=5;i++){
      const x=i*4.5,h=5+(i*i*3)%5;
      box([mint,'#ffb475',white,'#ec7c5d'][(i+8)%4],x,h/2,-11,4.42,h,4);
      box(white,x,h,-11,4.6,.24,4.4);
      for(let j=1;j<h;j+=2)for(const s of sides){
        box(ink,x+s,j,-8.96,1.12,1.44,.15);
        box(dark>.5?'!#ffce87':'#57abbd',x+s,j,-8.853,.91,1.28,.094);
        box(white,x+s,j-.73,-8.78,1.4,.15,.4);
      }
    }
    for(const s of sides){
      for(let i=0;i<4;i++){
        const x=s*(4.6+3*i),z=-4+i*.86;
        cyl(wood,x,2,z,.24,4);
        for(let k=0;k<4;k++)orb(k%2?'#7cc64d':'#3aa155',x+cos(k*2)*.79,4.4+sin(k*4),z+sin(k*2)*.77,1.3,1.59,1.31);
      }
      for(const u of sides)box(ink,s*5+u,.43,-.75,.15,.84,.83);
      for(let i=0;i<4;i++)box(wood,s*5,.87+i*.24,-1.15,3,.18,.12);
      box(wood,s*5,.83,-.75,3,.18,.97);
      pot(s*3.23,0,-.8,1.29);
    }
    cyl(coral,0,.28,-2.61,3.37,.54);
    cyl(white,0,.58,-2.61,3.45,.21);
    cyl('#30ccda',0,.71,-2.61,3.17,.09);
    cyl(teal,0,1.11,-2.61,1.23,.87);
    cyl(white,0,1.55,-2.61,1.43,.2);
    for(let i=0;i<16;i++){
      const a=i/16*tau;
      const jet=Array.from({length:10},(_,k)=>{
        const u=k/9,r=2.92-1.42*u;
        return [r*cos(a),.75+u*(1-u)*4.8,-2.61+r*sin(a)];
      });
      line('!#aefffa',jet,.038);orb('!#e4fffe',...jet[5],.083);
    }
    const heart=new T.Shape();
    heart.moveTo(0,0);
    heart.bezierCurveTo(-.31,.45,-2.08,1.49,-2.08,2.77);
    heart.bezierCurveTo(-2.08,4.12,-.72,4.38,0,3.45);
    heart.bezierCurveTo(.72,4.38,2.08,4.12,2.08,2.77);
    heart.bezierCurveTo(2.08,1.49,.31,.45,0,0);
    const statue=new T.Mesh(new T.ExtrudeGeometry(heart,{depth:.55,bevelSize:.18,bevelThickness:.19,bevelSegments:3}),
      new T.MeshStandardMaterial({color:'#ff334e',roughness:.36}));
    statue.position.set(0,1.66,-2.95);statue.castShadow=true;scene.add(statue);
    pulse(0,4.09,-2.17,.9,'!#fffcee');
    people(-1.28,1.58,true);people(1.28,1.58,false);
    light('#ffbb7f',0,4,4,13+dark*38);
  }
  function workshop(){
    floor('#ba6740','#874031');
    box('#ed9759',0,4,-5,40,12,.5);
    for(let i=-16;i<=16;i++)box('#ca6a44',i*.91,4,-4.73,.024,12,.04);
    box(teal,0,1,-3.78,24,2,1.85);
    box(wood,0,2.04,-3.76,24,.21,2.1);
    box(wood,0,4.4,-4.57,6.6,3.63,.19);
    for(let u=-10;u<=10;u++)for(let v=-5;v<=5;v++)
      cyl('#79432d',u*.309,4.4+v*.31,-4.45,.043,.053,PI/2);
    sign('PulseKin',0,6.22,-4.38,3.67,.88,ink,white);
    for(let i=-4;i<=4;i++){
      const x=i*.626;
      cyl(iron,x,4.06,-4.32,.068,1.28);
      cyl([gold,ink,teal][(i+4)%3],x,3.68,-4.32,.155,.8);
      cyl(white,x,3.92,-4.32,.16,.08);
    }
    clock(-4.78,4.88,-4.39);
    for(const s of sides){
      for(let i=0;i<3;i++){
        box(wood,s*7.33,2.92+i*1.35,-4.15,3.23,.14,1.08);
        for(let k=-2;k<=2;k++){
          box([aqua,coral,gold,white,iron][k+2],s*7.33+k*.55,3.31+i*1.35,-4.13,.45,.67,.75);
          box(white,s*7.33+k*.55,3.37+i*1.35,-3.74,.22,.11,.016);
        }
      }
      pendant(s*3.64,5.88,-.8,teal);
      pot(s*4.7,2.14,-3.56,1.1);
    }
    box(teal,0,.69,0,10.81,1.38,3.21);
    for(let i=-2;i<=2;i++){
      box('#339b93',2.08*i,.79,1.63,2.02,.92,.09);
      box(gold,2.08*i,1.01,1.72,.59,.071,.08);
    }
    box('#fbba6e',0,1.47,0,11.43,.28,3.7);
    box(ink,0,1.636,0,8.35,.034,3);
    for(const [i,{id,color}] of profiles.entries()){
      const x=(i-1.5)*2.04,k=.45;
      cyl(white,x,1.76,0,.94,.24);
      cyl(color,x,1.895,0,.96,.095);
      cyl(iron,x,2.38,-.71,.12,1.02);
      const watch=makeWatch(id);
      watch.scale.setScalar(k);watch.position.set(x,1.96+k*3,.55);
      watch.rotation.set(-.11,-x*.127,-.11);
      watch.traverse(o=>{if(o.isMesh)o.castShadow=true});
      scene.add(watch);
    }
    pot(-4.66,1.61,.3,.97);
    // Articulated task lamp.
    cyl(ink,4.75,1.72,.51,.47,.21);
    line(iron,[[4.75,1.8,.51],[5.3,3.22,.51],[4.47,4.05,.51]],.087);
    orb(gold,5.3,3.22,.51,.16);
    cyl(gold,4.25,3.75,.51,.4,.66,0,0,-.56);
    cyl('!#fff8c4',4.04,3.431,.51,.4,.1,0,0,-.56);
    light('#ffcf89',3.31,3.3,1.31,8);
    light('#ffe6bd',-1,5,3,22);
  }
  function lab(){
    floor('#d4e6ed','#82acbc');
    box(mint,0,4,-5,40,13,.4);
    box('#72bcae',0,1.39,-4.77,40,2.8,.09);
    box(white,0,2.84,-4.71,40,.22,.1);
    for(const s of sides){
      box(white,s*7.12,3.24,-4.6,4.42,4.11,.21);
      box(dark>.55?'#345291':'!#a7ecff',s*7.12,3.24,-4.45,4.19,3.84,.13);
      box(white,s*7.12,3.24,-4.28,.14,4,.13);
      box(white,s*7.12,2.86,-4.28,4.32,.14,.13);
      pot(s*5.31,0,-1.4,1.66);
    }
    clock(.34,5.52,-4.55);
    sign('LAB   /   03',-3.18,5.81,-4.65,3.28,.81,teal);
    box(white,-.65,3.53,-4.58,2,.29,.12);box(white,-.65,3.53,-4.58,.29,2,.12);
    // Pivot, tilting support and straps.
    box(white,-1.1,.37,0,4.56,.36,1.51);
    for(const s of sides)for(const t of sides)cyl(ink,-1.1+s*1.83,.21,.69*t,.209,.14,PI/2);
    bar(iron,[-.3,.57,0],[-1.09,2.37,0],.245);
    bar(aqua,[-2.63,.55,0],[-1.09,2.37,0],.135);
    const angle=1.09;
    const table=(c,d,h,w,l,z=0,depth=1.85)=>box(c,-1.09+d*cos(angle)-h*sin(angle),
      2.37+d*sin(angle)+h*cos(angle),z,w,l,depth,0,0,angle);
    table(white,0,0,5.12,.28);
    table(teal,0,.28,4.95,.28);
    table(white,1.92,.56,.81,.28,0,1.39);
    table(iron,-2.48,.33,.15,1.48);
    for(const u of [-1.6,-.6,.88])table(ink,u,.28,.24,.46,0,1.93);
    cyl(iron,-1.09,2.37,.99,.42,.18,PI/2);
    cyl(aqua,-1.09,2.37,1.11,.26,.12,PI/2);
    box(white,2.91,1,-.38,2.29,1.97,1.45);
    for(const h of [.46,1.25]){
      box(mint,2.91,h,.38,2.12,.71,.12);
      box(teal,2.91,h+.14,.45,.73,.081,.09);
    }
    box(teal,2.91,1.92,-.38,2.52,.17,1.71);
    cyl(iron,2.91,2.39,-.63,.11,.84);
    box(white,2.91,3.54,-.58,3.51,2.34,.42);
    box(ink,2.91,3.54,-.34,3.25,2.07,.08);
    pulse(2.91,3.72,-.26,.68,'!#59ffb8');
    for(let j=0;j<3;j++)box([aqua,coral,gold][j],2.08+j*.46,2.84,-.26,.32,.073,.04);
    for(let i=0;i<3;i++){
      cyl('#96d5f4',2.35+i*.37,2.28,.05,.12,.55);
      cyl([coral,teal,gold][i],2.35+i*.37,2.58,.05,.13,.11);
    }
    light('#a7f8ff',2,5,2,20);
  }

  function horizon(night){
    // A continuous sea and a band of colour behind the glass.
    const sky=new T.SphereGeometry(66,48,48);
    const colors=[],v=new T.Color(),up=new T.Color(night?'#141c54':'#3995de'),
      lower=new T.Color(night?'#966cc0':'#ffb683');
    for(let i=0;i<sky.attributes.position.count;i++){
      const h=sky.attributes.position.getY(i)/66;
      v.lerpColors(lower,up,T.MathUtils.smoothstep(h,-.075,.23));colors.push(...v.toArray());
    }
    sky.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    scene.add(new T.Mesh(sky,new T.MeshBasicMaterial({side:T.BackSide,vertexColors:true})));
    box(night?'!#363c80':'!#358eae',0,-2.62,0,120,1,120);
    const x=night?-8:19;
    orb(night?'!#fff3ca':'!#ffeda1',x,6,-34,3.55);
    for(let i=0;i<65;i++){
      const z=-(i*37%31)-6;
      box(night?'!#a2a3ed':'!#ffd489',x*(9-z)/43+cos(i*13.8)*3,-2.1,z,.35+i%7*.33,.018,.23);
    }
    if(night){
      for(let j=0;j<320;j++){
        const a=2.39*j;
        orb('!#ffefcc',44*cos(a),.33+(j*13%83)*.21,44*sin(a),.033+(j%8)*.013);
      }
      const stars=[[2,6,-19],[5,7,-19],[8,6,-19],[9,9,-19],[13,9.5,-19],[15,11,-19]];
      line('!#809fff',stars,.028);
      for(const p of stars)orb('!#ffffed',...p,.144);
    }
  }
  function observatory(){
    horizon(true);
    floor('#2d3e64','#40537e');
    for(let i=0;i<11;i++){
      const a=i/10*PI-PI/2;
      bar(ink,[8*sin(a),0,-6*cos(a)],[8*sin(a),6,-6*cos(a)],.155);
      bar(iron,[8*sin(a),6,-6*cos(a)],[0,9.1,0],.18);
      const b=a+PI/10;
      for(const y of [.5,6])bar(gold,[8*sin(a),y,-6*cos(a)],[8*sin(b),y,-6*cos(b)],.095);
    }
    for(const s of sides){
      box(ink,5.25*s,1.08,-2.72,5.1,2.16,2.18);
      box(wood,5.25*s,2.14,-2.72,5.34,.17,2.43);
      for(let i=0;i<12;i++){
        const height=.6+i%3*.14;
        box([coral,teal,white,gold][i%4],s*(3.28+.32*i),height/2+.24,-1.62,.28,height,.56);
      }
      box(iron,s*4.76,3.42,-2.56,3.24,2.36,.41);
      box('#121c42',s*4.76,3.42,-2.32,3.07,2.17,.12);
      for(let i=0;i<3;i++)ring('!#417ab5',s*4.76,3.42,-2.23,.86-.24*i);
      for(let i=0;i<9;i++){
        const a=i*2.39+s,r=.86-.24*(i%3);
        orb(i%2?'!#54dcef':'!#ffb87d',s*4.76+r*cos(a),3.42+r*sin(a),-2.22,.065);
      }
    }
    cyl(ink,0,.18,0,3.03,.34);cyl(iron,0,.4,0,2.84,.12);
    ring('!#ffd476',0,.477,0,2.54,PI/2);
    for(let i=0;i<3;i++){
      const a=i*tau/3+.27,x=1.86*sin(a),z=1.86*cos(a);
      bar(wood,[0,3.17,0],[x,.54,z],.148);
      bar(gold,[x*.69,1.34,z*.69],[x,.56,z],.173);
      cyl(ink,x,.542,z,.246,.21);
    }
    cyl(ink,0,3.14,0,.55,.72);
    cyl(gold,0,3.14,0,.577,.21);
    const point=d=>[.826*d,3.91+.48*d,.297*d];
    for(const [color,a,b,r] of [[ink,-3.22,2.63,.32],[white,-1.61,2.37,.68],[gold,-1.74,-1.39,.76],
      [iron,-.29,.29,.733],[ink,1.68,2.64,.8],[gold,2.38,2.72,.87],[ink,2.7,2.77,.74],['!#79dfff',2.76,2.805,.63],[gold,-3.32,-3.07,.42]])
      bar(color,point(a),point(b),r);
    cyl(ink,0,3.87,.49,.5,.75,PI/2);cyl(gold,0,3.87,.91,.32,.11,PI/2);
    light('#77bfff',-4,5,1,32);light('#ffb15e',2.8,5.7,2.3,36);
  }
  function metro(){
    floor('#969baa','#c6d1de');
    box('#284064',0,7,0,42,.49,26);
    box(iron,0,4.3,-8,52,10,1);
    for(let i=-9;i<=9;i++)box(ink,2*i,4.3,-7.39,.33,9,.35);
    for(let i=-6;i<=6;i++){
      const x=3.14*i;
      box(iron,x,6.65,0,.27,.39,25);
      for(const z of [-3,2])box('!#fff5cd',x,6.412,z,2.69,.097,.36);
      box(white,x,2.19,-4.65,3.1,4.35,2.46);
      box(coral,x,3.99,-4.56,3.1,.38,2.59);
      box('#2557a1',x,.66,-4.56,3.1,.7,2.59);
      if(i%3===0){
        for(const s of sides){
          box(iron,x+s*.73,1.94,-3.37,1.42,3.87,.16);
          box(ink,x+s*.73,2.67,-3.26,1.04,1.74,.12);
          box('#427991',x+s*.73,2.67,-3.181,.87,1.55,.063);
          box(gold,x+s*.089,1.93,-3.249,.063,3.86,.13);
        }
      }else{
        box(ink,x,2.68,-3.34,2.82,1.92,.17);
        box('#376687',x,2.68,-3.23,2.58,1.68,.17);
        box('#88bbcc',x-.76,2.68,-3.11,.24,1.77,.033,0,0,-.42);
        box(iron,x,2.68,-3.08,.082,1.85,.049);
      }
    }
    box(gold,0,.025,-2.46,40,.055,.56);
    for(let i=-75;i<=75;i++)box('#b77a25',i*.24,.06,-2.46,.06,.021,.35);
    for(const s of sides){
      box(ink,s*4.56,3.3,-.74,1.19,6.6,1.33);
      for(let j=0;j<14;j++)box(j===6||j===7?coral:white,s*4.56,.23+j*.464,-.74,1.21,.45,1.35);
      sign('M',s*4.56,3.22,-.052,1.1,.89,'#2456ae');
      cyl(ink,2.46*s,6.16,-1.26,.036,1.49);
    }
    box(ink,0,5.26,-1.26,7.29,1.14,.31);
    sign('05',-2.93,5.26,-1.088,.98,.85,'#d33e30');
    sign('Isla del Pulso    →',.54,5.26,-1.088,5.58,.85);
    people(-1.27,.99,true);people(1.33,.79,false);
    light('#fff1bf',0,5.55,2,23);
  }
  function beacon(){
    horizon(dark>.5);
    cyl('#ca8056',0,-.17,0,7.19,.34);
    for(let i=0;i<=12;i++){
      const a=-1.87+i*3.74/12,x=6.9*sin(a),z=-6.9*cos(a);
      cyl(i%2?iron:ink,x,3.68,z,i%2 ? .066 : .136,7.36);
      if(i===12)break;
      const b=a+3.74/12;
      for(const y of [.19,1.21,6.96])bar(y>1?gold:ink,[x,y,z],[6.9*sin(b),y,-6.9*cos(b)],.102);
    }
    for(const r of [2.26,3.91,6.31])ring(ink,0,.001,0,r,PI/2);
    cyl(ink,0,7.28,0,7.21,.52);
    for(const [y,r,h,c] of [[.23,2.06,.46,ink],[.55,1.84,.27,coral],[1,1.23,.63,white],
      [1.41,1.62,.31,ink],[1.68,1.73,.26,gold],[5.01,1.74,.33,gold],[5.31,1.58,.29,ink],[5.55,1.27,.27,coral],[5.78,.93,.21,coral],[6.12,.27,.62,gold]])
      cyl(c,0,y,0,r,h);
    orb(gold,0,6.49,0,.21);
    const lens=new T.Mesh(new T.CylinderGeometry(1.5,1.5,3.18,48),
      new T.MeshBasicMaterial({color:'#fff29f',transparent:true,opacity:.22,depthWrite:false}));
    lens.position.y=3.36;scene.add(lens);
    orb('!#fffad1',0,3.36,0,1.01,1.43,1.01);
    for(let i=0;i<17;i++)ring(i%4?'!#ffdb68':gold,0,1.901+i*.181,0,1.26+.26*sin(i*PI/16),PI/2);
    for(const x of sides)for(const z of sides)cyl(ink,1.16*x,3.36,1.16*z,.081,3.22);
    for(const s of sides){
      box(wood,4.25*s,.65,-1.21,2.01,1.22,1.6);
      for(const y of [.2,1.1])box(ink,4.25*s,y,-1.21,2.05,.14,1.64);
      cyl(white,4.25*s,1.52,-1.21,.71,.45);
      ring(coral,4.25*s,1.77,-1.21,.62,PI/2);
      light('#ffbb38',s*1.76,3.32,.42,47);
    }
    light('#ffde87',0,3,2,25);
  }

  [plaza,workshop,lab,observatory,metro,beacon][index]();
  batch();
  let yaw=[.08,-.13,.19,-.25,.12,-.14][index],pitch=.154,zoom=1,first=true;
  const target=new T.Vector3(0,[2.47,2.94,2.51,3.06,2.63,3.2][index],0);
  const radius=[11.14,10.37,10.37,10.78,11.23,11.14][index];
  return {
    turn(dx,dy,scale=1){
      yaw=T.MathUtils.clamp(yaw-dx*.005,-.59,.59);
      pitch=T.MathUtils.clamp(pitch+dy*.004,.02,.36);
      zoom=T.MathUtils.clamp(zoom*scale,.72,1.23);
    },
    render(renderer,aspect,progress){
      const offset=1-progress,distance=(radius+offset*2.35)*zoom;
      camera.aspect=aspect;
      camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.max(.388,Math.min(.86,.454/aspect))));
      camera.position.setFromSphericalCoords(distance,PI/2-pitch-offset*.069,yaw+.19*offset).add(target);
      camera.lookAt(target);camera.updateProjectionMatrix();
      if(first){renderer.shadowMap.needsUpdate=true;first=false}
      renderer.render(scene,camera);
    },
    dispose(){
      const resources=new Set(Object.values(shapes));
      scene.traverse(o=>{
        if(!o.isMesh)return;
        if(o.isInstancedMesh)resources.add(o);
        resources.add(o.geometry);resources.add(o.material);
        if(o.material.map)resources.add(o.material.map);
      });
      for(const item of resources)item.dispose();
      sun.shadow.dispose();
    }
  };
}
