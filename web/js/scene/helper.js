// Andrea se acerca y permanece junto a Lucía mientras no responde.
import {AX} from "./stage.js";


const HOME_X = AX.andrea;
const HELP_X = AX.lucia - 1.2;     // de rodillas frente a los pies de Lucía (ella queda con la cabeza hacia +X)
const WALK_SPEED = 1.1;            // m/s
const FACE_LUCIA = Math.PI / 2, FACE_HOME = -Math.PI / 2;

export function createHelper(app) {
  const H = {state: "idle", t: 0, auto: true, x: HOME_X, heading: 0};
  const av = () => app.stage.andrea;
  const lucia = () => app.lucia.s;          // estado vivo (out solo cambia en el siguiente paso)

  function set(state) { H.state = state; H.t = 0; }

  // ¿Lucía necesita ayuda? Caída detectada o inconsciente.
  const needsHelp = () => lucia().conscious === false;
  const legsUp = () => lucia().posture === "lie" && lucia().legs;
  function walk(dt, target) {
    const d = target - H.x, step = WALK_SPEED * dt;
    if (Math.abs(d) <= step) { H.x = target; return true; }
    H.x += Math.sign(d) * step;
    return false;
  }

  // Devuelve lo que se mezcla en el estado de Andrea para el avatar: {pose, heading, activity}.
  function update(dt) {
    H.t += dt;
    let over = {};
    switch (H.state) {
      case "idle":
        if (needsHelp() && dt > 0 && (H.auto || app.pres.active)) set("going");
        break;
      case "going":
        if (!needsHelp() && !legsUp()) { set("returning"); break; }
        H.heading = FACE_LUCIA;
        if (walk(dt, HELP_X)) set(legsUp() ? "holding" : "check");
        over = {activity: "walk"};
        break;
      case "check":
        H.heading = FACE_LUCIA;
        over = {pose: "kneel"};
        if (legsUp()) { set("holding"); break; }
        if (!needsHelp()) { set("returning"); break; }
        if (dt > 0) app.witness.start();
        break;
      case "holding":
        H.heading = FACE_LUCIA;
        over = {pose: "hold_legs"};
        if (!legsUp()) {                                    // la han movido: se sienta, se levanta o la caen de nuevo
          if (needsHelp() && lucia().posture === "lie") set("check");
          else set("returning");
        }
        break;
      case "returning":
        if (needsHelp()) { set("going"); break; }
        H.heading = FACE_HOME;
        over = {activity: "walk"};
        if (walk(dt, HOME_X)) { H.heading = 0; set("idle"); over = {}; }
        break;
    }
    av().root.position.x = H.x;
    return {...over, heading: H.heading};
  }

  return {
    update,
    get state() { return H.state; },
    get helping() { return H.state !== "idle"; },
    set auto(on) { H.auto = !!on; },
    get auto() { return H.auto; },
    reset() { H.state = "idle"; H.t = 0; H.x = HOME_X; H.heading = 0; av().root.position.x = HOME_X; },
  };
}
