// Run from CapstoneProject with node --test scripts/world.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../web/vendor/three/three.module.js';
import {stops,parks} from '../web/js/world/route.js';
import {network} from '../web/js/world/travel.js';
import {buildIsland} from '../web/js/world/island.js';
import {lights} from '../web/js/world/dusk.js';
import {readFileSync} from 'node:fs';
import {compatible,comparison,detailWidth} from '../web/js/world/observatory.js';
import {mapView,tracking,streetView,threshold,lensRig,blend,ease} from '../web/js/world/camera.js';
import {createInterior} from '../web/js/world/interiors.js';

// Only the lettering on the buildings needs a canvas. Geometry comes from Three.js.
function build(scene){
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  try{return buildIsland(scene)}
  finally{delete globalThis.document}
}
const scene=new T.Scene(), level=build(scene);
const plan=network(T,level.curves);

test('El corazón de la plaza se puede pulsar después de cada latido',()=>{
  const focus=streetView(stops[0],16/9,false);
  const camera=lensRig()(focus,16/9),ray=new T.Raycaster();
  for(const time of [0,.22,.48,1.42]){
    level.animateIsland(time,{x:0,z:8,angle:0,speed:0});
    ray.setFromCamera(new T.Vector2(focus.cx*2-1,1-focus.cy*2),camera);
    const hit=ray.intersectObjects(level.targets,false)[0];
    assert.equal(hit?.object.userData.landmark,stops[0]);
  }
});

test('La cámara conserva el punto de interés en el mapa, la calle y la entrada',()=>{
  const project=lensRig();
  for(const s of stops)for(const aspect of [16/9,4/3,390/844]){
    const street=streetView(s,aspect,aspect<1.16);
    const [x,z]=parks[s.i];
    const shots=[mapView(aspect),tracking({x,z},aspect,true),street,threshold(s,aspect)];
    for(const [j,shot] of shots.entries()){
      const camera=project(shot,aspect),focus=new T.Vector3(shot.x,shot.y,shot.z);
      const ndc=focus.clone().project(camera);
      assert(Math.abs((ndc.x+1)/2-shot.cx)<1e-6);
      assert(Math.abs((1-ndc.y)/2-shot.cy)<1e-6);
      assert(Math.abs(ndc.z)<1);
      assert(ndc.unproject(camera).distanceTo(focus)<1e-6);
      if(!j)continue;
      const from=shots[j-1];
      assert.deepEqual(blend(from,shot,ease(-.1)),from);
      assert.deepEqual(blend(from,shot,ease(1.1)),shot);
      for(let k=1;k<24;k++){
        const view=blend(from,shot,ease(k/24)),cam=project(view,aspect);
        assert(cam.projectionMatrix.elements.every(Number.isFinite));
        assert(cam.position.y>0);
      }
    }
  }
  const map=mapView(1);
  const mid=blend({...map,yaw:3.1},{...map,yaw:-3.1},.5);
  assert(Math.abs(mid.yaw-Math.PI)<1e-6);
});

test('Las seis escenas se pueden girar y liberar sin dejar geometrías ni texturas',()=>{
  const noop=()=>{};
  const ctx={fillRect:noop,fillText:noop,save:noop,restore:noop,translate:noop,rotate:noop,
    createLinearGradient:()=>({addColorStop:noop}),beginPath:noop,lineTo:noop,stroke:noop};
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try{
    for(const s of stops){
      const stage=createInterior(s.i,s.i%2);
      const live=new Set(),positions=[];
      const renderer={shadowMap:{},render(scene,camera){
        positions.push(camera.position.clone());
        assert(camera.projectionMatrix.elements.every(Number.isFinite));
        scene.traverse(o=>{
          if(!o.isMesh)return;
          for(const resource of [o.geometry,o.material,o.material.map,o.isInstancedMesh&&o]){
            if(!resource||live.has(resource))continue;
            live.add(resource);
            resource.addEventListener('dispose',()=>live.delete(resource));
          }
        });
      }};
      stage.render(renderer,16/9,0);
      assert(renderer.shadowMap.needsUpdate);
      renderer.shadowMap.needsUpdate=false;
      stage.render(renderer,16/9,1);
      stage.turn(300,-120,.01);
      stage.render(renderer,390/844,1);
      assert(!renderer.shadowMap.needsUpdate);
      assert(positions[0].distanceTo(positions[1])>1);
      assert(positions[1].distanceTo(positions[2])>1);
      assert(live.size>0);
      stage.dispose();
      assert.equal(live.size,0,s.title);
    }
  }finally{delete globalThis.document}
});

