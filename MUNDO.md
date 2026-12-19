# Isla del Pulso · versión de desarrollo

En la rama `pulsekin-world`, desde la carpeta CapstoneProject y con Node instalado, ejecutar `node scripts/serve.mjs 8000`. Abrir [la isla](http://127.0.0.1:8000/). La dirección anterior `mundo.html` redirige a la portada. Los módulos ES y el JSON necesitan un servidor HTTP. Three.js ya está en el proyecto.

La isla abre el ensayo del Metro bajo demanda. El [simulador independiente](http://127.0.0.1:8000/simulador.html) conserva los controles originales, incluida la activación manual de Twilio donde esté configurado. Los enlaces anteriores con `?app` o `?avatares=genericos` llevan al simulador. El servidor local solo sirve archivos estáticos. Estos cambios pertenecen a la rama de desarrollo.

## Ensayar

1. Pulsar **Ensayar 15 min**. El cronómetro indica tiempo transcurrido. Pausar o continuar con el mismo botón, también dentro de las fichas. La cruz de cada ficha vuelve a la parada. La cruz junto al cronómetro en la isla finaliza el ensayo.
2. Elegir destino con las flechas, los números 1 a 6 o el mapa (M). Una persona con reloj PulseKin trota por las calles y el minimapa indica en amarillo el camino restante. **Saltar viaje** lleva a la parada y E abre la ficha directamente. Esc cierra una ficha o recupera el plano de la isla. Con movimiento reducido o lejos de la carretera, el viaje es inmediato.
3. En el Observatorio, pulsar cada perfil en la gráfica o su nombre en la tabla. Comparar los avisos útiles y la antelación a igual horizonte y límite de falsas alarmas. El acceso **Resultados ML** abre directamente [Avisos v2](http://127.0.0.1:8000/?avisos=1). AUROC, curvas y tabla corresponden al estudio anterior con la misma cohorte corregida. El Faro explica por separado las cifras históricas del motor v0 de la demo.
4. Trotar con WASD, espacio para frenar y arrastre para girar la cámara. También hay controles táctiles. La lista del mapa está disponible aunque falle WebGL.
5. Para el cierre, pulsar la luna y viajar al Faro con 6. El sol recupera el día. El cambio de iluminación es opcional. En la ficha, **Cerrar y pasar a preguntas** detiene el cronómetro y abre la panorámica final.

### Guion, tiempos y preguntas

En la isla y en las fichas, **G** abre y cierra la guía. Se puede consultar antes de iniciar el ensayo. El botón del libro la abre durante el recorrido. La guía aparece en la misma pantalla que ve el público.

- **Guion** permite repasar las intervenciones y elegir una ficha. La selección de un capítulo solo muestra las notas. **Abrir** cambia de parada. La propuesta reparte las voces entre Luis y Andrea. Las notas del Laboratorio y del Observatorio toman los recuentos y los AUROC del informe cargado.
- **Av Pág** abre la parada actual o avanza a la siguiente ficha durante un ensayo. **Re Pág** retrocede. Desde la ficha del Faro, **Av Pág** termina el pase. Los selectores y la página del simulador conservan sus propios controles.
- **Tiempos** compara el tiempo por parada con el previsto. Se incluye el viaje en la parada de destino. El botón del libro en las fichas de escritorio muestra el turno y el tiempo restante del tramo. El signo **+** indica tiempo extra. El cronómetro general cambia de color a los 15 y a los 20 minutos. Ningún límite interrumpe el recorrido.
- **Ver tiempos** abre el resumen final. Al pulsar **Nuevo ensayo** se guardan en la pestaña los seis tiempos del pase anterior para compararlos con el siguiente. Para conservar esta comparación, hacer ambos pases en la misma pestaña.
- **Preguntas del jurado** abre siete respuestas con enlaces a las fichas. Para volver desde una ficha, pulsar **G** y **Volver al cierre**. El tiempo de preguntas queda fuera de la exposición.

### Ensayo del Metro

En Cloudflare, la rama `main` sirve la isla en [PulseKin](https://pulsekin-35w.pages.dev/). La rama `simulador` sirve [el simulador con Twilio](https://simulador.pulsekin-35w.pages.dev/) en otra pestaña desde la estación 05. Mantener el alias al actualizar esa rama. Solo ese alias reenvía las solicitudes de alertas al servicio de producción, que verifica el PIN y conserva las credenciales. Para ensayar sin llamadas, usar el botón amarillo.

1. Pulsar **5**, **E** y **Entrar al simulador**. El andén se abre en pausa en la misma pestaña. Tanto esta entrada como **Preparar en otra pestaña** usan llamadas y SMS simulados. El ensayo no lee el PIN ni consulta la API de alertas.
2. Comprobar la fuente de Andrea en **Monitor**. En **Reloj o grabación de Andrea** se puede elegir dispositivo o cargar un CSV. Si se pierden las lecturas durante más de 15 segundos se usa la grabación disponible o la demo, incluso en pausa. **Controles** permite comprobar la ayuda de Andrea y el motor elegido.
3. Pulsar **Modo presentación** para activar el sonido y reproducir el guion. La secuencia de avisos sigue los eventos del simulador. **Pausa** controla el episodio. El cronómetro de la cabecera mide la exposición y se pausa por separado.
4. Guardar cualquier grabación activa y pulsar **Volver a la isla**. Se detienen el audio y el episodio, se solicita la desconexión del reloj y se abre la ficha del Metro. Pulsar **Faro →** para continuar. La vuelta recupera el cronómetro, los filtros del Observatorio y las preferencias de la isla. El estado de regreso se lee una vez, caduca a las tres horas y excluye lecturas y credenciales.

Para dejar Bluetooth preparado desde el principio, usar **Preparar en otra pestaña** y regresar a la pestaña original al terminar. Mantener un solo simulador activo. En este caso el cronómetro permanece en la isla.

### Cámara y escenas

Cada parada tiene un plano de llegada y una escena 3D propia. Al llegar, pulsar **E**, el edificio o el botón amarillo para abrir la ficha. Para enseñar primero el espacio, utilizar **V** o el botón del ojo **3D**. Dentro de la ficha, **Escena 3D** conserva las selecciones actuales.

- Arrastrar o usar las flechas para girar. Usar la rueda o los botones **+** y **−** para ajustar el zoom. **V** o **Esc** vuelve a la ficha. Otro **Esc** vuelve a la calle.
- Desde la isla, **C** o el botón de avance rápido activa los viajes instantáneos hasta que se desactive o se recargue la página. El navegador también respeta el movimiento reducido del sistema. **E** durante el trayecto y **Resultados ML** permiten acceder directamente al contenido.
- El cronómetro continúa mientras se explora. El paso a la siguiente parada siempre es manual. En el Metro, el simulador se carga únicamente al pulsar **Entrar al simulador**.

Los personajes, las señales de los monitores y las esferas son ilustraciones. Los datos del Observatorio siguen en los archivos de resultados. La cámara se configura en `web/js/world/camera.js` y los decorados se construyen en `web/js/world/interiors.js`.

### Guion interactivo

| Minutos | Parada | Acción para la defensa |
|---|---|---|
| 00:00–01:30 | Plaza | Pulsar Lucía, Andrea y PulseKin para presentar el problema y los dos papeles del simulador. |
| 01:30–03:15 | Taller | Girar el reloj, mostrar el sensor y comparar los perfiles A y B. Los seis dispositivos se leen del catálogo del simulador. Los modelos 3D son ilustrativos y la esfera usa un ejemplo fijo. La selección solo afecta al Taller. |
| 03:15–05:45 | Laboratorio | Avanzar con el botón azul desde la cohorte corregida hasta la validación. Los círculos son recuentos agregados. Cada columna de la última matriz representa una partición. |
| 05:45–09:00 | Observatorio | Comparar B y C a 2 min, seleccionar Curvas ROC, alternar a Tabla y ajustar las falsas alarmas. Abrir Método si hay preguntas. |
| 09:00–13:00 | Metro | Explorar los tres niveles, entrar, comprobar la fuente de Andrea y la opción de ayuda. Pulsar Modo presentación. Tras la recuperación, volver a la isla y avanzar al Faro. |
| 13:00–15:00 | Faro | Contrastar los avisos simulados e históricos, explicar las limitaciones y cerrar el ensayo. Abrir la panorámica para preguntas. |

### Movimiento de la isla

La tecla **P** y el menú **?** permiten pausar o reanudar el ambiente sin alterar el ensayo, el viaje guiado ni el trote. Si el dispositivo pide movimiento reducido, la isla empieza en pausa. El ambiente también se detiene al abrir una ficha o al ocultar la pestaña.

Los peatones y el tráfico son decorativos. Los coches cambian su posición lateral al pasar junto a la persona que trota. El movimiento manual no simula choques con ellos. El latido de la fuente y el reloj del Taller son animaciones independientes de las señales de los participantes.

Para comprobar el portátil de clase, abrir [la medición local](http://127.0.0.1:8000/?rendimiento) y pulsar **4** y después **6**, esperando a llegar en cada viaje. El indicador recoge fotogramas por segundo, llamadas de dibujo por fotograma y actualizaciones del mapa de sombras durante el último trayecto. Volver a la portada normal para presentar.

Ejecutar `node --test scripts/world.test.mjs scripts/metro.test.mjs scripts/defense.test.mjs` para comprobar los 30 trayectos, el tráfico, la pausa, el cronometraje, la iluminación, las curvas, la actualización del guion y el regreso desde el Metro. El comando `node scripts/sim_check.mjs metro_calor --ml` permite revisar la secuencia de niveles con el motor de la demo.

## Enseñar el efecto de las falsas alarmas

1. Abrir **Resultados ML** y mantener B a 2 minutos. Cambiar entre **1**, **2** y **4** falsas alarmas por hora. La columna de barras compara qué porcentaje de episodios recibió un aviso con cada límite. El recuadro inferior distingue el máximo elegido de la frecuencia observada.
2. Abrir **Curvas ROC** y repetir el cambio. El punto amarillo muestra la sensibilidad y la tasa de falsos positivos por ventana al aplicar el umbral del informe. La lupa amplía el tramo del eje horizontal que contiene los umbrales de los cuatro perfiles. **Ver todo** recupera la escala completa. El AUROC resume todos los umbrales de ese modelo y se mantiene fijo. Cambiar de perfil o de horizonte para comparar modelos.
3. Abrir **Tabla** para consultar todos los perfiles. Las falsas alarmas por hora cuentan inicios de alarma tras dos ventanas seguidas por encima del umbral. El eje horizontal de la curva usa la fracción de ventanas negativas clasificadas como positivas. El porcentaje de episodios avisados utiliza una ventana de 30 a 300 s antes del episodio.

## Material interactivo para la defensa

Estos accesos directos funcionan también en el dominio desplegado. Ninguno inicia una llamada.

- [Plaza · Cine](http://127.0.0.1:8000/?cine=1). Elegir Sin PulseKin (19 s) o Con PulseKin (25 s) y pulsar Reproducir. Ambos cortos realistas incluyen narración inicial, diálogos y subtítulos en español. Los vídeos y sus pistas están en web/video. Cada parada tiene una introducción hablada que se reproduce al abrirla por primera vez durante la visita y se interrumpe al iniciar el vídeo.
- [Laboratorio · Explorar el código](http://127.0.0.1:8000/?codigo=1). Cambiar de escenario en 3:55. Los valores proceden de una ejecución local del motor v0 con semilla 7. Las tres tarjetas muestran fragmentos del ejemplo y del modelo. El ensayo no usa el reloj ni envía alertas.
- [Observatorio · Dispersión](http://127.0.0.1:8000/?dispersion=1). B1, B2 y B5 son el perfil B a uno, dos y cinco minutos. Cambiar de horizonte conserva la posición de cada zona. Filtrar y seleccionar puntos con el ratón, un toque o las flechas. Los recuentos son de ventanas y una persona puede aportar muchas.
- [Metro · Tiempos](http://127.0.0.1:8000/?tiempos=1). Las pestañas relacionan el comportamiento de `levels.js` con los estudios enlazados. Las ventanas se comprueban cada 5 s. Los intervalos son decisiones de diseño pendientes de validación. La caída sigue una vía independiente.

Al cambiar la muestra, actualizar primero el informe y la caché privada de watch_v1 en el mismo experimento. Después de exportar resultados.json, ejecutar desde CapstoneProject:

```powershell
.venv\Scripts\python.exe -B scripts/export_scatter.py
node --test scripts/*.test.mjs
```

El exportador requiere NumPy, pandas y scikit-learn. Solo se debe leer una caché pickle propia y de confianza. Comprueba el informe, la secuencia de ventanas y las etiquetas. Calcula t-SNE sin usar etiquetas, con imputación por mediana, estandarización, perplejidad 30, inicio PCA y semilla 17. El otro gráfico usa pares completos de pulso y amplitud relativos al reposo. Se exportan coordenadas de cuadrícula y recuentos por horizonte a `web/data/dispersion.json`. La interfaz descarta un archivo cuya huella de informe no coincide. La proyección es exploratoria y no se utiliza para entrenar ni evaluar modelos.

## Cambiar las cifras de la defensa

La aplicación lee los agregados de `web/data/resultados.json` y las curvas opcionales de `web/data/roc.json`. El navegador funciona sin el dataset. Para regenerar los resultados hacen falta los archivos locales de la misma versión del experimento.

- `ml_v2/reports/watch_v1.json` y `ml_v2/data/processed/tilt/_labels.csv` para el estudio corregido.
- `web/js/model_v0.json` para la ficha histórica del simulador.

Desde CapstoneProject:

```powershell
python scripts/export_world.py
python scripts/export_world.py --comprobar
git diff -- web/data/resultados.json
```

El exportador usa la biblioteca estándar de Python. Comprueba los perfiles, intervalos y recuentos antes de sustituir la copia. Recargar el navegador para leer los datos. Si cambia el protocolo de etiquetado, la frecuencia de ventanas o el motor v0, revisar expresamente el exportador y los textos. Este primer paso conserva el entrenamiento y los umbrales.

### Regenerar las curvas ROC

Cuando cambia el informe, el Observatorio mantiene los intervalos y la tabla y oculta las curvas desactualizadas. Para recuperarlas, usar la caché de características generada localmente por la misma ejecución de `ml_v2/watch_experiment.py`. Utilizar únicamente archivos pickle propios y de confianza. Si se cambian los hiperparámetros, variables o particiones del experimento, actualizar también el cálculo en `scripts/export_roc.py`.

```powershell
.venv\Scripts\python.exe scripts/export_roc.py
node --test scripts/world.test.mjs
```

El exportador tarda varios minutos. Repite el ajuste de los clasificadores por partición con las mismas semillas. Comprueba la muestra, los doce AUROC y las cifras de avisos del informe para los 36 umbrales. El archivo `roc.json` incluye 201 sensibilidades agregadas por curva, el AUROC y los tres puntos de cada perfil y horizonte, además de la referencia al informe. Cada punto contiene el umbral y las tasas de falsos y verdaderos positivos calculadas sobre todas las ventanas. Si las curvas faltan o están desactualizadas, se mantienen los resultados de la tabla y las barras. Este proceso conserva intacto el motor del simulador.

Mantener privados los datos individuales, cachés, claves y registros de ejecución. Comprobar el listado de archivos preparados antes de hacer commit. La rama de desarrollo no necesita publicar cambios en main.

## Comparar filtros de avisos

En [Observatorio → Filtros](http://127.0.0.1:8000/?filtros=1) se compara el mismo perfil C con tres criterios de aviso. Seleccionar el objetivo 4 y alternar entre **Original** y **Media de 10 repartos**. Cambiar al objetivo 3 para ver el coste de acercarse a dos alarmas falsas por hora. La tasa observada está en la última columna. [Resultados y límites de la comparación](AVISOS.md#filtros-de-confirmación).

Tras actualizar Avisos v2 con las instrucciones de abajo, ejecutar desde la raíz del repositorio

```powershell
.venv\Scripts\python.exe -B scripts/export_confirmation.py
.venv\Scripts\python.exe -B -m unittest discover -s scripts -p 'test_tilt*.py'
node --test scripts/*.test.mjs
```

El exportador recalcula las referencias de C y comprueba la coincidencia con Avisos v2 antes de escribir `web/data/confirmacion.json`. La interfaz comprueba la huella de `avisos.json` y los recuentos. Si cambia un informe, descarta la comparación obsoleta. El cálculo usa el mismo ZIP y acepta `--archive`. La caché privada de predicciones está en `ml_v2/data/research/confirmation/`. Usar `--refresh` para repetir todo el entrenamiento. Si cambian las señales de origen, regenerar antes los resúmenes de diez segundos.

## Avisos v2

En **Resultados ML → Avisos v2**, elegir criterio, objetivo y perfil. Las barras muestran episodios con aviso nuevo y la columna «Falsas/h» muestra la tasa observada. El objetivo sirve para calibrar cada modelo. El AUROC del criterio elegido figura en el desplegable del método. Conservar «Mesa basculante» y la tasa observada en cualquier diapositiva. El simulador y las llamadas siguen usando su lógica original.

Para repetir el experimento desde la raíz del repositorio se necesita el ZIP corregido, el CSV privado de etiquetas actualizado y la misma referencia de watch_v1 que alimenta resultados.json. Se usan NumPy, pandas, SciPy, scikit-learn y joblib. Las etiquetas contienen id, syncope_excel, positive, calidad_ok y t_syncope. Si cambia la cohorte, regenerar primero las etiquetas y el informe de referencia y ejecutar el exportador anterior. Para otro ZIP, pasar la misma ruta con `--archive` a los dos scripts.

```powershell
.venv\Scripts\python.exe -B scripts/tilt_signals.py
.venv\Scripts\python.exe -B scripts/export_alerts.py
.venv\Scripts\python.exe -B -m unittest discover -s scripts -p test_tilt_alarm.py
node --test scripts/*.test.mjs
```

El primer script procesa presión y ECG a 200 Hz, guarda resúmenes de diez segundos en la carpeta privada `ml_v2/data/research/` y vincula la caché al ZIP y al código mediante SHA-256. El segundo comprueba la referencia y los recuentos, reentrena y sustituye de forma atómica `web/data/avisos.json`. Este es el único archivo de resultados nuevo que necesita la web. Si no concuerda con la referencia, la pestaña indica que faltan datos. [Método, resultados y límites de la primera ejecución](AVISOS.md).
