// PulseKin · esqueleto compartido por los personajes de cine, los genéricos y Avaturn.
// Esqueleto de grupos con articulaciones; las posturas son ángulos que se mezclan suavemente.
// Expone: setPose(nombre), update(dt, estado), beat → true cuando late (para el sonido), y efectos de palidez/nivel.
// useModel(gltf): cambia el muñeco por un modelo realista (Avaturn, esqueleto tipo Mixamo). El muñeco sigue
// calculando las posturas, ahora invisible, y cada fotograma sus giros se copian a los huesos del modelo.
import * as THREE from "three";
import {dressCast} from "./cast.js";
import {createFace} from "./face.js";

const LEVEL_COLORS = [0x3ddc84, 0xffc145, 0xff7a2f, 0xff2d4a];

// Ángulos en radianes. p = pelvis (y, z, rotX, rotZ), hdg = orientación del cuerpo, s = hombro, e = codo, h = cadera, k = rodilla.
const BASE = {py: 0.95, pz: 0, prx: 0, prz: 0, hdg: 0, spx: 0, nkx: 0, nky: 0, nkz: 0,
  lsx: 0, lsz: 0.12, rsx: 0, rsz: -0.12, lex: -0.15, rex: -0.15, lhx: 0, rhx: 0, lhz: 0, rhz: 0, lkx: 0, rkx: 0};
const POSES = {
  stand: {},
  sit: {py: 0.5, pz: -0.32, spx: 0.06, lhx: -1.5, rhx: -1.5, lkx: 1.5, rkx: 1.5, lhz: 0.06, rhz: -0.06, lsx: -0.45, rsx: -0.45, lex: -0.7, rex: -0.7},
  lie: {py: 0.13, prx: -Math.PI / 2, hdg: -Math.PI / 2, lsz: 0.3, rsz: -0.3, lex: -0.1, rex: -0.1, lhz: 0.05, rhz: -0.05},
  lie_legs: {py: 0.13, prx: -Math.PI / 2, hdg: -Math.PI / 2, lsz: 0.35, rsz: -0.35, lhx: -0.75, rhx: -0.75, lkx: 0.25, rkx: 0.25},
  buckle: {py: 0.62, pz: 0.05, prz: -0.25, spx: 0.45, nkx: 0.5, lhx: -0.9, rhx: -0.7, lkx: 1.7, rkx: 1.4, lsz: 0.45, rsz: -0.5, lex: -0.2, rex: -0.2},
  fallen: {py: 0.17, prz: -Math.PI / 2, spx: 0.15, nkx: 0.25, nkz: 0.2, lhx: -0.5, rhx: -0.25, lkx: 0.8, rkx: 0.4, lsx: -0.9, lsz: 0.3, rsx: -0.5, rsz: -0.2, lex: -0.4, rex: -0.2},
  watch: {lsx: -0.7, lsz: -0.35, lex: -1.75, nkx: 0.38},
  // Andrea ayudando: de rodillas (rodilla derecha en el suelo) mirando a Lucía, y sujetándole las piernas en alto
  kneel: {py: 0.52, spx: 0.45, nkx: 0.35, lhx: -1.5, lkx: 1.5, rhx: 0.05, rkx: 1.55, lsx: -1.0, rsx: -1.0, lsz: 0.1, rsz: -0.1, lex: -0.3, rex: -0.3},
  hold_legs: {py: 0.52, spx: 0.08, nkx: 0.3, lhx: -1.5, lkx: 1.5, rhx: 0.05, rkx: 1.55, lsx: -0.7, rsx: -0.7, lsz: 0.12, rsz: -0.12, lex: -0.35, rex: -0.35},
};

