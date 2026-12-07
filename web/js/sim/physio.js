// PulseKin · simulador fisiológico (FUENTE ÚNICA: lo usa la web en vivo y Node para generar el dataset).
// Sin DOM ni dependencias. Modelo paramétrico sencillo de síncope vasovagal / ortostático:
//   - De pie y quieta se acumula una "carga ortostática" L (más rápido con calor, ayunas, tras el ejercicio...).
//   - Mientras L sube, el cuerpo compensa: el pulso sube sin que haya movimiento (pródromo).
//   - Si L supera el umbral individual theta, se dispara el reflejo vasovagal: pulso y tensión caen en ~45 s.
//   - Al final de la caída, desmayo (caída al suelo). Tumbada y con las piernas en alto se recupera antes.
// Salidas a 1 Hz como daría una pulsera: pulso (entero), movimiento (|a| aprox. en g) y, solo simuladas, tensión y
// postura. La "verdad" (segundos hasta el desmayo, etiqueta 0-3) sale de simular hacia delante sin ruido.

export function makeRng(seed = 1) {           // mulberry32: aleatorio reproducible para el dataset
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };

// Parámetros por defecto: Lucía (persona ficticia propensa a desmayos). Andrea usa los suyos (sana, theta alto).
export const LUCIA = {
  name: "Lucía",
  hrBase: 68,        // pulso en reposo tumbada/sentada (lpm)
  sbpBase: 112,      // tensión sistólica en reposo (mmHg, solo simulada)
  standHR: 12,       // subida normal del pulso al estar de pie
  sitHR: 4,
  compHR: 30,        // subida máxima por compensación antes del reflejo
  hrBrady: 40,       // pulso al final de la caída vasovagal
  theta: 1.0,        // umbral de carga para el reflejo vasovagal
  loadTime: 720,     // s de pie quieta, sin desencadenantes, hasta llegar a theta (12 min)
  crashTime: 45,     // s que dura la caída vasovagal
  uncTime: 50,       // s inconsciente tras el desmayo (x3 más rápido con las piernas en alto)
  noise: 1.4,        // desviación del ruido del pulso (lpm)
};

export const ANDREA = {...LUCIA, name: "Andrea", hrBase: 70, standHR: 7, sbpBase: 116, theta: 99, compHR: 8, noise: 1.2};

const ACT = {
  rest:     {hr: 0,  mot: 0,    load: 1},
  walk:     {hr: 22, mot: 0.25, load: 0.2},
  stairs:   {hr: 45, mot: 0.38, load: 0},
  exercise: {hr: 75, mot: 0.62, load: 0},
};

export class Subject {
  constructor(params = LUCIA, {seed = 1, state = null, deterministic = false} = {}) {
    this.p = {...params};
    this.det = deterministic;
    this.rand = makeRng(seed);
    this.s = state ? structuredClone(state) : {
      t: 0, posture: "stand", legs: false, activity: "rest", heat: false, fasting: false,
      phase: "normal", L: 0, v: 0, vagal: 0, postEx: 0,
      hrM: this.p.hrBase + this.p.standHR, sbpM: this.p.sbpBase - 4,
      trT: -1e9, trK: 0, moveT: -1e9, moveK: 0, n: 0,
      unc: 0, conscious: true, fallT: -1e9, wakeT: -1e9,
    };
    this.events = [];
    this.out = null;
    this.step(0);
  }

