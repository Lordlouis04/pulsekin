// Browser scenes supply profile C. The legacy branch reproduces historical offline tests.
// N1 follows a v2 onset. N2 and N3 are simulator policies outside the model.
import {session} from './v2.mjs';

export async function loadV2(){
  const response=await fetch(new URL('./model_v2.json',import.meta.url));
  if(!response.ok) throw Error('ML v2 · HTTP '+response.status);
  const model=await response.json();
  if(model.names?.length!==155 || !(model.cut>0)) throw Error('ML v2 · perfil C incompatible');
  return model;
}
import {STILL_GATE} from "./features.js";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export const T1 = 0.35, T2 = 0.7;
export const WINDOW = 5;

// Riesgo v0 por reglas. Devuelve p (0-1) y el peso de cada motivo para enseñar "por qué" en el panel.
export function riskV0(f) {
  if (!Number.isFinite(f.hr30)) return {p: 0, why: {}};
  const expected = 12 * f.upright + 110 * f.mot30;            // pulso esperable por postura y movimiento
  const excess = f.dBase - expected;
  const still = clamp((f.stillFor - STILL_GATE) / 30);
  const a = clamp((excess - 10) / 18) * still;                 // pulso alto sin moverse (compensación)
  const b = clamp((f.dropMax - 8) / 16) * still;               // caída desde el máximo en reposo
  const c = clamp((-f.slope30 - 15) / 30) * still;             // bajada rápida
  let p = 1 - (1 - 0.55 * a) * (1 - 0.8 * b) * (1 - 0.6 * c);
  if (!f.upright) p *= 0.35;                                   // sentada o tumbada el riesgo de caída es mucho menor
  return {p, why: {taquicardia_quieta: a, caida_pulso: b, bajada_rapida: c}};
}

export const CONTACT_DELAY = 60;
export class LevelEngine {
  constructor({model=null,t1 = T1, t2 = T2, risk = riskV0, callCooldown = 300} = {}) {
    Object.assign(this, {model,t1:model?.cut ?? t1, t2, risk:model ? null : risk, callCooldown});
    this.reset();
  }
  reset() {
    this.stepC=this.model ? session(this.model) : null;
    this.reading=null;
    this.confirmedSince=null;
    this.level = 0; this.p = 0; this.p2 = 0; this.why = {};
    this.win = -1; this.s1 = 0; this.s2 = 0; this.low = 0;
    this.l1Since = null; this.lastCall = -Infinity;
    this.fallT = null; this.quietMax = 0; this.countdown = null; this.prevLevel = 0;
    this.moving = 0; this.alarmT = null;
  }
  contactProgress(t) {
    if(this.confirmedSince===null || this.level!==1 || this.fallT!==null || this.countdown) return null;
    return Math.min(CONTACT_DELAY,t-this.confirmedSince);
  }
  _set(level, t, reason, out) {
    const prev = this.level;
    if (level === prev) return;
    this.level = level;
    this.confirmedSince=level===1 && prev===0 ? t : null;
    if (level === 1 && prev === 0) this.l1Since = t;
    if (level === 2) this.lastCall = t;
    this.low = 0;
    out.push({type: "level", level, prev, reason, t});
  }

