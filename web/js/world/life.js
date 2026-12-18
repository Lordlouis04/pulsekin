import * as T from '../../vendor/three/three.module.js';
import {stops} from './route.js';

const {sin,cos,PI}=Math,turn=PI*2;
const ink='#1c2a42',ivory='#fff6d8',coral='#f04d36',gold='#ffbd24';
const cube=new T.BoxGeometry(),round=new T.IcosahedronGeometry(1,1);
const tire=new T.CylinderGeometry(1,1,1,12);
const matte=new T.MeshStandardMaterial({roughness:.84,flatShading:true});
const shade=new T.MeshBasicMaterial({transparent:true,opacity:.26,depthWrite:false});
const bright=new T.MeshBasicMaterial();
const disc=new T.CircleGeometry(1,16).rotateX(-PI/2);

function joint(parent,x=0,y=0,z=0){
  const node=new T.Object3D();
  node.position.set(x,y,z);parent.add(node);
  return node;
}

// Animate independent joints on the CPU, then submit one batch per shape and material.
// Small moving objects use contact shadows, so the island's shadow map stays cached.
export function cast(scene){
  const root=new T.Group(),updates=[],batches=new Map();
  const vehicles=[],walkers=[],targets=[];
  function attach(node,geo,color,material=matte){
    if(!batches.has(geo))batches.set(geo,new Map());
    const variants=batches.get(geo);
    if(!variants.has(material))variants.set(material,[]);
    variants.get(material).push({node,color:new T.Color(color)});
    return node;
  }
  function part(parent,geo,color,x,y,z,w,h,d,material){
    const node=joint(parent,x,y,z);
    node.scale.set(w,h,d);
    return attach(node,geo,color,material);
  }
  const box=(parent,...args)=>part(parent,cube,...args);
  const ball=(parent,...args)=>part(parent,round,...args);
  const shadow=(p,y,x,z)=>part(p,disc,'#102038',0,y,0,x,1,z,shade);

  // Reuse a landmark's local frame even when the building faces away from the camera.
  function pivot(frame,x,y,z,update,landmark){
    const mount=joint(root);
    const origin=frame.clone().multiply(new T.Matrix4().makeTranslation(x,y,z));
    origin.decompose(mount.position,mount.quaternion,mount.scale);
    const inverse=origin.invert();
    updates.push((time,bus)=>update(mount,time,bus));
    return (geometry,color,material,matrix)=>{
      // These joints live outside the rendered scene. Pick their current
      // positions without raycasting every pedestrian and vehicle instance.
      const node=landmark?new T.Mesh(geometry,material):new T.Object3D();
      mount.add(node);
      if(landmark){
        node.userData.landmark=landmark;
        targets.push(node);
      }
      matrix.premultiply(inverse).decompose(node.position,node.quaternion,node.scale);
      attach(node,geometry,color,material);
    };
  }
  function finish(ring){
    residents();
    traffic(ring);
    seabirds();
    const meshes=[];
    for(const [geo,variants] of batches)for(const [material,items] of variants){
      const mesh=new T.InstancedMesh(geo,material,items.length);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      items.forEach(({color},i)=>mesh.setColorAt(i,color));
      mesh.frustumCulled=false;
      mesh.receiveShadow=material.isMeshStandardMaterial===true;
      mesh.raycast=()=>{};
      scene.add(mesh);
      meshes.push({mesh,items});
    }
    function animateIsland(time,bus){
      for(const update of updates)update(time,bus);
      root.updateMatrixWorld();
      for(const {mesh,items} of meshes){
        items.forEach(({node},i)=>mesh.setMatrixAt(i,node.matrixWorld));
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
    return {animateIsland,vehicles,walkers,targets};
  }

  function resident(parent,index,size){
    const person=joint(parent),body=joint(person);
    const skin=['#bd6848','#ffb67e','#995634','#ec935f'][index%4];
    const hair=['#422436','#1b2339','#703727','#492935'][index%4];
    const coat=[coral,'#087f85',gold,'#854cdc','#1575c8','#f56d93'][index%6];
    shadow(person,.014,.47,.35);
    const avatar=joint(body);
    avatar.scale.setScalar(size);
    const face=joint(avatar,0,1.56,0);
    ball(face,skin,0,0,.02,.337,.35,.32);
    ball(face,hair,0,.16,-.048,.36,.29,.34);
    if(index%3===0){
      ball(face,hair,0,.39,-.23,.20,.205,.20);
      ball(face,hair,0,-.015,-.195,.35,.38,.20);
    }else if(index%3===1){
      ball(face,coat,0,.23,-.025,.395,.24,.374);
      ball(face,ivory,0,.196,.24,.35,.055,.29);
    }
    box(avatar,coat,0,.964,0,.50,.61,.345);
    ball(avatar,coat,0,1.20,0,.26,.139,.18);
    if(index%2===0)box(avatar,'#293952',0,1.01,-.21,.43,.48,.21);
    const limbs=[];
    for(const side of [-1,1]){
      ball(face,ink,side*.132,.003,.316,.035,.057,.032);
      const hip=joint(avatar,side*.127,.70,0),knee=joint(hip,0,-.312,0);
      box(hip,ink,0,-.142,0,.19,.365,.219);
      box(knee,ink,0,-.143,0,.185,.326,.202);
      box(knee,ivory,0,-.326,.051,.211,.123,.336);
      const arm=joint(avatar,side*.325,1.2,0);
      box(arm,coat,0,-.116,0,.165,.31,.236);
      box(arm,skin,0,-.354,.032,.144,.24,.16).rotation.x=-.19;
      ball(arm,skin,0,-.484,.068,.092,.113,.105);
      limbs.push({hip,knee,arm,side});
    }
    return (phase,stride,look)=>{
      face.rotation.y=look;
      body.position.y=size*stride*.045*sin(phase)**2;
      for(const {hip,knee,arm,side} of limbs){
        const swing=side*sin(phase)*stride;
        hip.rotation.x=-.55*swing;
        knee.rotation.x=.58*stride*Math.max(0,side*cos(phase));
        arm.rotation.x=.53*swing-.08;
        if(side===1&&index%3===0)arm.rotation.z=.92*(1-stride)*(1.7+.3*sin(phase*1.8));
      }
    };
  }

  function residents(){
    // A round trip with a brief pause at each end. All routes stay off the roads.
    const walks=[
      [0,-2.36,2.38,4.36,0],[1,-2.8,2.5,4.43,.34],
      [2,-2.46,2.85,4.38,.67],[3,-2.15,2.28,5.08,.81],
      [4,-4.24,-.05,4.91,.37],[4,.97,4.2,4.94,.04],
      [5,-1.85,1.89,3.66,.47]
    ];
    walks.forEach(([stop,left,right,z,offset],i)=>{
      const mark=stops[stop],place=joint(root,mark.x,.201,mark.z);
      place.rotation.y=mark.yaw;
      const walker=joint(place),pose=resident(walker,i,i===5?.85:1.04);
      walkers.push(walker);
      const duration=(right-left)/(1+i%3*.15),half=duration+2;
      updates.push(time=>{
        const cycle=(time+offset*half*2)%(2*half);
        const dir=cycle<half?1:-1,u=cycle%half;
        const along=Math.min(1,u/duration),rest=Math.max(0,u-duration);
        const x=dir>0?T.MathUtils.lerp(left,right,along):T.MathUtils.lerp(right,left,along);
        walker.position.x=x;
        walker.position.z=[0,3,5].includes(stop)?Math.sqrt(z*z-x*x):z;
        const curve=[0,3,5].includes(stop)?Math.asin(x/z):0;
        walker.rotation.y=curve+dir*PI*(.5-T.MathUtils.smoothstep(rest,0,2));
        const stride=T.MathUtils.smoothstep(Math.min(u,duration-u),0,.22);
        pose((time+offset)*5.85,stride,sin(time*1.4+i)*.3);
      });
    });
    for(const [n,x,z] of [[7,-4.75,35],[8,-3.22,34.65]]){
      const visitor=joint(root,x,.008,z),pose=resident(visitor,n,.98);
      visitor.rotation.y=n===7?.64:-.78;
      updates.push(t=>pose(t*4,0,.4*sin(t*1.25+n)));
    }
  }
  function traffic(ring){
    const length=ring.getLength();
    const stopsAlong=ring.getSpacedPoints(240);
    const tangent=stopsAlong.map((_,i)=>ring.getTangentAt(i/240));
    const cars=[gold,'#39abb2',ivory,'#a875e9'].map((color,i)=>{
      const car=joint(root),wheels=[];
      vehicles.push(car);
      shadow(car,.063,.76,1.31);
      box(car,ink,0,.39,0,1.10,.33,2.1);
      box(car,color,0,.61,0,1.19,.44,2.27);
      box(car,'#244860',0,.97,-.11,1.04,.59,1.37);
      box(car,i%2?color:ivory,0,1.29,-.11,1.1,.14,1.47);
      if(i===0)box(car,gold,0,1.44,.02,.56,.18,.26);
      for(const side of [-1,1]){
        box(car,color,side*.527,1.02,-.18,.047,.51,.092);
        box(car,'#fff5b4',side*.387,.67,1.14,.28,.16,.07,bright);
        box(car,'#fd3a36',side*.387,.67,-1.14,.27,.15,.07,bright);
        for(const z of [-.7,.7]){
          const wheel=joint(car,side*.55,.326,z);
          part(wheel,tire,ink,0,0,0,.276,.19,.276).rotation.z=PI/2;
          box(wheel,ivory,side*.097,0,0,.044,.247,.097);
          wheels.push(wheel);
        }
      }
      return {car,wheels,lane:null};
    });
    let previous;
    updates.push((time,bus)=>{
      const dt=previous===undefined||time<previous?Infinity:time-previous;
      previous=time;
      // Choose a passing side relative to the bus, including when it parks off centre.
      let nearest=0,best=Infinity;
      for(let i=0;i<240;i++){
        const d=(stopsAlong[i].x-bus.x)**2+(stopsAlong[i].z-bus.z)**2;
        if(d<best){best=d;nearest=i}
      }
      const foot=stopsAlong[nearest],v=tangent[nearest];
      const side=(bus.x-foot.x)*v.z-(bus.z-foot.z)*v.x;
      cars.forEach((state,i)=>{
        const {car,wheels}=state;
        const u=(time*3.48/length+i/4+.075)%1;
        const p=ring.getPointAt(u),dir=ring.getTangentAt(u);
        const delta=Math.abs(u-nearest/240);
        const pass=(1-T.MathUtils.smoothstep(Math.min(delta,1-delta)*length,4,11))*
          (1-T.MathUtils.smoothstep(best,10,26));
        // The inner lane keeps the metro platform clear. Allow less room at
        // the back of the observatory, where the curve hugs the building.
        const narrow=1-T.MathUtils.smoothstep(Math.abs(u-.404),.024,.065);
        const target=T.MathUtils.lerp(-1.07,side<-.58?1.64:-1.98,pass);
        const lighthouse=T.MathUtils.smoothstep(u,.878,.9)*(1-T.MathUtils.smoothstep(u,.92,.945));
        const lane=Math.max(target,-2+1.23*narrow+1.05*lighthouse);
        const change=state.lane===null?0:T.MathUtils.clamp(lane-state.lane,-dt*4,dt*4);
        state.lane=state.lane===null?lane:state.lane+change;
        car.position.set(p.x+dir.z*state.lane,0,p.z-dir.x*state.lane);
        car.rotation.y=Math.atan2(dir.x,dir.z);
        for(const wheel of wheels)wheel.rotation.x=time*3.48/.276;
      });
    });
  }

  function seabirds(){
    for(let i=0;i<5;i++){
      const bird=joint(root);
      ball(bird,ivory,0,0,0,.14,.125,.425);
      ball(bird,ivory,0,.07,.29,.137,.14,.165);
      box(bird,gold,0,.051,.47,.09,.062,.197);
      for(const side of [-1,1]){
        const wing=joint(bird);
        ball(wing,ivory,side*.42,0,-.013,.55,.073,.23);
        const tip=joint(wing,side*.838,0,0);
        ball(tip,ivory,side*.238,0,-.146,.382,.058,.128).rotation.y=side*.51;
        ball(tip,ink,side*.509,0,-.305,.174,.046,.09).rotation.y=side*.51;
        updates.push(t=>{
          const flutter=sin(10*t+i)*T.MathUtils.smoothstep(sin(1.33*t+i),.26,.9);
          wing.rotation.z=side*(.18+.44*flutter);
          tip.rotation.z=side*(-.26+.26*flutter);
        });
      }
      updates.push(t=>{
        const angle=t*.112+(i<3?.25:3.72)+i*.081;
        const radius=1+(i%3)*.06;
        bird.position.set(44*radius*cos(angle),7+.7*sin(t*1.1+i)+i*.26,32*radius*sin(angle));
        bird.rotation.y=Math.atan2(-44*sin(angle),32*cos(angle));
        bird.rotation.z=.19+.09*sin(t);
      });
    }
  }
  return {pivot,finish};
}