test('El recorrido reparte los 15 minutos entre las seis paradas',()=>{
  assert.equal(stops.length,6);
  assert.equal(stops.reduce((sum,s)=>sum+s.seconds,0),900);
  assert.equal(parks.length,stops.length);
});

for(const from of stops){
  test('Trayectos desde '+from.title,()=>{
    const [x,z]=parks[from.i];
    for(const to of stops){
      const trip=plan({x,z},to.i);
      if(from===to){assert.equal(trip,null);continue}
      assert(trip.duration>0&&trip.duration<=4.5);
      const end=trip.pose(1);
      const [a,b]=parks[to.i];
      assert(Math.hypot(end.x-a,end.z-b)<1e-5);
      assert.equal(end.speed,0);
      for(let i=0;i<=200;i++){
        const p=trip.pose(i/200);
        assert(Number.isFinite(p.angle));
        assert(Math.hypot(p.x/43,p.z/31)<=.845,'Fuera de la isla en ruta a '+to.title);
        for(const [cx,cz,r] of level.barriers){
          assert(Math.hypot(p.x-cx,p.z-cz)>r+1.23,'Obstáculo en ruta a '+to.title+' en la muestra '+i);
        }
      }
    }
  });
}

test('El anochecer se puede deshacer',()=>{
  const lighting=lights(scene,new T.HemisphereLight(),new T.DirectionalLight(),level);
  for(const amount of [0,.5,1,0]){
    lighting(1,amount);
    assert.equal(level.water.uniforms.dusk.value,amount);
    assert.equal(level.windows.emissiveIntensity,amount);
  }
});

const readData=name=>JSON.parse(readFileSync(new URL('../web/data/'+name+'.json',import.meta.url),'utf8'));
test('Las 12 curvas concuerdan con los resultados y solo contienen agregados',()=>{
  const data=readData('resultados'),roc=readData('roc');
  assert.deepEqual(Object.keys(roc).sort(),['curves','schema','sourceHash']);
  assert.equal(Object.keys(roc.curves).length,12);
  assert(compatible(roc,data));
  for(const curve of Object.values(roc.curves)){
    assert.deepEqual(Object.keys(curve).sort(),['auc','points','tpr']);
    assert.deepEqual(Object.keys(curve.points),['1','2','4']);
    for(const point of Object.values(curve.points))assert.deepEqual(Object.keys(point).sort(),['cut','fpr','tpr']);
  }
});

test('Los 36 umbrales cambian los avisos y el punto ROC sin alterar el área',()=>{
  const data=readData('resultados'),{curves}=readData('roc');
  for(const h of [60,120,300]){
    const groups=[1,2,4].map(limit=>comparison(data,curves,h,limit));
    for(const [i,key] of Array.from('ABCD').entries()){
      const id=h+'/'+key;
      const series=groups.map(g=>g[i]);
      assert.equal(new Set(series.map(r=>r.auc)).size,1);
      for(const [j,limit] of [1,2,4].entries()){
        const {point,alarm,auc}=series[j];
        assert.equal(auc,curves[id].auc);
        assert.deepEqual(point,curves[id].points[limit]);
        assert.deepEqual(alarm,data.watch.rows[id][limit]);
        assert(alarm.fa<=limit);
        if(j>0){
          const previous=series[j-1];
          assert(point.cut<=previous.point.cut);
          assert(point.fpr>=previous.point.fpr&&point.tpr>=previous.point.tpr);
          assert(alarm.sens>=previous.alarm.sens);
        }
      }
    }
  }
});

test('La escala de detalle incluye todos los puntos y se adapta a informes nuevos',()=>{
  const {curves}=readData('roc');
  for(const h of [60,120,300]){
    const lines=Array.from('ABCD',k=>curves[h+'/'+k]);
    const width=detailWidth(lines);
    for(const line of lines)for(const p of Object.values(line.points))assert(p.fpr<=width);
    for(const line of lines)for(const p of Object.values(line.points))p.fpr=0.11;
    assert.equal(detailWidth(lines),0.2);
    lines[3].points[4].fpr=0.912;
    assert.equal(detailWidth(lines),1);
  }
});

