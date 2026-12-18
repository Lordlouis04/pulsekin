# PulseKin · código del prototipo

Detección temprana de desmayos con una Mi Band 4 (u otro reloj por Bluetooth), ML en el navegador y avisos por voz (ElevenLabs) y llamada (Twilio).
Proyecto Capstone, Samsung Innovation Campus 2026B (UPV). El README de coordinación y el plan están en la carpeta
padre (`../README.md`, `../PLAN.md`).

## Estructura
- `web/` — la isla (`index.html`, `js/world/`), el simulador (`simulador.html`), estilos (`css/`), audios (`audio/`) y librerías locales (`vendor/`).
  - `js/sim/physio.js` simulador fisiológico · `js/features.js` características · `js/levels.js` motor de niveles
    (estos tres son la **fuente única**: los usa la web y Node) · `js/scene/` Three.js · `js/alerts.js` avisos ·
    `js/presentation.js` modo presentación · `js/audio.js` · `js/chart.js` · `js/i18n.js`.
- `functions/api/` — Cloudflare Pages Functions: `alert.js` (llamada/SMS Twilio, con PIN y un solo número) y `twiml.js`.
- `scripts/` — generación de audios con ElevenLabs (`build_audio.mjs`, `design_voice.mjs`, `audio_manifest.json`).
- `assets_src/` — material fuente (previews de voz, vídeos e imágenes generados).

## Ejecutar en local
```bash
node scripts/serve.mjs                 # http://localhost:8000 (Ctrl+C para parar)
```

En `pulsekin-world`, [la portada local](http://localhost:8000/) abre la Isla del Pulso. Pulsa **5 → E → Entrar al simulador** para ensayar con llamadas y SMS simulados. Consulta [MUNDO.md](MUNDO.md) para el recorrido de 15 minutos, los controles y la actualización de resultados ML. El [simulador independiente](http://localhost:8000/simulador.html) conserva el acceso directo.

No uses `python -m http.server`: con Python 3.14 en Windows corta la descarga de `vendor/three/three.module.js` y la
escena no carga. En local, `/api/alert` no existe (los avisos quedan simulados).

**Pausa:** botón "⏸ Pausa" o barra espaciadora. Congela en el acto el simulador, la gráfica, la animación de Lucía,
el sonido y el guion del modo presentación; "▶ Reanudar" sigue donde estaba. "■ Parar" en el modo presentación corta
voces y música, vuelve a ×1 y deja la simulación en pausa. (El pulso real de la Mi Band sigue en su caja aunque la
simulación esté en pausa.)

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
node scripts\real_features.mjs     # bases reales → real_v0.csv (mismo features.js que la web)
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

## Avatares realistas (Avaturn)
Avaturn (hub.avaturn.me) → avatar tipo **V1**, cuerpo femenino → *Download → Avatar (T-Pose)* (`.glb`). Se guardan en
`web/models3d/lucia.glb` y `web/models3d/andrea.glb`; `web/js/scene/stage.js` los carga al arrancar. El muñeco de
`avatar.js` sigue calculando las posturas (invisible) y `retarget()` copia sus giros a los huesos del modelo (esqueleto
tipo Mixamo: Hips, Spine, LeftArm…), así que posturas, caída, mirar el reloj, latido y palidez funcionan igual. Si un
archivo falta o no tiene ese esqueleto, se queda el muñeco. `?avatares=genericos` en la URL fuerza los muñecos.
**Expresiones faciales** (`web/js/scene/face.js`, blendshapes ARKit que traen los modelos): Lucía parpadea, se incomoda
cuando se acerca al límite, se marea durante la caída de pulso, cierra los ojos inconsciente, despierta aturdida, hace
esfuerzo con ejercicio/escaleras y mira el reloj con el aviso; Andrea se preocupa en el nivel 2, se alarma y gira la
cabeza hacia Lucía cuando cae, y sonríe aliviada ~10 s cuando Lucía sale del nivel 3.
La cara de Andrea en el modelo está generada con IA (no es una foto real), así que `andrea.glb` también se publica.
`andres.glb` sigue fuera del repo (`.gitignore`).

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

**2. Conectar** en Chrome o Edge con Bluetooth, en https://pulsekin-35w.pages.dev o en `http://localhost:8000/simulador.html` (Web
Bluetooth exige https o localhost) → panel "Mi Band 4 de Andrea" → pega la clave (32 hex, con o sin `0x`; se guarda
solo en el `localStorage` de ese navegador) → **cierra Zepp Life en el móvil de Andrea (forzar detención) o apaga su
Bluetooth** → "Conectar pulsera" y elige la pulsera en la ventana del navegador. Se ve el pulso en directo y "hace X s";
si pasan más de 15 s sin lecturas sale un aviso (y el avatar de Andrea pasa a la grabación cargada o a la demo hasta
que vuelvan). "Vibrar" hace vibrar la pulsera (prueba). Código: `web/js/band/miband.js` (protocolo) y
`web/js/band/andrea.js` (fuente de datos de Andrea).

Mensajes de error y qué hacer:
| Mensaje | Causa probable |
|---|---|
| Este navegador no tiene Web Bluetooth | Firefox, Safari o iPhone: usar Chrome/Edge |
| Solo funciona en https o localhost | Abrir la web por `http://IP` u otro origen no seguro |
| Búsqueda cancelada | Se cerró la ventana de elegir pulsera |
| La pulsera no responde | Zepp Life u otra pestaña/web la tiene conectada: forzar detención de Zepp Life o apagar el Bluetooth del móvil |
| La pulsera ha rechazado la auth key | Clave vieja (la pulsera se volvió a vincular): sacar la nueva con huami-token |
| La pulsera se ha desconectado | Se alejó, se quedó sin batería o la cogió otra app: volver a "Conectar pulsera" |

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

## Relojes para el pulso de Andrea
En la caja "Reloj de Andrea" se elige el modelo y se escribe su clave (se guarda solo en el navegador, una por modelo):
- **Xiaomi Mi Band 4** — auth key de 32 hex (protocolo Huami, `band/miband.js`).
- **Samsung Galaxy Watch9 / Ultra 2**, **Apple Watch Series 12 / Ultra 4**, **Google Pixel Watch 5**, **Garmin** y
  cualquier **pulsómetro Bluetooth estándar** — servicio Heart Rate 0x180D (`band/hrble.js`). Aquí la "clave" es el
  nombre con el que se anuncia el reloj (filtra la lista de Chrome; vacío = todos los pulsómetros). Apple, Samsung y
  Google no emiten el pulso de serie: hace falta una app en el reloj que lo difunda (HeartCast o BlueHeart en Apple
  Watch; "Heart for Bluetooth" o similar en Wear OS). Garmin: *Transmitir frecuencia cardiaca*.
La lista está en `web/js/band/watches.js`.

## Andrea ayuda a Lucía
Cuando Lucía se desmaya, Andrea camina hacia ella, se arrodilla, y a los ~3,5 s la tumba boca arriba y le sujeta las
piernas en alto (lo que el reloj pide a los testigos). Cuando Lucía se sienta o se levanta, Andrea vuelve a su sitio.
Casilla "Andrea ayuda a Lucía si se desmaya" en Contramedidas para desactivarlo. En el modo presentación Andrea se
acerca en la caída y espera a que el reloj dé las instrucciones del nivel 3 para levantarle las piernas
(`web/js/scene/helper.js`).
