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

## Modelo de ML v0 (umbrales de los niveles sacados con datos)
Las bases reales se descargan a `ml/data/raw/` (no se suben; ver PLAN §4b). Con la `.venv` (numpy, scipy, pandas,
scikit-learn, matplotlib):
```powershell
.venv\Scripts\python ml\prep_tilt.py; .venv\Scripts\python ml\label_tilt.py   # tilt test → pulso 1 Hz + síncopes
.venv\Scripts\python ml\prep_dalia.py; .venv\Scripts\python ml\prep_rr.py; .venv\Scripts\python ml\prep_bits2.py
node scripts\gen_dataset.mjs 3000 2026     # simulador → ml/data/processed/sim_v0.csv
node scriptseal_features.mjs             # bases reales → real_v0.csv (mismo features.js que la web)
.venv\Scripts\python ml\train_v0.py # compara modelos, elige t1/t2, exporta web/js/model_v0.json
node scripts\sim_check.mjs --ml            # escenarios con el modelo en lugar de las reglas
```
Resultados: `ml/reports/informe_v0.md` (+ figuras `roc_pr_v0.png`, `umbrales_v0.png`, `tilt_ejemplos.png`). En la web,
el selector "Por qué" cambia entre el modelo de ML (por defecto) y las reglas v0 (línea base).

## Avisos reales (Twilio)
Por defecto todas las llamadas y SMS son **simulados** en el navegador (quedan pocos minutos de Twilio). Para llamar de
verdad: en el panel, casilla "Llamadas y SMS reales" + el `CALL_PIN`. Solo funciona en Cloudflare
(`/api/alert` no existe en el servidor local). Secretos en Cloudflare: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
`TWILIO_FROM`, `DEMO_TO`, `CALL_PIN`.

## Mi Band 4 de Andrea (pasos 0.4 y 1.7)

**1. Sacar la auth key** (una sola vez; con la cuenta de Zepp Life de Andrea y su permiso). En PowerShell, dentro de
`CapstoneProject/`:
```powershell
python -m venv .venv
.venv\Scripts\pip install git+https://github.com/argrento/huami-token
.venv\Scripts\huami-token -m amazfit -e CORREO_DE_LA_CUENTA -b
```
La contraseña se pide oculta (no la pongas con `-p`, quedaría en el historial). Sale `MAC: …` y `Key: 0x…`.
- Si la cuenta de Zepp Life se creó entrando con **cuenta Xiaomi** (no con correo), prueba `-m xiaomi`; si falla, las
  alternativas son la app Android *huafetcher* o leer la base de datos de Zepp Life en un móvil con root.
- **No desvincules la pulsera en Zepp Life ni la resetees**: la clave cambia y habría que repetirlo.
- La clave no va al repo ni al chat: se pega en el panel de la web y se queda guardada en ese navegador.

**2. Conectar:** Chrome o Edge con Bluetooth → https://pulsekin-35w.pages.dev → panel "Mi Band 4 de Andrea" → pega
la clave → **cierra Zepp Life en el móvil de Andrea (forzar detención) o apaga su Bluetooth** → "Conectar Mi Band 4".

**3. Grabar el respaldo** (protocolo PLAN §7): con la pulsera conectada, "● Grabar", cambia la *marca* en cada fase
(sentada, tumbada, levantarse, de pie, caminando, escaleras, recuperando) y "■ Parar" descarga un CSV. Guárdalo en
`ml/data/raw/` (no se sube). Si el Bluetooth falla en clase, "Cargar grabación…" reproduce ese CSV.

## Audios
```bash
cp .env.example .env                   # y pon ELEVENLABS_API_KEY
node scripts/build_audio.mjs           # genera solo lo que falte
```
Escuchar: http://localhost:8000/audio/escuchar.html

Todo lo simulado (datos de Lucía, episodios, nivel 3) se marca como simulado. Los textos médicos están pendientes de
revisión sanitaria.
