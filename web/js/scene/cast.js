// Los dos modelos comparten el esqueleto y las expresiones del simulador.
// Cada sección de una prenda describe altura, semiejes y desplazamiento.
import * as THREE from "three";
import {createExpression} from "./face.js";

const ivory = 0xfff0da, gold = 0xffbc47;
const ramp = new THREE.DataTexture(new Uint8Array([12, 72, 220, 255]), 4, 1, THREE.RedFormat);
ramp.needsUpdate = true;

function surface(parent, material, rows, arc = Math.PI, center = 0) {
  const pos = [], uv = [], indices = [], N = 24;
  rows.forEach(([y,w,d,z=0,x=0],j) => {
    for(let i=0;i<=N;i++) {
      const t = center + arc*(2*i/N-1);
      pos.push(x+w*Math.sin(t),y,z+d*Math.cos(t));
      uv.push(i/N,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]));
      const a=j*(N+1)+i;
      if(j && i) indices.push(a-N-2,a-N-1,a,a-N-2,a,a-1);
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices); geo.computeVertexNormals();
  const o=new THREE.Mesh(geo,material);
  o.castShadow=true;
  parent.add(o);
  return o;
}

function features(lucia) {
  const canvas=document.createElement("canvas");
  canvas.width=1024; canvas.height=384;
  const c=canvas.getContext("2d"), texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  function stroke(path,color,width){
    c.strokeStyle=color; c.lineWidth=width; c.stroke(new Path2D(path));
  }
  function oval(x,y,w,h,color){
    c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2); c.fillStyle=color; c.fill();
  }
  let previous;
  function draw(w) {
    const values=[w.eyeBlinkLeft+w.eyeSquintLeft,w.eyeWideLeft,w.browInnerUp,
      w.eyeLookOutLeft,w.eyeLookDownLeft,w.jawOpen*7,w.mouthFrownLeft,w.mouthSmileLeft]
      .map(x=>Math.round((x||0)*10)/10);
    const key=values.join();
    if(key===previous)return;
    previous=key;
    const [closed,wide,worry,side,down,open,frown,smile]=values;
    c.fillStyle="#fff"; c.fillRect(0,0,1024,384);
    c.lineCap="round";
    for(const s of [-1,1]){
      c.save(); c.translate(512+s*65,215); c.scale(s,1);
      oval(14,42,37,11,"#ffcfbd");
      stroke("M-37 "+(-53-17*worry)+" Q4 -68 43 -56","#492335",6);
      c.save(); c.scale(1,Math.max(.06,1-closed+wide*.28));
      if(closed<.9){
        const shape=new Path2D("M-40 1 Q-14 -36 38 -18 Q37 22 9 23 Q-21 26 -40 1");
        c.fillStyle="#fff";c.fill(shape);
        c.save();c.clip(shape);
        const x=s*side*20-5,y=down*18;
        oval(x,y,24,30,"#251526");oval(x,y+3,19,24,lucia?"#a14b18":"#69322a");
        oval(x,y+12,16,10,"#fda838");oval(x,y-3,11,19,"#231626");
        oval(x-10*s,y-9,7,7,"#fff"); oval(x+10*s,y+12,3,3,"#fff");
        c.restore();
      }
      stroke("M-40 1 Q-19 -34 39 -19 L49 -25","#1b1123",9);
      c.restore();
      if(closed>.85)stroke("M-37 0 Q0 16 42 -3","#261727",6);
      if(lucia){
        c.beginPath();c.roundRect(-53,-35,115,75,15);
        c.lineWidth=7;c.strokeStyle="#171425";c.stroke();
        stroke("M-53 -22 L-67 -22 M61 -25 L163 -32","#171425",7);
        stroke("M30 -27 L15 -8","#c2faff88",5);
      }
      c.restore();
    }
    stroke("M514 257 l-6 7 6 2","#b06b59",3);
    if(open>.1)oval(512,299,18,14*open,"#6a2634");
    else stroke("M488 298 Q512 "+(299+smile*25-frown*15)+" 536 298","#74333a",4);
    texture.needsUpdate=true;
  }
  draw({});
  return {texture,draw};
}

