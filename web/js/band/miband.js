// PulseKin · Mi Band 4 por Web Bluetooth (Chrome/Edge en PC, Chrome en Android; NO funciona en iPhone ni Firefox).
// La página tiene que servirse por https o desde localhost. Necesita la auth key de la pulsera (huami-token) y que
// Zepp Life NO esté conectado a la vez: la pulsera acepta una sola conexión BLE.
//
// Protocolo (referencias: DjDeveloperr/band, Gadgetbridge):
//   auth  (fee1 / 0009): notificaciones; escribir 02 00 → 10 02 01 + 16 bytes aleatorios (o 10 82 01 + …) →
//         escribir 03 00 (u 83 00) + AES-128-ECB(aleatorio, key) → 10 03 01 (o 10 83 01) = autenticada;
//         si el tercer byte no es 01, la clave es incorrecta. Si en 2,5 s no hay respuesta a 02 00, se prueba
//         la variante 82 00 02 01 00 de algunos firmwares.
//   pulso (180d / 2a39 control, 2a37 medida): 15 02 00, 15 01 00, 15 01 01 (continuo); ping 16 cada 12 s.
//   vibración (1802 / 2a06): 01 suave, 02 fuerte.
//   pasos (fee0 / 0007): se leen cada 5 s; el ritmo de pasos sirve de aproximación al movimiento.
//   batería (fee0 / 0006): byte 1 = %.

const uuid = short => `0000${short}-0000-3512-2118-0009af100700`;
const SVC_MAIN1 = "0000fee0-0000-1000-8000-00805f9b34fb";
const SVC_MAIN2 = "0000fee1-0000-1000-8000-00805f9b34fb";
const SVC_HR    = "0000180d-0000-1000-8000-00805f9b34fb";
const SVC_ALERT = "00001802-0000-1000-8000-00805f9b34fb";
const CH_AUTH = uuid("0009"), CH_STEPS = uuid("0007"), CH_BATT = uuid("0006");
const CH_HR_MEAS = "00002a37-0000-1000-8000-00805f9b34fb";
const CH_HR_CTRL = "00002a39-0000-1000-8000-00805f9b34fb";
const CH_ALERT   = "00002a06-0000-1000-8000-00805f9b34fb";

const AUTH_FIRST_MS = 2500;   // espera a la respuesta de 02 00 antes de probar la otra variante
const AUTH_TOTAL_MS = 8000;   // sin nada en este tiempo → la pulsera no responde
const PING_MS = 12000;

export const supported = () => !!navigator.bluetooth;

export function parseKey(text) {
  const hex = String(text || "").trim().replace(/^0x/i, "").replace(/[\s:]/g, "");
  if (!/^[0-9a-f]{32}$/i.test(hex)) return null;
  return Uint8Array.from(hex.match(/../g).map(h => parseInt(h, 16)));
}

// AES-128-ECB de un bloque con WebCrypto (que no tiene ECB): CBC con IV a cero = ECB para el primer bloque.
export async function aesEcbBlock(keyBytes, block) {
  const k = await crypto.subtle.importKey("raw", keyBytes, {name: "AES-CBC"}, false, ["encrypt"]);
  const out = await crypto.subtle.encrypt({name: "AES-CBC", iv: new Uint8Array(16)}, k, block);
  return new Uint8Array(out).slice(0, 16);
}

// Error con un código estable (para traducir el mensaje en la interfaz).
export class BandError extends Error {
  constructor(code, detail = "") { super(detail || code); this.code = code; }
}

const hex = v => [...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)].map(x => x.toString(16).padStart(2, "0")).join(" ");
const write = (ch, bytes) => (ch.properties.writeWithoutResponse && ch.writeValueWithoutResponse
  ? ch.writeValueWithoutResponse(Uint8Array.from(bytes)) : ch.writeValue(Uint8Array.from(bytes)));

export class MiBand4 {
  constructor({onHr, onSteps, onStatus, onDisconnect} = {}) {
    Object.assign(this, {onHr, onSteps, onStatus, onDisconnect});
    this.device = null; this.timers = []; this.leaving = false;
  }
  status(s, extra) { this.onStatus?.(s, extra); }
  get connected() { return !!this.device?.gatt?.connected; }

