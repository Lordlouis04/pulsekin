// PulseKin · historial de pulso y avisos guardado en este navegador, e informe imprimible de los últimos X días
// para enviárselo al médico (se abre en una pestaña nueva: «Imprimir / Guardar PDF» y «Descargar CSV»).
// Guarda un resumen por día (media, mín, máx, minutos con datos, histograma) y los episodios (nivel ≥ 1, caídas),
// nunca las muestras sueltas. Todo se queda en el localStorage de este navegador.
import {getLang} from "./i18n.js";

const KEY = "pk_health_v1", KEEP_DAYS = 120, BIN = 5, BIN_MIN = 30, BINS = 36;   // histograma 30–209 lpm
const pad = n => String(n).padStart(2, "0");
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const emptyDay = () => ({n: 0, sum: 0, min: 999, max: 0, minutes: 0, lastMin: -1, hist: Array(BINS).fill(0)});

export class HealthLog {
  constructor() {
    try { this.data = JSON.parse(localStorage.getItem(KEY)) || null; } catch { this.data = null; }
    if (!this.data?.days) this.data = {days: {}, events: []};
    this.dirty = false;
    setInterval(() => this.save(), 10000);
    addEventListener("pagehide", () => this.save());
  }
  save() {
    if (!this.dirty) return;
    const cut = dayKey(new Date(Date.now() - KEEP_DAYS * 864e5));
    for (const k of Object.keys(this.data.days)) if (k < cut) delete this.data.days[k];
    this.data.events = this.data.events.filter(e => e.ts >= Date.now() - KEEP_DAYS * 864e5).slice(-2000);
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.dirty = false; } catch {}
  }
  // una lectura de pulso (lpm) de "lucia" o "andrea", con la hora real del reloj
  sample(who, hr, now = new Date()) {
    if (!(hr > 25 && hr < 230)) return;
    const day = (this.data.days[dayKey(now)] ??= {});
    const d = (day[who] ??= emptyDay());
    d.n++; d.sum += hr; d.min = Math.min(d.min, hr); d.max = Math.max(d.max, hr);
    const m = now.getHours() * 60 + now.getMinutes();
    if (m !== d.lastMin) { d.minutes++; d.lastMin = m; }
    d.hist[Math.max(0, Math.min(BINS - 1, Math.floor((hr - BIN_MIN) / BIN)))]++;
    this.dirty = true;
  }
  // episodio: {who, kind: "level"|"fall", level, reason, place, hr}
  event(e) { this.data.events.push({ts: Date.now(), ...e}); this.dirty = true; this.save(); }
  clear() { this.data = {days: {}, events: []}; this.dirty = true; this.save(); }
}

// ---------------- datos de ejemplo (solo para la demo, marcados como tales en el informe) ----------------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const seedOf = (k, who) => [...(k + who)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function demoDay(k, who) {
  const r = rng(seedOf(k, who)), lucia = who === "lucia";
  const mean = lucia ? 80 + r() * 9 : 67 + r() * 6, rest = mean - (lucia ? 18 : 12) - r() * 4;
  const d = emptyDay();
  d.minutes = Math.round(600 + r() * 420);
  for (let i = 0; i < d.minutes; i++) {
    const u = r(), hr = Math.round(u < .45 ? rest + r() * 10 : u < .9 ? mean - 5 + r() * 18 : mean + 15 + r() * (lucia ? 45 : 35));
    d.n++; d.sum += hr; d.min = Math.min(d.min, hr); d.max = Math.max(d.max, hr);
    d.hist[Math.max(0, Math.min(BINS - 1, Math.floor((hr - BIN_MIN) / BIN)))]++;
  }
  const events = [];
  if (lucia) {
    const date = new Date(k + "T00:00:00");
    const add = (level, reason) => events.push({who, kind: "level", level, reason, demo: true,
      place: ["casa", "upv", "metro", "calle"][Math.floor(r() * 4)], hr: Math.round(level === 2 ? 52 + r() * 10 : 118 + r() * 20),
      ts: +date + (8 + r() * 13) * 36e5});
    const n1 = Math.floor(r() * 3); for (let i = 0; i < n1; i++) add(1, ES_EN("pulso alto sin moverse", "high pulse while still"));
    if (r() < .18) add(2, ES_EN("caída del pulso", "pulse drop"));
  }
  return {d, events};
}
const ES_EN = (es, en) => getLang() === "en" ? en : es;

