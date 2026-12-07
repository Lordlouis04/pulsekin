// Diseña la "voz del reloj" con ElevenLabs Voice Design y guarda 3 previews por idioma.
// Uso: node scripts/design_voice.mjs            -> genera previews en assets_src/voice_previews/
//      node scripts/design_voice.mjs save es 0  -> guarda la preview 0 de "es" como voz en la cuenta
import fs from "node:fs";
const KEY = fs.readFileSync(".env", "utf8").match(/ELEVENLABS_API_KEY=(.*)/)[1].trim();
const H = {"xi-api-key": KEY, "content-type": "application/json"};
const DIR = "assets_src/voice_previews";

const VOICES = {
  es: {
    name: "PulseKin Reloj (ES)",
    description: "Calm, clear and warm female voice in her thirties with a neutral Spanish accent from Spain (castellano). Steady, reassuring pace, confident and authoritative like a trusted emergency assistant. Clean studio quality, no background noise.",
    text: "Atención, por favor. Soy el reloj de esta persona. Se llama Lucía y acaba de desmayarse por una bajada de tensión. No está borracha. Túmbela boca arriba y levántele las piernas.",
  },
  en: {
    name: "PulseKin Watch (EN)",
    description: "Calm, clear and warm female voice in her thirties with a neutral British English accent. Steady, reassuring pace, confident and authoritative like a trusted emergency assistant. Clean studio quality, no background noise.",
    text: "Attention, please. I am this person's watch. Her name is Lucía and she has just fainted because of a drop in blood pressure. She is not drunk. Lay her on her back and raise her legs.",
  },
};

async function design(lang) {
  const v = VOICES[lang];
  const r = await fetch("https://api.elevenlabs.io/v1/text-to-voice/design", {
    method: "POST", headers: H,
    body: JSON.stringify({voice_description: v.description, text: v.text, model_id: "eleven_ttv_v3"}),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${lang}: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  const meta = [];
  j.previews.forEach((p, i) => {
    fs.writeFileSync(`${DIR}/${lang}_${i}.mp3`, Buffer.from(p.audio_base_64, "base64"));
    meta.push({i, generated_voice_id: p.generated_voice_id, duration: p.duration_secs});
  });
  fs.writeFileSync(`${DIR}/${lang}.json`, JSON.stringify(meta, null, 2));
  console.log(lang, "previews:", meta.length);
}

async function save(lang, i) {
  const v = VOICES[lang];
  const meta = JSON.parse(fs.readFileSync(`${DIR}/${lang}.json`, "utf8"));
  const r = await fetch("https://api.elevenlabs.io/v1/text-to-voice", {
    method: "POST", headers: H,
    body: JSON.stringify({voice_name: v.name, voice_description: v.description, generated_voice_id: meta[i].generated_voice_id}),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  const cfgPath = "scripts/voices.json";
  const cfg = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, "utf8")) : {};
  cfg[lang] = {voice_id: j.voice_id, name: v.name, preview: i};
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  console.log("guardada", lang, j.voice_id);
}

const [cmd, lang, i] = process.argv.slice(2);
if (cmd === "save") await save(lang, Number(i));
else for (const l of Object.keys(VOICES)) await design(l);