  async connect(keyText) {
    if (!supported()) throw new BandError("no_bluetooth");
    const key = parseKey(keyText);
    if (!key) throw new BandError("bad_key_format");

    this.status("buscando");
    try {
      this.device = await navigator.bluetooth.requestDevice({
        filters: [{namePrefix: "Mi"}],
        optionalServices: [SVC_MAIN1, SVC_MAIN2, SVC_HR, SVC_ALERT],
      });
    } catch (e) {
      if (e.name === "NotFoundError") throw new BandError("cancelled");
      if (e.name === "SecurityError") throw new BandError("insecure");
      throw new BandError("bt_error", e.message);
    }
    this.leaving = false;
    this.device.addEventListener("gattserverdisconnected", () => {
      this.stopTimers();
      const unexpected = !this.leaving;
      this.status("desconectada");
      this.onDisconnect?.(unexpected);
    });

    try {
      this.status("conectando");
      const gatt = await this.device.gatt.connect();
      const main2 = await gatt.getPrimaryService(SVC_MAIN2);
      this.auth = await main2.getCharacteristic(CH_AUTH);
      this.status("autenticando");
      await this.authenticate(key);
      this.status("autenticada");

      const hrSvc = await gatt.getPrimaryService(SVC_HR);
      this.hrCtrl = await hrSvc.getCharacteristic(CH_HR_CTRL);
      this.hrMeas = await hrSvc.getCharacteristic(CH_HR_MEAS);
      const main1 = await gatt.getPrimaryService(SVC_MAIN1).catch(() => null);
      this.steps = await main1?.getCharacteristic(CH_STEPS).catch(() => null);
      this.batt = await main1?.getCharacteristic(CH_BATT).catch(() => null);
      this.alert = await gatt.getPrimaryService(SVC_ALERT).then(s => s.getCharacteristic(CH_ALERT)).catch(() => null);
      const b = await this.batt?.readValue().catch(() => null);
      if (b && b.byteLength > 1) this.battery = b.getUint8(1);

      await this.startHeartRate();
      this.status("en vivo", {battery: this.battery, name: this.device.name});
    } catch (e) {
      this.leaving = true;
      if (this.device.gatt.connected) this.device.gatt.disconnect();
      if (e instanceof BandError) throw e;
      // Fallo de GATT (no conecta, servicio que no aparece…): casi siempre otra app tiene la pulsera.
      throw new BandError("no_response", e.message);
    }
  }

  // Un solo oyente para las dos variantes: responde con 03/83 según llegue 02/82.
  authenticate(key) {
    const auth = this.auth;
    return new Promise(async (resolve, reject) => {
      let done = false, gotRandom = false;
      const finish = (err) => {
        if (done) return; done = true;
        clearTimeout(t1); clearTimeout(t2);
        auth.removeEventListener("characteristicvaluechanged", on);
        err ? reject(err) : resolve();
      };
      const on = async e => {
        const v = e.target.value;
        if (v.byteLength < 3 || v.getUint8(0) !== 0x10) return;
        const op = v.getUint8(1), ok = v.getUint8(2) === 0x01;
        try {
          if (op === 0x02 || op === 0x82) {                       // número aleatorio
            if (!ok) return finish(new BandError("auth_failed", hex(v)));
            if (v.byteLength < 19) return finish(new BandError("auth_failed", hex(v)));
            gotRandom = true;
            const rnd = new Uint8Array(v.buffer, v.byteOffset + 3, 16).slice();
            const enc = await aesEcbBlock(key, rnd);
            await write(auth, [op === 0x82 ? 0x83 : 0x03, 0x00, ...enc]);
          } else if (op === 0x03 || op === 0x83) {                // resultado
            finish(ok ? null : new BandError("key_rejected", hex(v)));
          }
        } catch (err) { finish(new BandError("auth_failed", err.message)); }
      };
      const t1 = setTimeout(() => {
        if (!gotRandom && !done) write(auth, [0x82, 0x00, 0x02, 0x01, 0x00]).catch(() => {});
      }, AUTH_FIRST_MS);
      const t2 = setTimeout(() => finish(new BandError("no_response", "sin respuesta a la autenticación")), AUTH_TOTAL_MS);
      try {
        auth.addEventListener("characteristicvaluechanged", on);
        await auth.startNotifications();
        await write(auth, [0x02, 0x00]);
      } catch (err) { finish(new BandError("no_response", err.message)); }
    });
  }

  async startHeartRate() {
    const ctrl = this.hrCtrl;
    this.hrMeas.addEventListener("characteristicvaluechanged", e => {
      const v = e.target.value;
      if (v.byteLength < 2) return;
      const hr = v.getUint8(0) & 1 ? v.getUint16(1, true) : v.getUint8(1);
      if (hr > 0) this.onHr?.(hr, performance.now());
    });
    await this.hrMeas.startNotifications();
    await ctrl.writeValue(Uint8Array.of(0x15, 0x02, 0x00)).catch(() => {});
    await ctrl.writeValue(Uint8Array.of(0x15, 0x01, 0x00)).catch(() => {});
    await ctrl.writeValue(Uint8Array.of(0x15, 0x01, 0x01));
    this.timers.push(setInterval(() => ctrl.writeValue(Uint8Array.of(0x16)).catch(() => {}), PING_MS));
    if (this.steps) this.timers.push(setInterval(async () => {
      const v = await this.steps.readValue().catch(() => null);
      if (v && v.byteLength >= 3) this.onSteps?.(v.getUint16(1, true), performance.now());
    }, 5000));
  }

  // 1 = suave, 2 = fuerte
  async vibrate(strength = 1) {
    if (!this.alert) throw new BandError("no_vibration");
    await write(this.alert, [strength === 2 ? 0x02 : 0x01]);
  }

  stopTimers() { for (const t of this.timers) clearInterval(t); this.timers = []; }
  async disconnect() {
    this.leaving = true;
    this.stopTimers();
    try { await this.hrCtrl?.writeValue(Uint8Array.of(0x15, 0x01, 0x00)); } catch {}
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
  }
}
