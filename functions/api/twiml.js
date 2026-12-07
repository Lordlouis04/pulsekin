// Cloudflare Pages Function: /api/twiml — lo pide Twilio al descolgar (la cuenta trial exige una URL de TwiML).
//   ?a=<audio>&lang=es|en          → reproduce el mp3 de ElevenLabs; en el nivel 2 pregunta "si va de camino, pulse 1"
//   ?step=ack&lang=..  (+ Digits)  → si ha pulsado 1, confirma ("avisaremos a Lucía de que va de camino")
// Solo acepta ids de la lista blanca (nunca rutas arbitrarias).
const ID_RE = /^(n2_llamada|n3_llamada_cuidador)_(casa|upv|metro|calle)$/;

async function handle(request) {
  const url = new URL(request.url), q = url.searchParams;
  const lang = q.get("lang") === "en" ? "en" : "es";
  const mp3 = id => `${url.origin}/audio/tts/${lang}/${id}.mp3`;
  let body;
  if (q.get("step") === "ack") {
    let digits = q.get("Digits");
    if (!digits && request.method === "POST") digits = (await request.formData()).get("Digits");
    body = digits === "1" ? `<Play>${mp3("n2_confirmado")}</Play>` : "";
  } else {
    const id = q.get("a") || "";
    if (!ID_RE.test(id)) body = `<Say language="${lang === "es" ? "es-ES" : "en-US"}">${lang === "es" ? "Mensaje de demostración no encontrado." : "Demo message not found."}</Say>`;
    else if (id.startsWith("n2_")) {
      body = `<Play>${mp3(id)}</Play><Gather numDigits="1" timeout="6" action="${url.origin}/api/twiml?step=ack&amp;lang=${lang}">` +
             `<Play>${mp3("n2_pulse1")}</Play></Gather>`;
    } else body = `<Play>${mp3(id)}</Play>`;
  }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}<Hangup/></Response>`, {headers: {"content-type": "text/xml"}});
}

export const onRequestGet = ({request}) => handle(request);
export const onRequestPost = ({request}) => handle(request);
