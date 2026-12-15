// PulseKin · «vista app»: lo que vería en su móvil la persona que lleva la pulsera (en lugar del panel de control).
// Va en vivo con la misma simulación: nivel, pulso, cuenta atrás y emergencia. Desde la app Lucía puede actuar
// (sentarse, tumbarse, beber, «estoy bien») igual que con los botones del panel. Andrea solo muestra su pulso real.
import {getLang} from "./i18n.js";
import {voiceText} from "./audio.js";
import {dayKey} from "./report.js";

const $ = s => document.querySelector(s);
const TX = {
  es: {
    today: "Hoy", history: "Historial", contacts: "Ajustes",
    hello: n => `Hola, ${n}`, bpm: "lpm",
    st0: "Todo bien", st0s: "Tu pulso está normal. Te avisaremos si algo cambia.",
    st1: "Cuidado: posible mareo", st2: "Riesgo alto de desmayo", st2s: c => `Hemos llamado a ${c} para avisarle.`,
    st3: "Pidiendo ayuda", st3s: c => `El reloj está explicando en voz alta qué hacer. ${c} ha recibido un SMS.`,
    do_now: "Haz esto ahora", sit: "🪑 Me siento", lie: "🛏️ Me tumbo", drink: "💧 Bebo agua",
    cd_q: "¿Te has caído?", cd_s: "Si no respondes, pediremos ayuda a quien esté cerca.", ok: "Estoy bien",
    im_ok: "Ya estoy bien", improving: "Vas mejorando. Sigue así unos minutos.",
    last3: "Pulso · últimos 3 min", device: "Pulsera", dev_band: "conectado", dev_stale: "sin lecturas",
    dev_demo: "Reloj sin conectar · datos de demo", dev_replay: "Grabación", dev_sim: "Pulsera simulada",
    today_sum: "Resumen de hoy", avg: "media", min: "mín", max: "máx", alerts: "avisos",
    week: "Pulso medio · 7 días", episodes: "Episodios recientes", none: "Sin episodios. ¡Bien!",
    lvl: ["Normal", "Aviso", "Llamada a la familia", "Emergencia"], fall: "Caída detectada",
    contact: "Contacto de emergencia", c_role: "Recibe la llamada (nivel 2) y el SMS (nivel 3)",
    place: "Dónde estás", msg_lang: "Idioma del mensaje a testigos", msg_es: "Español",
    report: "Informe para el médico", report_s: "Desde el panel: «Crear informe»",
    how: "Cómo funciona", how1: "1 · Aviso suave si notamos que puedes marearte",
    how2: "2 · Llamada a tu familia si el riesgo sigue alto", how3: "3 · Si te caes y no respondes, el reloj pide ayuda en voz alta",
    andrea_note: "Andrea es el gemelo digital: aquí se ve su pulso real. Los avisos de la demo los vive Lucía.",
    demo: "demo", places: {casa: "En casa", upv: "En la UPV", metro: "En el andén del metro", calle: "En la calle"},
  },
  en: {
    today: "Today", history: "History", contacts: "Settings",
    hello: n => `Hi, ${n}`, bpm: "bpm",
    st0: "All good", st0s: "Your heart rate is normal. We'll let you know if anything changes.",
    st1: "Careful: you may feel faint", st2: "High risk of fainting", st2s: c => `We have called ${c} to let them know.`,
    st3: "Asking for help", st3s: c => `Your watch is telling people nearby what to do. ${c} got a text.`,
    do_now: "Do this now", sit: "🪑 I'll sit down", lie: "🛏️ I'll lie down", drink: "💧 I'll drink water",
    cd_q: "Did you fall?", cd_s: "If you don't respond, we'll ask people nearby for help.", ok: "I'm okay",
    im_ok: "I'm okay now", improving: "You're getting better. Keep it up for a few minutes.",
    last3: "Heart rate · last 3 min", device: "Band", dev_band: "connected", dev_stale: "not reading",
    dev_demo: "Watch not connected · demo data", dev_replay: "Recording", dev_sim: "Simulated band",
    today_sum: "Today", avg: "avg", min: "min", max: "max", alerts: "alerts",
    week: "Average heart rate · 7 days", episodes: "Recent episodes", none: "No episodes. Nice!",
    lvl: ["Normal", "Warning", "Family call", "Emergency"], fall: "Fall detected",
    contact: "Emergency contact", c_role: "Gets the call (level 2) and the text (level 3)",
    place: "Where you are", msg_lang: "Language of the message to bystanders", msg_es: "Spanish",
    report: "Report for the doctor", report_s: "From the panel: “Create report”",
    how: "How it works", how1: "1 · Gentle warning if we notice you may faint",
    how2: "2 · Call to your family if the risk stays high", how3: "3 · If you fall and don't respond, the watch asks for help out loud",
    andrea_note: "Andrea is the digital twin: this shows her real heart rate. Lucía lives the demo alerts.",
    demo: "demo", places: {casa: "At home", upv: "At the UPV", metro: "On the metro platform", calle: "In the street"},
  },
};
const tx = k => TX[getLang()][k] ?? TX.es[k];

