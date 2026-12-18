// PulseKin · fuente de datos de Andrea (gemelo digital). Tres modos:
//   demo    → simulador con los parámetros de una persona sana (mientras no hay pulsera)
//   band    → reloj en vivo (Mi Band 4 u otro de watches.js; pulso real; movimiento por el ritmo de pasos si lo da)
//   replay  → grabación CSV previa (plan B si falla el Bluetooth en clase)
// Si la pulsera deja de mandar pulso 15 s, pasa sola a la grabación cargada o, si no hay, a demo.
// También graba la sesión en vivo a CSV con marcas del protocolo de §7 (sentada, tumbada, de pie...).
import {Subject, ANDREA} from "../sim/physio.js";
import {watchById, createDriver} from "./watches.js";

const POSTURE = {sentada: "sit", tumbada: "lie", recuperando: "sit"};
const STALE_MS = 15000;

export class AndreaSource {
  constructor({onChange, onDisconnect} = {}) {
    this.onChange = onChange; this.onDisconnect = onDisconnect;
    this.sim = new Subject(ANDREA, {seed: (Math.random() * 1e9) | 0});
    this.mode = "demo"; this.state = "";
    this.live = {hr: null, at: 0, steps: null, stepsAt: 0, spm: 0};
    this.mark = "de_pie";
    this.rec = null;          // grabación en curso
    this.replay = null;       // {rows, i, name}
    this.hrSmooth = 72;
    this.out = this.sim.out;
  }
  changed() { this.onChange?.(this); }

  // ---------- pulsera ----------
  // watchId: uno de WATCHES (watches.js); key: auth key (Mi Band) o nombre con el que se anuncia el reloj.
  async connect(key, watchId = "miband4") {
    if (this.connected) return;
    this.live.hr = null; this.live.at = 0; this.live.steps = null; this.live.spm = 0;
    this.watch = watchById(watchId);
    const band = this.band = createDriver(this.watch, {
      onHr: (hr, at) => {
        this.live.hr = hr; this.live.at = at;
        if (this.mode !== "band") { this.mode = "band"; this.changed(); }
        if (this.rec) this.rec.rows.push([((at - this.rec.t0) / 1000).toFixed(1), hr, this.live.steps ?? "", this.mark]);
      },
      onSteps: (steps, at) => {
        if (this.live.steps !== null && at > this.live.stepsAt) this.live.spm = Math.max(0, steps - this.live.steps) / ((at - this.live.stepsAt) / 60000);
        this.live.steps = steps; this.live.stepsAt = at;
      },
      onStatus: (s, extra) => { this.state = s; this.extra = extra; this.changed(); },
      onDisconnect: unexpected => {
        if (this.band === band) this.band = null;
        this.fallback();
        this.onDisconnect?.(unexpected);
      },
    });
    try { await band.connect(key); }
    catch (e) { if (this.band === band) this.band = null; this.state = ""; this.changed(); throw e; }
  }
  async disconnect() { const b = this.band; this.band = null; await b?.disconnect(); this.fallback(); }
  vibrate(strength) { return this.band?.vibrate(strength); }
  get connected() { return !!this.band?.connected; }
  // segundos desde la última lectura de pulso (null si aún no ha llegado ninguna)
  get hrAge() { return this.live.at ? (performance.now() - this.live.at) / 1000 : null; }
  checkSignal() {
    if (this.mode === "band" && performance.now() - this.live.at > STALE_MS) this.fallback();
  }
  fallback() { this.mode = this.replay ? "replay" : "demo"; this.changed(); }

  // ---------- grabación ----------
  startRecording() { this.rec = {t0: performance.now(), rows: [], started: new Date()}; this.changed(); }
  stopRecording() {
    const r = this.rec; this.rec = null; this.changed();
    if (!r || !r.rows.length) return null;
    const csv = "t_s,hr,steps,mark\n" + r.rows.map(x => x.join(",")).join("\n") + "\n";
    const d = r.started, pad = n => String(n).padStart(2, "0");
    const name = `andrea_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.csv`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], {type: "text/csv"}));
    a.download = name; a.click();
    return {name, rows: r.rows.length};
  }
  loadRecording(text, name = "grabación") {
    const rows = text.trim().split(/\r?\n/).slice(1).map(l => l.split(","))
      .map(([t, hr, steps, mark]) => ({t: +t, hr: +hr, steps: steps === "" ? null : +steps, mark: mark || "de_pie"}))
      .filter(r => Number.isFinite(r.t) && r.hr > 0);
    if (rows.length < 5) throw new Error("La grabación no tiene datos válidos");
    this.replay = {rows, i: 0, t: rows[0].t, name};
    if (this.mode !== "band") this.mode = "replay";
    this.changed();
    return rows.length;
  }

  // ---------- un segundo simulado ----------
  step(dt = 1) {
    this.checkSignal();

    let hr, motion = 0.02, mark = this.mark;
    if (this.mode === "band") {
      hr = this.live.hr;
      motion = 0.02 + Math.min(0.6, this.live.spm / 400);       // ~100 pasos/min ≈ caminar
    } else if (this.mode === "replay") {
      const R = this.replay;
      R.t += dt;
      while (R.i < R.rows.length - 1 && R.rows[R.i + 1].t <= R.t) R.i++;
      if (R.i >= R.rows.length - 1) { R.i = 0; R.t = R.rows[0].t; }   // en bucle
      const r = R.rows[R.i];
      hr = r.hr; mark = r.mark;
      const prev = R.rows.find(x => x.t >= r.t - 30 && x.steps !== null);
      if (prev && r.steps !== null && r.t > prev.t) motion = 0.02 + Math.min(0.6, (r.steps - prev.steps) / ((r.t - prev.t) / 60) / 400);
    } else {
      const o = this.sim.step(dt);
      this.out = o;
      return o;
    }
    this.hrSmooth += (hr - this.hrSmooth) * 0.5;
    const posture = POSTURE[mark] || "stand";
    const activity = posture !== "stand" ? "rest" : mark === "escaleras" ? "stairs" : motion > 0.15 || mark === "caminando" ? "walk" : "rest";
    this.out = {t: this.sim.s.t, hr, hrTrue: this.hrSmooth, motion, posture, legs: false, activity, upright: posture === "stand",
      phase: "normal", conscious: true, pallor: 0, sway: false, sbp: null};
    return this.out;
  }
}