test('Con curvas antiguas o puntos incoherentes siguen disponibles las cifras de avisos',()=>{
  const data=readData('resultados'),roc=readData('roc');
  assert(!compatible({...roc,schema:1},data));
  const points=roc.curves['120/B'].points;
  for(const bad of [{cut:null},{fpr:2},{tpr:-1},{tpr:1,fpr:0},{cut:0}]){
    const saved=points[2];
    points[2]={...saved,...bad};
    assert(!compatible(roc,data));
    points[2]=saved;
  }
  delete points[2];
  assert(!compatible(roc,data));
  const fallback=comparison(data,undefined,120,4)[1];
  assert.equal(fallback.point,undefined);
  assert.equal(fallback.alarm.sens,data.watch.rows['120/B'][4].sens);
});

test('El minibús recibe las sombras sin invalidar las de la isla',()=>{
  let parts=0,instances=0;
  level.bus.traverse(obj=>{
    if(!obj.isMesh)return;
    ++parts;
    if(obj.isInstancedMesh)instances+=obj.count;
    assert.equal(obj.castShadow,false);
  });
  assert(instances>=15);
  assert(parts<=14);
  const limbs=level.bus.children.find(o=>o.isInstancedMesh);
  const rest=limbs.instanceMatrix.array.slice();
  level.stride(3,.12);
  assert.notDeepEqual(limbs.instanceMatrix.array,rest);
  level.stride(0,.1);
  assert.deepEqual(limbs.instanceMatrix.array,rest);
});

test('El Observatorio oculta curvas ausentes, de otro informe o incoherentes',()=>{
  const data=readData('resultados'),roc=readData('roc');
  assert(!compatible(null,data));
  assert(!compatible({...roc,sourceHash:'otro'},data));
  const line=roc.curves['120/B'];
  line.tpr[100]=2;
  assert(!compatible(roc,data));
  line.tpr=Array.from({length:201},(_,i)=>i/200);
  assert(!compatible(roc,data));
  delete roc.curves['120/B'];
  assert(!compatible(roc,data));
});

// Separating axes of the two chassis in the horizontal plane.
function parkedClear(car,bus){
  const axes=a=>[[Math.cos(a),-Math.sin(a)],[Math.sin(a),Math.cos(a)]];
  const a=axes(bus.angle),b=axes(car.rotation.y);
  return [...a,...b].some(([x,z])=>{
    const dot=([vx,vz])=>Math.abs(vx*x+vz*z);
    const gap=Math.abs((car.position.x-bus.x)*x+(car.position.z-bus.z)*z);
    return gap>dot(a[0])+1.8*dot(a[1])+.65*dot(b[0])+1.15*dot(b[1]);
  });
}

test('El tráfico deja libres las seis paradas y respeta a peatones y farolas',()=>{
  const point=new T.Vector3();
  assert.equal(level.vehicles.length,4);
  assert.equal(level.walkers.length,7);
  for(const [x,z,angle] of parks){
    const bus={x,z,angle};
    // A lap takes just under 54 seconds. Sample on both sides of the wrap.
    for(let i=0;i<700;i++){
      level.animateIsland(i*.08,bus);
      for(const car of level.vehicles){
        assert(parkedClear(car,bus),'Minibús en '+x+', '+z+' · muestra '+i);
        const clear=radius=>{
          car.worldToLocal(point);
          return Math.hypot(Math.max(0,Math.abs(point.x)-.65),Math.max(0,Math.abs(point.z)-1.15))>radius;
        };
        for(const [a,b] of level.lamps){
          point.set(a,0,b);
          assert(clear(.23),'Farola');
        }
        for(const person of level.walkers){
          person.getWorldPosition(point);
          assert(clear(.43),'Peatón');
        }
      }
    }
  }
});

test('La pausa mantiene las posiciones y la animación se reanuda sin recrear geometrías',()=>{
  const bus={x:0,z:8,angle:0};
  const meshes=scene.children.filter(m=>m.isInstancedMesh);
  const sample=time=>{
    level.animateIsland(time,bus);
    return meshes.flatMap(m=>Array.from(m.instanceMatrix.array));
  };
  const initial=sample(0),later=sample(2);
  assert(initial.every(Number.isFinite)&&later.every(Number.isFinite));
  assert.notDeepEqual(initial,later);
  assert.deepEqual(sample(2),later);
  assert.deepEqual(scene.children.filter(m=>m.isInstancedMesh),meshes);
});
