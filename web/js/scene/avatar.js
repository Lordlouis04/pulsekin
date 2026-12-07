// PulseKin · avatar genérico articulado (provisional hasta los avatares personalizados de la fase 3).
// Esqueleto de grupos con articulaciones; las posturas son ángulos que se mezclan suavemente.
// Expone: setPose(nombre), update(dt, estado), beat → true cuando late (para el sonido), y efectos de palidez/nivel.
import * as THREE from "three";

const LEVEL_COLORS = [0x3ddc84, 0xffc145, 0xff7a2f, 0xff2d4a];

// Ángulos en radianes. p = pelvis (y, z, rotX, rotZ), hdg = orientación del cuerpo, s = hombro, e = codo, h = cadera, k = rodilla.
const BASE = {py: 0.95, pz: 0, prx: 0, prz: 0, hdg: 0, spx: 0, nkx: 0, nkz: 0,
  lsx: 0, lsz: 0.12, rsx: 0, rsz: -0.12, lex: -0.15, rex: -0.15, lhx: 0, rhx: 0, lhz: 0, rhz: 0, lkx: 0, rkx: 0};
const POSES = {
  stand: {},
  sit: {py: 0.5, pz: -0.32, spx: 0.06, lhx: -1.5, rhx: -1.5, lkx: 1.5, rkx: 1.5, lhz: 0.06, rhz: -0.06, lsx: -0.45, rsx: -0.45, lex: -0.7, rex: -0.7},
  lie: {py: 0.13, prx: -Math.PI / 2, hdg: -Math.PI / 2, lsz: 0.3, rsz: -0.3, lex: -0.1, rex: -0.1, lhz: 0.05, rhz: -0.05},
  lie_legs: {py: 0.13, prx: -Math.PI / 2, hdg: -Math.PI / 2, lsz: 0.35, rsz: -0.35, lhx: -0.75, rhx: -0.75, lkx: 0.25, rkx: 0.25},
  buckle: {py: 0.62, pz: 0.05, prz: -0.25, spx: 0.45, nkx: 0.5, lhx: -0.9, rhx: -0.7, lkx: 1.7, rkx: 1.4, lsz: 0.45, rsz: -0.5, lex: -0.2, rex: -0.2},
  fallen: {py: 0.17, prz: -Math.PI / 2, spx: 0.15, nkx: 0.25, nkz: 0.2, lhx: -0.5, rhx: -0.25, lkx: 0.8, rkx: 0.4, lsx: -0.9, lsz: 0.3, rsx: -0.5, rsz: -0.2, lex: -0.4, rex: -0.2},
  watch: {lsx: -0.7, lsz: -0.35, lex: -1.75, nkx: 0.38},
};

export function createAvatar({name, top, bottom, hair, skin = 0xe0b393, x = 0}) {
  const root = new THREE.Group();
  root.position.x = x;
  const mat = c => new THREE.MeshStandardMaterial({color: c, roughness: 0.75});
  const skinMat = mat(skin), topMat = mat(top), botMat = mat(bottom), hairMat = mat(hair), shoeMat = mat(0xf4f4f4);
  const skinBase = new THREE.Color(skin), pale = new THREE.Color(0xcfd3c4);
  const mesh = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; return o; };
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
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), mat(0x222222)); eye.position.set(sx, 0.17, 0.1); neck.add(eye);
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
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 48), new THREE.MeshBasicMaterial({color: LEVEL_COLORS[0], transparent: true, opacity: 0.55}));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; root.add(ring);

  const cur = {...BASE}, tgt = {...BASE};
  let poseName = "stand", poseSpeed = 5, gesture = 0, phase = 0, actT = 0, flash = 0;

  function setPose(name, speed = 5) {
    if (name === poseName) return;
    if (name === "fallen" && (poseName === "stand" || poseName === "buckle")) {   // desmayo: primero se doblan las rodillas
      poseName = "buckle"; Object.assign(tgt, BASE, POSES.buckle); poseSpeed = 9;
      setTimeout(() => { if (poseName === "buckle") { poseName = "fallen"; Object.assign(tgt, BASE, POSES.fallen); poseSpeed = 7; } }, 420);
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
    neck.rotation.set(o.nkx, 0, o.nkz);
    L.sh.rotation.set(o.lsx, 0, o.lsz); R.sh.rotation.set(o.rsx, 0, o.rsz);
    L.el.rotation.x = o.lex; R.el.rotation.x = o.rex;
    LL.h.rotation.set(o.lhx, 0, o.lhz); RL.h.rotation.set(o.rhx, 0, o.rhz);
    LL.k.rotation.x = o.lkx; RL.k.rotation.x = o.rkx;
  }

  // st: {hr, activity, posture, legs, conscious, pallor, sway, level, fallen}
  function update(dt, st, t) {
    // postura objetivo según el estado del simulador
    let want = st.posture === "sit" ? "sit" : st.posture === "lie" ? (st.fallen ? "fallen" : st.legs ? "lie_legs" : "lie") : "stand";
    setPose(want, st.fallen ? 7 : 4);
    const k = 1 - Math.exp(-dt * poseSpeed);
    for (const key in cur) cur[key] += (tgt[key] - cur[key]) * k;
    const o = {...cur};

    // capas procedimentales encima de la postura
    if (poseName === "stand") {
      const a = st.activity;
      if (a && a !== "rest") {
        const f = a === "exercise" ? 2.6 : a === "stairs" ? 1.5 : 1.7;
        actT += dt * f * Math.PI * 2 * 0.5;
        const sw = Math.sin(actT), amp = a === "exercise" ? 0.75 : a === "stairs" ? 0.85 : 0.45;
        o.lhx += -amp * Math.max(0, sw) * (a === "walk" ? 1 : 1.3) + (a === "walk" ? 0.25 * Math.min(0, sw) : 0);
        o.rhx += -amp * Math.max(0, -sw) * (a === "walk" ? 1 : 1.3) + (a === "walk" ? 0.25 * Math.min(0, -sw) : 0);
        o.lkx += (a === "walk" ? 0.6 : 1.3) * Math.max(0, sw);
        o.rkx += (a === "walk" ? 0.6 : 1.3) * Math.max(0, -sw);
        o.lsx += 0.4 * -sw; o.rsx += 0.4 * sw;
        if (a === "exercise") { o.lex = -1.4; o.rex = -1.4; }
        o.py += (a === "exercise" ? 0.05 : 0.015) * Math.abs(Math.cos(actT));
        o.spx += a === "stairs" ? 0.12 : 0.03;
      } else {
        o.spx += 0.012 * Math.sin(t * 1.3);                      // respiración
      }
      if (st.sway) { o.prz += 0.06 * Math.sin(t * 1.7); o.nkx += 0.25; o.nkz += 0.08 * Math.sin(t * 1.1); }
    }
    if (gesture > 0) {                                         // mirar el reloj
      gesture -= dt;
      const g = Math.min(1, gesture * 2, (2.6 - gesture) * 3);
      for (const [key, v] of Object.entries(POSES.watch)) o[key] += (v - BASE[key]) * Math.max(0, g);
    }
    apply(o);

    // palidez, reloj y anillo de nivel
    skinMat.color.lerpColors(skinBase, pale, st.pallor || 0);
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
    heart.scale.setScalar(s);
    glow.material.opacity = 0.35 + 0.65 * Math.exp(-phase * 8);
    return beat;
  }

  const headWorld = new THREE.Vector3();
  return {
    root, name, setPose, update,
    lookAtWatch() { gesture = 2.6; },
    headPosition() { head.getWorldPosition(headWorld); return headWorld; },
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
