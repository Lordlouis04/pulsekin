import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {studyMarkup,compatibleStudy} from '../web/js/world/alerts-study.js';

const load=name=>JSON.parse(readFileSync(new URL('../web/data/'+name+'.json',import.meta.url),'utf8'));
const v1=load('resultados'),s=load('avisos');

test('El experimento de alertas solo muestra una cohorte compatible y cifras coherentes',()=>{
  assert.ok(compatibleStudy(s,v1));
  assert.ok(!compatibleStudy(null,v1));
  assert.ok(!compatibleStudy({...s,sourceHash:'otro'},v1));
  assert.ok(!compatibleStudy({...s,people:s.people-1},v1));
  for (const patch of [{fa_h:10},{sensitivity:3},{ci95:[1,0]},{lead_median_s:12},{detected:1000}]){
    const bad=structuredClone(s);
    Object.assign(bad.results.C.change[4],patch);
    assert.ok(!compatibleStudy(bad,v1));
  }
});

test('El panel muestra el recuento y la carga real para cada perfil, estrategia y objetivo',()=>{
  for(const [profile,k] of [...'ABCD'].entries())for(const policy of ['level','blend','change']){
    for(const rate of [1,2,4]){
      const html=studyMarkup(s,{profile,policy,rate});
      const a=s.results[k][policy][rate];
      assert.ok(html.includes(`${a.detected} de ${s.episodes} episodios`));
      assert.ok(html.includes(`${a.false_alarms} avisos falsos`));
      assert.equal(html.match(/class="hit"/g)?.length??0,a.detected);
      assert.ok(!/undefined|NaN|Infinity|<script/.test(html));
    }
  }
});

test('El archivo público contiene únicamente agregados',()=>{
  assert.deepEqual(Object.keys(s).sort(),['episodes','horizon','hours','lead','people','quiet',
    'results','schema','seeds','sourceHash','windows']);
  assert.doesNotMatch(JSON.stringify(s),/T[0-9]{3}|"id"|"tts"|"t_syncope"|@/);
});
