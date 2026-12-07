// PulseKin · características por ventana (FUENTE ÚNICA: web en vivo y Node para el dataset).
// Entrada: una muestra por segundo {t, hr, motion, upright} como daría la pulsera (upright es simulado).
// Salida: lo que ve el modelo. ★ = calculable con la Mi Band 4 real.

const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
const std = a => { const m = mean(a); return a.length > 1 ? Math.sqrt(mean(a.map(x => (x - m) ** 2))) : 0; };
function slope(pts) {                       // pendiente por mínimos cuadrados, en lpm por minuto
  if (pts.length < 5) return 0;
  const mt = mean(pts.map(p => p.t)), mh = mean(pts.map(p => p.hr));
  let num = 0, den = 0;
  for (const p of pts) { num += (p.t - mt) * (p.hr - mh); den += (p.t - mt) ** 2; }
  return den ? 60 * num / den : 0;
}

export const MOVE_G = 0.1;      // por encima de esto cuenta como "se está moviendo"
export const STILL_GATE = 45;   // s quieta antes de fiarse del pulso (evita el pico al levantarse y la bajada tras el ejercicio)

export class FeatureWindow {
  constructor({baseline = 68, keep = 180} = {}) {
    this.baseline = baseline;   // pulso en reposo personal
    this.keep = keep;
    this.buf = [];
    this.lastMove = -Infinity;
  }
  push(t, hr, motion, upright = true) {
    this.buf.push({t, hr, m: motion, u: upright});
    if (motion > MOVE_G) this.lastMove = t;
    while (this.buf.length && this.buf[0].t < t - this.keep) this.buf.shift();
  }
  compute(t = this.buf.at(-1)?.t ?? 0) {
    const last = s => this.buf.filter(x => x.t > t - s);
    const w10 = last(10), w30 = last(30), w60 = last(60);
    const hr10 = mean(w10.map(x => x.hr)), hr30 = mean(w30.map(x => x.hr));
    // máximo (suavizado 10 s) desde que lleva quieta más de STILL_GATE s, para medir la caída
    // (ventana deslizante O(n): mismo resultado que recorrer cada punto y promediar sus 10 s previos)
    const calm = this.buf.filter(x => x.t >= this.lastMove + STILL_GATE);
    let maxCalm = -Infinity, lo = 0, sum = 0;
    for (let i = 0; i < calm.length; i++) {
      sum += calm[i].hr;
      while (calm[lo].t <= calm[i].t - 10) sum -= calm[lo++].hr;
      maxCalm = Math.max(maxCalm, sum / (i - lo + 1));
    }
    return {
      hr10,                                                  // ★ pulso medio 10 s
      hr30,                                                  // ★ pulso medio 30 s
      sd30: std(w30.map(x => x.hr)),                         // ★ variabilidad del pulso (sustituto de la HRV)
      slope30: slope(w30),                                   // ★ tendencia 30 s (lpm/min)
      slope60: slope(w60),                                   // ★ tendencia 60 s
      dropMax: calm.length > 10 ? Math.max(0, maxCalm - hr10) : 0,   // ★ caída desde el máximo en reposo
      dBase: hr30 - this.baseline,                           // ★ diferencia con su línea base
      mot10: mean(w10.map(x => x.m)),                        // ★ movimiento
      mot30: mean(w30.map(x => x.m)),
      stillFor: Math.min(600, t - this.lastMove),            // ★ segundos sin moverse
      upright: this.buf.at(-1)?.u ? 1 : 0,                   // simulado (postura)
      baseline: this.baseline,
    };
  }
}
