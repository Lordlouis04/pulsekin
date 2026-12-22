import {witnessGuide} from "./witness.js";
// PulseKin · demo principal: une simulador, características, motor de niveles, escena 3D, panel y avisos.
// Bucle: cada segundo SIMULADO se da un paso al simulador de Lucía (y a la fuente de Andrea), se calculan las
// características, el motor decide el nivel y los avisos reaccionan. La velocidad acelera el tiempo simulado.
import {alertEndpoint} from "./alerts.js";
import {Subject, LUCIA} from "./sim/physio.js";
import {AndreaSource} from "./band/andrea.js";
import {WATCHES, watchById} from "./band/watches.js";
import {FeatureWindow} from "./features.js";
import {LevelEngine, T1, T2, riskV0} from "./levels.js";
import {loadModel} from "./model.js";
import * as audio from "./audio.js";
import {createStage} from "./scene/stage.js";
import {createHelper} from "./scene/helper.js";
import {LiveChart} from "./chart.js";
import {t, setLang, getLang, apply as applyI18n} from "./i18n.js";
import {Alerts} from "./alerts.js";
import {Presentation} from "./presentation.js";
import {clock, setPaused} from "./clock.js";
import {HealthLog, openReport} from "./report.js";
import {AppView} from "./appview.js";
import {practice, mountMetro} from "./metro.js";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const app = {
  place: practice ? "metro" : localStorage.getItem("pk_place") || "metro",
  practice,
  speed: 1, fallen: false, history: [], truthOn: false, manifest: null,
  stage: createStage($("#scene"), {practice}),
  chart: new LiveChart($("#chart"), {t1: T1, t2: T2}),
  engine: new LevelEngine(),
  health: new HealthLog(),   // historial por días (pulso y episodios) para el informe médico
};

function newSubjects() {
  app.lucia = new Subject(LUCIA, {seed: (Math.random() * 1e9) | 0});
  app.fw = new FeatureWindow({baseline: LUCIA.hrBase});
  app.engine.reset();
  app.fallen = false;
  app.history = [];
  app.simAcc = 0;
}

// Pausa: congela en el acto el simulador, la gráfica, la animación de Lucía, las voces y las esperas del guion.
app.setPaused = on => {
  setPaused(on);
  app.simAcc = 0;                       // sin restos de tiempo acumulado: al reanudar no hay salto
  $("#pause").textContent = t(clock.paused ? "resume" : "pause");
  $("#pause").classList.toggle("on", clock.paused);
  $("#scene").classList.toggle("paused", clock.paused);
  $("#scene").dataset.paused = "⏸ " + t("paused");
  app.metro?.();
};
app.reset = () => {
  app.witness?.reset(); app.alerts?.reset(); newSubjects(); app.helper?.reset();
  app.metro?.("reset"); app.chart.draw([]); updatePanel();
};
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
  app.place = p;
  if (!practice) localStorage.setItem("pk_place", p);
  app.stage.setPlace(p);
  audio.setAmbient(p);
  for (const b of $$("[data-place]")) b.classList.toggle("on", b.dataset.place === p);
};
app.onLevel = e => {
  if (e.prev === 0 && e.level > 0) app.metro?.("new");
  updatePanel();
  if (e.level >= 1 && e.level > e.prev)
    app.health.event({who: "lucia", kind: "level", level: e.level, reason: e.reason, place: app.place, hr: app.lucia.out.hr});
};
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

app.andrea = new AndreaSource({onChange: () => updateBand(), onDisconnect: unexpected => bandLost(unexpected)});   // se crea una vez: reiniciar no corta la pulsera
app.alerts = new Alerts(app);
app.pres = new Presentation(app);
app.view = new AppView(app);     // «vista app»: lo que ve en el móvil quien lleva la pulsera
app.witness = witnessGuide(app);
app.helper = createHelper(app);  // Andrea va hacia Lucía y la ayuda cuando se desmaya
newSubjects();

