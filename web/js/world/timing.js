import {stops,clock} from './route.js';

export const target=stops.reduce((s,p)=>s+p.seconds,0);
export const limit=20*60;
export const phase=ms=>ms>=limit*1000?'limit':ms>=target*1000?'margin':'talk';
export const remaining=ms=>clock(Math.ceil(Math.abs(ms)/1000));
// Carry fractions across chapters, so the displayed rows add up to the total.
export function splitSeconds(splits){
  let total=0;
  return splits.map(ms=>{
    const before=Math.floor(total/1000);
    total+=ms;
    return Math.floor(total/1000)-before;
  });
}
export function budget(ms){
  const seconds=ms/1000;
  if(seconds>=limit)return seconds===limit?'Límite de 20 min':'Exceso de '+clock(seconds-limit);
  if(seconds>=target)return remaining(limit*1000-ms)+' hasta el límite';
  return remaining(target*1000-ms)+' hasta el objetivo';
}

// Monotonic time on the island. Split a visit only on an explicit destination
// change, never as the bus drives past a building or a time slot expires.
export class Rehearsal {
  constructor(now=()=>performance.now()){
    this.now=now;
    this.active=false;
    this.visit=0;
    this.since=null;
    this.saved=0;
    this.splits=stops.map(()=>0);
  }
  begin(i=0,prior=null){
    this.active=true;
    this.visit=i;
    this.saved=prior?.elapsed??0;
    this.splits=prior?.splits?.slice()??stops.map(()=>0);
    this.since=prior&&!prior.running?null:this.now();
  }
  snapshot(at=this.now()){
    const running=this.since!==null;
    const delta=running?Math.max(0,at-this.since):0;
    const splits=this.splits.slice();
    splits[this.visit]+=delta;
    return {elapsed:this.saved+delta,running,splits};
  }
  settle(next,running){
    const at=this.now(),{elapsed,splits}=this.snapshot(at);
    this.saved=elapsed;
    this.splits=splits;
    this.visit=next;
    this.since=running?at:null;
  }
  arrive(i){
    if(this.active&&this.visit!==i)this.settle(i,this.since!==null);
  }
  toggle(){
    if(this.active)this.settle(this.visit,this.since===null);
  }
  finish(){
    this.settle(this.visit,false);
    this.active=false;
    return this.snapshot();
  }
}
