// PulseKin · qué pasa en cada nivel: banner, voz, teléfono (simulado o Twilio real), cuenta atrás y alarma.
// Recibe los eventos del LevelEngine. Por defecto las llamadas son SIMULADAS en el navegador (quedan ~15 min de Twilio):
// solo con "Llamadas y SMS reales" + PIN se llama de verdad al móvil verificado (DEMO_TO).
import * as audio from "./audio.js";
import {t, getLang} from "./i18n.js";
import {sleep} from "./clock.js";

const $ = s => document.querySelector(s);

export function alertEndpoint() {
  return location.origin === "https://simulador.pulsekin-35w.pages.dev"
    ? "https://pulsekin-35w.pages.dev/api/alert" : "api/alert";
}

export class Alerts {
  constructor(app) {
    this.app = app;
    this.episode = 0;
    this.banner = $("#banner"); this.cd = $("#countdown"); this.phone = $("#phone"); this.logEl = $("#log");
    this.alarmLoop = false;
    $("#cd-cancel").addEventListener("click", () => app.cancelCountdown());
  }
  get real() { return !this.app.practice && $("#real-calls").checked && $("#pin").value.trim().length > 0; }

  log(text, cls = "") {
    const li = document.createElement("li");
    const ts = new Date().toLocaleTimeString(getLang(), {hour: "2-digit", minute: "2-digit", second: "2-digit"});
    li.innerHTML = `<time>${ts}</time> <span class="${cls}"></span>`;
    li.querySelector("span").textContent = text;
    this.logEl.prepend(li);
  }
  showBanner(level, title, text) {
    this.banner.className = `banner show lvl${level}`;
    this.banner.querySelector(".b-title").textContent = title;
    this.banner.querySelector(".b-text").textContent = text || "";
  }
  hideBanner() { this.banner.className = "banner"; }

  handle(events) { for (const e of events) this.on(e); }

  on(e) {
    const episode = this.episode;
    const app = this.app, place = app.place;
    switch (e.type) {
      case "level":
        app.onLevel(e);
        if (e.level === 1 && e.prev === 0) {
          this.log(`${t("level")} 1 · ${e.reason}`, "l1");
          audio.sfx("alerta_n1");
          app.stage.lucia.lookAtWatch();
          this.showBanner(1, t("l1_title"), audio.voiceText("n1_aviso"));
          audio.voice("n1_aviso");
        } else if (e.level === 2) {
          this.log(`${t("level")} 2 · ${e.reason}`, "l2");
          audio.sfx("alerta_n2");
          this.showBanner(2, t("l2_title"), "");
          this.call(2, place);
        } else if (e.level === 3) {
          this.log(`${t("level")} 3 · ${e.reason}`, "l3");
        } else if (e.level < e.prev && e.prev < 3) {
          this.log(`${t("level")} ${e.level} · ${e.reason}`);
          if (e.level === 0) this.hideBanner(); else this.showBanner(e.level, t(`l${e.level}_title`), "");
        }
        break;
      case "improving":
        this.showBanner(0, t("improving"), audio.voiceText("n1_mejora"));
        audio.voice("n1_mejora").then(() => { if (episode === this.episode && app.engine.level === 0) this.hideBanner(); });
        break;
      case "countdown":
        this.log(t("cd_title"), "l3");
        this.hideBanner();
        this.cd.classList.add("show");
        app.urgent();
        audio.voice("n3_cuenta_atras");
        break;
      case "cancel":
        app.metro?.("cancel");
        this.cd.classList.remove("show");
        this.log(`${t("cd_cancel")} (${e.why})`);
        audio.stopVoices();
        audio.voice("n3_cancelado");
        break;
      case "alarm":
        app.witness.start();
        this.cd.classList.remove("show");
        this.showBanner(3, t("l3_title"), audio.voiceText(app.witness.guided ? "n3_vigilar" : "n3_testigos"));
        app.urgent();
        this.startAlarm();
        this.call(3, place);
        this.notifyCaregiverFaint(place);
        break;
      case "recovered":
        app.witness.reset();
        app.metro?.("recovered");
        app.onTestigosSpoken?.();
        this.alarmLoop = false;
        audio.stopVoices();
        this.log(t("recovered"), "ok");
        this.showBanner(1, t("recovered"), audio.voiceText("cierre_testigos"));
        audio.voice("cierre_testigos", {loud: true}).then(() => {
          if (episode === this.episode) this.simPhone("cierre_cuidador", null, "ok");
        });
        break;
    }
  }