// ---------------- cálculo del informe ----------------
function percentileFromHist(hist, q) {
  const tot = hist.reduce((a, b) => a + b, 0); if (!tot) return null;
  let acc = 0; for (let i = 0; i < hist.length; i++) { acc += hist[i]; if (acc >= q * tot) return Math.round(BIN_MIN + i * BIN + BIN / 2); }
  return null;
}
export function buildReport(log, {days, who, demoFill}) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const rows = [], events = [];
  const tot = emptyDay();
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(+today - i * 864e5), k = dayKey(date);
    let d = log.data.days[k]?.[who], demo = false;
    if ((!d || !d.n) && demoFill) { const g = demoDay(k, who); d = g.d; demo = true; events.push(...g.events); }
    const evs = log.data.events.filter(e => e.who === who && dayKey(new Date(e.ts)) === k);
    events.push(...evs);
    if (d && d.n) {
      tot.n += d.n; tot.sum += d.sum; tot.min = Math.min(tot.min, d.min); tot.max = Math.max(tot.max, d.max); tot.minutes += d.minutes;
      d.hist.forEach((v, j) => tot.hist[j] += v);
    }
    rows.push({k, date, demo, has: !!(d && d.n), mean: d?.n ? Math.round(d.sum / d.n) : null, min: d?.n ? d.min : null, max: d?.n ? d.max : null,
      minutes: d?.minutes || 0, rest: d?.n ? percentileFromHist(d.hist, .1) : null});
  }
  for (const r of rows) {
    const evs = events.filter(e => dayKey(new Date(e.ts)) === r.k);
    r.n1 = evs.filter(e => e.kind === "level" && e.level === 1).length;
    r.n2 = evs.filter(e => e.kind === "level" && e.level === 2).length;
    r.n3 = evs.filter(e => e.kind === "level" && e.level === 3).length;
    r.falls = evs.filter(e => e.kind === "fall").length;
  }
  events.sort((a, b) => a.ts - b.ts);
  return {
    who, days, rows, events, generated: new Date(), anyDemo: rows.some(r => r.demo),
    summary: {
      mean: tot.n ? Math.round(tot.sum / tot.n) : null, min: tot.n ? tot.min : null, max: tot.n ? tot.max : null,
      rest: percentileFromHist(tot.hist, .1), hours: Math.round(tot.minutes / 6) / 10,
      daysWithData: rows.filter(r => r.has).length,
      n1: rows.reduce((a, r) => a + r.n1, 0), n2: rows.reduce((a, r) => a + r.n2, 0), n3: rows.reduce((a, r) => a + r.n3, 0),
      falls: rows.reduce((a, r) => a + r.falls, 0),
    },
  };
}

