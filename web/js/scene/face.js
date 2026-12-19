// PulseKin · expresiones faciales de los avatares de Avaturn (blendshapes de ARKit: eyeBlinkLeft, browInnerUp,
// mouthFrownLeft, jawOpen…). Cada fotograma se decide una expresión a partir del estado y se mezcla suavemente.
//
// Lucía:  parpadeo · incomodidad cuando se acerca al límite (balanceo) · mareo durante la caída de pulso (párpados
//         pesados, ojos que se van, cejas de malestar) · ojos cerrados y boca floja inconsciente · aturdida al
//         despertar · esfuerzo con ejercicio/escaleras · mira el reloj cuando la avisa · alivio al recuperarse.
// Andrea: parpadeo · preocupación con el nivel 2 de Lucía · alarma cuando Lucía cae (gira la cabeza y la mira) ·
//         alivio cuando Lucía se recupera.

// Expresiones base (pesos 0-1). Se combinan con un factor de intensidad.
const EXPR = {
  neutral: {mouthSmileLeft: 0.08, mouthSmileRight: 0.08},
  uneasy:  {browInnerUp: 0.45, browDownLeft: 0.1, browDownRight: 0.1, eyeSquintLeft: 0.25, eyeSquintRight: 0.25,
            mouthPressLeft: 0.35, mouthPressRight: 0.35, mouthFrownLeft: 0.2, mouthFrownRight: 0.2},
  dizzy:   {browInnerUp: 0.75, browDownLeft: 0.25, browDownRight: 0.25, eyeBlinkLeft: 0.55, eyeBlinkRight: 0.5,
            eyeSquintLeft: 0.3, eyeSquintRight: 0.3, mouthFrownLeft: 0.45, mouthFrownRight: 0.45, jawOpen: 0.06,
            mouthStretchLeft: 0.15, mouthStretchRight: 0.15},
  out:     {eyesClosed: 1, eyeBlinkLeft: 1, eyeBlinkRight: 1, jawOpen: 0.08, mouthFrownLeft: 0.1, mouthFrownRight: 0.1},
  groggy:  {eyeBlinkLeft: 0.45, eyeBlinkRight: 0.5, browInnerUp: 0.35, jawOpen: 0.05, mouthFrownLeft: 0.15, mouthFrownRight: 0.15},
  effort:  {eyeSquintLeft: 0.35, eyeSquintRight: 0.35, jawOpen: 0.1, mouthStretchLeft: 0.2, mouthStretchRight: 0.2, browDownLeft: 0.2, browDownRight: 0.2},
  watch:   {eyesLookDown: 0.65, eyeLookDownLeft: 0.6, eyeLookDownRight: 0.6, browInnerUp: 0.3},
  worried: {browInnerUp: 0.7, eyeWideLeft: 0.25, eyeWideRight: 0.25, mouthFrownLeft: 0.35, mouthFrownRight: 0.35,
            mouthPressLeft: 0.25, mouthPressRight: 0.25},
  alarmed: {browInnerUp: 1, browOuterUpLeft: 0.6, browOuterUpRight: 0.6, eyeWideLeft: 0.75, eyeWideRight: 0.75,
            jawOpen: 0.1, mouthFunnel: 0.25, mouthFrownLeft: 0.45, mouthFrownRight: 0.45},   // boca poco abierta: si no, asoma la lengua
  relief:  {mouthSmileLeft: 0.45, mouthSmileRight: 0.45, browInnerUp: 0.35, cheekSquintLeft: 0.2, cheekSquintRight: 0.2},
  lookLeft: {eyeLookOutLeft: 0.7, eyeLookInRight: 0.7},          // mirar hacia su izquierda (+X), donde está Lucía
};

// Todos los blendshapes que toca algún gesto (los demás se dejan como vienen).
const USED = [...new Set(Object.values(EXPR).flatMap(e => Object.keys(e)))];

