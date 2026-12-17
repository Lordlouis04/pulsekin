# Isla del Pulso · versión de desarrollo

En la rama `pulsekin-world`, desde la carpeta CapstoneProject y con Node instalado, ejecutar `node scripts/serve.mjs 8000`. Abrir [el mundo local](http://127.0.0.1:8000/mundo.html). Los módulos ES y el JSON necesitan un servidor HTTP. Las dependencias de Three.js ya están en el proyecto.

La raíz y [el simulador](http://127.0.0.1:8000/index.html) siguen disponibles de forma independiente. La parada Metro abre el simulador en otra pestaña del mismo sitio. La sesión de exposición sigue avanzando en la primera pestaña. Volver a ella para el cierre. El servidor local no ejecuta las funciones de Twilio. Ensayar con la modalidad simulada.

## Ensayar

1. Pulsar **Ensayar 15 min**. El cronómetro indica tiempo transcurrido. Pausar o continuar con el mismo botón. La cruz finaliza el ensayo.
2. Cambiar de destino con flechas o números 1 a 6 y abrir la explicación con E. M abre el mapa. Esc cierra una ficha o recupera el plano de la isla. El avance es manual.
3. En el Observatorio, comparar perfiles bajo el mismo horizonte. Probar **Ver tabla** y variar las falsas alarmas. Los datos corresponden a señales reconstruidas a partir del tilt test corregido. El Faro explica por separado las cifras históricas del motor v0 de la demo.
4. Explorar con WASD, espacio para frenar y arrastre para girar la cámara. También hay controles táctiles. La lista del mapa está disponible aunque falle WebGL.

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
