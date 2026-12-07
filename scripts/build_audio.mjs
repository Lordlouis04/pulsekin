// Genera todos los audios de PulseKin con ElevenLabs a partir de scripts/audio_manifest.json.
// Solo genera lo que falta (los mp3 ya existentes no se repiten ni gastan créditos).
//
// Uso:  node scripts/build_audio.mjs                 # todo lo que falte
//       node scripts/build_audio.mjs --only tts      # tts | sfx | music
//       node scripts/build_audio.mjs --force n1_aviso   # regenera los ids indicados
// Salida: web/audio/{tts/es,tts/en,sfx,music}/*.mp3 y web/audio/manifest.json (índice que usa la web).
// Voces: scripts/voices.json (voces diseñadas con design_voice.mjs); si no existe, voz de reserva del manifiesto.
import fs from "node:fs";
import path from "node:path";

const KEY = fs.readFileSync(".env", "utf8").match(/ELEVENLABS_API_KEY=(.*)/)[1].trim();
const API = "https://api.elevenlabs.io/v1";
const FMT = "mp3_44100_128";
const OUT = "web/audio";
const M = JSON.parse(fs.readFileSync("scripts/audio_manifest.json", "utf8"));
const VOICES = fs.existsSync("scripts/voices.json") ? JSON.parse(fs.readFileSync("scripts/voices.json", "utf8")) : {};

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const force = new Set(args.includes("--force") ? args.slice(args.indexOf("--force") + 1) : []);

async function post(url, body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch(url, {method: "POST", headers: {"xi-api-key": KEY, "content-type": "application/json"}, body: JSON.stringify(body)});
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    const msg = (await r.text()).slice(0, 300);
    if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 3000 * attempt)); continue; }
    throw new Error(`${r.status} ${msg}`);
  }
  throw new Error("demasiados reintentos");
}

const index = fs.existsSync(`${OUT}/manifest.json`) ? JSON.parse(fs.readFileSync(`${OUT}/manifest.json`, "utf8")) : {tts: {}, sfx: {}, music: {}};
let made = 0, chars = 0;

async function job(kind, key, file, make, meta) {
  const full = `${OUT}/${file}`;
  const id = key.split(":")[0];
  if (fs.existsSync(full) && !force.has(id)) { index[kind][key] = {file, ...meta}; return; }
  fs.mkdirSync(path.dirname(full), {recursive: true});
  try {
    fs.writeFileSync(full, await make());
    index[kind][key] = {file, ...meta};
    made++;
    console.log("✓", file);
  } catch (e) {
    console.log("✗", file, e.message);
  }
}

if (!only || only === "tts") {
  for (const lang of ["es", "en"]) {
    const voice = VOICES[lang]?.voice_id || M.fallback_voices[lang];
    for (const line of M.tts) {
      const variants = line.per_place ? Object.entries(M.places).map(([p, names]) => [p, line[lang].replaceAll("{place}", names[lang])]) : [[null, line[lang]]];
      for (const [place, text] of variants) {
        const name = place ? `${line.id}_${place}` : line.id;
        chars += text.length;
        await job("tts", `${name}:${lang}`, `tts/${lang}/${name}.mp3`,
          () => post(`${API}/text-to-speech/${voice}?output_format=${FMT}`, {text, model_id: M.tts_model, language_code: lang}),
          {id: line.id, place, lang, level: line.level, to: line.to, text: text.replace(/\[[a-z ]+\]\s*/g, ""), voice});
      }
    }
  }
}

if (!only || only === "sfx") {
  for (const s of M.sfx) {
    await job("sfx", s.id, `sfx/${s.id}.mp3`,
      () => post(`${API}/sound-generation?output_format=${FMT}`, {text: s.text, duration_seconds: s.duration, prompt_influence: 0.6, ...(s.loop ? {loop: true, model_id: "eleven_text_to_sound_v2"} : {})}),
      {text: s.text, loop: !!s.loop});
  }
}

if (!only || only === "music") {
  for (const m of M.music) {
    await job("music", m.id, `music/${m.id}.mp3`,
      () => post(`${API}/music?output_format=${FMT}`, {prompt: m.prompt, music_length_ms: m.length_ms}),
      {prompt: m.prompt});
  }
}

fs.writeFileSync(`${OUT}/manifest.json`, JSON.stringify(index, null, 2));
console.log(`\nGenerados: ${made}. Caracteres de texto en el manifiesto: ${chars}.`);
