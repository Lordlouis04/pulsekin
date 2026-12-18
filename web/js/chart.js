// PulseKin · gráfica en vivo (canvas, sin librerías): pulso de Andrea y Lucía, fondo con el nivel de Lucía y,
// abajo, la probabilidad de riesgo p (frente a t1) y, con el modelo de ML, p2 (frente a t2).
// colores según el tema (data-theme en <html>, ver js/theme.js)
const PALETTES = {
  light: {lvl: ["rgba(61,220,132,0)", "rgba(224,161,0,.14)", "rgba(240,110,30,.16)", "rgba(229,55,79,.18)"],
    axis: "#7a869a", grid: "rgba(15,23,42,.08)", a: "#2f5bea", l: "#e08a00", band: "rgba(15,23,42,.035)",
    t1: "#e0a100", t2: "#e5374f", p2: "rgba(229,55,79,.8)", p: "#1f2a44", plabel: "#475569"},
  dark: {lvl: ["rgba(61,220,132,0)", "rgba(255,193,69,.13)", "rgba(255,122,47,.17)", "rgba(255,59,85,.22)"],
    axis: "#8a93a8", grid: "rgba(255,255,255,.06)", a: "#6f9bff", l: "#ffc145", band: "rgba(255,255,255,.03)",
    t1: "#ffc145", t2: "#ff5b6e", p2: "rgba(255,91,110,.85)", p: "#e6ebf5", plabel: "#c3cadb"},
};
const palette = () => PALETTES[document.documentElement.dataset.theme] || PALETTES.light;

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
    if (this.last && w && h) this.draw(this.last.rows, this.last.labels);
  }
  // rows: [{t, a, l, p, p2, lvl}] ordenadas por t
  draw(rows, labels = {a: "Andrea", l: "Lucía", p: "riesgo p"}) {
    this.last = {rows, labels};
    const {g, w, h, span} = this;
    g.clearRect(0, 0, w, h);
    const C = palette();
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
      g.fillStyle = C.lvl[vis[i].lvl];
      g.fillRect(X(vis[i - 1].t), 0, X(vis[i].t) - X(vis[i - 1].t) + 0.5, hrH);
    }
    // rejilla
    g.font = "10px 'Space Mono', ui-monospace, monospace"; g.fillStyle = C.axis; g.strokeStyle = C.grid; g.lineWidth = 1;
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
    line("a", C.a, Y);
    line("l", C.l, Y);
    // franja de riesgo
    const P = p => pTop + (1 - p) * pH;
    g.fillStyle = C.band; g.fillRect(padL, pTop, w - padL - padR, pH);
    g.setLineDash([4, 3]); g.lineWidth = 1;
    for (const [th, c] of [[this.t1, C.t1], [this.t2, C.t2]]) {
      g.strokeStyle = c; g.beginPath(); g.moveTo(padL, P(th)); g.lineTo(w - padR, P(th)); g.stroke();
    }
    g.setLineDash([]);
    if (vis.some(r => r.p2 !== undefined && r.p2 !== r.p)) line("p2", C.p2, P, 1);   // p2 (≤60 s) del modelo de ML
    line("p", C.p, P, 1.5);
    g.fillStyle = C.axis;
    g.fillText("t2", 10, P(this.t2) + 3); g.fillText("t1", 10, P(this.t1) + 3);
    // leyenda
    g.fillStyle = C.a; g.fillText("● " + labels.a, padL + 4, 12);
    g.fillStyle = C.l; g.fillText("● " + labels.l, padL + 70, 12);
    g.fillStyle = C.plabel; g.fillText(labels.p, padL + 4, pTop - 2);
  }
}