export function dressCast(rig,lucia){
  const {spine,neck,pelvis}=rig;
  const colors=new Map();
  function paint(color){
    if(!colors.has(color)) {
      const material=new THREE.MeshToonMaterial({color,gradientMap:ramp,side:THREE.DoubleSide});
      // Contraluz cálido de las farolas y azul de los escaparates.
      material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>", `
          float facing = abs(dot(normal,normalize(vViewPosition)));
          float rim = (1.0-smoothstep(.15,.55,facing))*smoothstep(-.4,.15,normal.y);
          vec3 lightEdge = mix(vec3(1.,.43,.12),vec3(.11,.64,1.),smoothstep(-.45,.45,normal.x));
          outgoingLight = outgoingLight * vec3(.91,.91,1.) + .56*rim*lightEdge;
          outgoingLight *= .18+.82*smoothstep(.04,.18,facing);
          #include <opaque_fragment>
        `);
      };
      colors.set(color,material);
    }
    return colors.get(color);
  }
  const cloth=(p,color,...args)=>surface(p,paint(color),...args);
  function oval(p,color,x,y,z,w,h,d,angle=0){
    const o=new THREE.Mesh(new THREE.SphereGeometry(1,18,12),paint(color));
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=angle;o.castShadow=true;p.add(o);return o;
  }
  const coat=lucia?0xffa51b:0x31aaba, cuff=lucia?0x9f4e27:0x175176;
  const scarf=lucia?0x972640:0x243363, edge=lucia?0xc74459:0x35487d;
  const hair=lucia?0x401c39:0x192140, shine=lucia?0x71304b:0x29446a;
  const skin=0xffc19b, trousers=0x32304a;
  oval(pelvis,trousers,0,0,0,.185,.115,.118);
  cloth(spine,ivory,[[-.04,.148,.106],[.06,.165,.118],[.2,.138,.101],[.35,.17,.124,.01],[.46,.17,.10],[.51,.068,.07]]);
  cloth(spine,coat,[[-.01,.162,.13],[.06,.203,.146],[.23,.177,.12],[.36,.196,.146],[.458,.211,.12],[.52,.092,.084]],2.75,Math.PI);
  cloth(spine,cuff,[[-.035,.166,.13],[.005,.17,.134]],2.75,Math.PI);
  cloth(spine,ivory,[[-.018,.17,.134],[-.008,.172,.136]],2.75,Math.PI);
  for(const s of [-1,1]){
    const [sh,el,h,k]=s===1?[rig.lsh,rig.lel,rig.lh,rig.lk]:[rig.rsh,rig.rel,rig.rh,rig.rk];
    cloth(sh,coat,[[-.34,.04,.05],[-.30,.078,.082],[-.26,.069,.075],[-.24,.081,.084],[-.08,.085,.097],[0,.075,.08],[.047,.015,.025],[.05,0,0]]);
    cloth(el,coat,[[-.20,.05,.052],[-.17,.071,.074],[-.13,.062,.065],[-.11,.073,.074],[0,.073,.077],[.04,.035,.035]]);
    cloth(el,cuff,[[-.235,.046,.048],[-.19,.055,.057]]);
    cloth(el,ivory,[[-.214,.053,.054],[-.204,.054,.056]]);
    oval(el,skin,0,-.282,0,.034,.075,.046);
    oval(el,skin,-s*.023,-.28,.032,.019,.042,.02);
    cloth(h,trousers,[[-.47,.05,.06],[-.41,.065,.076],[-.14,.087,.103],[0,.092,.113],[.065,.055,.064]]);
    cloth(k,trousers,[[-.409,.049,.05],[-.36,.057,.063],[-.14,.073,.083],[-.04,.062,.07],[0,.064,.071],[.05,.038,.045]]);
    cloth(k,ivory,[[-.49,.055,.14,.06],[-.45,.062,.14,.06],[-.427,.062,.13,.054],[-.395,.056,.073],[-.37,.054,.06]]);
    cloth(k,0xb7bdce,[[-.49,.058,.14,.06],[-.472,.061,.145,.06]]);
    oval(spine,cuff,s*.079,.23,.123,.007,.241,.006,s*.025);
  }
  oval(neck,skin,0,.034,0,.057,.106,.057);
  oval(spine,scarf,0,.493,0,.184,.073,.162,-.1);
  oval(spine,edge,0,.532,0,.17,.052,.15,.13);
  const tail=cloth(spine,scarf,[[-.33,.047,.016],[-.19,.053,.023,0,.025],[0,.05,.031]]);
  tail.position.set(-.138,.53,-.075);

  const head=new THREE.Group();neck.add(head);
  head.position.y=.198;
  const {texture,draw}=features(lucia);
  const face=surface(head,new THREE.MeshBasicMaterial({map:texture,color:skin}),[
    [-.153,.008,.01,.078],[-.13,.064,.065,.042],[-.088,.111,.098,.021],[-.04,.133,.125],
    [.03,.137,.129],[.11,.117,.113],[.164,0,0]]);
  oval(head,hair,0,.062,-.045,.16,.151,.148);
  cloth(head,hair,[[-.145,.128,.10,-.045],[-.04,.165,.158,-.02],[.065,.165,.157,-.012],[.147,.117,.117],[.198,.024,.024]],2.07,Math.PI);
  for(const s of [-1,1]){
    oval(head,skin,s*.128,-.046,0,.024,.04,.02);
    oval(head,gold,s*.142,-.088,.013,.012,lucia ? .023 : .012,.012);
    oval(head,hair,s*.141,.003,.051,.026,.13,.048,.11*s);
    oval(head,hair,s*.067,.103,.096,.055,.12,.046,.83*s);
    oval(head,shine,s*.084,.125,.14,.012,.051,.006,.93*s);
    oval(head,hair,s*.051,.087,.125,.025,.096,.019,.89*s);
  }
  // Mechones con punta y flequillo asimétrico.
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x=s*(.143-i*.011);
      cloth(head,i===1?shine:hair,[
        [-.14+i*.021,0,0,.076,x+s*.016],[-.04,.014,.017,.068+i*.015,x],
        [.057,.022,.021,.065+i*.016,x],[.14,0,0,.060,x*.57]]);
    }
  }
  cloth(head,hair,[[.001,0,0,.14,.05],[.061,.026,.017,.148,-.007],[.12,.044,.024,.13,-.04],[.18,0,0,.07,-.038]]);
  const braid=new THREE.Group();spine.add(braid);braid.position.set(-.14,.608,.117);
  braid.rotation.x=-.19;
  if(lucia){
    for(let i=0;i<8;i++) oval(braid,hair,.013*(-1)**i,-i*.046,Math.min(.052,i*.022),.045-i*.002,.055,.04,.55*(-1)**i);
    oval(braid,gold,0,-.352,.04,.035,.017,.035);
    oval(braid,hair,0,-.395,.04,.033,.052,.034);
  }
  let time=0;
  const pale=new THREE.Color(0xe4d2c2);
  const expression=createExpression(draw);
  return {update(dt,st,ctx){
    time+=dt;
    const motion=st.activity==="walk" ? .19 : .036;
    tail.rotation.z=-.49+motion*Math.sin(time*5);
    braid.rotation.z=.06+motion*Math.sin(time*5-.5);
    face.material.color.setHex(skin).lerp(pale,st.pallor||0);
    return expression.update(dt,st,ctx);
  }};
}
