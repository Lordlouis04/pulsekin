// Genera el dataset sintético para entrenar el modelo (PLAN §4 y §5 paso 2.1).
// Usa EXACTAMENTE el mismo simulador (web/js/sim/physio.js), las mismas características (web/js/features.js) y el
// mismo riesgo por reglas (web/js/levels.js) que la web: lo que se entrena es lo que se ve en la demo.
//
// Uso: node scripts/gen_dataset.mjs [episodios=1500] [semilla=2026]
// Salida: ml/data/processed/sim_v0.csv — una fila cada 5 s por episodio:
//   episode, person, t, <características>, p_rules, label (0-3, horizonte hasta el desmayo), tf, phase, scenario
// Personas virtuales distintas (parámetros aleatorios, ~15 % sanas que nunca se desmayan) y guiones aleatorios de
// actividades, desencadenantes y contramedidas. La etiqueta es la "verdad" contrafactual: segundos hasta el desmayo
// si la persona sigue haciendo lo mismo (igual que la casilla "ver la verdad del simulador" de la web).
import fs from "node:fs";
import {Subject, LUCIA, makeRng} from "../web/js/sim/physio.js";
import {FeatureWindow} from "../web/js/features.js";
import {riskV0} from "../web/js/levels.js";

const N = +(process.argv[2] || 1500), SEED = +(process.argv[3] || 2026);
const DURATION = 900, WIN = 5, WARMUP = 60;
export const FEATURES = ["hr10", "hr30", "sd30", "slope30", "slope60", "dropMax", "dBase", "mot10", "mot30", "stillFor", "upright"];

const rnd = makeRng(SEED);
const U = (a, b) => a + (b - a) * rnd();
const pick = arr => arr[Math.floor(rnd() * arr.length)];

function randomPerson(i) {
  const healthy = rnd() < 0.15;
  return {
    ...LUCIA, name: `p${i}`,
    hrBase: U(55, 85), sbpBase: U(100, 125), standHR: U(6, 18), sitHR: U(2, 6),
    compHR: U(18, 40), hrBrady: U(34, 50), theta: healthy ? 99 : U(0.8, 1.3),
    loadTime: U(400, 1100), crashTime: U(25, 70), uncTime: U(20, 70), noise: U(0.8, 2.4),
  };
}

// Guion: lista de segmentos [duración, acción]. Pesos pensados para que ~40 % de episodios acaben en desmayo.
const SEGMENTS = [
  ["stand_still", 5], ["sit", 3], ["lie", 1], ["walk", 3], ["stairs", 1.5], ["exercise", 1.5],
  ["stand_fast", 2], ["blood", 0.6], ["drink", 0.6], ["heat_on", 1.2], ["heat_off", 0.6], ["fasting_on", 0.8],
];
const total = SEGMENTS.reduce((s, x) => s + x[1], 0);
function randomSegment() { let r = rnd() * total; for (const [k, w] of SEGMENTS) { if ((r -= w) < 0) return k; } return "stand_still"; }
function apply(s, k) {
  ({
    stand_still: () => s.setActivity("rest") || (s.s.posture !== "stand" && s.stand()),
    sit: () => s.sit(), lie: () => s.lie(rnd() < 0.5), walk: () => s.setActivity("walk"),
    stairs: () => s.setActivity("stairs"), exercise: () => s.setActivity("exercise"),
    stand_fast: () => { s.lie(false); s.stand(); }, blood: () => s.blood(), drink: () => s.drink(),
    heat_on: () => s.setHeat(true), heat_off: () => s.setHeat(false), fasting_on: () => s.setFasting(true),
  })[k]();
}

fs.mkdirSync("ml/data/processed", {recursive: true});
const out = fs.createWriteStream("ml/data/processed/sim_v0.csv");
out.write(["episode", "person", "t", ...FEATURES, "p_rules", "label", "tf", "phase", "scenario"].join(",") + "\n");

let rows = 0, faints = 0;
const t0 = Date.now();
for (let e = 0; e < N; e++) {
  const P = randomPerson(e);
  const s = new Subject(P, {seed: SEED * 1000 + e});
  const fw = new FeatureWindow({baseline: P.hrBase});
  if (rnd() < 0.3) s.setHeat(true);
  if (rnd() < 0.5) s.sit();
  let nextChange = U(30, 200), fallT = null, rescueAt = null, scen = [];
  for (let t = 1; t <= DURATION; t++) {
    if (t >= nextChange && s.s.conscious) {
      const k = randomSegment(); apply(s, k); scen.push(k);
      nextChange = t + (k.endsWith("_on") || k.endsWith("_off") || k === "blood" || k === "drink" ? U(5, 30) : U(40, 320));
    }
    if (fallT !== null && rescueAt !== null && t === rescueAt) s.lie(true);
    const o = s.step(1);
    for (const ev of s.drain()) if (ev.type === "fall") { fallT = t; faints++; rescueAt = rnd() < 0.7 ? t + Math.round(U(15, 60)) : null; }
    if (o.conscious && fallT !== null && s.s.posture === "lie" && t > fallT + 60 && rnd() < 0.01) { s.sit(); fallT = null; }
    fw.push(o.t, o.hr, o.motion, o.upright);
    if (t >= WARMUP && t % WIN === 0) {
      const f = fw.compute(o.t);
      const {tf, label} = s.truth(200);
      const vals = FEATURES.map(k => Number.isFinite(f[k]) ? +f[k].toFixed(3) : "");
      out.write([e, P.name, t, ...vals, riskV0(f).p.toFixed(4), label, tf === Infinity ? "" : tf, o.phase, scen.slice(-3).join("+")].join(",") + "\n");
      rows++;
    }
  }
  if ((e + 1) % 250 === 0) console.log(`${e + 1}/${N} episodios · ${rows} filas · ${faints} desmayos · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
out.end();
console.log(`Listo: ${rows} filas, ${faints} desmayos en ${N} episodios → ml/data/processed/sim_v0.csv`);
