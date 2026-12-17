# Isla del Pulso · versión de desarrollo

En la rama `pulsekin-world`, desde la carpeta CapstoneProject y con Node instalado, ejecutar `node scripts/serve.mjs 8000`. Abrir [el mundo local](http://127.0.0.1:8000/mundo.html). Los módulos ES y el JSON necesitan un servidor HTTP. Las dependencias de Three.js ya están en el proyecto.

La raíz y [el simulador](http://127.0.0.1:8000/index.html) siguen disponibles de forma independiente. La parada Metro abre el simulador en otra pestaña del mismo sitio. La sesión de exposición sigue avanzando en la primera pestaña. Volver a ella para el cierre. El servidor local no ejecuta las funciones de Twilio. Ensayar con la modalidad simulada.

## Ensayar

1. Pulsar **Ensayar 15 min**. El cronómetro indica tiempo transcurrido. Pausar o continuar con el mismo botón. La cruz finaliza el ensayo.
2. Elegir destino con las flechas, los números 1 a 6 o el mapa (M). El minibús recorre las calles y el minimapa indica en amarillo el camino restante. **Saltar viaje** lleva a la parada y E abre la ficha directamente. Esc cierra una ficha o recupera el plano de la isla. Con movimiento reducido o lejos de la carretera, el viaje es inmediato.
3. En el Observatorio, pulsar cada perfil en la gráfica o su nombre en la tabla. Comparar los avisos útiles y la antelación a igual horizonte y límite de falsas alarmas. El acceso **Resultados ML** abre la comparativa directamente. Los datos corresponden a señales reconstruidas a partir del tilt test corregido. El Faro explica por separado las cifras históricas del motor v0 de la demo.
4. Explorar con WASD, espacio para frenar y arrastre para girar la cámara. También hay controles táctiles. La lista del mapa está disponible aunque falle WebGL.
5. Para el cierre, pulsar la luna y viajar al Faro con 6. El sol recupera el día. El cambio de iluminación es opcional.

Después de cambiar edificios o carreteras, ejecutar `node --test scripts/world.test.mjs` para comprobar los 30 trayectos, la duración prevista del guion y el cambio de luz.

## Cambiar las cifras de la defensa

La aplicación solo lee `web/data/resultados.json`. Una copia del repositorio con este archivo funciona sin el dataset. Para regenerarlo desde una ejecución revisada se necesitan los archivos locales de la misma versión del experimento:

- `ml_v2/reports/watch_v1.json` y `ml_v2/data/processed/tilt/_labels.csv` para el estudio corregido.
- `web/js/model_v0.json` para la ficha histórica del simulador.

Desde CapstoneProject:

```powershell
python scripts/export_world.py
python scripts/export_world.py --comprobar
git diff -- web/data/resultados.json
```

El exportador usa la biblioteca estándar de Python. Comprueba los perfiles, intervalos y recuentos antes de sustituir la copia. Recargar el navegador para leer los datos. Si cambia el protocolo de etiquetado, la frecuencia de ventanas o el motor v0, revisar expresamente el exportador y los textos. No se vuelve a entrenar ni se cambian umbrales con este proceso.

Mantener privados los datos individuales, cachés, claves y registros de ejecución. Comprobar el listado de archivos preparados antes de hacer commit. La rama de desarrollo no necesita publicar cambios en main.