  // ---------- acciones (botones de la demo) ----------
  stand() {
    const s = this.s;
    if (!s.conscious || s.posture === "stand") { if (s.conscious) s.activity = "rest"; return; }
    const fromLie = s.posture === "lie";
    s.posture = "stand"; s.legs = false; s.activity = "rest";
    s.trT = s.t; s.trK = fromLie ? 1.25 : 0.8;          // respuesta inicial al levantarse (pico de pulso, bajón de tensión)
    this._moved(0.3);
    this._ev("stand");
  }
  sit() {
    const s = this.s;
    if (s.posture === "sit") return;
    s.posture = "sit"; s.legs = false; this._stopActivity();
    this._moved(s.conscious ? 0.25 : 0.15); this._ev("sit");
  }
  lie(legs = true) {
    const s = this.s;
    s.posture = "lie"; s.legs = legs; this._stopActivity();
    this._moved(s.conscious ? 0.2 : 0.15); this._ev(legs ? "lie_legs" : "lie");
  }
  setActivity(a) {
    const s = this.s;
    if (!ACT[a] || !s.conscious) return;
    if (a === "rest") { this._stopActivity(); return; }
    if (s.posture !== "stand") this.stand();
    s.activity = a; this._ev(a);
  }
  setHeat(on) { this.s.heat = !!on; this._ev(on ? "heat_on" : "heat_off"); }
  setFasting(on) { this.s.fasting = !!on; this._ev(on ? "fasting_on" : "fasting_off"); }
  drink() { const s = this.s; s.fasting = false; s.L = Math.max(0, s.L - 0.08); this._ev("drink"); }
  blood() { const s = this.s; s.L += 0.55; s.vagal = 1; this._ev("blood"); }   // ver sangre / dolor brusco