export function createAvatar({name, top, bottom, hair, anime = false, skin = 0xe0b393, x = 0}) {
  const root = new THREE.Group();
  root.position.x = x;
  const mat = c => new THREE.MeshStandardMaterial({color: c, roughness: 0.75});
  const skinMat = mat(skin), topMat = mat(top), botMat = mat(bottom), hairMat = mat(hair), shoeMat = mat(0xf4f4f4);
  const skinBase = new THREE.Color(skin), pale = new THREE.Color(0xcfd3c4);
  const bodyMeshes = [];                 // lo que se oculta al usar un modelo realista
  const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; bodyMeshes.push(o); return o; };
  const cap = (r, len, m) => mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m);
  const limb = (r, len, m) => { const j = new THREE.Group(); const c = cap(r, len, m); c.position.y = -len / 2; j.add(c); return j; };

  const body = new THREE.Group(); root.add(body);              // gira con hdg
  const pelvis = new THREE.Group(); body.add(pelvis);
  const hips = cap(0.13, 0.12, botMat); hips.rotation.z = Math.PI / 2; hips.scale.set(1, 1, 0.85); pelvis.add(hips);
  const spine = new THREE.Group(); spine.position.y = 0.06; pelvis.add(spine);
  const torso = cap(0.16, 0.32, topMat); torso.position.y = 0.25; torso.scale.set(1.2, 1, 0.78); spine.add(torso);
  const neck = new THREE.Group(); neck.position.y = 0.52; spine.add(neck);
  const neckMesh = cap(0.045, 0.06, skinMat); neckMesh.position.y = 0.03; neck.add(neckMesh);
  const head = mesh(new THREE.SphereGeometry(0.115, 24, 18), skinMat); head.position.y = 0.16; head.scale.set(0.92, 1.08, 1); neck.add(head);
  const hairM = mesh(new THREE.SphereGeometry(0.125, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hairM.position.set(0, 0.175, -0.012); hairM.rotation.x = -0.25; neck.add(hairM);
  const hairBack = cap(0.1, 0.12, hairMat); hairBack.position.set(0, 0.1, -0.07); hairBack.scale.set(1.15, 1, 0.6); neck.add(hairBack);
  for (const sx of [-0.04, 0.04]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), mat(0x222222)); eye.position.set(sx, 0.17, 0.1); neck.add(eye); bodyMeshes.push(eye);
  }

  const arm = side => {
    const sh = limb(0.048, 0.25, topMat); sh.position.set(side * 0.215, 0.47, 0); spine.add(sh);
    const el = limb(0.04, 0.23, skinMat); el.position.y = -0.3; sh.add(el);
    const hand = mesh(new THREE.SphereGeometry(0.045, 12, 10), skinMat); hand.position.y = -0.29; el.add(hand);
    return {sh, el};
  };
  const L = arm(1), R = arm(-1);
  const watch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.07, 0.03), new THREE.MeshStandardMaterial({color: 0x111111, emissive: LEVEL_COLORS[0], emissiveIntensity: 0.9}));
  watch.position.set(0, -0.21, 0.03); L.el.add(watch);

  const leg = side => {
    const h = limb(0.07, 0.36, botMat); h.position.set(side * 0.095, -0.03, 0); pelvis.add(h);
    const k = limb(0.055, 0.36, botMat); k.position.y = -0.43; h.add(k);
    const foot = mesh(new THREE.BoxGeometry(0.09, 0.07, 0.22), shoeMat); foot.position.set(0, -0.44, 0.05); k.add(foot);
    return {h, k};
  };
  const LL = leg(1), RL = leg(-1);

  // corazón: esfera brillante en el pecho + halo
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), new THREE.MeshBasicMaterial({color: 0xff2d55}));
  heart.position.set(0.05, 0.33, 0.13); spine.add(heart);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({map: glowTexture(), color: 0xff2d55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
  glow.scale.setScalar(0.35); heart.add(glow);

  // anillo de nivel en el suelo
  const ring = new THREE.Mesh(new THREE.RingGeometry(anime ? .475 : .42, 0.5, 64), new THREE.MeshBasicMaterial({color: LEVEL_COLORS[0], transparent: true, opacity: 0.55}));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; root.add(ring);

  const cur = {...BASE}, tgt = {...BASE};
  let poseName = "stand", poseSpeed = 5, gesture = 0, phase = 0, actT = 0, flash = 0, heading = 0;

  let buckleTime = 0;
  function setPose(name, speed = 5) {
    if (name === poseName) return;
    if (name === "fallen" && poseName === "buckle") return;
    if (name === "fallen" && poseName === "stand") {   // desmayo: primero se doblan las rodillas
      poseName = "buckle"; Object.assign(tgt, BASE, POSES.buckle); poseSpeed = 9;
      buckleTime = .42;
      return;
    }
    poseName = name; poseSpeed = speed;
    Object.assign(tgt, BASE, POSES[name] || {});
  }

  function apply(o) {
    body.rotation.y = o.hdg;
    pelvis.position.set(0, o.py, o.pz);
    pelvis.rotation.set(o.prx, 0, o.prz);
    spine.rotation.x = o.spx;
    neck.rotation.set(o.nkx, o.nky, o.nkz);
    L.sh.rotation.set(o.lsx, 0, o.lsz); R.sh.rotation.set(o.rsx, 0, o.rsz);
    L.el.rotation.x = o.lex; R.el.rotation.x = o.rex;
    LL.h.rotation.set(o.lhx, 0, o.lhz); RL.h.rotation.set(o.rhx, 0, o.rhz);
    LL.k.rotation.x = o.lkx; RL.k.rotation.x = o.rkx;
  }

  // st: {hr, activity, posture, legs, conscious, pallor, sway, level, fallen, phase, v, watching?, pose?, heading?}
  // pose y heading (giro extra del cuerpo) los pone el ayudante (helper.js) cuando Andrea va a ayudar a Lucía.
  function update(dt, st, t) {
    // postura objetivo según el estado del simulador
    let want = st.pose || (st.posture === "sit" ? "sit" : st.posture === "lie" ? (st.fallen ? "fallen" : st.legs ? "lie_legs" : "lie") : "stand");
    setPose(want, st.fallen ? 7 : st.pose ? 3.5 : 4);
    if (poseName === "buckle" && (buckleTime -= dt) <= 0) {
      poseName = "fallen"; Object.assign(tgt, BASE, POSES.fallen); poseSpeed = 7;
    }
    const k = 1 - Math.exp(-dt * poseSpeed);
    for (const key in cur) cur[key] += (tgt[key] - cur[key]) * k;
    let dh = (st.heading || 0) - heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));             // por el camino corto
    heading += dh * (1 - Math.exp(-dt * 6));
    const o = {...cur};
    o.hdg += heading;

    // capas procedimentales encima de la postura
    if (poseName === "stand") {
      const a = st.activity;
      if (a && a !== "rest") {
        const f = a === "exercise" ? 2.6 : a === "stairs" ? 1.5 : 1.7;
        actT += dt * f * Math.PI * 2 * 0.5;
        const sw = Math.sin(actT), amp = a === "exercise" ? 0.75 : a === "stairs" ? 0.85 : 0.45;
        if (a === "walk") {
          // Flexionar la rodilla durante el avance y estirarla antes del apoyo.
          const lift = Math.cos(actT);
          o.lkx += .62*Math.max(0,lift);
          o.rkx += .62*Math.max(0,-lift);
          o.lhx -= .35*sw + .5*o.lkx;
          o.rhx += .35*sw - .5*o.rkx;
          o.py -= .048*sw*sw;
        } else {
          o.lhx -= amp*1.3*Math.max(0,sw);
          o.rhx -= amp*1.3*Math.max(0,-sw);
          o.lkx += 1.3*Math.max(0,sw);
          o.rkx += 1.3*Math.max(0,-sw);
        }
        o.lsx += 0.4 * sw; o.rsx -= 0.4 * sw;
        if (a === "exercise") { o.lex = -1.4; o.rex = -1.4; }
        o.py += (a === "exercise" ? 0.05 : 0.015) * Math.abs(Math.cos(actT));
        o.spx += a === "stairs" ? 0.12 : 0.03;
      } else {
        o.spx += 0.012 * Math.sin(t * 1.3);                      // respiración
      }
      if (st.sway) { o.prz += 0.06 * Math.sin(t * 1.7); o.nkx += 0.25; o.nkz += 0.08 * Math.sin(t * 1.1); }
    }
    let g = 0;
    if (gesture > 0) {                                         // mirar el reloj
      gesture -= dt;
      g = Math.max(0, Math.min(1, gesture * 2, (2.6 - gesture) * 3));
      for (const [key, v] of Object.entries(POSES.watch)) o[key] += (v - BASE[key]) * g;
    }
    // expresión facial y, para Andrea, girar la cabeza hacia Lucía
    // (si ya está de cara a Lucía, no hace falta girar la cabeza)
    if (face) o.nky += face.update(dt, st, {gesture: g, watching: st.watching}) * Math.max(0, Math.cos(heading));
    apply(o);
    if (model) model.sync();
    if (shadow) {
      const low = THREE.MathUtils.clamp((.55-o.py)/.4,0,1);
      shadow.scale.x = 1.16+1.6*low;
      shadow.position.z = o.pz;
    }

    // palidez, reloj y anillo de nivel
    skinMat.color.lerpColors(skinBase, pale, st.pallor || 0);
    if (model) for (const m of model.skin) m.color.lerpColors(WHITE, PALE_TINT, st.pallor || 0);
    const lc = LEVEL_COLORS[st.level || 0];
    flash += dt;
    const blink = st.level >= 2 ? 0.5 + 0.5 * Math.sin(flash * (st.level === 3 ? 14 : 6)) : 1;
    watch.material.emissive.setHex(lc); watch.material.emissiveIntensity = 0.4 + 1.2 * blink;
    ring.material.color.setHex(lc); ring.material.opacity = 0.25 + 0.45 * blink;
    ring.scale.setScalar(st.level >= 2 ? 1 + 0.08 * blink : 1);

    // latido
    let beat = false;
    if (st.hr > 0) {
      phase += dt * st.hr / 60;
      if (phase >= 1) { phase %= 1; beat = true; }
    }
    const s = 1 + 0.45 * Math.exp(-phase * 12);
    heart.scale.setScalar(anime ? .64*s : s);
    glow.material.opacity = 0.35 + 0.65 * Math.exp(-phase * 8);
    return beat;
  }

  // ---------- modelo realista ----------
  let model = null, face = null;
  const rig = {pelvis, spine, neck, lsh: L.sh, lel: L.el, rsh: R.sh, rel: R.el, lh: LL.h, lk: LL.k, rh: RL.h, rk: RL.k};
  let shadow;
  if (anime) {
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, .84), new THREE.MeshBasicMaterial({
      map:glowTexture(), color:0x040614, transparent:true, opacity:.9, depthWrite:false
    }));
    shadow.rotation.x=-Math.PI/2;
    shadow.position.y=.011; root.add(shadow);
    for (const mesh of bodyMeshes) mesh.visible = false;
    face = dressCast(rig, name === "Lucía");
    watch.position.z = .056;
    heart.position.z = .16;
    glow.scale.setScalar(.23);
  }
  function useModel(gltf) {
    if (model) { root.remove(model.scene); model = null; }
    model = retarget(gltf.scene, rig, root, () => apply(BASE));
    if (!model) return false;
    face = createFace(model.scene);
    for (const o of bodyMeshes) o.visible = false;
    // el reloj pasa a la muñeca izquierda del modelo (a ~10 % del antebrazo antes de la mano)
    model.sync();
    const a = model.forearm.getWorldPosition(new THREE.Vector3()), h = model.hand.getWorldPosition(new THREE.Vector3());
    watch.scale.setScalar(1.05);           // algo más grande que la muñeca: que asome bajo las mangas
    model.forearm.attach(watch);
    watch.position.copy(model.forearm.worldToLocal(a.lerp(h, 0.9)));
    return true;
  }

  const headWorld = new THREE.Vector3();
  return {
    root, name, setPose, update, useModel,
    get seated() { return poseName === "sit"; },
    get realistic() { return !!model; },
    get expressive() { return !!face; },
    lookAtWatch() { gesture = 2.6; },
    headPosition() { (model ? model.head : head).getWorldPosition(headWorld); return headWorld; },
  };
}