// ---------------- eventos del simulador ----------------
function handleSimEvents() {
  for (const e of app.lucia.drain()) {
    if (e.type === "fall") { app.fallen = true; app.urgent(); audio.sfx("caida");
      app.health.event({who: "lucia", kind: "fall", place: app.place, hr: app.lucia.out.hr}); app.alerts.log(getLang() === "es" ? "Caída detectada por el simulador" : "Simulator: fall"); }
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
  app.health.sample("lucia", o.hr);
  if (app.andrea.mode === "band") app.health.sample("andrea", a.hr);   // de Andrea solo se guarda el pulso real de la pulsera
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
  app.view?.render();
  app.metro?.();
}

// ---------------- reloj de Andrea (Mi Band 4, Galaxy Watch, Apple Watch, Pixel Watch, Garmin…) ----------------
const STALE_S = 15;
let bandMsg = null;                       // {key, cls, args} o {text, cls}: mensaje fijo de la caja de la pulsera
function setBandMsg(m) { bandMsg = m; renderBandMsg(); }
function renderBandMsg() {
  const el = $("#band-msg");
  el.className = `band-msg ${bandMsg?.cls || ""}`;
  el.textContent = !bandMsg ? "" : bandMsg.key ? t(bandMsg.key, ...(bandMsg.args || [])) : bandMsg.text;
}
function bandErrorText(e) {
  const key = `err_${e.code}`;
  const known = e.code && t(key) !== key;
  return known ? t(key) + (["auth_failed", "bt_error"].includes(e.code) && e.message !== e.code ? ` (${e.message})` : "") : e.message;
}
function updateBand() {
  const A = app.andrea, on = A.connected;
  $("#band-state").textContent = A.state ? `· ${t("band_st_" + A.state)}` : "";
  $("#band-connect").disabled = on || A.busy || !navigator.bluetooth;
  $("#band-model").disabled = $("#band-key").disabled = on || A.busy;
  $("#band-disconnect").disabled = !on && !A.busy;
  $("#band-vibrate").disabled = !on;
  $("#band-rec").textContent = t(A.rec ? "rec_stop" : "rec_start");
  $("#band-rec").classList.toggle("on", !!A.rec);
  $("#band-rec").disabled = !on && !A.rec;
  updateBandLive();
}
// Pulso en directo y aviso de "sin lecturas": va con su propio reloj (también con la simulación en pausa).
function updateBandLive() {
  app.andrea.checkSignal();
  const A = app.andrea, age = A.hrAge, on = A.connected;
  app.pres.refreshIntro();
  if (clock.paused) {
    // The device clock continues while the simulated episode is paused.
    const hr = A.mode === "band" ? A.live.hr : A.mode === "replay" ? A.replay.rows[A.replay.i].hr : A.sim.out.hr;
    $("#hr-andrea").textContent = hr ?? "--";
    app.stage.labels.andrea.el.innerHTML = `<b>Andrea</b> ${hr ?? "--"} ${t("bpm")}`;
  }
  const fallbackSrc = A.mode === "replay" ? `${t("src_replay")}: ${A.replay.name}` : t(on ? "src_demo_short" : "src_demo");
  $("#andrea-src").textContent = A.mode === "band" ? `${t("src_band", A.watch?.short || "Mi Band 4")}${A.extra?.battery ? ` · 🔋${A.extra.battery}%` : ""}`
    : on ? `${t("src_band_stale")} → ${fallbackSrc}` : fallbackSrc;
  const live = $(".band-live");
  $("#band-hr").textContent = on && A.live.hr ? A.live.hr : "--";
  $("#band-age").textContent = on && age !== null ? t("band_ago", Math.floor(age)) : "";
  const stale = on && age !== null && age > STALE_S;
  live.classList.toggle("on", on && age !== null && !stale);
  live.classList.toggle("stale", stale);
  if (!on) return;
  if (stale) setBandMsg({key: "band_stale", args: [Math.floor(age)], cls: "warn"});
  else if (age === null && A.state === "en vivo") {
    const waited = (performance.now() - A.liveSince) / 1000;
    setBandMsg(waited > STALE_S ? {key: "band_stale", args: [Math.floor(waited)], cls: "warn"} : {key: "band_wait_first"});
  } else if (bandMsg?.key === "band_stale" || bandMsg?.key === "band_wait_first") setBandMsg(null);
}
setInterval(updateBandLive, 1000);
function bandLost(unexpected) {
  if (unexpected) {
    setBandMsg({key: "band_lost", cls: "err"});
    app.alerts.log(`${watchName()} ✗ ${t("band_lost")}`, "l3");
  }
  updateBand();
}

// Modelo de reloj y su clave (auth key de la Mi Band o nombre con el que se anuncia el reloj). Cada modelo guarda
// su propia clave, solo en este navegador (localStorage), nunca en el código ni en el repo.
const keyStore = id => id === "miband4" ? "pk_band_key" : `pk_band_key_${id}`;
const watchName = () => (app.andrea.watch || watchById($("#band-model").value)).short;
function renderWatchModels() {
  const sel = $("#band-model"), cur = sel.value || localStorage.getItem("pk_watch") || "miband4";
  sel.innerHTML = WATCHES.map(w => `<option value="${w.id}">${getLang() === "en" && w.nameEn ? w.nameEn : w.name}</option>`).join("");
  sel.value = watchById(cur).id;
  applyWatchModel();
}
function applyWatchModel() {
  const w = watchById($("#band-model").value), key = $("#band-key");
  $("#band-title").textContent = t("band_title", w.short);   // el título del panel sigue al reloj elegido
  $("#band-key-label").textContent = t(w.keyKind === "authkey" ? "auth_key" : "watch_name");
  key.type = w.keyKind === "authkey" ? "password" : "text";
  key.placeholder = w.placeholder; key.maxLength = w.maxlength;
  key.value = localStorage.getItem(keyStore(w.id)) || "";
  $("#band-model-help").textContent = w.help[getLang()] || w.help.es;
}
$("#band-model").addEventListener("change", e => { localStorage.setItem("pk_watch", e.target.value); applyWatchModel(); });
$("#band-key").addEventListener("input", e => localStorage.setItem(keyStore($("#band-model").value), e.target.value.trim()));
renderWatchModels();
$("#band-connect").addEventListener("click", async () => {      // requestDevice exige un clic del usuario
  const A = app.andrea;
  if (A.connected || A.busy) return;
  A.busy = true; A.aborted = false; setBandMsg(null); updateBand();
  try {
    await A.connect($("#band-key").value, $("#band-model").value);
    A.liveSince = performance.now();
    app.alerts.log(`${watchName()} conectado (${A.extra?.name || "?"})`, "ok");
  } catch (e) {
    if (A.aborted) return;                // el usuario pulsó "Desconectar" a mitad de la conexión
    const msg = bandErrorText(e);
    setBandMsg({text: msg, cls: e.code === "cancelled" ? "" : "err"});
    if (e.code !== "cancelled") app.alerts.log(`${watchName()} ✗ ${msg}`, "l3");
  } finally { A.busy = false; updateBand(); }
});
$("#band-disconnect").addEventListener("click", async () => {
  const A = app.andrea;
  A.aborted = A.busy;
  await A.disconnect();
  A.state = ""; setBandMsg({key: "band_bye"});
  app.alerts.log(`${watchName()} desconectado`);
  updateBand();
});
$("#band-vibrate").addEventListener("click", async () => {
  try { await app.andrea.vibrate(1); } catch (e) { setBandMsg({text: bandErrorText(e), cls: "err"}); }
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
if (!navigator.bluetooth) setBandMsg({key: "err_no_bluetooth", cls: "err"});
else if (!window.isSecureContext) setBandMsg({key: "err_insecure", cls: "err"});

// ---------------- bucle de render ----------------
let animationTime = 0, last = performance.now(), lastCd = null;
app.stage.renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const paused = clock.paused;
  if (!paused) app.simAcc += dt * app.speed;
  let steps = 0;
  while (app.simAcc >= 1 && steps < 12) { app.simAcc -= 1; simStep(); steps++; }
  if (steps) {
    updatePanel();
    app.chart.draw(app.history, {a: "Andrea", l: "Lucía", p: `${t("risk")} p`});
    const cd = $("#cd-num").textContent;
    if (cd && cd !== lastCd) audio.sfx("beep_cuenta");
    lastCd = cd;
  }
  if (!paused) animationTime += dt;
  const t0 = animationTime, o = app.lucia.out, a = app.andrea.out;
  const lb = app.stage.lucia.update(paused ? 0 : dt, {...o, hr: o.hrTrue, fallen: app.fallen, level: app.engine.level}, t0);
  const help = app.helper.update(paused ? 0 : dt);   // Andrea camina hacia Lucía, se arrodilla y comprueba si responde
  app.stage.andrea.update(paused ? 0 : dt, {...a, ...help, hr: a.hrTrue, level: 0,
    watching: {level: app.engine.level, fallen: app.fallen}}, t0);           // Andrea reacciona a lo que le pasa a Lucía
  if (lb && !paused && app.speed <= 2) audio.heartbeat(o.hr < 55);
  app.stage.render(paused ? 0 : dt);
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
$("#andrea-helps").checked = localStorage.getItem("pk_andrea_helps") !== "0";
app.helper.auto = $("#andrea-helps").checked;
$("#andrea-helps").addEventListener("change", e => {
  app.helper.auto = e.target.checked; localStorage.setItem("pk_andrea_helps", e.target.checked ? "1" : "0");
  if (!e.target.checked) app.helper.reset();
});
$("#speed").addEventListener("change", e => app.setSpeed(+e.target.value));
$("#reset").addEventListener("click", () => { app.pres.stop(); app.reset(); app.setSpeed(1); app.setPaused(practice); });
$("#pause").addEventListener("click", () => app.setPaused(!clock.paused));
document.addEventListener("keydown", e => {         // barra espaciadora = pausa (si no se está escribiendo)
  if (e.target.closest("#witness")) return;
  if (e.code === "Space" && !e.target.closest("input, select, textarea, button")) { e.preventDefault(); app.setPaused(!clock.paused); }
});
$("#present").addEventListener("click", () => {
  if (app.pres.run) { app.pres.stop({userStop: true}); return; }
  if (!audio.state.enabled) toggleSound();
  app.pres.start();
});
$("#truth").addEventListener("change", e => { app.truthOn = e.target.checked; app.truth = e.target.checked ? app.lucia.truth() : null; updatePanel(); });
$("#report-btn").addEventListener("click", () => {
  const who = $("#report-who").value;
  openReport(app.health, {days: +$("#report-days").value, who, name: who === "andrea" ? "Andrea" : "Lucía",
    demoFill: $("#report-demo").checked});
});
$("#countdown").addEventListener("click", e => { if (e.target.id !== "cd-cancel") app.cancelCountdown(); });

function toggleSound() {
  if (audio.state.enabled) audio.disable();
  else { audio.enable(); audio.preloadAll(getLang()); audio.setAmbient(app.place); }
  $("#sound").textContent = t(audio.state.enabled ? "sound_on" : "sound_off");
  $("#sound").classList.toggle("on", audio.state.enabled);
}
$("#sound").addEventListener("click", toggleSound);
$("#app-toggle").addEventListener("click", () => { app.view.toggle(); if (!practice) localStorage.setItem("pk_app_view", app.view.on ? "1" : ""); });

for (const b of $$("[data-lang]")) b.addEventListener("click", () => {
  setLang(b.dataset.lang); audio.state.lang = b.dataset.lang; audio.preloadAll(b.dataset.lang);
  for (const x of $$("[data-lang]")) x.classList.toggle("on", x.dataset.lang === getLang());
  $("#sound").textContent = t(audio.state.enabled ? "sound_on" : "sound_off");
  app.onPresentation(!!app.pres.run);
  app.setEngine(app.engineKind);
  app.setPaused(clock.paused);
  renderBandMsg(); renderWatchModels();
  updatePanel(); updateBand();
});
$("#engine").addEventListener("change", e => { localStorage.setItem("pk_engine", e.target.value); app.setEngine(e.target.value); });

// La entrada de ensayo nunca carga el PIN ni consulta Twilio.
$("#real-calls").checked = false;
if (practice) {
  $("#real-calls").disabled = $("#pin").disabled = true;
} else {
  $("#pin").value = localStorage.getItem("pk_pin") || "";
  $("#pin").addEventListener("change", e => localStorage.setItem("pk_pin", e.target.value.trim()));
  fetch(alertEndpoint()).then(r => r.json()).then(j => {
    $("#api-status").textContent = j.ready ? "Twilio ✓" : `Twilio ✗ (${(j.missing || []).join(", ")})`;
  }).catch(() => { $("#api-status").textContent = "Twilio: API no disponible aquí (solo en Cloudflare)"; });
}

// ---------------- arranque ----------------
setLang(getLang()); audio.state.lang = getLang();
for (const x of $$("[data-lang]")) x.classList.toggle("on", x.dataset.lang === getLang());
applyI18n();
$("#sound").textContent = t("sound_off");
app.setPlace(app.place);
app.setPaused(practice);
mountMetro(app);
// Avatares realistas: ?avatares=genericos en la URL fuerza los muñecos (plan B si el PC de clase va lento)
if (!app.stage.anime && new URLSearchParams(location.search).get("avatares") !== "genericos") app.stage.loadModels((who, ok, err) => {
  if (!ok) console.info(`Avatar ${who}: muñeco genérico (${err?.message || "modelo no válido"})`);
});
audio.loadManifest().then(m => { app.manifest = m; });
app.setEngine("rules");
loadModel().then(m => { app.ml = m; app.setEngine(localStorage.getItem("pk_engine") || "ml"); })
  .catch(e => app.alerts.log(`Modelo ML no disponible: ${e.message}`, "l3"));
if ((!practice && localStorage.getItem("pk_app_view")) || new URLSearchParams(location.search).has("app")) app.view.toggle(true);
updatePanel(); updateBand();
window.pulsekin = app;   // para depurar desde la consola
import {mountV2} from "./lab-v2.js";
mountV2(app);