  _stopActivity() {
    const s = this.s;
    if (s.activity === "exercise" || s.activity === "stairs") s.postEx = 120;   // vasodilatación tras el esfuerzo
    s.activity = "rest";
  }
  _moved(k) { this.s.moveT = this.s.t; this.s.moveK = k; }
  _ev(type) { this.events.push({t: this.s.t, type}); }
  drain() { const e = this.events; this.events = []; return e; }
  _gauss() {
    if (this.det) return 0;
    let u = 0, v = 0;
    while (!u) u = this.rand();
    v = this.rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  // ---------- un paso de simulación (dt en segundos) ----------
  step(dt = 1) {
    const p = this.p, s = this.s;
    s.t += dt;
    const up = s.posture === "stand";
    const act = ACT[s.activity];

    // 1) carga ortostática
    let rate;
    if (s.phase === "fainted") rate = s.legs ? -1 / 30 : -1 / 50;
    else if (up) {
      rate = act.load / p.loadTime;
      if (s.heat) rate *= 2.2;
      if (s.fasting) rate *= 1.5;
      if (s.postEx > 0 && s.activity === "rest") rate *= 2.5;
    } else if (s.posture === "sit") rate = -1 / 150;
    else rate = s.legs ? -1 / 35 : -1 / 60;
    s.L = clamp(s.L + rate * dt, 0, 1.6);
    s.vagal *= Math.exp(-dt / 180);
    s.postEx = Math.max(0, s.postEx - dt);

    // 2) fases
    if ((s.phase === "normal" || s.phase === "recovering") && up && act.load > 0 && s.L >= p.theta - 0.3 * s.vagal) {
      s.phase = "crash"; s.v = 0; this._ev("crash");
    }
    if (s.phase === "crash") {
      const k = up ? 1 : s.posture === "sit" ? -0.6 : -3;
      s.v += k * dt / p.crashTime;
      if (s.v <= 0) { s.v = 0; s.phase = "recovering"; this._ev("aborted"); }
      else if (s.v >= 1) {
        s.v = 1; s.phase = "fainted"; s.posture = "lie"; s.legs = false; s.activity = "rest";
        s.conscious = false; s.unc = 0; s.fallT = s.t; this._ev("fall");
      }
    } else if (s.phase === "fainted") {
      s.unc += dt * (s.legs ? 3 : 1);
      s.v = Math.max(0, s.v - dt / 20);
      if (s.unc >= p.uncTime) { s.phase = "recovering"; s.conscious = true; s.wakeT = s.t; s.v = 0; this._ev("wake"); }
    } else if (s.phase === "recovering" && s.L < 0.4) s.phase = "normal";

    // 3) pulso
    const sev = clamp(s.L / p.theta, 0, 1.2);
    let target = p.hrBase + (up ? p.standHR : s.posture === "sit" ? p.sitHR : 0);
    target += p.compHR * Math.pow(sev, 1.6) * (up ? 1 : 0.4) + act.hr;
    if (s.heat) target += 6;
    if (s.fasting) target += 3;
    if (s.phase === "crash") target = lerp(target, p.hrBrady, smooth(s.v));
    if (s.phase === "fainted") target = lerp(p.hrBrady, p.hrBase + 6, smooth(s.unc / p.uncTime));
    const tau = s.phase === "crash" || s.phase === "fainted" ? 3 : target > s.hrM ? 10 : 18;
    s.hrM += (target - s.hrM) * (1 - Math.exp(-dt / tau));
    const since = s.t - s.trT;                                   // respuesta inicial al levantarse
    const tr = since < 0 ? 0 : s.trK * Math.min(1, since / 3) * Math.exp(-Math.max(0, since - 3) / 10);
    const sd = p.noise * (s.activity !== "rest" ? 1.8 : 1) * (s.phase === "crash" ? 1.5 : 1);
    s.n = 0.9 * s.n + Math.sqrt(1 - 0.81) * sd * this._gauss();
    const hr = s.hrM + 20 * tr + s.n;

    // 4) tensión sistólica (solo simulada: la Mi Band 4 no la mide)
    let sbpT = p.sbpBase + (up ? -4 : 0) - (up ? 8 * sev : 0) + {rest: 0, walk: 8, stairs: 20, exercise: 30}[s.activity];
    if (s.phase === "crash") sbpT = lerp(sbpT, 55, s.v);
    if (s.phase === "fainted") sbpT = lerp(60, p.sbpBase - 10, smooth(s.unc / p.uncTime));
    s.sbpM += (sbpT - s.sbpM) * (1 - Math.exp(-dt / 5));
    const sbp = s.sbpM - 15 * tr;

    // 5) movimiento (magnitud de aceleración sin gravedad, en g, aprox.)
    let m = act.mot || (up ? 0.02 : s.posture === "sit" ? 0.012 : 0.006);
    m *= 1 + 0.25 * Math.abs(this._gauss());
    if (up && s.conscious && (sev > 0.85 || s.phase === "crash")) m += 0.03 + 0.03 * Math.sin(s.t * 1.7);   // balanceo
    if (s.t - s.moveT < 2) m = Math.max(m, s.moveK);
    if (!s.conscious) m = 0.002 + (s.t - s.moveT < 1.2 ? s.moveK : 0);
    if (s.t - s.fallT < 1.2) m = 2.6 + (this.det ? 0 : this.rand() * 0.6);                  // golpe de la caída
    if (s.t - s.wakeT < 10) m = Math.max(m, 0.045);                                         // se mueve al despertar

    this.out = {
      t: s.t, hr: Math.round(hr), hrTrue: hr, sbp: Math.round(sbp), motion: +m.toFixed(3),
      posture: s.posture, legs: s.legs, activity: s.activity, upright: up,
      phase: s.phase, conscious: s.conscious, heat: s.heat, fasting: s.fasting,
      L: s.L, v: s.v, pallor: clamp((p.sbpBase - sbp) / 50), sway: up && (sev > 0.85 || s.phase === "crash"),
    };
    return this.out;
  }

  // ---------- verdad del simulador ----------
  // Segundos hasta el desmayo si nadie hace nada (simulación sin ruido); Infinity si no ocurre en el horizonte.
  predictFaint(horizon = 200) {
    const s = this.s;
    if (s.phase === "fainted") return 0;
    // atajos: sin estar de pie (o en actividad que no acumula carga) no puede empezar un desmayo
    if (s.phase !== "crash" && (s.posture !== "stand" || s.activity === "stairs" || s.activity === "exercise")) return Infinity;
    const twin = new Subject(this.p, {state: this.s, deterministic: true});
    for (let i = 1; i <= horizon; i++) if (twin.step(1).phase === "fainted") return i;
    return Infinity;
  }
  truth(horizon = 200) {
    const tf = this.predictFaint(horizon);
    const label = this.s.phase === "fainted" ? 3 : tf <= 60 ? 2 : tf <= 180 ? 1 : 0;
    return {tf, label};
  }
}
