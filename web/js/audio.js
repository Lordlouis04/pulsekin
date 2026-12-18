// PulseKin · audio de la demo con Web Audio: ambiente por lugar, efectos, latido sincronizado y voces de ElevenLabs.
// Las voces van en cola (no se pisan) y bajan el ambiente mientras suenan. "phone: true" las filtra como una llamada.
import {clock, onPause, sleep} from "./clock.js";
let ctx = null, master, buses = {}, manifest = null;
const cache = new Map();
let ambient = null, music = null, voiceChain = Promise.resolve(), voiceNow = null, gen = 0;
export const state = {enabled: false, lang: "es", heartbeat: true};

// Pausa de la demo: se congela todo el sonido (voces a medias incluidas) y sigue donde estaba al reanudar.
onPause(p => { if (ctx) p ? ctx.suspend() : ctx.resume(); });

export async function loadManifest() {
  manifest = await (await fetch("audio/manifest.json")).json();
  return manifest;
}

export function enable() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.connect(ctx.destination);
    for (const [k, v] of Object.entries({amb: 0.35, sfx: 0.8, voice: 1, heart: 0.5, music: 0.35})) {
      buses[k] = ctx.createGain(); buses[k].gain.value = v; buses[k].connect(master);
    }
  }
  if (!clock.paused) ctx.resume();
  state.enabled = true;
  master.gain.value = 1;
}
export function disable() {
  state.enabled = false;
  if (master) master.gain.value = 0;
}

async function buffer(file) {
  if (!ctx) return null;
  if (!cache.has(file)) cache.set(file, fetch(`audio/${file}`).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).catch(() => null));
  return cache.get(file);
}
export function preload(files) { if (ctx) for (const f of files) buffer(f); }
// Precarga todo lo de un idioma (voces, efectos y música) para que nada llegue tarde durante la demo,
// también desde un servidor local lento o sin internet.
export function preloadAll(lang = state.lang) {
  if (!ctx || !manifest) return;
  const files = [...Object.values(manifest.sfx), ...Object.values(manifest.music), ...Object.values(manifest.tts).filter(x => x.lang === lang)].map(x => x.file);
  (async () => { for (const f of files) await buffer(f); })();   // de una en una: no saturar el servidor
}

function play(buf, bus, {loop = false, gain = 1, rate = 1, through = null} = {}) {
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = loop; src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(g);
  if (through) { g.connect(through.input); through.output.connect(bus); } else g.connect(bus);
  src.start();
  return {src, g};
}

export async function sfx(id, opts = {}) {
  if (!state.enabled) return;
  const b = await buffer(`sfx/${id}.mp3`);
  if (b) return play(b, buses.sfx, opts);
}

let lastBeat = 0;
export async function heartbeat(weak = false) {
  if (!state.enabled || !state.heartbeat || clock.paused) return;
  const now = performance.now();
  if (now - lastBeat < 280) return;          // a velocidad x8 no saturar
  lastBeat = now;
  const b = await buffer(`sfx/${weak ? "latido_debil" : "latido_normal"}.mp3`);
  if (b) play(b, buses.heart, {gain: weak ? 0.9 : 0.6});
}

export async function setAmbient(place) {
  if (!ctx) return;
  const b = await buffer(`sfx/amb_${place}.mp3`);
  const old = ambient;
  if (b) {
    ambient = play(b, buses.amb, {loop: true, gain: 0});
    ambient.g.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
  }
  if (old) { old.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5); setTimeout(() => old.src.stop(), 1600); }
}

let musicGeneration = 0;
export async function playMusic(id, gain = 1, loop = true) {
  stopMusic();
  if (!state.enabled) return;
  const generation = musicGeneration;
  const b = await buffer(`music/${id}.mp3`);
  if (generation !== musicGeneration) return;
  if (b) { music = play(b, buses.music, {gain: 0, loop}); music.g.gain.linearRampToValueAtTime(gain, ctx.currentTime + 2); }
}
export function stopMusic() {
  musicGeneration++;
  if (music && ctx) { const m = music; m.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5); setTimeout(() => m.src.stop(), 1600); }
  music = null;
}

function phoneFilter() {                      // banda telefónica 300-3400 Hz
  const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 300;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3400;
  hp.connect(lp);
  return {input: hp, output: lp};
}

// Texto (sin etiquetas de emoción) de una locución, para subtítulos.
export function voiceText(id, place, lang = state.lang) {
  const name = place ? `${id}_${place}` : id;
  return manifest?.tts[`${name}:${lang}`]?.text || "";
}

// Encola una locución. Devuelve una promesa que se resuelve cuando termina (o enseguida si el sonido está apagado).
export function voice(id, {place = null, lang = state.lang, phone = false, loud = false, onStart} = {}) {
  const name = place ? `${id}_${place}` : id;
  const file = manifest?.tts[`${name}:${lang}`]?.file;
  const g = gen;
  voiceChain = voiceChain.then(async () => {
    if (g !== gen) return;
    onStart?.(voiceText(id, place, lang));
    if (!state.enabled || !file) { await sleep(2500); return; }
    const b = await buffer(file);
    if (!b || g !== gen) return;
    buses.amb.gain.setTargetAtTime(0.1, ctx.currentTime, 0.2);
    const node = play(b, buses.voice, {gain: loud ? 1.6 : phone ? 0.9 : 0.75, through: phone ? phoneFilter() : null});
    voiceNow = node;
    await new Promise(r => { node.src.onended = r; });
    if (g !== gen) return;
    voiceNow = null;
    buses.amb.gain.setTargetAtTime(0.35, ctx.currentTime, 0.5);
  });
  return voiceChain;
}
export function stopVoices() {
  gen++;
  if (voiceNow) try { voiceNow.src.stop(); } catch {}
  voiceNow = null;
  if (ctx) buses.amb.gain.setTargetAtTime(0.35, ctx.currentTime, 0.2);
  voiceChain = Promise.resolve();
}
export const speaking = () => !!voiceNow;
