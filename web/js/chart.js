// PulseKin · gráfica en vivo (canvas, sin librerías): pulso de Andrea y Lucía, fondo con el nivel de Lucía y,
// abajo, la probabilidad de riesgo p (frente a t1) y, con el modelo de ML, p2 (frente a t2).
const LEVEL_RGBA = ["rgba(61,220,132,0)", "rgba(255,193,69,.16)", "rgba(255,122,47,.22)", "rgba(255,45,74,.28)"];

export class LiveChart {
  constructor(canvas, {span = 180, t1 = 0.35, t2 = 0.7} = {}) {
    Object.assign(this, {canvas, span, t1, t2});
    this.g = canvas.getContext("2d");
    new ResizeObserver(() => this.fit()).observe(canvas);
    this.fit();
  }
  fit() {
    const r = devicePixelRatio || 1, {clientWidth: w, clientHeight: h} = this.canvas;
    this.canvas.width = w * r; this.canvas.height = h * r;
    this.g.setTransform(r, 0, 0, r, 0, 0);
    this.w = w; this.h = h;
  }
  // rows: [{t, a, l, p, p2, lvl}] ordenadas por t
  draw(rows, labels = {a: "Andrea", l: "Lucía", p: "riesgo p"}) {
    const {g, w, h, span} = this;
    g.clearRect(0, 0, w, h);
    if (!rows.length) return;
    const t1 = rows.at(-1).t, t0 = t1 - span;
    const padL = 30, padR = 6, hrH = h - 52, pTop = hrH + 10, pH = 36;
    const X = t => padL + (t - t0) / span * (w - padL - padR);
    const vis = rows.filter(r => r.t >= t0);
    let lo = 40, hi = 130;
    for (const r of vis) for (const v of [r.a, r.l]) if (v > 0) { lo = Math.min(lo, v - 5); hi = Math.max(hi, v + 5); }
    const Y = v => 6 + (1 - (v - lo) / (hi - lo)) * (hrH - 12);

    // fondo por nivel
    for (let i = 1; i < vis.length; i++) {
      if (!vis[i].lvl) continue;
      g.fillStyle = LEVEL_RGBA[vis[i].lvl];
      g.fillRect(X(vis[i - 1].t), 0, X(vis[i].t) - X(vis[i - 1].t) + 0.5, hrH);
    }
    // rejilla
    g.font = "10px Segoe UI, sans-serif"; g.fillStyle = "#8a92bd"; g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = 1;
    for (let v = Math.ceil(lo / 20) * 20; v <= hi; v += 20) {
      g.beginPath(); g.moveTo(padL, Y(v)); g.lineTo(w - padR, Y(v)); g.stroke();
      g.fillText(v, 4, Y(v) + 3);
    }
    const line = (key, color, ymap, width = 2) => {
      g.strokeStyle = color; g.lineWidth = width; g.beginPath();
      let on = false;
      for (const r of vis) { const v = r[key]; if (!(v > 0) && key !== "p" && key !== "p2") { on = false; continue; } on ? g.lineTo(X(r.t), ymap(v)) : g.moveTo(X(r.t), ymap(v)); on = true; }
      g.stroke();
    };
    line("a", "#6f9bff", Y);
    line("l", "#ffc145", Y);
    // franja de riesgo
    const P = p => pTop + (1 - p) * pH;
    g.fillStyle = "rgba(255,255,255,.04)"; g.fillRect(padL, pTop, w - padL - padR, pH);
    g.setLineDash([4, 3]); g.lineWidth = 1;
    for (const [th, c] of [[this.t1, "#ffc145"], [this.t2, "#ff5b6e"]]) {
      g.strokeStyle = c; g.beginPath(); g.moveTo(padL, P(th)); g.lineTo(w - padR, P(th)); g.stroke();
    }
    g.setLineDash([]);
    if (vis.some(r => r.p2 !== undefined && r.p2 !== r.p)) line("p2", "rgba(255,91,110,.85)", P, 1);   // p2 (≤60 s) del modelo de ML
    line("p", "#e8eaf6", P, 1.5);
    g.fillStyle = "#8a92bd";
    g.fillText("t2", 10, P(this.t2) + 3); g.fillText("t1", 10, P(this.t1) + 3);
    // leyenda
    g.fillStyle = "#6f9bff"; g.fillText("● " + labels.a, padL + 4, 12);
    g.fillStyle = "#ffc145"; g.fillText("● " + labels.l, padL + 70, 12);
    g.fillStyle = "#c9cdea"; g.fillText(labels.p, padL + 4, pTop - 2);
  }
}
