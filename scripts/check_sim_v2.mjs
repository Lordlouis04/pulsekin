import {session,scenario} from '../web/js/v2.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const m=JSON.parse(fs.readFileSync('web/js/model_v2.json'));
const [x,starts,s,e,a,o]=JSON.parse(fs.readFileSync('ml_v2/data/research/v2check.json'));
let step;
for(let i=0;i<x.length;i++){
 if(starts.includes(i))step=session(m);
 const r=step(x[i]);
 assert(Math.abs(s[i]-r.score)<1e-10 && Math.abs(e[i]-r.estimate)<1e-10);
 assert.equal(r.active,a[i]);assert.equal(r.onset,o[i]);
}
console.log(x.length,starts.length,o.filter(Boolean).length);
for(const kind of ['rise','brief','stable']) assert.equal(scenario(m,kind).filter(r=>r.onset).length,kind==='rise'?1:0);