export class AppView {
  constructor(app) {
    this.app = app; this.who = "lucia"; this.tab = "today"; this.on = false; this.sig = "";
    this.root = $("#appview");
    this.screen = this.root.querySelector(".ap-screen");
    for (const b of this.root.querySelectorAll("[data-who]"))
      b.addEventListener("click", () => { this.who = b.dataset.who; this.sig = ""; this.render(); });
    this.root.addEventListener("click", e => {
      const b = e.target.closest("[data-ap]"); if (!b) return;
      const k = b.dataset.ap;
      if (k.startsWith("tab:")) { this.tab = k.slice(4); this.sig = ""; }
      else if (k === "ok_cd") app.cancelCountdown();
      else if (k === "ok_l3") app.respond();
      else app.act(s => ({sit: () => s.sit(), lie: () => s.lie(true), drink: () => s.drink()})[k]());
      this.render();
    });
    setInterval(() => { if (this.on) this.clock(); }, 10000);
  }
  toggle(on = !this.on) {
    this.on = on;
    document.body.classList.toggle("app-mode", on);
    $("#app-toggle").classList.toggle("on", on);
    this.sig = ""; this.render();
    dispatchEvent(new Event("resize"));            // la escena 3D se reajusta al nuevo ancho
  }
  clock() {
    const d = new Date();
    this.root.querySelector(".ap-time").textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  state() {
    const a = this.app, L = this.who === "lucia";
    const lvl = L ? a.engine.level : 0, cd = L && !!a.engine.countdown;
    const hr = L ? a.lucia.out.hr : a.andrea.out.hr;
    return {L, lvl, cd, hr, name: L ? "Lucía" : "Andrea", improving: L && lvl === 1 && a.engine.p < a.engine.t1};
  }

  render() {
    if (!this.on) return;
    for (const b of this.root.querySelectorAll("[data-who]")) b.classList.toggle("on", b.dataset.who === this.who);
    this.clock();
    const s = this.state();
    // la estructura solo se rehace si cambia algo que la afecta; el pulso y la gráfica se actualizan siempre
    const sig = [this.tab, this.who, s.lvl, s.cd, s.improving, getLang(), this.app.place, this.deviceText()].join("|");
    if (sig !== this.sig) { this.sig = sig; this.screen.innerHTML = this.build(s); }
    this.root.querySelector(".ap-phone").className = `ap-phone lvl${s.cd ? 3 : s.lvl}`;
    const hr = this.screen.querySelector(".ap-hr b"); if (hr) hr.textContent = s.hr ?? "--";
    const n = this.screen.querySelector(".ap-cd-num");
    if (n) n.textContent = Math.max(0, 10 - Math.floor(this.app.lucia.s.t - this.app.engine.countdown.start));
    this.spark();
  }

  deviceText() {
    if (this.who === "lucia") return tx("dev_sim");
    const A = this.app.andrea;
    const w = A.watch?.short || "Mi Band 4";
    if (A.mode === "band") return `${w} ${tx("dev_band")}` + (A.extra?.battery ? ` · 🔋${A.extra.battery}%` : "");
    if (A.connected) return `${w} ${tx("dev_stale")}`;
    return A.mode === "replay" ? `${tx("dev_replay")}: ${A.replay.name}` : tx("dev_demo");
  }
  caregiver() { return getLang() === "es" ? "tu madre" : "your mum"; }

  build(s) {
    const tabs = ["today", "history", "contacts"].map(k =>
      `<button data-ap="tab:${k}" class="${this.tab === k ? "on" : ""}">${tx(k)}</button>`).join("");
    const body = this.tab === "today" ? this.today(s) : this.tab === "history" ? this.history(s) : this.settings(s);
    return `<div class="ap-body">${body}</div><nav class="ap-tabs">${tabs}</nav>`;
  }

  today(s) {
    if (s.cd) return `<div class="ap-alert l3 big"><div class="ap-cd-q">${tx("cd_q")}</div><div class="ap-cd-num"></div>
      <p>${tx("cd_s")}</p><button class="ap-btn white" data-ap="ok_cd">${tx("ok")}</button></div>`;
    const cg = this.caregiver(), C = cg[0].toUpperCase() + cg.slice(1);
    const st = s.lvl === 3 ? [tx("st3"), tx("st3s")(C)] : s.lvl === 2 ? [tx("st2"), tx("st2s")(cg)]
      : s.lvl === 1 ? [tx("st1"), s.improving ? tx("improving") : voiceText("n1_aviso")] : [tx("st0"), tx("st0s")];
    const acts = s.L && (s.lvl === 1 || s.lvl === 2) ? `<div class="ap-card"><div class="ap-h">${tx("do_now")}</div>
      <div class="ap-acts"><button data-ap="sit">${tx("sit")}</button><button data-ap="lie">${tx("lie")}</button>
      <button data-ap="drink">${tx("drink")}</button></div></div>` : "";
    const l3 = s.lvl === 3 ? `<button class="ap-btn white" data-ap="ok_l3">${tx("im_ok")}</button>` : "";
    return `<p class="ap-hello">${tx("hello")(s.name)}</p>
      <div class="ap-status"><div class="ap-ring"><span class="ap-heart">❤</span><div class="ap-hr"><b>${s.hr ?? "--"}</b> ${tx("bpm")}</div></div>
        <div class="ap-st-t">${st[0]}</div><div class="ap-st-s">${st[1]}</div>${l3}</div>
      ${acts}
      <div class="ap-card"><div class="ap-h">${tx("last3")}</div><canvas class="ap-spark"></canvas></div>
      <div class="ap-card row"><span>⌚ ${tx("device")}</span><span class="ap-muted">${this.deviceText()}</span></div>
      ${s.L ? "" : `<p class="ap-note">${tx("andrea_note")}</p>`}`;
  }

  history(s) {
    const H = this.app.health.data, who = this.who, days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 864e5), k = dayKey(d), v = H.days[k]?.[who];
      days.push({lab: d.toLocaleDateString(getLang(), {weekday: "narrow"}), avg: v?.n ? Math.round(v.sum / v.n) : null});
    }
    const td = H.days[dayKey(new Date())]?.[who];
    const ev = H.events.filter(e => e.who === who).slice(-8).reverse();
    const max = Math.max(...days.map(d => d.avg || 0), 1);
    const bars = days.map(d => `<div class="ap-bar"><i style="height:${d.avg ? Math.round(d.avg / max * 100) : 0}%"></i>
      <span>${d.avg ?? "·"}</span><small>${d.lab}</small></div>`).join("");
    const nAl = H.events.filter(e => e.who === who && new Date(e.ts).toDateString() === new Date().toDateString()).length;
    const list = ev.length ? ev.map(e => {
      const tm = new Date(e.ts).toLocaleString(getLang(), {weekday: "short", hour: "2-digit", minute: "2-digit"});
      const what = e.kind === "fall" ? tx("fall") : `${tx("lvl")[e.level]}`;
      return `<li><span class="ap-dot lvl${e.kind === "fall" ? 3 : e.level}"></span><div><b>${what}</b>
        <small>${tm}${e.place ? " · " + (tx("places")[e.place] || e.place) : ""}${e.hr ? ` · ${e.hr} ${tx("bpm")}` : ""}</small></div></li>`;
    }).join("") : `<li class="ap-muted">${tx("none")}</li>`;
    return `<p class="ap-hello">${tx("history")}</p>
      <div class="ap-card"><div class="ap-h">${tx("today_sum")}</div><div class="ap-stats">
        <div><b>${td?.n ? Math.round(td.sum / td.n) : "--"}</b><small>${tx("avg")}</small></div>
        <div><b>${td?.n ? td.min : "--"}</b><small>${tx("min")}</small></div>
        <div><b>${td?.n ? td.max : "--"}</b><small>${tx("max")}</small></div>
        <div><b>${nAl}</b><small>${tx("alerts")}</small></div></div></div>
      <div class="ap-card"><div class="ap-h">${tx("week")}</div><div class="ap-bars">${bars}</div></div>
      <div class="ap-card"><div class="ap-h">${tx("episodes")}</div><ul class="ap-ev">${list}</ul></div>`;
  }

  settings(s) {
    const cg = getLang() === "es" ? (s.L ? "Mamá de Lucía" : "Familia de Andrea") : (s.L ? "Lucía's mum" : "Andrea's family");
    return `<p class="ap-hello">${tx("contacts")}</p>
      <div class="ap-card"><div class="ap-h">${tx("contact")}</div>
        <div class="ap-contact"><span class="ap-av">👩</span><div><b>${cg}</b><small>+34 ··· ··· ·${s.L ? "12" : "34"} · ${tx("demo")}</small></div></div>
        <p class="ap-muted">${tx("c_role")}</p></div>
      ${s.L ? `<div class="ap-card row"><span>📍 ${tx("place")}</span><span class="ap-muted">${tx("places")[this.app.place]}</span></div>` : ""}
      <div class="ap-card row"><span>🗣️ ${tx("msg_lang")}</span><span class="ap-muted">${getLang() === "es" ? tx("msg_es") : "English"}</span></div>
      <div class="ap-card row"><span>⌚ ${tx("device")}</span><span class="ap-muted">${this.deviceText()}</span></div>
      <div class="ap-card row"><span>📄 ${tx("report")}</span><span class="ap-muted">${tx("report_s")}</span></div>
      <div class="ap-card"><div class="ap-h">${tx("how")}</div><p class="ap-how">${tx("how1")}<br>${tx("how2")}<br>${tx("how3")}</p></div>`;
  }

  spark() {
    const c = this.screen.querySelector(".ap-spark"); if (!c) return;
    const w = c.clientWidth, h = 70, dpr = devicePixelRatio || 1;
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const k = this.who === "lucia" ? "l" : "a";
    const pts = this.app.history.slice(-180).map(r => r[k]).filter(v => v > 0);
    if (pts.length < 2) return;
    const lo = Math.min(...pts) - 5, hi = Math.max(...pts) + 5;
    g.strokeStyle = getComputedStyle(this.root.querySelector(".ap-phone")).getPropertyValue("--ap-accent").trim() || "#e5374f";
    g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
    pts.forEach((v, i) => { const x = i / (pts.length - 1) * w, y = h - 4 - (v - lo) / (hi - lo) * (h - 8); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  }
}
