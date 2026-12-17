import * as T from '../../vendor/three/three.module.js';

// A shared falloff texture keeps the twelve lamps inexpensive on integrated GPUs.
function falloff(){
  const n=64, pixels=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){
    const r=Math.hypot((i%n+.5)/n-.5,(Math.floor(i/n)+.5)/n-.5)*2;
    pixels.set([255,255,255,Math.round(255*Math.max(0,1-r)**2)],4*i);
  }
  const texture=new T.DataTexture(pixels,n,n);
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function lights(scene,sky,sun,level){
  const day=new T.Color('#fffaff'),night=new T.Color('#929bee');
  const sand=new T.Color('#e9c2a8'),ground=new T.Color('#93639d');
  const daylight=new T.Color('#fff3db'),moon=new T.Color('#aba2ff');
  const map=falloff();
  const common={map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,color:'#ffc059'};
  const halo=new T.SpriteMaterial(common), pool=new T.MeshBasicMaterial(common);
  const lamps=new T.Group();
  scene.add(lamps);
  function glow(x,y,z,size){
    const sprite=new T.Sprite(halo);
    sprite.scale.setScalar(size);
    sprite.position.set(x,y,z);
    sprite.raycast=()=>{};
    lamps.add(sprite);
  }
  const groundPlane=new T.PlaneGeometry(7,7);
  for(const [x,z] of level.lamps){
    glow(x,2.64,z,3.8);
    const patch=new T.Mesh(groundPlane,pool);
    patch.rotation.x=-Math.PI/2;
    patch.position.set(x,.22,z);
    patch.raycast=()=>{};
    lamps.add(patch);
  }
  const [x,z]=level.tower;
  glow(x,11.55,z,9);
  const volume=new T.CylinderGeometry(4,.72,24,24,1,true);
  volume.translate(0,12,0);
  volume.rotateX(Math.PI/2);
  const beam=new T.Mesh(volume,new T.ShaderMaterial({
    uniforms:{power:{value:0}},blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`
      varying float reach;
      void main(){
        reach=uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float reach;
      uniform float power;
      void main(){
        gl_FragColor=vec4(1.,.84,.46,power*pow(1.-reach,1.8));
      }`
  }));
  beam.position.set(x,11.55,z);
  beam.raycast=()=>{};
  lamps.add(beam);
  let previous=-1;
  return (time,dusk)=>{
    beam.rotation.y=-.84+time*.62;
    if(previous===dusk)return;
    previous=dusk;
    lamps.visible=dusk>0;
    halo.opacity=dusk;
    pool.opacity=.55*dusk;
    beam.material.uniforms.power.value=.49*dusk;
    sky.color.lerpColors(day,night,dusk);
    sky.groundColor.lerpColors(sand,ground,dusk);
    sky.intensity=1.64-.72*dusk;
    sun.color.lerpColors(daylight,moon,dusk);
    sun.intensity=2.18-1.32*dusk;
    level.water.uniforms.dusk.value=dusk;
    level.windows.emissiveIntensity=dusk;
    level.bulbs.emissiveIntensity=.42+dusk;
    level.heart.emissiveIntensity=dusk*.45;
  };
}
