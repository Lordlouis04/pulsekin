// PulseKin · modo presentación: la historia completa en ~2,5 min, guiada por los eventos reales del motor de niveles
// (no por tiempos fijos), con subtítulos. Historia: metro con calor → nivel 1 ignorado → nivel 2 (llamada) →
// desmayo (Andrea corre a su lado) → cuenta atrás → nivel 3 (voz a testigos) → Andrea la tumba con las piernas en
// alto → se recupera.
import * as audio from "./audio.js";
import {getLang, t} from "./i18n.js";
import {sleep} from "./clock.js";

const CAP = {
  standing: {es: "Lucía lleva un rato de pie en el andén del metro. Hace calor…",
             en: "Lucía has been standing on the metro platform for a while. It's hot…"},
  l1: {es: "Nivel 1 · el reloj nota el cambio de pulso y avisa a Lucía en voz baja.",
       en: "Level 1 · the watch notices the change in heart rate and quietly warns Lucía."},
  ignore: {es: "…pero Lucía no hace caso: el tren está a punto de llegar.",
           en: "…but Lucía ignores it: the train is about to arrive."},
  l2: {es: "Nivel 2 · PulseKin llama a su familia: riesgo alto y está sola en el metro.",
       en: "Level 2 · PulseKin calls her family: high risk and she is alone in the metro."},
  fall: {es: "Lucía se desmaya. El reloj detecta la caída y que no se mueve. Andrea corre a su lado.",
         en: "Lucía faints. The watch detects the fall and that she isn't moving. Andrea rushes to her side."},
  cd: {es: "Cuenta atrás de 10 s: si estuviera bien, podría cancelar el aviso.",
       en: "10-second countdown: if she were okay, she could cancel the alert."},
  l3: {es: "Nivel 3 · el reloj pide ayuda en voz alta y explica qué hacer. La familia recibe un SMS.",
       en: "Level 3 · the watch asks for help out loud and explains what to do. The family gets a text."},
  help: {es: "Andrea la tumba boca arriba y le levanta las piernas, como dice el reloj.",
         en: "Andrea lays her on her back and raises her legs, as the watch says."},
  rec: {es: "Lucía responde. El reloj da las gracias y tranquiliza a la familia.",
        en: "Lucía responds. The watch thanks the helpers and reassures the family."},
  end: {es: "PulseKin: avisa antes, explica durante y tranquiliza después.",
        en: "PulseKin: warns before, explains during, reassures after."},
};

export class Presentation {
  constructor(app) { this.app = app; this.run = 0; this.el = document.querySelector("#caption"); }
  get active() { return this.run > 0; }

  refreshIntro() {
    if (this.active && this.current === "intro") this.el.textContent = t("intro_" + this.app.andrea.mode);
  }

  caption(key) {
    this.current = key;
    if (key === "intro") this.refreshIntro();
    else this.el.textContent = CAP[key][getLang()];
    this.el.classList.add("show");
  }
  // userStop: el presentador ha pulsado "Parar" → se corta todo en el acto (voces, música, guion) y la
  // simulación queda en pausa donde está; se puede reanudar a mano o reiniciar.
  stop({userStop = false} = {}) {
    const wasRunning = this.run > 0;
    this.token = null; this.run = 0; this.current = null;
    this.el.classList.remove("show");
    audio.stopMusic();
    const release = this.app.onTestigosSpoken; this.app.onTestigosSpoken = null; release?.();
    if (userStop && wasRunning) {
      audio.stopVoices();
      this.app.setSpeed(1);
      this.app.setPaused(true);
    }
    this.app.onPresentation(false);
  }

  async start() {
    const app = this.app, token = this.token = Symbol();
    this.run = 1;
    const alive = () => this.token === token;
    const wait = async s => {
      await sleep(s * 1000);
      if (!alive()) throw "stop";
    };
    const until = async cond => { while (alive() && !cond()) await wait(0.2); };
    const step = async fn => { if (!alive()) throw "stop"; await fn(); };

    app.setPaused(false);
    app.metro?.("start");
    app.onPresentation(true);
    try {
      await step(async () => {
        app.reset();
        app.setPlace("metro");
        app.lucia.setHeat(true);
        app.lucia.s.L = 0.42;              // "lleva un rato de pie": parte con algo de carga acumulada
        app.setSpeed(1);
        audio.playMusic("musica_tension", 0.5);
        this.caption("intro");
        await audio.voice("intro_demo");
        await wait(1);
      });
      await step(async () => { this.caption("standing"); app.setSpeed(6); await until(() => app.engine.level >= 1); });
      await step(async () => { app.setSpeed(1); this.caption("l1"); await wait(1); await until(() => !audio.speaking()); });
      await step(async () => { this.caption("ignore"); app.setSpeed(4); await until(() => app.engine.level >= 2); });
      await step(async () => {
        app.setSpeed(1); this.caption("l2");
        // la llamada se ve a velocidad normal; después se acelera hasta el desmayo (si no, son ~2 min de espera)
        await wait(2); await until(() => app.fallen || !document.querySelector("#phone.show"));
        app.setSpeed(4); await until(() => app.fallen);
      });
      await step(async () => { this.caption("fall"); app.setSpeed(2); await until(() => app.engine.countdown); });
      await step(async () => {
        app.setSpeed(1); this.caption("cd");
        await until(() => !app.engine.countdown);
        if (app.engine.level !== 3) throw "stop";
      });
      await step(async () => {
        this.caption("l3");
        await new Promise(r => { app.onTestigosSpoken = r; });   // espera a que termine la primera locución
        if (alive()) app.onTestigosSpoken = null;
      });
      await step(async () => {
        if (app.engine.level !== 3) return;
        this.caption("help");
        app.helper.requestHelp();                 // Andrea (ya arrodillada a su lado) la tumba y le sube las piernas
        const t0 = performance.now();
        await until(() => app.lucia.s.legs || performance.now() - t0 > 8000);
        if (!app.lucia.s.legs) app.act(s => s.lie(true));    // por si Andrea no ha llegado (p. ej. ayuda desactivada)
        app.setSpeed(2);
        await until(() => app.engine.level < 3);
      });
      await step(async () => {
        app.setSpeed(1);
        audio.playMusic("musica_resolucion", 0.6, false);
        this.caption("rec");
        await wait(2); await until(() => !audio.speaking() && !document.querySelector("#phone.show")); await wait(1);
      });
      await step(async () => { this.caption("end"); await wait(7); });
    } catch (e) { if (e !== "stop") console.error(e); }
    if (alive()) this.stop();
  }
}