export function createFace(scene) {
  const slots = {};                                   // nombre → [{mesh, i}]
  scene.traverse(o => {
    const d = o.morphTargetDictionary;
    if (!o.isMesh || !d) return;
    for (const [name, i] of Object.entries(d)) (slots[name] ||= []).push({mesh: o, i});
  });
  if (!slots.eyeBlinkLeft && !slots.eyesClosed) return null;   // modelo sin cara animable

  return createExpression(cur => {
    for (const n of USED) for (const {mesh, i} of slots[n] || []) mesh.morphTargetInfluences[i] = cur[n];
  });
}

// El mismo gesto controla las caras dibujadas y los modelos Avaturn.
export function createExpression(apply) {
  const cur = Object.fromEntries(USED.map(n => [n, 0]));
  const mem = {blinkIn: 2 + Math.random() * 3, blinkT: 0, wasLevel: 0, reliefT: 0, wasPhase: "normal", wakeT: 0, look: 0};

  // st: estado del avatar (el mismo que update()); ctx: {watching: {level, fallen}, gesture: 0-1}
  function targets(st, ctx, dt) {
    const w = {}, add = (e, k = 1) => { for (const [n, v] of Object.entries(EXPR[e])) w[n] = Math.min(1, (w[n] || 0) + v * k); };
    let yaw = 0, fast = false;

    if (st.conscious === false) { add("out"); fast = true; }
    else if (st.phase === "crash") add("dizzy", 0.5 + 0.5 * (st.v || 0));
    else {
      // aturdida los primeros ~25 s tras despertar
      if (st.phase === "recovering" && mem.wasPhase === "fainted") mem.wakeT = 25;
      if (mem.wakeT > 0) { mem.wakeT -= dt; add("groggy", Math.min(1, mem.wakeT / 8)); }
      else if (st.sway) add("uneasy");
      else if (st.activity === "exercise" || st.activity === "stairs") add("effort", st.activity === "exercise" ? 1 : 0.7);
      else if ((st.pallor || 0) > 0.25) add("uneasy", Math.min(1, st.pallor * 1.5));
      else add("neutral");
    }
    mem.wasPhase = st.phase || "normal";
    if (ctx.gesture > 0) add("watch", ctx.gesture);

    // reacción a lo que le pasa a Lucía (solo Andrea recibe ctx.watching)
    const W = ctx.watching;
    if (W && st.conscious !== false) {
      if (mem.wasLevel === 3 && W.level < 3) mem.reliefT = 10;   // alivio unos segundos tras la emergencia
      mem.wasLevel = W.level;
      if (W.fallen || W.level === 3) { add("alarmed"); add("lookLeft"); yaw = 0.55; }
      else if (mem.reliefT > 0) { mem.reliefT -= dt; add("relief"); add("lookLeft", 0.5); yaw = 0.3; }
      else if (W.level === 2) { add("worried"); add("lookLeft", 0.6); yaw = 0.35; }
    }

    // parpadeo (más lento y largo si está mareada)
    if (st.conscious !== false) {
      mem.blinkIn -= dt;
      if (mem.blinkIn <= 0) { mem.blinkT = st.phase === "crash" ? 0.45 : 0.16; mem.blinkIn = 2 + Math.random() * 4; }
      if (mem.blinkT > 0) {
        mem.blinkT -= dt;
        w.eyeBlinkLeft = Math.max(w.eyeBlinkLeft || 0, 1); w.eyeBlinkRight = Math.max(w.eyeBlinkRight || 0, 1);
        fast = true;
      }
    }
    return {w, yaw, fast};
  }

  return {
    // devuelve el giro de cabeza deseado (rad, hacia +X) para mezclarlo con la postura
    update(dt, st, ctx = {}) {
      const {w, yaw, fast} = targets(st, ctx, dt);
      const k = 1 - Math.exp(-dt * (fast ? 25 : 4));
      for (const n of USED) cur[n] += ((w[n] || 0) - cur[n]) * k;
      mem.look += (yaw - mem.look) * (1 - Math.exp(-dt * 3));
      apply(cur);
      return mem.look;
    },
  };
}
