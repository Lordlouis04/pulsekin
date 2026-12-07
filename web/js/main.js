// PulseKin · demo principal: une simulador, características, motor de niveles, escena 3D, panel y avisos.
// Bucle: cada segundo SIMULADO se da un paso al simulador de Lucía (y a la fuente de Andrea), se calculan las
// características, el motor decide el nivel y los avisos reaccionan. La velocidad acelera el tiempo simulado.
import {Subject, LUCIA} from "./sim/physio.js";
import {AndreaSource} from "./band/andrea.js";
import {FeatureWindow} from "./features.js";
import {LevelEngine, T1, T2, riskV0} from "./levels.js";
import {loadModel} from "./model.js";
import * as audio from "./audio.js";
import {createStage} from "./scene/stage.js";
import {LiveChart} from "./chart.js";
import {t, setLang, getLang, apply as applyI18n} from "./i18n.js";
import {Alerts} from "./alerts.js";
import {Presentation} from "./presentation.js";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const app = {
  place: localStorage.getItem("pk_place") || "metro",
  speed: 1, fallen: false, history: [], truthOn: false, manifest: null,
  stage: createStage($("#scene")),
  chart: new LiveChart($("#chart"), {t1: T1, t2: T2}),
  engine: new LevelEngine(),
};

function newSubjects() {
  app.lucia = new Subject(LUCIA, {seed: (Math.random() * 1e9) | 0});
  app.fw = new FeatureWindow({baseline: LUCIA.hrBase});
  app.engine.reset();
  app.fallen = false;
  app.history = [];
  app.simAcc = 0;
}

app.reset = () => { app.alerts?.reset(); newSubjects(); updatePanel(); };
app.setSpeed = x => { app.speed = x; $("#speed").value = String(x); };
app.act = fn => { fn(app.lucia); handleSimEvents(); updatePanel(); };
app.urgent = () => { if (!app.pres.active && app.speed > 1) app.setSpeed(1); };
app.cancelCountdown = () => app.alerts.handle(app.engine.cancel(app.lucia.s.t, [], "usuario"));
app.respond = () => {
  if (app.engine.level !== 3) return;
  if (!app.lucia.s.conscious) { app.lucia.s.unc = LUCIA.uncTime; }   // el botón fuerza que despierte
  app.alerts.handle(app.engine.respond(app.lucia.s.t, [], "botón"));
};
app.placeText = p => ({casa: {es: "en casa", en: "at home"}, upv: {es: "en la UPV", en: "at the UPV"},
  metro: {es: "en el andén del metro", en: "on the metro platform"}, calle: {es: "en la calle", en: "in the street"}})[p][getLang()];
app.setPlace = p => {
  app.place = p; localStorage.setItem("pk_place", p);
  app.stage.setPlace(p);
  audio.setAmbient(p);
  for (const b of $$("[data-place]")) b.classList.toggle("on", b.dataset.place === p);
};
app.onLevel = e => updatePanel();
// Motor de riesgo: modelo de ML v0 (umbrales t1/t2 sacados con datos reales, ml/train_v0.py) o reglas v0 (línea base)
app.ml = null;
app.setEngine = kind => {
  const ml = kind === "ml" && app.ml;
  Object.assign(app.engine, ml ? {risk: app.ml.risk, t1: app.ml.spec.t1, t2: app.ml.spec.t2} : {risk: riskV0, t1: T1, t2: T2});
  app.chart.t1 = app.engine.t1; app.chart.t2 = app.engine.t2;
  app.engineKind = ml ? "ml" : "rules";
  $("#engine").value = app.engineKind;
  $("#why-title").textContent = t(ml ? "why_ml" : "why");
  $("#engine-info").textContent = `t1 ${app.engine.t1} · t2 ${app.engine.t2}`;
};
app.onPresentation = on => {
  $("#present").textContent = t(on ? "stop" : "present");
  document.body.classList.toggle("presenting", on);
};

app.andrea = new AndreaSource({onChange: () => updateBand()});   // se crea una vez: reiniciar no corta la pulsera
app.alerts = new Alerts(app);
app.pres = new Presentation(app);
newSubjects();

// ---------------- eventos del simulador ----------------
function handleSimEvents() {
  for (const e of app.lucia.drain()) {
    if (e.type === "fall") { app.fallen = true; audio.sfx("caida"); app.alerts.log(getLang() === "es" ? "Caída detectada por el simulador" : "Simulator: fall"); }
    if (["stand", "sit", "lie", "lie_legs"].includes(e.type)) app.fallen = false;
  }
}