  // nivel 3: alarma + mensaje en alto en bucle hasta que responda
  async startAlarm() {
    const episode = this.episode;
    this.alarmLoop = true;
    await audio.sfx("alarma_n3");
    await sleep(1500);
    if (this.app.witness.guided && episode === this.episode) {
      this.app.onTestigosSpoken?.();
      return;
    }
    while (this.alarmLoop && episode === this.episode) {
      await audio.voice("n3_testigos", {loud: true});
      if (!this.alarmLoop || episode !== this.episode) break;
      this.app.onTestigosSpoken?.();
      await sleep(3000);
    }
  }

  // cuidador en nivel 3: además de la llamada, un SMS con el lugar
  async notifyCaregiverFaint(place) {
    const episode = this.episode;
    if (this.real) {
      const r = await this.api({kind: "sms", level: 3, place});
      if (episode !== this.episode) return;
      if (r.ok) this.log(`${t("sms_real")} → ${r.to}`, "ok");
      else this.log(`SMS ✗ ${r.error}`, "l3");
    } else {
      this.log(t("sms_sim"));
      this.smsBubble(place);
    }
  }

  async call(level, place) {
    const episode = this.episode;
    const id = level === 2 ? "n2_llamada" : "n3_llamada_cuidador";
    if (this.real) {
      const r = await this.api({kind: "call", level, place});
      if (episode !== this.episode) return;
      if (r.ok) {
        this.log(`📞 ${t("phone_real")} → ${r.to}`, "ok");
        this.phoneCard(t("phone_real"), audio.voiceText(id, place), level === 3 ? "l3" : "");
        const card = this.card;
        setTimeout(() => { if (card === this.card && episode === this.episode) this.phone.classList.remove("show"); }, 15000);
        return;
      }
      this.log(`📞 ✗ ${r.error} → ${t("phone_sim")}`, "l3");
    }
    this.log(`📞 ${t("phone_sim")}`);
    await this.simPhone(id, place, level === 2 ? "l2" : "l3");
  }

  phoneCard(status, text, cls = "") {
    this.card = {};   // una llamada nueva sustituye a la anterior
    this.phone.className = `phone show ${cls}`;
    this.phone.querySelector(".ph-caller").textContent = t("phone_caller");
    this.phone.querySelector(".ph-status").textContent = status;
    this.phone.querySelector(".ph-text").textContent = text || "";
  }
  async simPhone(id, place, cls) {
    const episode = this.episode;
    this.phoneCard(`${t("phone_in")} · ${t("phone_sim")}`, "", `ringing ${cls}`);
    const card = this.card, live = () => card === this.card && episode === this.episode;
    if (cls !== "l3") await audio.sfx("telefono_suena");   // en el nivel 3 no debe tapar las indicaciones al testigo
    await sleep(audio.state.enabled ? 2600 : 800);
    if (!live()) return;
    this.phone.classList.remove("ringing");
    // el mensaje de la llamada NO suena por el ordenador (lo oye la familia en su móvil): solo se muestra el texto,
    // el tiempo justo para leerlo
    const txt = audio.voiceText(id, place);
    this.phone.querySelector(".ph-text").textContent = txt;
    await sleep(Math.min(14000, Math.max(5000, txt.split(/\s+/).length * 230)));
    if (!live()) return;
    this.phone.querySelector(".ph-status").textContent = t("ended");
    setTimeout(() => { if (live()) this.phone.classList.remove("show"); }, 2500);
  }
  smsBubble(place) {
    const episode = this.episode;
    const txt = getLang() === "es"
      ? `PulseKin: Lucía se ha desmayado ${this.app.placeText(place)}. Su reloj está pidiendo ayuda a quien está cerca.`
      : `PulseKin: Lucía has fainted ${this.app.placeText(place)}. Her watch is asking people nearby for help.`;
    const el = $("#sms");
    el.textContent = "💬 " + txt;
    el.classList.add("show");
    setTimeout(() => { if (episode === this.episode) el.classList.remove("show"); }, 9000);
  }

  async api(body) {
    if (this.app.practice) return {ok: false, error: "Ensayo"};
    try {
      const r = await fetch(alertEndpoint(), {method: "POST", headers: {"content-type": "application/json"},
        body: JSON.stringify({...body, lang: getLang(), pin: $("#pin").value.trim()})});
      return await r.json().catch(() => ({ok: false, error: `HTTP ${r.status}`}));
    } catch (e) { return {ok: false, error: "sin conexión"}; }
  }

  reset() {
    this.episode++;
    this.alarmLoop = false;
    audio.stopVoices();
    this.hideBanner();
    this.cd.classList.remove("show");
    this.phone.classList.remove("show");
    $("#sms").classList.remove("show");
  }
}
