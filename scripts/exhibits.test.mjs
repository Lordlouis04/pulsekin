import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compatibleScatter} from '../web/js/world/scatter.js';
import {parseTicket} from '../web/js/world/transfer.js';
import {replay} from '../web/js/world/pipeline.js';
import {makeRisk} from '../web/js/model.js';
import {LevelEngine,WINDOW} from '../web/js/levels.js';

const read=file=>JSON.parse(readFileSync(new URL('../web/'+file,import.meta.url)));
const report=read('data/resultados.json'),cloud=read('data/dispersion.json');

test('Dispersión solo publica celdas del informe actual y recuentos anidados',()=>{
  assert.equal(compatibleScatter(cloud,report),true);
  assert.deepEqual(Object.keys(cloud).sort(),['bounds','grid','missing','report','schema','signals','tsne']);
  const sums=k=>[3,4,5].map(i=>cloud[k].reduce((s,c)=>s+c[i],0));
  const all=sums('tsne');
  sums('signals').forEach((n,i)=>assert.ok(n<=all[i]&&all[i]-n<=cloud.missing));
  for(const partial of [{report:'anterior'},{tsne:null},{grid:0},{missing:-1},{signals:[]}]){
    assert.equal(compatibleScatter({...cloud,...partial},report),false);
  }
  for(const cell of [[0,0,1,1,0,1],[0,0,1,0,0,2],[0,0,1,0,0,1,'id'],cloud.tsne[1]]){
    assert.equal(compatibleScatter({...cloud,tsne:[cell,...cloud.tsne.slice(1)]},report),false);
  }
});

test('El viaje del Metro solo conserva las opciones públicas de la dispersión',()=>{
  const now=Date.now();
  function ticket(cloud){
    return parseTicket(JSON.stringify({version:1,stop:4,savedAt:now,elapsed:0,mode:'free',running:false,
      filters:{h:120,limit:2,profile:1,view:'scatter',cloud}}),now);
  }
  for(const kind of ['tsne','signals'])for(const h of [60,120,300]){
    const choice={kind,h,only:true};
    assert.deepEqual(ticket({...choice,signals:[1,2]}).filters.cloud,choice);
  }
  assert.equal(ticket({kind:'tsne',h:23,only:false}),null);
  assert.equal(ticket(null),null);
});

test('La infografía reproduce el mismo comienzo y dos decisiones distintas sin usar la API',()=>{
  const spec=read('js/model_v0.json'),model={risk:makeRisk(spec),spec};
  const a=replay(model,false),b=replay(model,true);
  const first=a.steps[0].t;
  assert.equal(a.steps[0].level,1);
  assert.deepEqual(a.frames.slice(0,first),b.frames.slice(0,first));
  assert.ok(a.steps.some(s=>s.level===3));
  assert.ok(!b.steps.some(s=>s.level>1));
  assert.equal(a.frames[234].level,2);
  assert.equal(b.frames[234].level,0);
});

test('Los intervalos explicados en el Metro corresponden al motor',()=>{
  assert.equal(WINDOW,5);
  const engine=new LevelEngine({risk:f=>f});
  const run=(t,p,p2=0,m=0)=>engine.update(t,{p,p2},m);
  assert.equal(engine.callCooldown,300);
  run(0,1);assert.equal(engine.level,0);
  run(5,1);assert.equal(engine.level,1);
  for(let t=10;t<=60;t+=5)run(t,1);
  assert.equal(engine.level,1);
  run(65,1);assert.equal(engine.level,2);
  for(let t=70;t<=90;t+=5)run(t,0);
  assert.equal(engine.level,2);
  run(95,0);assert.equal(engine.level,1);
  engine.reset();run(0,0,1);run(5,0,1);assert.equal(engine.level,0);
  run(10,0,1);assert.equal(engine.level,2);
  engine.reset();run(0,0,0,2);
  for(let t=1;t<=9;t++)run(t,0);
  assert.equal(engine.countdown,null);
  assert.equal(run(10,0)[0].seconds,10);
  for(let t=11;t<=19;t++)run(t,0);
  assert.equal(engine.level,0);
  run(20,0);assert.equal(engine.level,3);
  engine.reset();run(0,0,0,2);run(10,0);run(13,0,0,.4);run(20,0);
  assert.equal(engine.level,0);
});
