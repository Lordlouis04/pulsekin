// PulseKin · los 4 lugares de la escena (casa, UPV, metro, calle), hechos con geometría simple y texturas de canvas.
// Si existe una imagen generada en web/img/bg_<lugar>.jpg (prompts I2), se usa como telón de fondo.
import * as THREE from "three";

const M = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.85, ...o});
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = true;
  return m;
}
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const tiles = (bg, line, n = 8) => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 3;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * w / n, 0); g.lineTo(i * w / n, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / n); g.lineTo(w, i * h / n); g.stroke(); }
});
const facade = (wall, win, cols = 4, rows = 5, balcony = false) => canvasTex(256, 320, (g, w, h) => {
  g.fillStyle = wall; g.fillRect(0, 0, w, h);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = 18 + c * (w - 36) / cols, y = 16 + r * (h - 32) / rows, ww = (w - 36) / cols - 18, hh = (h - 32) / rows - 22;
    g.fillStyle = win; g.fillRect(x, y, ww, hh);
    if (balcony) { g.fillStyle = "rgba(30,30,30,.8)"; g.fillRect(x - 4, y + hh, ww + 8, 5); }
  }
});
function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.09 * s, 1.4 * s, 8), M(0x6b4a2f)); trunk.position.y = 0.7 * s;
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75 * s, 1), M(0x3f7d3a, {flatShading: true})); crown.position.y = 1.8 * s;
  trunk.castShadow = crown.castShadow = true;
  g.add(trunk, crown); g.position.set(x, 0, z);
  return g;
}
export function bench(x, mat, seatY = 0.42) {   // banco detrás de cada avatar para la postura "sentada"
  const g = new THREE.Group();
  g.add(box(0.9, 0.06, 0.4, mat, 0, seatY, 0));
  g.add(box(0.9, 0.4, 0.05, mat, 0, seatY + 0.22, -0.2));
  for (const sx of [-0.4, 0.4]) g.add(box(0.05, seatY, 0.35, mat, sx, seatY / 2, 0));
  g.position.set(x, 0, -0.42);
  return g;
}

// The island train is seen from platform height during the presentation.
// Keep the space between both avatars clear for Andrea's existing animation.
function platform(g,ax){
  const navy=M(0x1d324f),blue=M(0x2d6198),cream=M(0xffefd0),red=M(0xf45340);
  const brass=M(0xfdb83e),glass=M(0x477f97,{metalness:.18,roughness:.36});
  const glow=new THREE.MeshBasicMaterial({color:0xfff0cc});
  const part=(...args)=>g.add(box(...args));
  const tileMap=tiles("#bcc7d2","#95a7b6",6);
  tileMap.repeat.set(4,1);
  part(22,.04,5.6,M(0xffffff,{map:tileMap}),0,-.02,.52);
  part(22,.015,.175,brass,0,.009,-1.96);
  part(22,.02,.08,navy,0,.011,-1.79);
  part(22,.1,3.8,navy,0,-.47,-4.18);
  part(22,4,.1,navy,0,1.8,-5.5);
  part(22,.24,10,navy,0,3.74,-.3);
  for(let i=-3;i<=3;i++){
    const x=3.12*i;
    part(3.1,2.77,1.52,cream,x,1.37,-3.95);
    part(3.11,.26,1.61,red,x,.62,-3.96);
    part(3.12,.21,1.63,blue,x,.08,-3.96);
    part(3.08,.12,1.64,red,x,2.56,-3.95);
    part(2.58,.04,.16,glow,x,3.59,-1.42);
    if(i%2===0){
      for(const s of [-1,1]){
        part(.84,2.24,.14,navy,x+s*.437,1.19,-3.13);
        part(.64,.99,.08,glass,x+s*.437,1.6,-3.029);
        part(.033,2.14,.08,brass,x+s*.071,1.19,-3.03);
      }
    }else{
      part(2.86,1.33,.12,navy,x,1.61,-3.13);
      for(const s of [-1,1]){
        part(1.32,1.15,.09,glass,x+s*.696,1.61,-3.04);
        const shine=box(.12,1.2,.025,M(0x8bc4ce),x+s*.696-.28,1.61,-2.98);
        shine.rotation.z=-.33;g.add(shine);
      }
    }
  }
  for(const s of [-1,1]){
    const x=s*2.56;
    part(.42,3.7,.47,cream,x,1.8,-1.21);
    part(.44,.55,.49,red,x,1.65,-1.21);
    part(.46,.29,.51,navy,x,.14,-1.21);
    part(.044,.69,.052,navy,s*1.14,3.26,-1.93);
  }
  const sign=canvasTex(768,120,(c,w,h)=>{
    c.fillStyle="#192c49";c.fillRect(0,0,w,h);
    c.fillStyle="#e84e3c";c.fillRect(10,10,118,100);
    c.font="900 72px Segoe UI, sans-serif";c.fillStyle="#fff6e3";
    c.fillText("05",27,86);c.fillText("Isla del Pulso",155,86);
    c.fillStyle="#ffcf60";c.fillText("→",655,83);
  });
  part(3.22,.55,.14,navy,0,2.68,-1.93);
  const board=new THREE.Mesh(new THREE.PlaneGeometry(3.16,.5),new THREE.MeshBasicMaterial({map:sign}));
  board.position.set(0,2.68,-1.851);g.add(board);
  for(const x of ax)g.add(bench(x,blue));
  return {sky:0x9acadd,fog:[0xb7d2e8,10,24],hemi:[0xfff9ec,0xb9c4da,1.74],sun:[0xfff1de,1.87]};
}

