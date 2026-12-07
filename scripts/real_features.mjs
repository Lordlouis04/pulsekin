// Características de los DATOS REALES con el MISMO código que la web (web/js/features.js y riskV0 de levels.js).
// Entrada: los CSV por segundo que dejan ml/prep_tilt.py + ml/label_tilt.py, ml/prep_dalia.py y ml/prep_rr.py.
// Salida: ml/data/processed/real_v0.csv — una fila cada 5 s:
//   source, record, t, <características>, p_rules, label, tf, assume
//   - tilt: pacientes con síncope sospechado en mesa basculante (65°). Sin movimiento; "de pie" mientras está inclinado.
//           label como en el simulador: 3 desde el síncope, 2 si faltan ≤60 s, 1 si ≤180 s, 0 si no. Se corta 30 s
//           después del síncope (luego la mesa se baja y ya no es comparable).
//   - dalia: 15 personas sanas en su día a día (caminar, escaleras, bici, conducir, comer, trabajar): label 0.
//   - rr:    Holter de 24 h de 9 adultos sanos, sin acelerómetro: dos supuestos, assume=pie (quieta de pie: cota
//            pesimista de falsas alarmas) y assume=sentada (realista). label 0.
// Uso: node scripts/real_features.mjs
import fs from "node:fs";
import path from "node:path";
import {FeatureWindow} from "../web/js/features.js";
import {riskV0} from "../web/js/levels.js";

const FEATURES = ["hr10", "hr30", "sd30", "slope30", "slope60", "dropMax", "dBase", "mot10", "mot30", "stillFor", "upright"];
const P = "ml/data/processed";
const WIN = 5, WARMUP = 60;

function readCsv(f) {
  const [head, ...lines] = fs.readFileSync(f, "utf8").trim().split(/\r?\n/);
  const cols = head.split(",");
  return lines.map(l => { const v = l.split(","); const o = {}; cols.forEach((c, i) => o[c] = v[i]); return o; });
}
const num = x => (x === "" || x === undefined ? NaN : +x);
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const quantile = (a, q) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s[Math.floor(q * (s.length - 1))]; };

const out = fs.createWriteStream(path.join(P, "real_v0.csv"));
out.write(["source", "record", "t", ...FEATURES, "p_rules", "label", "tf", "assume"].join(",") + "\n");
let rows = 0;

// stream: [{t, hr, motion, upright}], baseline, truth(t) -> {label, tf}, end
function run(source, record, stream, baseline, truth, assume = "", tEnd = Infinity) {
  const fw = new FeatureWindow({baseline});
  for (const s of stream) {
    if (s.t > tEnd) break;
    if (Number.isFinite(s.hr)) fw.push(s.t, s.hr, s.motion, s.upright);
    if (s.t >= WARMUP && s.t % WIN === 0 && fw.buf.length >= 20 && fw.buf.at(-1).t > s.t - 10) {
      const f = fw.compute(s.t);
      const {label, tf} = truth(s.t);
      const vals = FEATURES.map(k => Number.isFinite(f[k]) ? +f[k].toFixed(3) : "");
      out.write([source, record, s.t, ...vals, riskV0(f).p.toFixed(4), label, tf ?? "", assume].join(",") + "\n");
      rows++;
    }
  }
}
const lab = tf => tf === null ? 0 : tf <= 0 ? 3 : tf <= 60 ? 2 : tf <= 180 ? 1 : 0;

// --- tilt ---
const labels = readCsv(path.join(P, "tilt/_labels.csv")).filter(r => r.calidad_ok === "1");
for (const L of labels) {
  const x = readCsv(path.join(P, `tilt/${L.id}.csv`));
  const ts = L.positive === "1" ? +L.t_syncope : null;
  const stream = x.map(r => ({t: +r.t, hr: num(r.hr), motion: 0, upright: +r.t >= 300 && +r.t < 3000}));
  const base = median(stream.filter(s => s.t >= 60 && s.t < 290).map(s => s.hr));
  run("tilt", L.id, stream, base, t => { const tf = ts === null ? null : ts - t; return {label: lab(tf), tf}; },
      "", ts === null ? 3000 : ts + 30);
}
console.log("tilt", labels.length, "registros ·", rows, "filas");

// --- PPG-DaLiA ---
for (const f of fs.readdirSync(path.join(P, "dalia")).filter(f => /^S\d+\.csv$/.test(f))) {
  const x = readCsv(path.join(P, "dalia", f));
  const stream = x.map(r => ({t: +r.t, hr: num(r.hr), motion: num(r.motion), upright: r.upright === "1"}));
  const base = median(x.filter(r => r.activity === "sentado").map(r => num(r.hr)));
  run("dalia", f.replace(".csv", ""), stream, base, () => ({label: 0, tf: null}));
}
console.log("+ dalia ·", rows, "filas");

// --- Holter RR ---
for (const f of fs.readdirSync(path.join(P, "rr")).filter(f => /^\d+\.csv$/.test(f))) {
  const x = readCsv(path.join(P, "rr", f));
  const hr = x.map(r => num(r.hr));
  const base = quantile(hr, 0.3);
  for (const [assume, up] of [["pie", true], ["sentada", false]]) {
    const stream = x.map((r, i) => ({t: +r.t, hr: hr[i], motion: 0, upright: up}));
    run("rr", f.replace(".csv", ""), stream, base, () => ({label: 0, tf: null}), assume);
  }
}
out.end();
console.log("Listo:", rows, "filas → ml/data/processed/real_v0.csv");
