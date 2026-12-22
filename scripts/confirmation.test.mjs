import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {comparisonRows,compatibleConfirmation,confirmationMarkup} from '../web/js/world/confirmation.js';
import {parseTicket} from '../web/js/world/transfer.js';

const read=file=>readFileSync(new URL('../web/data/'+file+'.json',import.meta.url),'utf8');
const text=read('avisos'),s=JSON.parse(text),d=JSON.parse(read('confirmacion'));

test('Los filtros solo se muestran con el informe correcto, incluidos los saltos de línea de Windows',async()=>{
  assert.equal(await compatibleConfirmation(d,s,text),true);
  assert.equal(await compatibleConfirmation(d,s,text.replace(/\r?\n/g,'\r\n')),true);
  assert.equal(await compatibleConfirmation(d,s,text+' '),false);
  assert.equal(await compatibleConfirmation(null,s,text),false);
  assert.equal(await compatibleConfirmation({...d,hours:0},s,text),false);
  for(const field of [{checks:[]},{paired:null},{negatives_alerted:999},{detected:-1},{lead_median_s:5}]){
    const bad=structuredClone(d);
    Object.assign(bad.rows[4].supported,field);
    assert.equal(await compatibleConfirmation(bad,s,text),false);
  }
  assert.doesNotMatch(JSON.stringify(d),/T[0-9]{3}|"id"|"tts"|"t_syncope"|@/);
});

test('Cada fila compara el mismo perfil y distingue la referencia de las diez repeticiones',()=>{
  for(const budget of [1,2,3,4]){
    const row=d.rows[budget];
    if(budget!==3){
      const base=s.results.C.change[budget];
      assert.equal(row.v2.false_alarms,base.false_alarms);
      assert.equal(row.v2.detected,base.detected);
    }
    const original=comparisonRows(d,budget,false),avg=comparisonRows(d,budget,true);
    for(const [i,name] of ['v2','sustained','supported'].entries()){
      const a=row[name];
      assert.deepEqual(original[i],[a.detected,a.false_alarms,a.negatives_alerted]);
      assert.equal(a.paired.lost-a.paired.gained,row.v2.detected-a.detected);
      assert.equal(a.timing['0'],a.detected);
      for(const col of [0,1,2]){
        assert.equal(avg[i][col],a.checks.map(q=>q[col]).reduce((x,y)=>x+y)/10);
      }
    }
    for(const repeated of [false,true]){
      const html=confirmationMarkup(d,{budget,repeated});
      assert.ok(html.includes(`data-budget="${budget}" aria-pressed="true"`));
      assert.ok(html.includes(`data-repeat="${+repeated}" aria-pressed="true"`));
      assert.doesNotMatch(html,/undefined|NaN|Infinity|<script/);
    }
  }
});

test('El viaje al Metro conserva ambas selecciones sin guardar información individual',()=>{
  const filters={view:'confirmation',profile:1,h:120,limit:2,budget:3,repeated:true};
  const parse=extra=>parseTicket(JSON.stringify({version:1,mode:'free',running:false,elapsed:0,
    savedAt:Date.now(),stop:4,filters:{...filters,...extra}}));
  assert.deepEqual(parse({private:'omit'}).filters,filters);
  assert.equal(parse({budget:5}),null);
  assert.equal(parse({repeated:1}),null);
});

test('presenta el estudio inicial y v2 con las cifras de sus informes',async()=>{
  const {headlines}=await import('../web/js/world/observatory.js');
  const report=JSON.parse(read('resultados'));
  const {first,final}=headlines(report,d);
  assert.deepEqual([first.hits,first.n,first.fa,first.lead],[21,42,3.97,179]);
  assert.deepEqual([final.hits,final.n,final.fa.toFixed(2),final.lead],[30,42,'2.45',146]);
  assert.equal((100*final.mean).toFixed(1),'63.6');
  assert.equal(headlines(report,null).final,null);
});

test('v2 tiene vistas propias que coinciden con sus informes',async()=>{
  const {compatibleV2,v2Rows}=await import('../web/js/world/v2-views.js');
  const v2=JSON.parse(read('v2')),alerts=JSON.parse(read('avisos'));
  assert(compatibleV2(v2,alerts,d));
  assert(!compatibleV2({...v2,sourceHash:'x'},alerts,d));
  assert(!compatibleV2({...v2,before:[1,2,3]},alerts,d));
  assert(!compatibleV2({...v2,cloud:{...v2.cloud,missing:v2.cloud.missing+1}},alerts,d));
  const c=v2Rows(v2,alerts,4,120)[2];
  assert.equal(v2Rows(v2,alerts,4,300)[2].alarm.sens,c.alarm.sens);
  assert.deepEqual([c.n,c.auc,Math.round(c.alarm.sens*42),c.alarm.fa.toFixed(2)],[155,.758,30,'3.34']);
  for(const view of ['intervals2','roc2','table2','map2']){
    const filters={view,profile:2,h:300,limit:4,...(view==='map2'?{cloud:{kind:'risk',h:60,only:true}}:{})};
    assert.deepEqual(parseTicket(JSON.stringify({version:1,mode:'free',running:false,elapsed:0,savedAt:Date.now(),stop:4,filters})).filters,filters);
  }
});
