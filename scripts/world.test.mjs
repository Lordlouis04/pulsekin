// Run from CapstoneProject with node --test scripts/world.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../web/vendor/three/three.module.js';
import {stops,parks} from '../web/js/world/route.js';
import {network} from '../web/js/world/travel.js';
import {buildIsland} from '../web/js/world/island.js';
import {lights} from '../web/js/world/dusk.js';
import {readFileSync} from 'node:fs';
import {compatible} from '../web/js/world/observatory.js';

// Only the lettering on the buildings needs a canvas. Geometry comes from Three.js.
function build(scene){
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
  try{return buildIsland(scene)}
  finally{delete globalThis.document}
}
const scene=new T.Scene(), level=build(scene);
const plan=network(T,level.curves);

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
    assert.deepEqual(Object.keys(curve).sort(),['auc','tpr']);
  }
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
