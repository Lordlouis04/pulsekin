# Experimento «reloj del futuro» · ¿cuánto mejora la predicción del síncope con un reloj que mide más?

*10 dic 2026 · `ml/prep_tilt_beats.py` (v2) + `ml/watch_experiment.py` · resultados en `watch_v1.json`, `watch_v1.md` y
`watch_v1.png`. Amplía el experimento HRV (`informe_hrv.md`).*

## Por qué

PulseKin no está atado a la Mi Band 4, que es solo el prototipo barato. El proyecto apunta a relojes como el Galaxy
Watch, que miden:
- la onda del pulso (PPG) latido a latido;
- un ECG;
- una estimación de la tensión sin manguito.

El experimento HRV solo añadía la variabilidad, la amplitud del pulso y la sistólica del momento. Aquí se reconstruye
**todo lo que podría ver cada generación de reloj**.

## Qué se midió

En el tilt test de Nova Gorica hay pulso, ECG y presión continua a 200 Hz. Son 111 personas, **34 con síncope real**.
De cada latido se saca:

| Señal | Cómo | Qué reloj la tiene |
|---|---|---|
| Pulso, intervalos latido a latido, HRV | Picos de la onda (coincide con el ECG: mediana 5 ms) | Mi Band (solo pulso), Galaxy Watch (IBI) |
| **Forma del pulso**: amplitud, tiempo de subida, anchura a media altura, área | Onda de presión, la más parecida al PPG | Cualquier reloj con PPG que guarde la onda |
| **Frecuencia respiratoria** | Modulación del pulso por la respiración (pico en 0,1–0,5 Hz) | Smartwatches actuales |
| **Tiempo de tránsito del pulso (PTT)** | Del pico R del ECG al pie de la onda (mediana 135 ms; válido en el 98 % de los latidos) | Reloj con ECG + PPG. Sube cuando baja la tensión: es la base de la tensión sin manguito |
| **Sistólica, diastólica y media**, latido a latido | Onda de presión | Ningún reloj hoy de forma continua (futuro) |

Todo se expresa **respecto a la línea base de la persona**, sus 5 min tumbada: tendencias, caída frente al máximo
reciente y variación.

Cuatro conjuntos acumulativos:
- **A · Mi Band**
- **B · Smartwatch actual**: A + HRV + forma del pulso + respiración
- **C · ECG + PPG**: B + PTT
- **D · Tensión continua**: C + tensión

Método:
- Gradient boosting.
- Validación cruzada **agrupada por persona** (5 × 3).
- Ventanas cada 10 s desde 3 min tras inclinar.
- Pregunta: «¿habrá síncope en los próximos 1 / 2 / 5 min?».

## Resultados

![AUROC por tipo de reloj](watch_v1.png)

| Reloj | AUROC 1 min | AUROC 2 min | AUROC 5 min |
|---|---|---|---|
| A · Mi Band 4 (pulso) | 0,66 (0,58–0,74) | 0,59 (0,52–0,66) | 0,61 (0,55–0,68) |
| B · Smartwatch actual (PPG + HRV + respiración) | 0,70 (0,61–0,77) | 0,66 (0,59–0,73) | 0,64 (0,57–0,70) |
| C · Reloj con ECG + PPG (PTT) | **0,78** (0,69–0,85) | **0,76** (0,67–0,82) | 0,66 (0,59–0,72) |
| D · Tensión continua sin manguito (ref.) | **0,86** (0,80–0,91) | **0,81** (0,72–0,86) | 0,71 (0,65–0,76) |

**En uso real.** La alarma salta si la probabilidad supera el umbral en 2 ventanas seguidas; un síncope cuenta como
avisado si la alarma salta ≥30 s antes. Las falsas alarmas se cuentan en todo el tilt, fuera de los 5 min previos:

| Reloj | Síncopes avisados con ≤1 / 2 / 4 falsas alarmas por hora | Antelación mediana (≤2 FA/h) |
|---|---|---|
| A · Mi Band 4 | 12 % / 32 % / 41 % | ~1,5–2 min |
| B · Smartwatch actual | 12 % / 26 % / 44 % | ~2,5 min |
| C · ECG + PPG | 24 % / 41 % / 59 % | ~2,5 min |
| D · Tensión continua | 21 % / 53 % / 62 % | ~2 min |

*En cada fila se usa el modelo de 1 o 2 min que mejor funciona: es optimista, pero igual para los cuatro.*

## Conclusiones

1. **Sí: un reloj que mide más predice bastante mejor.** Con 1–2 min de antelación el AUROC pasa de 0,59–0,66 (pulso)
   a **0,76–0,78 con ECG + PPG** y a **0,81–0,86 con tensión continua**. Las diferencias A → C y A → D son claras (los
   intervalos apenas se solapan).
2. **Lo que más aporta es el tiempo de tránsito del pulso**, que necesita ECG + PPG. Esto es justo lo que lleva un
   Galaxy Watch, y es la base de su tensión sin manguito.
   - La HRV sola apenas aporta (experimento anterior).
   - La forma del pulso y la respiración ayudan un poco.
3. **El horizonte importa**: el salto se ve a 1–2 min. A 5 min, incluso con tensión continua, se queda en 0,71. El
   desmayo vasovagal se «decide» en los últimos minutos.
4. **En uso real, con un reloj completo, se avisaría alrededor de la mitad de los síncopes con ~2 min de antelación**,
   tolerando 2 falsas alarmas por hora. Con la Mi Band, alrededor de un tercio. Ojo: esas falsas alarmas se miden
   en el tilt, con la persona inclinada 45 min y con nitroglicerina, el peor caso. En la vida diaria es de esperar
   que sean menos, pero aquí no se ha medido.

**Para la presentación:**

«Con una pulsera barata el modelo apenas distingue (0,59). Con lo que mide un reloj con ECG y PPG como el Galaxy Watch
sube a 0,76, y con tensión continua sin manguito a 0,81–0,86. El sensor es el cuello de botella, no el modelo:
probamos ensambles y no mejoran. PulseKin está diseñado para el reloj que viene.»

## Comparación con la literatura

- **Samsung** (*Eur Heart J – Digital Health*, 2026): 132 pacientes con un Galaxy Watch 6 en tilt; HRV del PPG con
  Extra Trees.
  - AUROC 0,91 (IC 0,77–1,00) con 5 min de antelación.
  - Sensibilidad 90 % con especificidad 64 % (IC 0,40–0,85).
  - Conjunto de prueba de ~27 personas.
  - Su tarea parece más fácil que la nuestra: ventanas de presíncope frente a otras ventanas, no un aviso continuo
    cada 10 s. Con la HRV, nuestra versión más exigente da 0,64.
- **Couceiro et al.** (IEEE JBHI 2016): ECG + PPG con PTT y SVM, en tiempo real. Dicen haber llegado al 100 % de
  sensibilidad y 92 % de especificidad con el ajuste fino; otro trabajo del grupo bajó al 77 % de especificidad.
  Coincide con que el PTT es la señal clave.
- **Algoritmos con pulso + sistólica** (estudio prospectivo en 140 sujetos, Imperial): avisan con ~1–2 min de
  antelación. Coincide con nuestro horizonte útil.
- **Hay relojes que miden la tensión** y ya se han validado en presíncope durante el tilt (JAHA 2022).

## Limitaciones

- La onda viene de la presión arterial en el dedo, no de un PPG de muñeca, y el ECG es de pecho. Un reloj real tendría
  más ruido por movimiento y ajuste, y el ECG de un reloj no es continuo (hay que tocar la corona). Son **techos
  optimistas** de cada nivel.
- En D, las etiquetas salen de la caída de la sistólica, así que es en parte circular: se usa como referencia.
- 34 síncopes: los intervalos son anchos. Las diferencias A vs C/D son sólidas; B vs A o C vs D, no tanto.
- El umbral de cada fila se eligió sobre los mismos datos (optimista para todos por igual).
- Modelo genérico: el siguiente paso es ajustarlo a cada persona.
