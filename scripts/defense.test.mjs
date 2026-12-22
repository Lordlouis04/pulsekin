import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stops} from '../web/js/world/route.js';
import {Rehearsal,budget,phase,splitSeconds,target} from '../web/js/world/timing.js';
import {metroAt,parseTicket} from '../web/js/world/transfer.js';
import {material} from '../web/js/world/defense.js';
import {closingView,lensRig} from '../web/js/world/camera.js';
import {Vector3} from '../web/vendor/three/three.module.js';

const savedAt=1_800_000_000_000;
const makeTicket=props=>({version:1,mode:'timed',stop:4,savedAt,
  filters:{h:120,view:'intervals',limit:2,profile:1},...props});
const parse=t=>parseTicket(JSON.stringify(t),savedAt+1000);

test('Un pase completo de 15 min mantiene los seis parciales al pasar por el Metro',()=>{
  let t=0;
  let run=new Rehearsal(()=>t);
  run.begin();
  for(const s of stops){
    run.arrive(s.i);
    if(s.i===4){
      const there=parse(makeTicket(run.snapshot()));
      const paused={...metroAt(there,savedAt+40_000),running:false};
      const resumed={...metroAt(paused,savedAt+70_000),running:true};
      const back=metroAt(resumed,savedAt+270_000);
      assert.equal(back.splits[4],240_000);
      t=0;
      run=new Rehearsal(()=>t);
      run.begin(4,back);
    }else t+=s.seconds*1000;
  }
  const done=run.finish();
  assert.equal(done.elapsed,900_000);
  assert.deepEqual(done.splits,stops.map(s=>s.seconds*1000));
  t+=70_000;run.arrive(2);run.toggle();
  assert.deepEqual(run.snapshot(),done);
  const review=parse(makeTicket({...done,mode:'review'}));
  assert.equal(metroAt(review,savedAt+99_000).elapsed,done.elapsed);
  run.begin();
  assert.deepEqual(run.snapshot().splits,[0,0,0,0,0,0]);
});

test('Saltar, retroceder y consultar una ficha en pausa solo suma los tramos activos',()=>{
  let t=0;
  const run=new Rehearsal(()=>t);
  run.begin();t+=740;run.arrive(3);
  t+=630;run.toggle();run.arrive(2);
  t+=9000;run.toggle();t+=330;run.arrive(0);t+=470;
  const result=run.finish();
  assert.equal(result.elapsed,2170);
  assert.deepEqual(result.splits,[1210,0,330,630,0,0]);
  assert.equal(splitSeconds(result.splits).reduce((a,b)=>a+b),2);
});

test('El objetivo y el máximo cambian el aviso, sin detener la defensa ni adelantar el Faro',()=>{
  let t=0;
  const run=new Rehearsal(()=>t);
  run.begin(3);
  assert.equal(target,900);
  assert.equal(phase(899999),'talk');
  assert.equal(phase(900000),'margin');
  assert.equal(budget(900000),'05:00 hasta el límite');
  assert.equal(phase(1200000),'limit');
  t=1234000;
  assert.equal(budget(t),'Exceso de 00:34');
  assert.equal(run.visit,3);
  assert.equal(run.snapshot().running,true);
});

test('La transferencia rechaza parciales negativos, sobrantes, no numéricos o cierres en marcha',()=>{
  const base=makeTicket({elapsed:1000,running:true});
  for(const splits of [[1000],['0',0,0,0,0,0],[-1,0,0,0,0,0],[1000,1,0,0,0,0],null]){
    assert.equal(parse({...base,splits}),null);
  }
  assert.equal(parse({...base,mode:'review',splits:[1000,0,0,0,0,0]}),null);
});

test('El guion y las respuestas siguen el informe cuando se sustituyen los resultados',()=>{
  const data=JSON.parse(readFileSync(new URL('../web/data/resultados.json',import.meta.url)));
  data.watch.rows['120/B'].auc=.654;
  data.watch.personas=82;
  const {notes,questions}=material(data);
  assert.equal(notes.length,6);
  assert.match(notes[2][0],/82 personas|82 tienen/);
  assert.match(notes[3][0],/65,4 %/);
  assert.match(questions.find(q=>q[3]==='ecg')[2],/65,4 %/);
  assert(questions.every(q=>stops[q[1]]));
  assert.match(material(null).notes[2][0],/Faltan/);
});

test('El plano de preguntas deja las seis paradas dentro del encuadre',()=>{
  for(const aspect of [390/844,1,4/3,16/9,2]){
    const camera=lensRig()(closingView(aspect),aspect);
    for(const s of stops){
      const p=new Vector3(s.x,3,s.z).project(camera);
      assert(Math.abs(p.x)<1&&Math.abs(p.y)<1);
      if(aspect<1.16)assert(p.y>-.12);
      else assert(p.x>-.36);
    }
  }
});
