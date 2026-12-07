# PulseKin · código del prototipo

Detección temprana de desmayos con una Mi Band 4, ML en el navegador y avisos por voz (ElevenLabs) y llamada (Twilio).
Proyecto Capstone, Samsung Innovation Campus 2026B (UPV). El README de coordinación y el plan están en la carpeta
padre (`../README.md`, `../PLAN.md`).

## Estructura
- `web/` — lo que publica Cloudflare Pages: demo (`index.html`, `js/`, `css/`), audios (`audio/`), librerías locales (`vendor/`).
- `functions/` — Cloudflare Pages Functions (llamadas Twilio). *Pendiente.*
- `scripts/` — generación de audios con ElevenLabs (`build_audio.mjs`, `design_voice.mjs`, `audio_manifest.json`).
- `assets_src/` — material fuente (previews de voz, vídeos e imágenes generados).

## Ejecutar en local
```bash
python -m http.server 8000 -d web      # http://localhost:8000
```

## Audios
```bash
cp .env.example .env                   # y pon ELEVENLABS_API_KEY
node scripts/build_audio.mjs           # genera solo lo que falte
```
Escuchar: http://localhost:8000/audio/escuchar.html

Todo lo simulado (datos de Lucía, episodios, nivel 3) se marca como simulado. Los textos médicos están pendientes de
revisión sanitaria.