// ---------------- informe en HTML (pestaña nueva) ----------------
const L = {
  es: {
    title: "Informe de pulso", patient: "Paciente", period: "Periodo", generated: "Generado el", source: "Fuente de datos",
    src_lucia: "Simulador fisiológico de PulseKin (Lucía, cobaya virtual)", src_andrea: "Reloj de Andrea (Mi Band 4 u otro reloj conectado por Bluetooth)",
    last: n => `últimos ${n} días`, summary: "Resumen", mean: "FC media", rest: "FC en reposo (aprox.)", min: "FC mínima", max: "FC máxima",
    hours: "Horas registradas", days_data: "Días con datos", alerts: "Avisos", falls: "Caídas detectadas",
    daily: "Pulso por día", table: "Detalle diario", date: "Fecha", rec: "Registro", lvl: "Nivel", n1: "N1", n2: "N2", n3: "N3",
    episodes: "Episodios", none_ep: "Sin episodios en el periodo.", time: "Fecha y hora", place: "Lugar", reason: "Motivo", hr: "FC",
    fall: "Caída", no_data: "sin datos", example: "ejemplo", bpm: "lpm",
    demo_banner: "Contiene DATOS DE EJEMPLO para la demostración (días marcados como «ejemplo»). No son mediciones reales.",
    empty: "No hay datos guardados en este navegador para este periodo. Deja la demo funcionando (o conecta la pulsera) unos minutos, o marca «Rellenar con datos de ejemplo».",
    notes: "Observaciones del médico", legend_lv: "N1: aviso al usuario · N2: llamada a la familia · N3: emergencia",
    disclaimer: "PulseKin es un prototipo académico (Samsung Innovation Campus 2026B) y no es un dispositivo médico. La FC en reposo es una estimación (percentil 10). La tensión arterial del simulador no se incluye.",
    print: "Imprimir / Guardar PDF", csv: "Descargar CSV", email: "Preparar email",
    mail_subject: "Informe de pulso PulseKin", mail_body: "Adjunto el informe de pulso de PulseKin (guárdalo como PDF con «Imprimir / Guardar PDF» y adjúntalo).",
    places: {casa: "casa", upv: "UPV", metro: "metro", calle: "calle"}, lvl_name: ["Normal", "Aviso al usuario", "Llamada a la familia", "Emergencia"],
  },
  en: {
    title: "Heart rate report", patient: "Patient", period: "Period", generated: "Generated on", source: "Data source",
    src_lucia: "PulseKin physiological simulator (Lucía, virtual subject)", src_andrea: "Andrea's watch (Mi Band 4 or another Bluetooth watch)",
    last: n => `last ${n} days`, summary: "Summary", mean: "Mean HR", rest: "Resting HR (approx.)", min: "Min HR", max: "Max HR",
    hours: "Hours recorded", days_data: "Days with data", alerts: "Alerts", falls: "Falls detected",
    daily: "Heart rate per day", table: "Daily detail", date: "Date", rec: "Recorded", lvl: "Level", n1: "L1", n2: "L2", n3: "L3",
    episodes: "Episodes", none_ep: "No episodes in this period.", time: "Date and time", place: "Place", reason: "Reason", hr: "HR",
    fall: "Fall", no_data: "no data", example: "example", bpm: "bpm",
    demo_banner: "Contains EXAMPLE DATA for the demo (days marked «example»). These are not real measurements.",
    empty: "No data saved in this browser for this period. Leave the demo running (or connect the band) for a few minutes, or tick «Fill with example data».",
    notes: "Doctor's notes", legend_lv: "L1: user warning · L2: family call · L3: emergency",
    disclaimer: "PulseKin is an academic prototype (Samsung Innovation Campus 2026B) and not a medical device. Resting HR is an estimate (10th percentile). The simulator's blood pressure is not included.",
    print: "Print / Save PDF", csv: "Download CSV", email: "Prepare email",
    mail_subject: "PulseKin heart rate report", mail_body: "Please find attached my PulseKin heart rate report (save it as PDF with «Print / Save PDF» and attach it).",
    places: {casa: "home", upv: "UPV", metro: "metro", calle: "street"}, lvl_name: ["Normal", "User warning", "Family call", "Emergency"],
  },
};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);

