import * as T from '../../vendor/three/three.module.js';

export function runner(){
  const root=new T.Group(), body=new T.Group(), limbs=[];
  root.add(body);
  const ball=new T.SphereGeometry(1,14,10), box=new T.BoxGeometry();
  const pieces=new Map([[ball,[]],[box,[]]]);
  function mesh(parent,g,color,x,y,z,w,h,d){
    const m=new T.Object3D();
    pieces.get(g).push({m,color});
    m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
  }
  function joint(parent,x,y,z){
    const j=new T.Group();j.position.set(x,y,z);parent.add(j);return j;
  }
  const skin='#b86b49',hair='#291b2e',top='#fa5034',dark='#172544',light='#fff9e6';
  mesh(body,ball,top,0,.36,0,.37,.53,.26);
  mesh(body,ball,dark,0,.02,0,.32,.2,.24);
  mesh(body,ball,skin,0,.99,.065,.285,.34,.28);
  mesh(body,ball,hair,0,1.14,-.01,.31,.26,.31);
  mesh(body,ball,hair,0,1.24,-.26,.17,.17,.17);
  mesh(body,ball,skin,0,.97,.335,.045,.045,.05);
  mesh(body,box,light,0,.54,-.248,.32,.05,.024);
  for(const s of [-1,1]){
    mesh(body,ball,hair,s*.106,1.028,.324,.023,.032,.018);
    const hip=joint(body,s*.16,0,0),knee=joint(hip,0,-.485,0);
    mesh(hip,ball,dark,0,-.21,0,.142,.32,.148);
    mesh(knee,ball,dark,0,-.21,0,.105,.29,.108);
    mesh(knee,ball,light,0,-.465,.074,.132,.105,.22);
    mesh(knee,box,top,0,-.51,.06,.22,.05,.34);
    const arm=joint(body,s*.375,.63,0),elbow=joint(arm,0,-.39,0);
    mesh(arm,ball,top,0,-.09,0,.145,.2,.15);
    mesh(arm,ball,skin,0,-.29,0,.096,.18,.1);
    mesh(elbow,ball,skin,0,-.19,0,.093,.26,.094);
    mesh(elbow,ball,skin,0,-.46,0,.097,.12,.1);
    if(s===1){
      mesh(elbow,box,dark,0,-.32,0,.238,.16,.22);
      mesh(elbow,box,'#27ffdc',.125,-.32,0,.025,.14,.17);

      mesh(elbow,box,dark,.142,-.32,0,.012,.026,.10);
    }
    limbs.push({s,hip,knee,arm,elbow});
  }
  const shadow=new T.Mesh(new T.CircleGeometry(.55,24),new T.MeshBasicMaterial({color:dark,opacity:.32,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.018;root.add(shadow);
  // Batch the articulated skeleton in local space, independent of map position.
  root.remove(body);
  const batches=[];
  for(const [shape,parts] of pieces){
    const batch=new T.InstancedMesh(shape,new T.MeshStandardMaterial({roughness:.7}),parts.length);
    batch.receiveShadow=true;
    batch.frustumCulled=false;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    parts.forEach(({color},i)=>batch.setColorAt(i,new T.Color(color)));
    root.add(batch);batches.push({batch,parts});
  }
  let phase=0,resting=false;
  function stride(speed,dt){
    if(resting && !speed)return;
    resting=!speed;
    const a=Math.min(1,Math.abs(speed)/2.6);
    phase+=dt*Math.sign(speed)*Math.min(12,Math.abs(speed)*3.3);
    body.position.y=1.05+a*(.045-.052*Math.cos(2*phase));
    body.rotation.x=.12*a;body.rotation.y=.12*a*Math.sin(phase);
    for(const {s,hip,knee,arm,elbow} of limbs){
      const swing=s*Math.sin(phase)*a;
      hip.rotation.x=-.69*swing-.19*a;
      knee.rotation.x=.09+a*(.22+1.12*Math.max(0,s*Math.cos(phase)));
      arm.rotation.x=.58*swing+.34*a;
      elbow.rotation.x=-.24-1.11*a;
    }
    body.updateMatrixWorld(true);
    for(const {batch,parts} of batches){
      parts.forEach(({m},i)=>batch.setMatrixAt(i,m.matrixWorld));
      batch.instanceMatrix.needsUpdate=true;
    }
  }
  stride(0,0);
  return {bus:root,stride};
}
