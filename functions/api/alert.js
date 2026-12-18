// Cloudflare Pages Function: /api/alert   (patrón de Synapsis)
//   POST {kind:"call", level:2|3, place, lang, pin} → Twilio llama a DEMO_TO y reproduce el mp3 de ElevenLabs
//   POST {kind:"sms",  level:3,   place, lang, pin} → SMS al cuidador (DEMO_TO): Lucía se ha desmayado en <lugar>
//   GET → {ready, missing}: si están los secretos (solo nombres, nunca valores)
// Seguridad para una web pública: solo llama/escribe a UN número (DEMO_TO, secreto de Cloudflare, nunca de la
// petición) y exige CALL_PIN. La cuenta trial de Twilio solo acepta To/From/Url/StatusCallback en Calls.
// Secretos: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM, DEMO_TO, CALL_PIN.
const KEYS = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM", "DEMO_TO", "CALL_PIN"];
const PLACES = {
  casa: {es: "en casa", en: "at home"},
  upv: {es: "en la UPV", en: "at the UPV"},
  metro: {es: "en el andén del metro", en: "on the metro platform"},
  calle: {es: "en la calle", en: "in the street"},
};
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {"content-type": "application/json"}});
const mask = n => { const s = String(n); return s.slice(0, 3) + " ··· " + s.slice(-3); };

async function twilio(env, path, params) {
  const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/${path}`, {
    method: "POST",
    headers: {Authorization: `Basic ${auth}`, "content-type": "application/x-www-form-urlencoded"},
    body: new URLSearchParams(params),
  });
  const out = await r.json().catch(() => ({}));
  return r.ok ? {ok: true, sid: out.sid, status: out.status} : {ok: false, error: out.message || `Twilio error ${r.status}`, code: out.code || null};
}

// Only the dedicated simulator alias uses the production endpoint. Production
// keeps the PIN check, destination and credentials. Do not forward cookies.
function simulator(request) {
  return new URL(request.url).hostname === "simulador.pulsekin-35w.pages.dev";
}
function forward(request) {
  if (request.method === "POST" && (request.headers.get("origin") !== new URL(request.url).origin ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json")) {
    return json({ok: false, error: "Solicitud no permitida"}, 403);
  }
  return fetch("https://pulsekin-35w.pages.dev/api/alert", {
    method: request.method, redirect: "error",
    headers: {"content-type": "application/json"},
    body: request.method === "POST" ? request.body : undefined,
  });
}

export async function onRequestPost({request, env}) {
  if (simulator(request)) return forward(request);
  const missing = KEYS.filter(k => !env[k]);
  if (missing.length) return json({ok: false, error: "Twilio sin configurar", missing}, 503);
  let b;
  try { b = await request.json(); } catch { return json({ok: false, error: "JSON inválido"}, 400); }
  if (String(b.pin || "") !== String(env.CALL_PIN)) return json({ok: false, error: "PIN incorrecto"}, 401);
  const place = String(b.place || ""), lang = b.lang === "en" ? "en" : "es", level = Number(b.level);
  if (!PLACES[place]) return json({ok: false, error: "Lugar desconocido"}, 400);

  if (b.kind === "sms") {
    const body = lang === "es"
      ? `PulseKin (demo SIC UPV): Lucía se ha desmayado ${PLACES[place].es}. Su reloj está pidiendo ayuda a quien está cerca. Acude o llama al 112.`
      : `PulseKin (SIC UPV demo): Lucía has fainted ${PLACES[place].en}. Her watch is asking people nearby for help. Go to her or call 112.`;
    const r = await twilio(env, "Messages.json", {To: env.DEMO_TO, From: env.TWILIO_FROM, Body: body});
    return json({...r, to: mask(env.DEMO_TO)}, r.ok ? 200 : 502);
  }

  if (b.kind === "call" && (level === 2 || level === 3)) {
    const id = `${level === 2 ? "n2_llamada" : "n3_llamada_cuidador"}_${place}`;
    const origin = new URL(request.url).origin;
    const r = await twilio(env, "Calls.json", {To: env.DEMO_TO, From: env.TWILIO_FROM, Url: `${origin}/api/twiml?a=${id}&lang=${lang}`});
    return json({...r, to: mask(env.DEMO_TO)}, r.ok ? 200 : 502);
  }
  return json({ok: false, error: "Petición no válida"}, 400);
}

export async function onRequestGet({request, env}) {
  if (simulator(request)) return forward(request);
  const missing = KEYS.filter(k => !env[k]);
  return json({ready: missing.length === 0, missing});
}