// ---------------- un segundo simulado ----------------
function simStep() {
  const o = app.lucia.step(1);
  handleSimEvents();
  app.fw.push(o.t, o.hr, o.motion, o.upright);
  const f = app.fw.compute(o.t);
  app.features = f;
  app.alerts.handle(app.engine.update(o.t, f, o.motion));
  const a = app.andrea.step(1);
  app.history.push({t: o.t, a: a.hr, l: o.hr, p: app.engine.p, p2: app.engine.p2, lvl: app.engine.level});
  if (app.history.length > 400) app.history.shift();
  if (app.truthOn && Math.round(o.t) % 2 === 0) app.truth = app.lucia.truth();
}

// ---------------- panel ----------------
function updatePanel() {
  const o = app.lucia.out, a = app.andrea.out, lvl = app.engine.level;
  $("#hr-lucia").textContent = o.hr;
  $("#hr-andrea").textContent = a.hr ?? "--";
  $("#sbp-lucia").textContent = `${o.sbp} mmHg*`;
  const badge = $("#lvl-badge");
  badge.className = `lvl-badge lvl${lvl}`;
  badge.textContent = `${t("level")} ${lvl} · ${t("lvl" + lvl)}`;
  $("#p-bar").style.width = `${Math.round(app.engine.p * 100)}%`;
  $("#p-val").textContent = app.engine.p.toFixed(2);
  const why = app.engine.why || {};
  $("#why").innerHTML = Object.entries(why).map(([k, v]) =>
    `<div class="why-row"><span>${t("why_" + k)}</span><i style="width:${Math.round(v * 100)}%"></i></div>`).join("");
  $("#truth-txt").textContent = app.truthOn && app.truth ? t("truth_txt", app.truth.tf, app.truth.label) : "";
  for (const b of $$("[data-toggle]")) b.classList.toggle("on", !!app.lucia.s[b.dataset.toggle]);
  for (const b of $$("[data-activity]")) b.classList.toggle("on", app.lucia.s.activity === b.dataset.activity && o.upright);
  $("#cd-num").textContent = app.engine.countdown ? Math.max(0, 10 - Math.floor(app.lucia.s.t - app.engine.countdown.start)) : "";
  app.stage.labels.lucia.el.innerHTML = `<b>Lucía</b> ${o.hr} ${t("bpm")}<span class="dot lvl${lvl}"></span>`;
  app.stage.labels.andrea.el.innerHTML = `<b>Andrea</b> ${a.hr} ${t("bpm")}`;
}

// ---------------- Mi Band 4 de Andrea ----------------
function updateBand() {
  const A = app.andrea;
  const src = A.mode === "band" ? `${t("src_band")}${A.extra?.battery ? ` · 🔋${A.extra.battery}%` : ""}`
    : A.mode === "replay" ? `${t("src_replay")}: ${A.replay.name}` : t("src_demo");
  $("#andrea-src").textContent = src;
  $("#band-state").textContent = A.state ? `· ${A.state}` : "";
  $("#band-connect").textContent = t(A.connected ? "disconnect_band" : "connect_band");
  $("#band-rec").textContent = t(A.rec ? "rec_stop" : "rec_start");
  $("#band-rec").classList.toggle("on", !!A.rec);
  $("#band-rec").disabled = !A.connected && !A.rec;
}
$("#band-key").value = localStorage.getItem("pk_band_key") || "";
$("#band-key").addEventListener("change", e => localStorage.setItem("pk_band_key", e.target.value.trim()));
$("#band-connect").addEventListener("click", async () => {
  const A = app.andrea;
  if (A.connected) { await A.disconnect(); app.alerts.log("Mi Band 4 desconectada"); return; }
  try {
    await A.connect($("#band-key").value);
    app.alerts.log(`Mi Band 4 conectada (${A.extra?.name || "?"})`, "ok");
  } catch (e) {
    A.state = e.message; updateBand();
    app.alerts.log(`Mi Band 4 ✗ ${e.message}`, "l3");
  }
});
$("#band-mark").addEventListener("change", e => { app.andrea.mark = e.target.value; });
$("#band-rec").addEventListener("click", () => {
  const A = app.andrea;
  if (A.rec) { const r = A.stopRecording(); if (r) app.alerts.log(`CSV guardado: ${r.name} (${r.rows} muestras)`, "ok"); }
  else { A.startRecording(); app.alerts.log("Grabando sesión de Andrea…"); }
});
$("#band-file").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const n = app.andrea.loadRecording(await f.text(), f.name); app.alerts.log(`Grabación cargada: ${f.name} (${n} muestras)`, "ok"); }
  catch (err) { app.alerts.log(`✗ ${err.message}`, "l3"); }
  e.target.value = "";
});
$("#band-demo").addEventListener("click", () => { app.andrea.replay = null; if (app.andrea.mode !== "band") app.andrea.mode = "demo"; updateBand(); });
if (!navigator.bluetooth) $("#band-connect").disabled = true;

