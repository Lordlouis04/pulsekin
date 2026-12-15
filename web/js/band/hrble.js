// PulseKin · relojes que emiten el pulso con el servicio estándar «Heart Rate» de Bluetooth (0x180D / 0x2A37).
// Es lo que usan Garmin («Transmitir frecuencia cardiaca») y las apps de difusión de pulso para Apple Watch, Galaxy
// Watch y Pixel Watch: el reloj se anuncia como un pulsómetro y la web lee las notificaciones de 2A37.
// No hay auth key: la «clave» de estos relojes es el nombre con el que se anuncian (lo muestra el reloj o la app);
// si se escribe, el navegador solo lista dispositivos cuyo nombre empieza por ella.
// Misma interfaz que MiBand4 (connect, disconnect, vibrate, connected, onHr/onStatus/onDisconnect).
import {BandError, supported} from "./miband.js";

const SVC_HR = "heart_rate";
const CH_HR_MEAS = "heart_rate_measurement";
const SVC_BATT = "battery_service";
const CH_BATT = "battery_level";
const SVC_ALERT = "immediate_alert";
const CH_ALERT = "alert_level";
const FIRST_HR_MS = 20000;    // si en 20 s no llega ningún pulso, el reloj no está emitiendo

export class HeartRateWatch {
  constructor({onHr, onSteps, onStatus, onDisconnect} = {}) {
    Object.assign(this, {onHr, onSteps, onStatus, onDisconnect});
    this.device = null; this.leaving = false; this.timer = null;
  }
  status(s, extra) { this.onStatus?.(s, extra); }
  get connected() { return !!this.device?.gatt?.connected; }

  // nameText: nombre (o comienzo del nombre) con el que se anuncia el reloj; vacío = cualquier pulsómetro.
  async connect(nameText) {
    if (!supported()) throw new BandError("no_bluetooth");
    const name = String(nameText || "").trim();
    this.status("buscando");
    try {
      this.device = await navigator.bluetooth.requestDevice({
        filters: name ? [{namePrefix: name}] : [{services: [SVC_HR]}],
        optionalServices: [SVC_HR, SVC_BATT, SVC_ALERT],
      });
    } catch (e) {
      if (e.name === "NotFoundError") throw new BandError("cancelled");
      if (e.name === "SecurityError") throw new BandError("insecure");
      if (e.name === "TypeError") throw new BandError("bad_name", e.message);
      throw new BandError("bt_error", e.message);
    }
    this.leaving = false;
    this.device.addEventListener("gattserverdisconnected", () => {
      clearTimeout(this.timer);
      const unexpected = !this.leaving;
      this.status("desconectada");
      this.onDisconnect?.(unexpected);
    });

    try {
      this.status("conectando");
      const gatt = await this.device.gatt.connect();
      const hrSvc = await gatt.getPrimaryService(SVC_HR).catch(() => { throw new BandError("no_hr_service"); });
      this.hrMeas = await hrSvc.getCharacteristic(CH_HR_MEAS);
      const b = await gatt.getPrimaryService(SVC_BATT).then(s => s.getCharacteristic(CH_BATT)).then(c => c.readValue()).catch(() => null);
      if (b && b.byteLength) this.battery = b.getUint8(0);
      this.alert = await gatt.getPrimaryService(SVC_ALERT).then(s => s.getCharacteristic(CH_ALERT)).catch(() => null);

      let got = false;
      this.hrMeas.addEventListener("characteristicvaluechanged", e => {
        const v = e.target.value;
        if (v.byteLength < 2) return;
        const hr = v.getUint8(0) & 1 ? v.getUint16(1, true) : v.getUint8(1);
        if (hr > 0) { got = true; this.onHr?.(hr, performance.now()); }
      });
      await this.hrMeas.startNotifications();
      this.timer = setTimeout(() => { if (!got && this.connected) this.status("sin pulso"); }, FIRST_HR_MS);
      this.status("en vivo", {battery: this.battery, name: this.device.name});
    } catch (e) {
      this.leaving = true;
      if (this.device.gatt.connected) this.device.gatt.disconnect();
      if (e instanceof BandError) throw e;
      throw new BandError("no_response", e.message);
    }
  }

  // Solo si el reloj ofrece «Immediate Alert» (pocos lo hacen al emitir el pulso).
  async vibrate(strength = 1) {
    if (!this.alert) throw new BandError("no_vibration");
    await this.alert.writeValue(Uint8Array.of(strength === 2 ? 2 : 1));
  }

  async disconnect() {
    this.leaving = true;
    clearTimeout(this.timer);
    try { await this.hrMeas?.stopNotifications(); } catch {}
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
  }
}
