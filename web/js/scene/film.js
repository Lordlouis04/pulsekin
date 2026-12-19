// Fondos de la versión C. Las figuras y las ayudas siguen en el espacio 3D.
import * as THREE from "three";
import {bench} from "./places.js";
import {t} from "../i18n.js";

export function createFilmSet({host,scene,camera,controls,placeGroup,ax}) {
  const film=new THREE.Group(), plates=new Map();
  scene.add(film);
  const benches=ax.map(x=>bench(x,new THREE.MeshStandardMaterial({color:0x284363})));
  film.add(...benches);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(18,9),new THREE.ShadowMaterial({opacity:.38}));
  ground.rotation.x=-Math.PI/2;
  ground.receiveShadow=true;
  film.add(ground);

  const drops=new Float32Array(220*6);
  for(let i=0;i<drops.length;i+=6){
    const x=Math.random()*12-6, y=Math.random()*5, z=-1-Math.random()*3;
    drops.set([x,y,z,x+.006,y+.045+Math.random()*.09,z],i);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.BufferAttribute(drops,3));
  const rain=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xb7e6ff,transparent:true,opacity:.22,depthWrite:false}));
  rain.frustumCulled=false;
  film.add(rain);

  const toggle=document.createElement("button");
  toggle.className="camera-mode";
  toggle.type="button";
  host.append(toggle);
  let name, original, free=false;
  function resize(){
    const plate=plates.get(name);
    if(!film.visible||!plate)return;
    const ratio=camera.aspect/(plate.image.width/plate.image.height);
    plate.repeat.set(Math.min(1,ratio),Math.min(1,1/ratio));
    // Mantener la línea del andén detrás de las zapatillas en ventanas panorámicas.
    plate.offset.set((1-plate.repeat.x)/2,(1-plate.repeat.y)*.25);
  }
  function show(){
    const ready=plates.has(name);
    film.visible=ready&&!free;
    placeGroup.visible=controls.enabled=!film.visible;
    scene.background=film.visible?plates.get(name):original;
    toggle.hidden=!ready;
    // Evitar que el control orbital siga interceptando gestos en la vista fija.
    controls.domElement.style.touchAction=film.visible?"auto":"none";
    toggle.dataset.i18n=film.visible?"orbit_view":"film_view";
    toggle.textContent=t(toggle.dataset.i18n);
    host.classList.toggle("film",film.visible);
    if(film.visible){
      camera.position.set(0,1.52,4.6);
      controls.target.set(0,1.04,0);
      camera.lookAt(controls.target);
      resize();
    }
  }
  toggle.onclick=()=>{free=!free;show()};
  return {
    resize,
    setPlace(value){
      name=value;
      original=scene.background;
      show();
      if(!["metro","calle"].includes(value)||plates.has(value))return;
      new THREE.TextureLoader().load("img/anime-"+value+".jpg",texture=>{
        texture.colorSpace=THREE.SRGBColorSpace;
        if(plates.has(value)){texture.dispose();return}
        plates.set(value,texture);
        if(name===value)show();
      });
    },
    render(dt,actors){
      if(!film.visible)return;
      benches.forEach((b,i)=>b.visible=actors[i].seated);
      if(!dt)return;
      for(let i=1;i<drops.length;i+=6){
        const dy=drops[i]<0?5:-dt*(2.5+i%7*.35);
        drops[i]+=dy;drops[i+3]+=dy;
      }
      geo.attributes.position.needsUpdate=true;
    }
  };
}
