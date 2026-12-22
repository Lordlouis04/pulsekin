import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {saveTicket,readTicket,parseTicket,elapsedAt} from '../web/js/world/transfer.js';
import {AndreaSource} from '../web/js/band/andrea.js';
import {WATCHES} from '../web/js/band/watches.js';

const start=1_800_000_000_000;
const ticket={version:1,stop:4,mode:'timed',elapsed:540_000,running:true,savedAt:start,
  filters:{h:300,limit:4,profile:2,view:'table'},instant:true,night:true,paused:false};
const parse=t=>parseTicket(JSON.stringify(t),start+1000);

test('El tiempo de exposición sigue durante la demo salvo pausa explícita',()=>{
  assert.deepEqual(parse(ticket),ticket);
  assert.equal(elapsedAt(ticket,start+150_000),690_000);
  assert.equal(elapsedAt({...ticket,running:false},start+150_000),540_000);
  assert.equal(parse({...ticket,mode:'free',elapsed:0,running:false}).mode,'free');
});

test('El regreso conserva los filtros y descarta campos ajenos a la exposición',()=>{
  for(const view of ['intervals','table','roc'])for(const limit of [1,2,4])for(const h of [60,120,300]){
    const filters={view,limit,h,profile:3};
    const out=parse({...ticket,filters:{...filters,other:'omit'},trace:[75,74],source:'demo'});
    assert.deepEqual(out,{...ticket,filters});
  }
});

test('Una sesión dañada, caducada o con filtros imposibles se descarta',()=>{
  for(const invalid of [{version:0},{stop:3},{running:'yes'},{mode:'free'},{savedAt:start+2000},
    {savedAt:start-4*3600*1000},{elapsed:-1},{filters:null},{filters:{...ticket.filters,view:'other'}},
    {filters:{...ticket.filters,h:360}},{filters:{...ticket.filters,profile:8}},{filters:{...ticket.filters,limit:10}}]){
    assert.equal(parse({...ticket,...invalid}),null);
  }
  assert.equal(parseTicket('{'),null);
});

test('Volver consume la sesión una sola vez, incluso si se recarga la página',()=>{
  const map=new Map();
  globalThis.sessionStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  try{
    const t={...ticket,savedAt:Date.now()};
    assert(saveTicket(t));
    assert.deepEqual(readTicket(),t);
    assert.deepEqual(readTicket(true),t);
    assert.equal(readTicket(true),null);
  }finally{delete globalThis.sessionStorage}
});

test('Andrea puede pasar de reloj a CSV o demo sin lecturas durante 15 s, incluso en pausa',()=>{
  assert.equal(WATCHES.length,6);
  const a=new AndreaSource();
  assert.equal(a.mode,'demo');
  const csv=['t_s,hr,steps,mark',...Array.from({length:6},(_,i)=>[i,71+i,i,'sentada'].join(','))].join('\n');
  assert.equal(a.loadRecording(csv,'prueba.csv'),6);
  assert.equal(a.step(1).hr,72);
  a.mode='band';a.live.hr=85;a.live.at=performance.now();
  assert.equal(a.step(1).hr,85);
  a.live.at-=16000;a.checkSignal();
  assert.equal(a.mode,'replay');
  a.replay=null;a.mode='band';a.checkSignal();
  assert.equal(a.mode,'demo');
});

test('La portada no carga el simulador ni sus avatares al explorar',()=>{
  const html=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
  assert.match(html('index.html'),/js\/world\/main\.js/);
  assert.doesNotMatch(html('index.html'),/src="js\/main.js"|<iframe|\.glb/);
  assert.doesNotMatch(html('js/world/panels.js'),/<iframe/);
  assert.match(html('simulador.html'),/src="js\/main.js"/);
});

test('El ensayo bloquea llamadas y SMS aunque el formulario se restaure marcado',async t=>{
  const storage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null}});
  const field={addEventListener(){},checked:true,value:'test',classList:{remove(){}}};
  globalThis.document={querySelector:()=>field};
  t.after(()=>{
    delete globalThis.document;
    if(storage)Object.defineProperty(globalThis,'localStorage',storage);
    else delete globalThis.localStorage;
  });
  const request=t.mock.method(globalThis,'fetch',async()=>{throw Error('Petición inesperada')});
  const {Alerts}=await import('../web/js/alerts.js');
  const alerts=new Alerts({practice:true});
  assert.equal(alerts.real,false);
  for(const kind of ['call','sms']){
    const result=await alerts.api({kind,place:'metro'});
    assert.equal(result.ok,false);
  }
  assert.equal(request.mock.callCount(),0);

  await t.test('Reiniciar invalida un SMS pendiente y su fallo no repite la llamada',async()=>{
    const normal=new Alerts({practice:false});
    assert.equal(normal.real,true);
    let finish;
    normal.api=()=>new Promise(resolve=>{finish=resolve});
    normal.log=()=>{};
    const call=t.mock.method(normal,'call',()=>{});
    const pending=normal.notifyCaregiverFaint('metro');
    normal.reset();
    finish({ok:false});
    await pending;
    assert.equal(call.mock.callCount(),0);
  });

  await t.test('El desmayo hace una llamada y manda un SMS, sin duplicar la llamada si el SMS falla',async()=>{
    const app={practice:false,place:'metro',witness:{start(){},guided:true},urgent(){}};
    const alerts=new Alerts(app),sent=[];
    alerts.api=async body=>{sent.push(body.kind+body.level);return {ok:false,error:'x'}};
    for(const name of ['log','showBanner','startAlarm','simPhone'])alerts[name]=()=>{};
    alerts.on({type:'alarm'});
    await new Promise(r=>setTimeout(r,20));
    assert.deepEqual(sent.sort(),['call3','sms3']);
  });
});
