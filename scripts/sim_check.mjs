// Comprueba el simulador + motor de niveles en Node (sin navegador) con escenarios guionizados.
// Uso: node scripts/sim_check.mjs [escenario] [--trace] [--ml]   (--ml: modelo de web/js/model_v0.json con sus t1/t2)
// Para cada escenario imprime cuándo se desmaya (verdad) y cuándo salta cada nivel → antelación del aviso.
import {Subject, LUCIA} from "../web/js/sim/physio.js";
import {FeatureWindow} from "../web/js/features.js";
import fs from "node:fs";
import {LevelEngine} from "../web/js/levels.js";
import {makeRisk} from "../web/js/model.js";

const ML = process.argv.includes("--ml") ? JSON.parse(fs.readFileSync("web/js/model_v0.json", "utf8")) : null;
const engineOpts = ML ? {risk: makeRisk(ML), t1: ML.t1, t2: ML.t2} : {};
if (ML) console.log(`Motor: modelo ${ML.kind} v0 · t1 ${ML.t1} · t2 ${ML.t2}`);

const SCENARIOS = {
  // de pie en el metro con calor, ignora los avisos (la historia de la presentación)
  metro_calor: {0: s => s.setHeat(true)},
  // de pie quieta mucho rato sin calor
  de_pie: {},
  // ve sangre de pie
  sangre: {60: s => s.blood()},
  // hace caso al aviso de nivel 1 y se sienta
  obedece: {0: s => s.setHeat(true), _onLevel1: s => s.sit()},
  // ejercicio 3 min y se queda de pie quieta (negativo difícil)
  ejercicio: {0: s => s.sit(), 30: s => s.setActivity("exercise"), 210: s => s.setActivity("rest"), 400: s => s.sit()},
  // escaleras y caminar (negativos)
  actividad: {0: s => s.setActivity("walk"), 120: s => s.setActivity("stairs"), 180: s => s.setActivity("walk"), 300: s => s.sit()},
  // levantarse rápido varias veces desde tumbada (negativo)
  levantarse: {0: s => s.lie(false), 60: s => s.stand(), 120: s => s.sit(), 150: s => s.lie(false), 200: s => s.stand(), 260: s => s.sit()},
  // se desmaya y la tumban con las piernas en alto a los 40 s
  rescate: {0: s => s.setHeat(true), _afterFall: [40, s => s.lie(true)]},
};

function run(name, script, {seconds = 600, trace = false, seed = 7} = {}) {
  const s = new Subject(LUCIA, {seed});
  const fw = new FeatureWindow({baseline: LUCIA.hrBase});
  const eng = new LevelEngine(engineOpts);
  const log = [];
  let fallT = null, l1 = false;
  for (let t = 1; t <= seconds; t++) {
    if (script[t - 1]) script[t - 1](s);
    if (script._afterFall && fallT !== null && t - fallT === script._afterFall[0]) script._afterFall[1](s);
    const o = s.step(1);
    for (const e of s.drain()) { if (e.type === "fall") fallT = e.t; if (["crash", "fall", "wake", "aborted"].includes(e.type)) log.push(`${e.t}s  sim: ${e.type}`); }
    fw.push(o.t, o.hr, o.motion, o.upright);
    const f = fw.compute(o.t);
    for (const e of eng.update(o.t, f, o.motion)) {
      log.push(`${e.t}s  ${e.type}${e.level !== undefined ? " → " + e.level : ""}${e.reason ? "  (" + e.reason + ")" : ""}`);
      if (e.type === "level" && e.level === 1 && !l1 && script._onLevel1) { l1 = true; script._onLevel1(s); }
    }
    if (trace && t % 10 === 0) {
      const tr = s.truth();
      console.log(`${String(t).padStart(4)} hr=${o.hr} sbp=${o.sbp} m=${o.motion.toFixed(2)} ${o.posture}/${o.phase} L=${o.L.toFixed(2)} ` +
        `p=${eng.p.toFixed(2)} lvl=${eng.level} truth=${tr.label} tf=${tr.tf} ex=${(f.dBase - 12 * f.upright - 110 * f.mot30).toFixed(1)} drop=${f.dropMax.toFixed(1)} sl=${f.slope30.toFixed(0)}`);
    }
  }
  console.log(`\n=== ${name}`);
  for (const l of log) console.log("  " + l);
  if (fallT !== null) {
    const firsts = {};
    for (const l of log) { const m = l.match(/^(\d+)s  level → (\d)/); if (m && !(m[2] in firsts)) firsts[m[2]] = +m[1]; }
    for (const k of ["1", "2"]) if (firsts[k] !== undefined && firsts[k] < fallT) console.log(`  antelación nivel ${k}: ${fallT - firsts[k]} s antes del desmayo`);
  }
}

const only = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : null;
const trace = process.argv.includes("--trace");
for (const [name, sc] of Object.entries(SCENARIOS)) if (!only || only === name) run(name, sc, {trace});