const WHITE = new THREE.Color(1, 1, 1), PALE_TINT = new THREE.Color(0.86, 0.9, 0.84);

// Huesos del muñeco → huesos del modelo (nombres de Mixamo, los que trae Avaturn). Orden: padres antes que hijos.
const MAP = [["pelvis", "Hips"], ["spine", "Spine"], ["neck", "Neck"],
  ["lsh", "LeftArm"], ["lel", "LeftForeArm"], ["rsh", "RightArm"], ["rel", "RightForeArm"],
  ["lh", "LeftUpLeg"], ["lk", "LeftLeg"], ["rh", "RightUpLeg"], ["rk", "RightLeg"]];
// Para alinear la postura de reposo (el modelo viene en T, el muñeco con los brazos abajo): hueso → su hijo.
const AIM = {LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand",
  LeftUpLeg: "LeftLeg", LeftLeg: "LeftFoot", RightUpLeg: "RightLeg", RightLeg: "RightFoot"};
const PROC_HIP_Y = 0.95;

function retarget(scene, rig, root, applyBase) {
  const bone = n => { let b = null; scene.traverse(o => { if (!b && o.isBone && o.name.replace(/^mixamorig:?/, "") === n) b = o; }); return b; };
  const pairs = MAP.map(([p, g]) => ({p: rig[p], g: bone(g), name: g}));
  if (pairs.some(x => !x.g)) { console.warn("Modelo sin esqueleto tipo Mixamo:", pairs.filter(x => !x.g).map(x => x.name)); return null; }

  const skin = new Set();
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;      // tumbado, la caja de reposo engaña al recorte
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) if (/^(Body|Head)$/i.test(m.name)) { m.color = m.color.clone(); skin.add(m); }
  });
  for (const m of skin) m.color.set(1, 1, 1);

  // tamaño y orientación: caderas a la altura de las del muñeco, mirando a +Z (hacia la cámara)
  root.add(scene);
  scene.updateMatrixWorld(true);
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const hips = pairs[0].g;
  const hipY = hips.getWorldPosition(v).y - root.getWorldPosition(w).y;
  scene.scale.multiplyScalar(PROC_HIP_Y / hipY);
  scene.updateMatrixWorld(true);
  const lx = bone("LeftArm").getWorldPosition(v).x - bone("RightArm").getWorldPosition(w).x;
  if (lx < 0) scene.rotation.y += Math.PI;               // su izquierda tiene que quedar en +X, como en el muñeco

  // reposo común: muñeco en BASE y extremidades del modelo apuntando igual que las del muñeco
  applyBase();
  root.updateMatrixWorld(true);
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion();
  const dir = (a, b) => b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize();
  const procDown = o => new THREE.Vector3(0, -1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
  const setWorldQuat = (b, wq) => {
    b.parent.getWorldQuaternion(pq);
    b.quaternion.copy(pq.invert().multiply(wq));
    b.updateMatrixWorld(true);
  };
  for (const {p, g, name} of pairs) {
    if (!AIM[name]) continue;
    const from = dir(g, bone(AIM[name])), to = procDown(p);
    q.setFromUnitVectors(from, to);
    setWorldQuat(g, q.multiply(g.getWorldQuaternion(new THREE.Quaternion())));
  }
  scene.updateMatrixWorld(true);
  for (const x of pairs) {
    x.p0inv = x.p.getWorldQuaternion(new THREE.Quaternion()).invert();
    x.g0 = x.g.getWorldQuaternion(new THREE.Quaternion());
  }
  const pelvis0 = rig.pelvis.getWorldPosition(new THREE.Vector3());
  const hipOffset = hips.getWorldPosition(new THREE.Vector3()).sub(pelvis0);

  const tq = new THREE.Quaternion(), delta = new THREE.Quaternion(), pos = new THREE.Vector3();
  return {
    scene, skin: [...skin], head: bone("Head"), forearm: bone("LeftForeArm"), hand: bone("LeftHand"),
    sync() {
      root.updateMatrixWorld(true);
      for (const x of pairs) {
        x.p.getWorldQuaternion(tq);
        delta.copy(tq).multiply(x.p0inv);               // giro del muñeco respecto a su reposo
        if (x.g === hips) {                             // las caderas también se desplazan (sentarse, caer, tumbarse)
          rig.pelvis.getWorldPosition(pos).add(hipOffset.clone().applyQuaternion(delta));
          hips.parent.worldToLocal(pos);
          hips.position.copy(pos);
        }
        setWorldQuat(x.g, delta.multiply(x.g0));
      }
    },
  };
}

let _glow = null;
function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.3, "rgba(255,255,255,.5)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return (_glow = new THREE.CanvasTexture(c));
}
export {LEVEL_COLORS};
