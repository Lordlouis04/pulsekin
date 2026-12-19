// Frame the landmark in world coordinates. Span is the vertical extent at the
// subject, so switching from the map to a perspective lens never changes scale.
import * as T from '../../vendor/three/three.module.js';
const clamp=T.MathUtils.clamp;
export const ease=x=>T.MathUtils.smootherstep(x,0,1);
export const nearAngle=(a,b)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a));
const {sin,cos}=Math;
const designs=[
  // subject height, yaw, elevation, vertical span, lens, entry [local x,y,z]
  [3.96,.41,.186,14.1,.666,[0,4.78,.99]],
  [4.72,.026,.23,15.4,.649,[0,6.8,1.58]],
  [5.06,-.22,.226,17.6,.64,[0,1.47,2.95]],
  [5.82,-.49,.206,19.4,.41,[0,1.72,4.47]],
  [3.96,.039,.19,16.6,.49,[2.7,1.8,3.98]],
  [7.98,-.52,.19,25.8,.50,[0,11.58,1.34]]
];
export const mapView=aspect=>({x:0,y:0,z:0,yaw:0,pitch:.88,span:Math.max(65,97/aspect),lens:0,cx:.5,cy:.5});
export function closingView(aspect){
  const narrow=aspect<1.16;
  return {x:0,y:1,z:0,yaw:-.23,pitch:.63,span:narrow?Math.max(104,102/aspect):Math.max(59,147/aspect),
    lens:.22,cx:narrow ? .5 : .664,cy:narrow ? .335 : .508};
}
export function streetView(s,aspect,compact){
  const [y,yaw,pitch,span,lens]=designs[s.i];
  const width=[13,14,14,18.75,16,15][s.i];
  const size=Math.max(span,width/aspect);
  return {x:s.x,y,z:s.z,yaw,pitch,span:size,lens:Math.min(.94,lens*size/span),
    cx:compact ? (s.i===3 ? .445 : .5) : .642,cy:compact ? .406 : .48};
}
export function threshold(s,aspect){
  const [x,y,z]=designs[s.i][5];
  return {x:s.x+x*cos(s.yaw)+z*sin(s.yaw),y,z:s.z+z*cos(s.yaw)-x*sin(s.yaw),
    yaw:s.yaw,pitch:.035,span:Math.max(2.6,2.7/aspect),lens:.56,cx:.5,cy:.5};
}
export function tracking(bus,aspect,travel){
  return {x:bus.x,y:1,z:bus.z-1.1,yaw:0,pitch:travel ? .72 : .79,span:Math.max(travel?23:15,15/aspect),
    lens:travel ? .16 : 0,cx:.5,cy:.5};
}
export function blend(a,b,t){
  if(t===0)return {...a};
  if(t===1)return {...b};
  const mix=(x,y)=>x+(y-x)*t;
  return {x:mix(a.x,b.x),y:mix(a.y,b.y),z:mix(a.z,b.z),yaw:mix(a.yaw,nearAngle(a.yaw,b.yaw)),
    pitch:mix(a.pitch,b.pitch),span:Math.exp(mix(Math.log(a.span),Math.log(b.span))),
    lens:mix(a.lens,b.lens),cx:mix(a.cx,b.cx),cy:mix(a.cy,b.cy)};
}

// Off-axis perspective preserves vertical framing when text occupies the left side.
export function lensRig(){
  const map=new T.OrthographicCamera(-1,1,1,-1,.1,640);
  const lens=new T.PerspectiveCamera();
  const target=new T.Vector3();
  return (shot,aspect)=>{
    const {x,y,z,yaw,pitch,span,cx,cy}=shot;
    const flat=shot.lens<.003;
    const camera=flat?map:lens;
    const radius=flat?175:span/(2*shot.lens);
    if(flat){
      map.top=span/2;map.bottom=-map.top;
      map.right=map.top*aspect;map.left=-map.right;
    }else{
      lens.aspect=aspect;
      lens.fov=T.MathUtils.radToDeg(2*Math.atan(shot.lens));
      lens.near=Math.max(.15,radius-90);
      lens.far=radius+400;
    }
    target.set(x,y,z);
    camera.position.setFromSphericalCoords(radius,Math.PI/2-pitch,yaw).add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    if(!flat){
      camera.projectionMatrix.elements[8]=1-2*cx;
      camera.projectionMatrix.elements[9]=2*cy-1;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    camera.updateMatrixWorld();
    return camera;
  };
}

export function skyDome(scene){
  // The map sees only water. A lower viewpoint reveals a hazy horizon and sky.
  const geometry=new T.SphereGeometry(320,48,20);
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{night:{value:0}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform float night;
      void main(){
        vec3 n=normalize(ray);
        float h=smoothstep(.0,.52,n.y);
        vec3 day=mix(vec3(.82,.94,.88),vec3(.055,.54,.97),pow(h,.44));
        vec3 deep=mix(vec3(.27,.2,.39),vec3(.009,.017,.089),pow(h,.4));
        vec2 st=n.xy*87.;
        float hash=fract(sin(dot(floor(st),vec2(13.13,71.81)))*13711.62);
        deep+=step(.964,hash)*(1.-smoothstep(.0,.13,length(fract(st)-.5)))*.76;
        gl_FragColor=vec4(mix(day,deep,night),1.);
        #include <colorspace_fragment>
      }`
  });
  const dome=new T.Mesh(geometry,material);
  dome.renderOrder=-2;dome.raycast=()=>{};scene.add(dome);
  scene.fog=new T.Fog('#daf5f2',38,99);
  const day=new T.Color('#e0f9f1'),night=new T.Color('#69628e');
  return (camera,shot,dusk)=>{
    dome.visible=camera.isPerspectiveCamera;
    dome.position.copy(camera.position);
    material.uniforms.night.value=dusk;
    const distance=camera.position.distanceTo(shot);
    const strength=clamp(shot.lens*2.35,0,1);
    scene.fog.near=distance+T.MathUtils.lerp(65,4,strength);
    scene.fog.far=scene.fog.near+54;
    scene.fog.color.lerpColors(day,night,dusk);
  };
}
