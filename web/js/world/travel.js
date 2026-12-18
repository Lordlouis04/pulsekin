import {road,boulevard,parks} from './route.js';

// Use the same centre lines for paving, navigation and the map.
export function streets(T){
  const curve=(path,loop)=>new T.CatmullRomCurve3(path.map(([x,z])=>new T.Vector3(x,0,z)),loop);
  return [curve(road,true),curve(boulevard,false)];
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const nearest=(nodes,p)=>nodes.reduce((a,b)=>distance(a,p)<distance(b,p)?a:b);
function connect(a,b){
  a.links.push(b);
  b.links.push(a);
}

export function network(T,curves){
  const [ring,avenue]=curves.map(c=>c.getSpacedPoints(Math.ceil(c.getLength()*3))
    .map(({x,z})=>({x,z,links:[]})));
  ring.pop();
  connect(ring.at(-1),ring[0]);
  for(const path of [ring,avenue]){
    path.slice(1).forEach((b,i)=>connect(path[i],b));
  }
  for(const end of [avenue[0],avenue.at(-1)])connect(end,nearest(ring,end));
  const nodes=ring.concat(avenue);

  function shortest(start,end){
    const costs=new Map([[start,0]]), previous=new Map(), queue=new Set([start]);
    while(queue.size){
      const current=[...queue].reduce((a,b)=>costs.get(a)<costs.get(b)?a:b);
      if(current===end)break;
      queue.delete(current);
      for(const next of current.links){
        const cost=costs.get(current)+distance(current,next);
        if(cost>=(costs.get(next)??Infinity))continue;
        costs.set(next,cost);
        previous.set(next,current);
        queue.add(next);
      }
    }
    const result=[];
    for(let n=end;n;n=previous.get(n))result.push(n);
    return result.reverse();
  }

  return (bus,index)=>{
    const [x,z]=parks[index], end={x,z}, start=nearest(nodes,bus);
    // Off-road, avoid steering through houses to get back to the circuit.
    if(distance(start,bus)>2.15||distance(bus,end)<1)return null;
    const points=[new T.Vector3(bus.x,0,bus.z)];
    for(const n of shortest(start,nearest(nodes,end))){
      if(distance(n,points.at(-1))>1.3&&distance(n,end)>1)points.push(new T.Vector3(n.x,0,n.z));
    }
    points.push(new T.Vector3(x,0,z));
    const curve=new T.CatmullRomCurve3(points);
    const length=curve.getLength(), duration=Math.min(4.5,1.15+length/20);
    const trace=curve.getSpacedPoints(90);
    function pose(t){
      // Ease into and out of each stop, looking ahead through tight turns.
      const u=t*t*(3-2*t);
      const p=curve.getPointAt(u);
      const a=curve.getPointAt(Math.max(0,u-1.1/length));
      const b=curve.getPointAt(Math.min(1,u+1.1/length));
      const direction=Math.atan2(b.x-a.x,b.z-a.z);
      const delta=parks[index][2]-direction;
      const align=.5*Math.atan2(Math.sin(2*delta),Math.cos(2*delta));
      const angle=direction+align*(1-T.MathUtils.smoothstep((1-u)*length,0,1.8));
      return {x:p.x,z:p.z,angle,speed:length*6*t*(1-t)/duration};
    }
    return {duration,trace,pose};
  };
}