// ---------------- bucle de render ----------------
let last = performance.now(), lastCd = null;
app.stage.renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  app.simAcc += dt * app.speed;
  let steps = 0;
  while (app.simAcc >= 1 && steps < 12) { app.simAcc -= 1; simStep(); steps++; }
  if (steps) {
    updatePanel();
    app.chart.draw(app.history, {a: "Andrea", l: "Lucía", p: `${t("risk")} p`});
    const cd = $("#cd-num").textContent;
    if (cd && cd !== lastCd) audio.sfx("beep_cuenta");
    lastCd = cd;
  }
  const t0 = now / 1000, o = app.lucia.out, a = app.andrea.out;
  const lb = app.stage.lucia.update(dt, {...o, hr: o.hrTrue, fallen: app.fallen, level: app.engine.level}, t0);
  app.stage.andrea.update(dt, {...a, hr: a.hrTrue, level: 0}, t0);
  if (lb && app.speed <= 2) audio.heartbeat(o.hr < 55);
  app.stage.render();
});

// ---------------- controles ----------------
for (const b of $$("[data-place]")) b.addEventListener("click", () => app.setPlace(b.dataset.place));
for (const b of $$("[data-act]")) b.addEventListener("click", () => {
  const k = b.dataset.act;
  app.act(s => ({stand: () => s.stand(), sit: () => s.sit(), lie: () => s.lie(true), drink: () => s.drink(), blood: () => s.blood()})[k]());
});
for (const b of $$("[data-activity]")) b.addEventListener("click", () => app.act(s => s.setActivity(b.dataset.activity)));
for (const b of $$("[data-toggle]")) b.addEventListener("click", () => {
  const k = b.dataset.toggle;
  app.act(s => k === "heat" ? s.setHeat(!s.s.heat) : s.setFasting(!s.s.fasting));
});
$("#respond").addEventListener("click", () => app.respond());
$("#speed").addEventListener("change", e => app.setSpeed(+e.target.value));
$("#reset").addEventListener("click", () => { app.pres.stop(); app.reset(); });
$("#present").addEventListener("click", () => {
  if (app.pres.run) { app.pres.stop(); return; }
  if (!audio.state.enabled) toggleSound();
  app.pres.start();
});
$("#truth").addEventListener("change", e => { app.truthOn = e.target.checked; app.truth = e.target.checked ? app.lucia.truth() : null; updatePanel(); });
$("#countdown").addEventListener("click", e => { if (e.target.id !== "cd-cancel") app.cancelCountdown(); });

function toggleSound() {
  if (audio.state.enabled) audio.disable();
  else { audio.enable(); audio.preloadAll(getLang()); audio.setAmbient(app.place); }
  $("#sound").textContent = t(audio.state.enabled ? "sound_on" : "sound_off");
  $("#sound").classList.toggle("on", audio.state.enabled);
}
$("#sound").addEventListener("click", toggleSound);

for (const b of $$("[data-lang]")) b.addEventListener("click", () => {
  setLang(b.dataset.lang); audio.state.lang = b.dataset.lang; audio.preloadAll(b.dataset.lang);
  for (const x of $$("[data-lang]")) x.classList.toggle("on", x.dataset.lang === getLang());
  $("#sound").textContent = t(audio.state.enabled ? "sound_on" : "sound_off");
  app.onPresentation(!!app.pres.run);
  app.setEngine(app.engineKind);
  updatePanel(); updateBand();
});
$("#engine").addEventListener("change", e => { localStorage.setItem("pk_engine", e.target.value); app.setEngine(e.target.value); });

// PIN y modo real se recuerdan solo en este navegador
$("#pin").value = localStorage.getItem("pk_pin") || "";
$("#pin").addEventListener("change", e => localStorage.setItem("pk_pin", e.target.value.trim()));
fetch("api/alert").then(r => r.json()).then(j => {
  $("#api-status").textContent = j.ready ? "Twilio ✓" : `Twilio ✗ (${(j.missing || []).join(", ")})`;
}).catch(() => { $("#api-status").textContent = "Twilio: API no disponible aquí (solo en Cloudflare)"; });

// ---------------- arranque ----------------
setLang(getLang()); audio.state.lang = getLang();
for (const x of $$("[data-lang]")) x.classList.toggle("on", x.dataset.lang === getLang());
applyI18n();
$("#sound").textContent = t("sound_off");
app.setPlace(app.place);
audio.loadManifest().then(m => { app.manifest = m; });
app.setEngine("rules");
loadModel().then(m => { app.ml = m; app.setEngine(localStorage.getItem("pk_engine") || "ml"); })
  .catch(e => app.alerts.log(`Modelo ML no disponible: ${e.message}`, "l3"));
updatePanel(); updateBand();
window.pulsekin = app;   // para depurar desde la consola
