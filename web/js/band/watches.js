// PulseKin · relojes que se pueden conectar como fuente del pulso de Andrea.
//   huami → protocolo propio de Xiaomi/Huami con auth key de 32 hex (miband.js)
//   hrs   → servicio estándar «Heart Rate» de Bluetooth (hrble.js); la clave es el nombre con el que se anuncia
// Apple Watch, Galaxy Watch y Pixel Watch no emiten el pulso por Bluetooth de serie: hace falta una app en el reloj
// que lo difunda como pulsómetro (HeartCast o BlueHeart en Apple Watch; Heart for Bluetooth u otra similar en Wear OS).
// Garmin lo trae de serie («Transmitir frecuencia cardiaca»).
import {MiBand4} from "./miband.js";
import {HeartRateWatch} from "./hrble.js";

export const WATCHES = [
  {id: "miband4", kind: "huami", name: "Xiaomi Mi Band 4", short: "Mi Band 4", keyKind: "authkey", maxlength: 40,
   placeholder: "0x + 32 hex",
   help: {es: "Auth key de 32 caracteres hexadecimales (huami-token). Cierra Zepp Life antes de conectar: la pulsera solo acepta una conexión.",
          en: "32-character hex auth key (huami-token). Close Zepp Life before connecting: the band accepts only one connection."}},
  {id: "galaxy9", kind: "hrs", name: "Samsung Galaxy Watch9 / Ultra 2", short: "Galaxy Watch9", keyKind: "name", maxlength: 30,
   placeholder: "Galaxy Watch9",
   help: {es: "En el reloj, abre una app que emita el pulso por Bluetooth (p. ej. «Heart for Bluetooth») y escribe aquí el nombre con el que se anuncia, o déjalo vacío para ver todos.",
          en: "On the watch, open an app that broadcasts heart rate over Bluetooth (e.g. “Heart for Bluetooth”) and type the name it advertises, or leave it empty to list all."}},
  {id: "apple12", kind: "hrs", name: "Apple Watch Series 12 / Ultra 4", short: "Apple Watch", keyKind: "name", maxlength: 30,
   placeholder: "HeartCast",
   help: {es: "El Apple Watch no emite el pulso de serie: abre en el reloj HeartCast o BlueHeart, inicia la emisión y escribe el nombre que muestra la app (o déjalo vacío).",
          en: "Apple Watch does not broadcast heart rate by itself: open HeartCast or BlueHeart on the watch, start broadcasting and type the name the app shows (or leave it empty)."}},
  {id: "pixel5", kind: "hrs", name: "Google Pixel Watch 5", short: "Pixel Watch 5", keyKind: "name", maxlength: 30,
   placeholder: "Pixel Watch",
   help: {es: "Wear OS: abre una app de difusión del pulso por Bluetooth en el reloj y escribe el nombre con el que aparece (o déjalo vacío).",
          en: "Wear OS: open a Bluetooth heart rate broadcast app on the watch and type the name it shows (or leave it empty)."}},
  {id: "garmin", kind: "hrs", name: "Garmin (Forerunner, Venu, fēnix)", short: "Garmin", keyKind: "name", maxlength: 30,
   placeholder: "Forerunner",
   help: {es: "En el reloj: Ajustes › Sensores › Frecuencia cardiaca › «Transmitir frecuencia cardiaca». Escribe el modelo (p. ej. «Forerunner») o déjalo vacío.",
          en: "On the watch: Settings › Sensors › Wrist Heart Rate › “Broadcast Heart Rate”. Type the model (e.g. “Forerunner”) or leave it empty."}},
  {id: "generic", kind: "hrs", name: "Otro pulsómetro Bluetooth (estándar)", nameEn: "Other Bluetooth heart rate monitor (standard)", short: "Pulsómetro", keyKind: "name", maxlength: 30,
   placeholder: "",
   help: {es: "Cualquier reloj o banda de pecho que emita el servicio Bluetooth estándar de pulso (Polar, Wahoo, Coros…).",
          en: "Any watch or chest strap that broadcasts the standard Bluetooth heart rate service (Polar, Wahoo, Coros…)."}},
];

export const watchById = id => WATCHES.find(w => w.id === id) || WATCHES[0];

export function createDriver(watch, handlers) {
  return watch.kind === "huami" ? new MiBand4(handlers) : new HeartRateWatch(handlers);
}
