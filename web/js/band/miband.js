// PulseKin · Mi Band 4 por Web Bluetooth (Chrome/Edge en PC, Chrome en Android; NO funciona en iPhone).
// Necesita la auth key de la pulsera (paso 0.4, huami-token) y que Zepp Life NO esté conectado a la vez
// (la pulsera acepta una sola conexión BLE: cerrar/forzar detención de Zepp Life o apagar el Bluetooth del móvil).
//
// Protocolo (referencias: DjDeveloperr/band, Gadgetbridge):
//   auth  (fee1 / 0009): notificaciones; escribir 02 00 → la pulsera responde 10 02 01 + 16 bytes aleatorios →
//         escribir 03 00 + AES-128-ECB(aleatorio, key) → 10 03 01 = autenticada.
//         Algunos firmwares usan la variante 82 00 02 01 00 → 10 82 01 + aleatorio → 83 00 + cifrado → 10 83 01.
//   pulso (180d / 2a39 control, 2a37 medida): 15 02 00, 15 01 00, notificaciones, 15 01 01 (continuo);
//         ping 16 cada 12 s para que no se pare.
//   pasos (fee0 / 0007): se leen cada 5 s; el ritmo de pasos sirve de aproximación al movimiento.
//   batería (fee0 / 0006): byte 1 = %.

const uuid = short => `0000${short}-0000-3512-2118-0009af100700`;
const SVC_MAIN1 = 0xfee0, SVC_MAIN2 = 0xfee1, SVC_HR = 0x180d;
const CH_AUTH = uuid("0009"), CH_STEPS = uuid("0007"), CH_BATT = uuid("0006");
const CH_HR_MEAS = 0x2a37, CH_HR_CTRL = 0x2a39;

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

const starts = (dv, bytes) => bytes.every((b, i) => dv.byteLength > i && dv.getUint8(i) === b);

export class MiBand4 {
  constructor({onHr, onSteps, onStatus, onDisconnect} = {}) {
    Object.assign(this, {onHr, onSteps, onStatus, onDisconnect});
    this.device = null; this.timers = [];
  }
  status(s, extra) { this.onStatus?.(s, extra); }

  async connect(keyText) {
    const key = parseKey(keyText);
    if (!key) throw new Error("La auth key debe tener 32 caracteres hexadecimales (con o sin 0x)");
    if (!supported()) throw new Error("Este navegador no tiene Web Bluetooth (usa Chrome o Edge)");
    this.status("buscando");
    this.device = await navigator.bluetooth.requestDevice({
      filters: [{namePrefix: "Mi Smart Band"}, {namePrefix: "Mi Band"}, {services: [SVC_MAIN1]}],
      optionalServices: [SVC_MAIN1, SVC_MAIN2, SVC_HR],
    });
    this.device.addEventListener("gattserverdisconnected", () => { this.stopTimers(); this.status("desconectada"); this.onDisconnect?.(); });
    this.status("conectando");
    const gatt = await this.device.gatt.connect();
    const main1 = await gatt.getPrimaryService(SVC_MAIN1);
    const main2 = await gatt.getPrimaryService(SVC_MAIN2);
    const hrSvc = await gatt.getPrimaryService(SVC_HR);
    this.auth = await main2.getCharacteristic(CH_AUTH);
    this.status("autenticando");
    await this.authenticate(key);
    this.status("autenticada");

    this.hrCtrl = await hrSvc.getCharacteristic(CH_HR_CTRL);
    this.hrMeas = await hrSvc.getCharacteristic(CH_HR_MEAS);
    try { this.steps = await main1.getCharacteristic(CH_STEPS); } catch { this.steps = null; }
    try { this.batt = await main1.getCharacteristic(CH_BATT); } catch { this.batt = null; }
    if (this.batt) {
      const b = await this.batt.readValue().catch(() => null);
      if (b && b.byteLength > 1) this.battery = b.getUint8(1);
    }
    await this.startHeartRate();
    this.status("en vivo", {battery: this.battery, name: this.device.name});
  }

  async authenticate(key) {
    const auth = this.auth;
    await auth.startNotifications();
    const tryVariant = (req, rndPrefix, sendPrefix, okPrefix) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => { auth.removeEventListener("characteristicvaluechanged", on); reject(new Error("timeout")); }, 4000);
      const on = async e => {
        const v = e.target.value;
        try {
          if (starts(v, [...rndPrefix, 0x01])) {
            const rnd = new Uint8Array(v.buffer.slice(v.byteOffset + 3, v.byteOffset + 19));
            const enc = await aesEcbBlock(key, rnd);
            await auth.writeValueWithoutResponse(Uint8Array.from([...sendPrefix, ...enc]));
          } else if (starts(v, [...okPrefix, 0x01])) {
            clearTimeout(timer); auth.removeEventListener("characteristicvaluechanged", on); resolve();
          } else if (v.getUint8(0) === 0x10 && v.byteLength >= 3 && v.getUint8(2) !== 0x01) {
            clearTimeout(timer); auth.removeEventListener("characteristicvaluechanged", on);
            reject(new Error(v.getUint8(1) === okPrefix[1] ? "clave incorrecta" : `respuesta ${[...new Uint8Array(v.buffer)].map(x => x.toString(16)).join(" ")}`));
          }
        } catch (err) { clearTimeout(timer); reject(err); }
      };
      auth.addEventListener("characteristicvaluechanged", on);
      auth.writeValueWithoutResponse(Uint8Array.from(req)).catch(reject);
    });
    try {
      await tryVariant([0x02, 0x00], [0x10, 0x02], [0x03, 0x00], [0x10, 0x03]);
    } catch (e) {
      if (e.message === "clave incorrecta") throw new Error("Auth key incorrecta (¿la pulsera se ha vuelto a vincular?)");
      await tryVariant([0x82, 0x00, 0x02, 0x01, 0x00], [0x10, 0x82], [0x83, 0x00], [0x10, 0x83])
        .catch(err => { throw new Error(`No se pudo autenticar: ${err.message}. ¿Zepp Life sigue conectado?`); });
    }
  }

  async startHeartRate() {
    const ctrl = this.hrCtrl;
    this.hrMeas.addEventListener("characteristicvaluechanged", e => {
      const v = e.target.value;
      const hr = v.getUint8(0) & 1 ? v.getUint16(1, true) : v.getUint8(1);
      if (hr > 0) this.onHr?.(hr, performance.now());
    });
    await ctrl.writeValue(Uint8Array.of(0x15, 0x02, 0x00)).catch(() => {});
    await ctrl.writeValue(Uint8Array.of(0x15, 0x01, 0x00)).catch(() => {});
    await this.hrMeas.startNotifications();
    await ctrl.writeValue(Uint8Array.of(0x15, 0x01, 0x01));
    this.timers.push(setInterval(() => ctrl.writeValue(Uint8Array.of(0x16)).catch(() => {}), 12000));
    if (this.steps) this.timers.push(setInterval(async () => {
      const v = await this.steps.readValue().catch(() => null);
      if (v && v.byteLength >= 3) this.onSteps?.(v.getUint16(1, true), performance.now());
    }, 5000));
  }

  stopTimers() { for (const t of this.timers) clearInterval(t); this.timers = []; }
  async disconnect() {
    this.stopTimers();
    try { await this.hrCtrl?.writeValue(Uint8Array.of(0x15, 0x01, 0x00)); } catch {}
    if (this.device?.gatt?.connected) this.device.gatt.disconnect();
  }
}