const BUILD = {
  casa(g, ax) {
    g.add(box(14, 0.02, 9, M(0xa0764c, {map: canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = "#a0764c"; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#946c43" : "#a87e53"; c.fillRect(0, i * 32, w, 30); }
    }, [4, 4])}), 0, -0.01, 0));
    g.add(box(14, 4, 0.2, M(0xe9dfcf), 0, 2, -3));
    g.add(box(2.4, 1.6, 0.05, new THREE.MeshBasicMaterial({color: 0xfff1c9}), -3.6, 2.1, -2.88));   // ventana con luz
    g.add(box(2.6, 0.1, 0.2, M(0xffffff), -3.6, 1.25, -2.85));
    const sofa = M(0x5f7d8c);
    g.add(box(2.4, 0.45, 0.9, sofa, 3.6, 0.32, -2.2), box(2.4, 0.6, 0.25, sofa, 3.6, 0.75, -2.6), box(0.25, 0.65, 0.9, sofa, 2.45, 0.42, -2.2), box(0.25, 0.65, 0.9, sofa, 4.75, 0.42, -2.2));
    g.add(box(1.2, 0.05, 0.6, M(0x7b5b3a), 3.6, 0.4, -1.1));
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.4, 12), M(0xc9663f)); pot.position.set(-1.9, 0.2, -2.6);
    const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), M(0x4f8a3c, {flatShading: true})); plant.position.set(-1.9, 0.75, -2.6);
    g.add(pot, plant);
    for (const x of ax) g.add(bench(x, M(0x8a6a4a)));
    return {sky: 0xe9dfcf, fog: [0xe9dfcf, 9, 20], hemi: [0xfff3e0, 0x8a6a4a, 1.1], sun: [0xffe2b8, 1.6]};
  },
  upv(g, ax) {
    g.add(box(30, 0.02, 16, M(0xbdbab2, {map: tiles("#c4c1b8", "#a9a69e", 4), })));
    g.children.at(-1).material.map.repeat.set(10, 6);
    g.add(box(6, 5, 3, M(0xffffff, {map: facade("#d9d4c7", "#7fa5c4", 5, 4)}), -5, 2.5, -7));
    g.add(box(7, 3.5, 3, M(0xffffff, {map: facade("#b23a2a", "#9cc1d9", 6, 3)}), 2.5, 1.75, -8));
    g.add(box(4, 6, 3, M(0xffffff, {map: facade("#e8e8e8", "#6e93b0", 3, 5)}), 8, 3, -6.5));
    for (const [x, z, s] of [[-2.8, -3.2, 1], [4.6, -3.5, 1.1], [-7, -2.5, 1.2], [1.2, -5.5, 0.9]]) g.add(tree(x, z, s));
    for (const x of ax) g.add(bench(x, M(0x7a7f87)));
    return {sky: 0x9fc9eb, fog: [0x9fc9eb, 12, 30], hemi: [0xdff1ff, 0x8d8a80, 1.2], sun: [0xfff6e0, 2]};
  },
  metro(g, ax) {
    g.add(box(20, 0.02, 4.4, M(0x9a9a96, {map: tiles("#a3a39e", "#8b8b86", 6)}), 0, 0, -0.4));
    g.children.at(-1).material.map.repeat.set(8, 2);
    g.add(box(20, 0.02, 0.2, M(0xffd400, {emissive: 0x332a00}), 0, 0.012, 1.55));          // línea amarilla
    g.add(box(20, 1.2, 3, M(0x2b2b2e), 0, -0.6, 3.2));                                      // foso de las vías
    for (const z of [2.7, 3.7]) g.add(box(20, 0.08, 0.08, M(0x777777, {metalness: 0.8, roughness: 0.3}), 0, 0.04 - 1.0, z));
    g.add(box(20, 4, 0.2, M(0xffffff, {map: tiles("#f2efe6", "#d6d2c6", 12)}), 0, 2, -2.6));
    g.children.at(-1).material.map.repeat.set(6, 1.2);
    g.add(box(20, 0.35, 0.22, M(0xe2001a), 0, 2.4, -2.48));                                  // franja corporativa genérica
    const screen = box(1.6, 0.5, 0.06, new THREE.MeshBasicMaterial({map: canvasTex(256, 80, (c, w, h) => {
      c.fillStyle = "#101418"; c.fillRect(0, 0, w, h); c.fillStyle = "#ffb300"; c.font = "bold 30px monospace"; c.fillText("2 min  →", 20, 52);
    })}), -3, 2.9, -2.45);
    g.add(screen, box(20, 0.2, 7, M(0x3a3a40), 0, 4, 0.5));
    for (const x of [-6, 0, 6]) g.add(box(1.4, 0.06, 0.25, new THREE.MeshBasicMaterial({color: 0xf4fbff}), x, 3.88, 0));
    for (const x of ax) g.add(bench(x, M(0x9aa3ad, {metalness: 0.5, roughness: 0.4})));
    return {sky: 0x24262c, fog: [0x24262c, 8, 18], hemi: [0xe8f4ff, 0x3a3a40, 1.0], sun: [0xf0f6ff, 1.2]};
  },
  calle(g, ax) {
    g.add(box(30, 0.02, 4, M(0xc8bfae, {map: tiles("#cfc6b5", "#b4ab9a", 5)}), 0, 0, -0.5));
    g.children.at(-1).material.map.repeat.set(10, 1.5);
    g.add(box(30, 0.02, 4, M(0x55585e), 0, -0.02, 3.2));                                     // calzada
    g.add(box(30, 0.14, 0.25, M(0xb9b4a8), 0, 0.05, 1.5));                                   // bordillo
    const cols = ["#e7c28f", "#d98f6a", "#f0e3c8", "#c9a37b", "#e5b9a0"];
    for (let i = 0; i < 6; i++) {
      const w = 4 + (i % 2), h = 6 + (i % 3);
      g.add(box(w, h, 2, M(0xffffff, {map: facade(cols[i % 5], "#4a5d70", 3, 4, true)}), -11 + i * 4.4, h / 2, -4));
    }
    for (const x of [-4.5, 4.8, 9]) g.add(tree(x, -2.2, 0.9));
    for (const x of ax) g.add(bench(x, M(0x3d5a3f)));
    return {sky: 0x8ec5f0, fog: [0x8ec5f0, 12, 30], hemi: [0xe6f4ff, 0x9c8f78, 1.2], sun: [0xfff2d6, 2.1]};
  },
};