function chartSVG(rows, l) {
  const W = 720, H = 220, pl = 36, pr = 10, pt = 14, pb = 28;
  const vals = rows.filter(r => r.has);
  let lo = 40, hi = 160;
  for (const r of vals) { lo = Math.min(lo, r.min - 5); hi = Math.max(hi, r.max + 5); }
  lo = Math.floor(lo / 20) * 20; hi = Math.ceil(hi / 20) * 20;
  const n = rows.length, bw = (W - pl - pr) / n;
  const X = i => pl + bw * i + bw / 2, Y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(l.daily)}">`;
  for (let v = lo; v <= hi; v += 20) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${pl - 6}" y="${Y(v) + 3}" class="ax" text-anchor="end">${v}</text>`;
  const every = Math.ceil(n / 15);
  rows.forEach((r, i) => {
    if (i % every === 0 || i === n - 1) s += `<text x="${X(i)}" y="${H - 8}" class="ax" text-anchor="middle">${r.date.getDate()}/${r.date.getMonth() + 1}</text>`;
    if (!r.has) return;
    const w = Math.max(3, Math.min(14, bw * .45));
    s += `<rect x="${X(i) - w / 2}" y="${Y(r.max)}" width="${w}" height="${Math.max(1, Y(r.min) - Y(r.max))}" rx="${w / 2}" class="rng${r.demo ? " demo" : ""}"/>`;
    s += `<circle cx="${X(i)}" cy="${Y(r.mean)}" r="3.2" class="mean"/>`;
    if (r.n2 || r.n3) s += `<circle cx="${X(i)}" cy="${pt + 2}" r="3" class="ep"/>`;
  });
  return s + "</svg>";
}

