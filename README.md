# PulseKin · código del prototipo

Detección temprana de desmayos con una Mi Band 4, ML en el navegador y avisos por voz (ElevenLabs) y llamada (Twilio).
Proyecto Capstone, Samsung Innovation Campus 2026B (UPV). El README de coordinación y el plan están en la carpeta
padre (`../README.md`, `../PLAN.md`).

## Estructura
- `web/` — lo que publica Cloudflare Pages: demo (`index.html`, `js/`, `css/`), audios (`audio/`), librerías locales (`vendor/`).
  - `js/sim/physio.js` simulador fisiológico · `js/features.js` características · `js/levels.js` motor de niveles
    (estos tres son la **fuente única**: los usa la web y Node) · `js/scene/` Three.js · `js/alerts.js` avisos ·
    `js/presentation.js` modo presentación · `js/audio.js` · `js/chart.js` · `js/i18n.js`.
- `functions/api/` — Cloudflare Pages Functions: `alert.js` (llamada/SMS Twilio, con PIN y un solo número) y `twiml.js`.
- `scripts/` — generación de audios con ElevenLabs (`build_audio.mjs`, `design_voice.mjs`, `audio_manifest.json`).
- `assets_src/` — material fuente (previews de voz, vídeos e imágenes generados).

## Ejecutar en local
```bash
python -m http.server 8000 -d web      # http://localhost:8000
```

## Comprobar el simulador sin navegador
```bash
node scripts/sim_check.mjs            # todos los escenarios: cuándo salta cada nivel y antelación
node scripts/sim_check.mjs metro_calor --trace
```

## Avisos reales (Twilio)
Por defecto todas las llamadas y SMS son **simulados** en el navegador (quedan pocos minutos de Twilio). Para llamar de
verdad: en el panel, casilla "Llamadas y SMS reales" + el `CALL_PIN`. Solo funciona en Cloudflare
(`/api/alert` no existe en el servidor local). Secretos en Cloudflare: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
`TWILIO_FROM`, `DEMO_TO`, `CALL_PIN`.

## Audios
```bash
cp .env.example .env                   # y pon ELEVENLABS_API_KEY
node scripts/build_audio.mjs           # genera solo lo que falte
```
Escuchar: http://localhost:8000/audio/escuchar.html

Todo lo simulado (datos de Lucía, episodios, nivel 3) se marca como simulado. Los textos médicos están pendientes de
revisión sanitaria.