  // Una llamada por muestra (1 Hz). f = FeatureWindow.compute(), m = movimiento de la muestra.
  update(t, f, m) {
    const out = [];
    if(this.model){
      if(t%10===0){
        // Synthetic profile C inputs only. Neither measured ECG nor future event times.
        const a=f.upright ? Math.max(0,Math.min(1,(f.load-.50)/.25)) : 0;
        const {rest,rise}=this.model;
        this.reading=this.stepC(rest.map((v,i)=>v+a*(rise[i]-v)));
        this.p=this.reading.delta;
      }
    } else {
    const r = this.risk(f);
    this.p = r.p; this.why = r.why;
    this.p2 = r.p2 ?? r.p;                  // el modelo de ML da una p propia para el nivel 2 (≤60 s); las reglas, la misma

    }
    if(this.model && m>1.5) this.confirmedSince=null;
    // --- detector de caída ---
    if (m > 1.5) { this.fallT = t; this.quietMax = 0; }
    else if (this.fallT !== null && t - this.fallT > 1.5) this.quietMax = Math.max(this.quietMax, m);
    if (this.fallT !== null && this.level < 3 && !this.countdown) {
      if (this.quietMax > 0.1) this.fallT = null;                 // se ha movido: no era un desmayo
      else if (t - this.fallT >= 10) {
        this.countdown = {start: t}; this.prevLevel = this.level;
        out.push({type: "countdown", t, seconds: 10});
      }
    }
    if (this.countdown) {
      if (m > 0.1 && t - this.countdown.start > 1) { this.cancel(t, out, "movimiento"); }
      else if (t - this.countdown.start >= 10) {
        this.countdown = null; this.fallT = null; this.alarmT = t; this.moving = 0;
        this._set(3, t, "caída + inmovilidad, cuenta atrás sin cancelar", out);
        out.push({type: "alarm", t});
      }
      return out;
    }

    // --- nivel 3: esperar a que responda ---
    if (this.level === 3) {
      this.moving = m > 0.03 ? this.moving + 1 : 0;
      if (this.moving >= 4 && t - this.alarmT > 3) this.respond(t, out, "se mueve");
      return out;
    }

    if(this.model){
      if(t%10!==0 || this.fallT!==null) return out;
      const {active,onset}=this.reading;
      if(this.level===1){
        this.confirmedSince=active ? (this.confirmedSince ?? t) : null;
      }
      this.low=active || f.upright ? 0 : this.low+1;
      if(this.level===0 && onset) this._set(1,t,'v2 · doble comprobación',out);
      else if(this.contactProgress(t)===CONTACT_DELAY && t-this.lastCall>=this.callCooldown)
        this._set(2,t,'v2 · 60 s de riesgo confirmado',out);
      else if(this.level>0 && this.low>=3 && !f.upright){
        this._set(this.level-1,t,'v2 · 30 s sin confirmación',out);
        if(!this.level && this.alarmT===null) out.push({type:'improving',t});
      }
      return out;
    }
    // --- niveles 0-2, por ventanas de 5 s ---
    const w = Math.floor(t / WINDOW);
    if (w === this.win) return out;
    this.win = w;
    const hi1 = this.p >= this.t1, hi2 = this.p2 >= this.t2;
    this.s1 = hi1 ? this.s1 + 1 : 0;
    this.s2 = hi2 ? this.s2 + 1 : 0;
    this.low = hi1 ? 0 : this.low + 1;
    const canCall = t - this.lastCall >= this.callCooldown;

    if (this.level < 2 && this.s2 >= 3 && canCall) this._set(2, t, "p ≥ t2 durante 15 s", out);
    else if (this.level === 0 && this.s1 >= 2) this._set(1, t, "p ≥ t1 durante 10 s", out);
    else if (this.level === 1 && hi1 && t - this.l1Since >= 60 && canCall) this._set(2, t, "aviso ignorado 60 s", out);
    else if (this.level > 0 && this.low >= 30 / WINDOW) {
      const to = this.level - 1;
      this._set(to, t, "p < t1 durante 30 s", out);
      if (to === 0) out.push({type: "improving", t});
    }
    return out;
  }

  cancel(t, out = [], why = "usuario") {
    if (!this.countdown) return out;
    this.countdown = null; this.fallT = null;
    out.push({type: "cancel", t, why});
    return out;
  }
  respond(t, out = [], why = "botón") {
    if (this.level !== 3) return out;
    this._set(1, t, `responde (${why})`, out);
    this.l1Since = t; this.lastCall = t;     // no volver a llamar justo después
    out.push({type: "recovered", t});
    return out;
  }
}