export const PLACES = Object.keys(BUILD);
// Lugares con telón generado con IA ya guardado en web/img/bg_<lugar>.jpg (añádelos aquí al guardarlos; prompts I2).
export const BACKDROPS = new Set([]);

// Construye el lugar dentro de `group` (vacío) y ajusta cielo, niebla y luces.
export function buildPlace(name, {group, scene, hemi, sun, avatarX, practice}) {
  const materials=new Set();
  group.traverse(o=>{if(o.isMesh){o.geometry.dispose();materials.add(o.material)}});
  for(const material of materials){material.map?.dispose();material.dispose()}
  group.clear();
  const build=practice&&name==="metro"?platform:BUILD[name];
  const look = build(group, avatarX);
  scene.background = new THREE.Color(look.sky);
  scene.fog = new THREE.Fog(...look.fog);
  hemi.color.setHex(look.hemi[0]); hemi.groundColor.setHex(look.hemi[1]); hemi.intensity = look.hemi[2];
  sun.color.setHex(look.sun[0]); sun.intensity = look.sun[1];
  group.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  // telón opcional generado con IA (prompts I2): web/img/bg_<lugar>.jpg
  if (BACKDROPS.has(name)) new THREE.TextureLoader().load(`img/bg_${name}.jpg`, tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(24, 13.5), new THREE.MeshBasicMaterial({map: tex, fog: false}));
    plane.position.set(0, 5, -9); group.add(plane);
  }, undefined, () => {});
}