export function reportHTML(rep, {who, name}) {
  const lang = getLang() === "en" ? "en" : "es", l = L[lang], S = rep.summary;
  const fmtD = d => d.toLocaleDateString(lang, {weekday: "short", day: "numeric", month: "short"});
  const fmtDT = ts => new Date(ts).toLocaleString(lang, {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
  const first = rep.rows[0].date, last = rep.rows.at(-1).date;
  const v = x => x == null ? "–" : x;
  const card = (label, val, unit = "") => `<div class="kpi"><div class="kl">${esc(label)}</div><div class="kv">${esc(v(val))}${val != null && unit ? ` <small>${unit}</small>` : ""}</div></div>`;
  const tableRows = rep.rows.slice().reverse().map(r => `<tr${r.has ? "" : ' class="nodata"'}>
    <td>${esc(fmtD(r.date))}${r.demo ? ` <span class="tag">${l.example}</span>` : ""}</td>
    <td>${r.has ? `${Math.floor(r.minutes / 60)} h ${pad(r.minutes % 60)} min` : l.no_data}</td>
    <td>${v(r.mean)}</td><td>${v(r.rest)}</td><td>${v(r.min)}</td><td>${v(r.max)}</td>
    <td class="c">${r.n1 || ""}</td><td class="c">${r.n2 ? `<b class="w">${r.n2}</b>` : ""}</td><td class="c">${r.n3 ? `<b class="e">${r.n3}</b>` : ""}</td></tr>`).join("");
  const eps = rep.events.filter(e => e.kind === "fall" || e.level >= 1);
  const epRows = eps.map(e => `<tr><td>${esc(fmtDT(e.ts))}${e.demo ? ` <span class="tag">${l.example}</span>` : ""}</td>
    <td>${e.kind === "fall" ? `<b class="e">${l.fall}</b>` : `<span class="lv l${e.level}">${l.n1.replace("1", "")}${e.level} · ${esc(l.lvl_name[e.level])}</span>`}</td>
    <td>${esc(l.places[e.place] || e.place || "–")}</td><td>${esc(e.reason || "")}</td><td>${e.hr ? `${e.hr} ${l.bpm}` : "–"}</td></tr>`).join("");
  const csv = ["date,demo,minutes,mean_hr,rest_hr,min_hr,max_hr,l1,l2,l3,falls",
    ...rep.rows.map(r => [r.k, r.demo ? 1 : 0, r.minutes, r.mean ?? "", r.rest ?? "", r.min ?? "", r.max ?? "", r.n1, r.n2, r.n3, r.falls].join(","))].join("\n");
  const file = `pulsekin_informe_${who}_${dayKey(first)}_${dayKey(last)}`;
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(l.title)} · ${esc(name)} · ${dayKey(first)} – ${dayKey(last)}</title>
<style>
  @font-face { font-family: "VT323"; src: url(${new URL("vendor/fonts/vt323-latin-400-normal.woff2", location.href)}) format("woff2"); }
  @font-face { font-family: "Space Mono"; src: url(${new URL("vendor/fonts/space-mono-latin-400-normal.woff2", location.href)}) format("woff2"); }
  :root { --blue: #1428A0; --coral: #f0506e; --text: #16213a; --muted: #64748b; --line: #e3e8f0; --soft: #f4f6fa; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--soft); color: var(--text); font: 14px/1.45 Inter, "Segoe UI", system-ui, sans-serif; }
  .bar { position: sticky; top: 0; display: flex; gap: 8px; justify-content: flex-end; padding: 10px 16px; background: #fff; border-bottom: 1px solid var(--line); z-index: 2; }
  .bar button, .bar a { font: inherit; font-size: 13px; padding: 8px 14px; border-radius: 10px; border: 1px solid #d4dbe7; background: #fff; color: var(--text); cursor: pointer; text-decoration: none; }
  .bar .primary { background: var(--blue); border-color: var(--blue); color: #fff; font-weight: 600; }
  .page { max-width: 820px; margin: 20px auto; background: #fff; padding: 34px 40px; border-radius: 14px; box-shadow: 0 4px 20px rgba(16,24,40,.08); }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid var(--blue); padding-bottom: 14px; }
  .logo { font-weight: 800; font-size: 22px; color: var(--blue); } .logo span { color: var(--coral); }
  .logo small { display: block; font: 11px "Space Mono", monospace; color: var(--muted); letter-spacing: .04em; }
  h1 { margin: 0; font-size: 20px; text-align: right; } .meta { font-size: 12.5px; color: var(--muted); text-align: right; }
  .info { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 20px; margin: 16px 0; font-size: 13px; }
  .info b { color: var(--muted); font-weight: 600; margin-right: 6px; }
  h2 { font: 700 11.5px "Space Mono", monospace; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); margin: 24px 0 10px; display: flex; gap: 8px; align-items: center; }
  h2::before { content: "▸"; color: var(--coral); } h2::after { content: ""; flex: 1; border-bottom: 1px dashed #d4dbe7; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .kpi { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; }
  .kl { font-size: 11.5px; color: var(--muted); } .kv { font: 36px/1 "VT323", monospace; color: var(--blue); margin-top: 4px; } .kv small { font: 12px Inter, sans-serif; color: var(--muted); }
  .chart { width: 100%; height: auto; border: 1px solid var(--line); border-radius: 12px; }
  .chart .grid { stroke: #eef1f6; } .chart .ax { font: 10px "Space Mono", monospace; fill: var(--muted); }
  .chart .rng { fill: rgba(47,91,234,.28); } .chart .rng.demo { fill: rgba(47,91,234,.14); stroke: rgba(47,91,234,.4); stroke-dasharray: 2 2; }
  .chart .mean { fill: var(--blue); } .chart .ep { fill: #e4691c; }
  .legend { font-size: 11.5px; color: var(--muted); margin-top: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th { text-align: left; font-weight: 600; color: var(--muted); border-bottom: 2px solid var(--line); padding: 6px 6px; font-size: 11.5px; }
  td { border-bottom: 1px solid var(--line); padding: 6px; font-variant-numeric: tabular-nums; } td.c, th.c { text-align: center; }
  tr.nodata td { color: #a3acbd; }
  .tag { font: 10px "Space Mono", monospace; background: #fdf3d9; color: #8a5f00; padding: 1px 5px; border-radius: 4px; }
  .w { color: #b84f0f; } .e { color: #c42b44; } .lv.l1 { color: #8a5f00; } .lv.l2 { color: #b84f0f; font-weight: 600; } .lv.l3 { color: #c42b44; font-weight: 700; }
  .warn { background: #fdf3d9; color: #6b4a00; border: 1px solid #f3dc9a; padding: 10px 12px; border-radius: 10px; margin-top: 14px; font-size: 13px; }
  .notes { border: 1px solid var(--line); border-radius: 12px; min-height: 90px; padding: 10px; }
  .disc { font-size: 11px; color: var(--muted); margin-top: 20px; border-top: 1px solid var(--line); padding-top: 10px; }
  @media print { body { background: #fff; } .bar { display: none; } .page { box-shadow: none; margin: 0; max-width: none; padding: 0; } @page { margin: 14mm; } tr, .kpi { break-inside: avoid; } }
  @media (max-width: 640px) { .page { padding: 20px; } .kpis { grid-template-columns: 1fr 1fr; } .info { grid-template-columns: 1fr; } }
</style></head><body>
<div class="bar">
  <a id="mail" href="mailto:?subject=${encodeURIComponent(l.mail_subject)}&body=${encodeURIComponent(l.mail_body)}">${l.email}</a>
  <button id="csv">${l.csv}</button><button class="primary" onclick="print()">${l.print}</button>
</div>
<div class="page">
  <header><div class="logo">Pulse<span>Kin</span><small>// ${esc(l.title).toUpperCase()}</small></div>
    <div><h1>${esc(l.title)}</h1><div class="meta">${esc(l.generated)} ${esc(rep.generated.toLocaleString(lang, {dateStyle: "long", timeStyle: "short"}))}</div></div></header>
  <div class="info">
    <div><b>${l.patient}</b>${esc(name)}</div>
    <div><b>${l.period}</b>${esc(first.toLocaleDateString(lang))} – ${esc(last.toLocaleDateString(lang))} (${l.last(rep.days)})</div>
    <div><b>${l.source}</b>${who === "andrea" ? l.src_andrea : l.src_lucia}</div>
    <div><b>${l.days_data}</b>${S.daysWithData} / ${rep.days}</div>
  </div>
  ${rep.anyDemo ? `<div class="warn">⚠ ${l.demo_banner}</div>` : ""}
  ${!S.daysWithData ? `<div class="warn">${l.empty}</div>` : ""}
  <h2>${l.summary}</h2>
  <div class="kpis">
    ${card(l.mean, S.mean, l.bpm)}${card(l.rest, S.rest, l.bpm)}${card(l.min, S.min, l.bpm)}${card(l.max, S.max, l.bpm)}
    ${card(l.hours, S.daysWithData ? S.hours : null, "h")}${card(`${l.alerts} ${l.n1}`, S.n1)}${card(`${l.alerts} ${l.n2} / ${l.n3}`, `${S.n2} / ${S.n3}`)}${card(l.falls, S.falls)}
  </div>
  <h2>${l.daily}</h2>
  ${chartSVG(rep.rows, l)}
  <div class="legend">▮ ${lang === "en" ? "min–max range" : "rango mín–máx"} · ● ${lang === "en" ? "mean" : "media"} · <span style="color:#e4691c">●</span> ${lang === "en" ? "day with L2/L3 episode" : "día con episodio N2/N3"}</div>
  <h2>${l.table}</h2>
  <table><thead><tr><th>${l.date}</th><th>${l.rec}</th><th>${l.mean}</th><th>${l.rest}</th><th>${l.min}</th><th>${l.max}</th><th class="c">${l.n1}</th><th class="c">${l.n2}</th><th class="c">${l.n3}</th></tr></thead>
  <tbody>${tableRows}</tbody></table>
  <div class="legend">${l.legend_lv} · ${l.bpm}</div>
  <h2>${l.episodes}</h2>
  ${eps.length ? `<table><thead><tr><th>${l.time}</th><th>${l.lvl}</th><th>${l.place}</th><th>${l.reason}</th><th>${l.hr}</th></tr></thead><tbody>${epRows}</tbody></table>` : `<p class="legend">${l.none_ep}</p>`}
  <h2>${l.notes}</h2>
  <div class="notes"></div>
  <p class="disc">${l.disclaimer}</p>
</div>
<script>
  document.getElementById("csv").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([${JSON.stringify(csv)}], {type: "text/csv"}));
    a.download = ${JSON.stringify(file + ".csv")}; a.click();
  };
</script>
</body></html>`;
}

export function openReport(log, opts) {
  log.save();
  const rep = buildReport(log, opts);
  const url = URL.createObjectURL(new Blob([reportHTML(rep, opts)], {type: "text/html"}));
  const w = window.open(url, "_blank");
  if (!w) location.href = url;              // si el navegador bloquea la pestaña nueva, se abre en esta
  return rep;
}
