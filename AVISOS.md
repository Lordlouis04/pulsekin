# PulseKin · Avisos v2 en mesa basculante

## Qué contar en el Observatorio

«En una prueba retrospectiva con pulso reconstruido y ECG, el algoritmo avisó antes de 30 de 42 episodios. El margen mediano fue de 2 minutos y 31 segundos entre los avisados. El coste fue alto. Registramos 147 avisos falsos en 44,08 horas de control y las 44 personas sin síncope recibieron alguno».

El resultado describe el prototipo en esta cohorte. La señal procede de mesa basculante, el momento del episodio es una estimación y falta una prueba externa en muñeca. La demo de Metro y Twilio usa v2 con doble comprobación y señales sintéticas. El resultado histórico de 0 sobre 35 corresponde al motor v0 anterior.

## Resultados de la primera ejecución

| Señales y criterio | Objetivo por hora | Episodios avisados | IC 95 % | Falsas/h observadas | Negativos con algún aviso | Mediana de margen |
|---|---:|---:|---:|---:|---:|---:|
| B · Pulso y forma, nivel y cambio | 2 | 21/42 · 50,0 % | 35,5–64,5 % | 1,70 | 31/44 | 151 s |
| B · Pulso y forma, cambio | 4 | 26/42 · 61,9 % | 46,8–75,0 % | 3,38 | 43/44 | 155,5 s |
| C · Añade ECG, nivel | 2 | 21/42 · 50,0 % | 35,5–64,5 % | 1,84 | 32/44 | 151 s |
| C · Añade ECG, cambio | 4 | 30/42 · 71,4 % | 56,4–82,8 % | 3,34 | 44/44 | 151 s |
| D · Añade presión continua, nivel | 4 | 31/42 · 73,8 % | 58,9–84,7 % | 3,83 | 39/44 | 139 s |

Los 36 ajustes de perfil, criterio y objetivo figuran en [los agregados](web/data/avisos.json). Para C con cambio y objetivo 4, 24 de los 42 episodios tuvieron aviso de al menos un minuto. Por repetición se avisaron 28, 29 y 31 casos. La media de las puntuaciones y umbrales de las tres repeticiones dio 30. El AUROC de esa puntuación por ventana a 120 s fue 0,655. Con el nivel de riesgo de C el AUROC fue 0,758. La capacidad de ordenar ventanas y la cobertura de episodios miden cosas distintas.

El anterior 40,5 % corresponde a B a 120 s con 2 falsas/h (17/42). En la ejecución nueva, B con nivel y cambio avisó 21/42 a 1,70 falsas/h. El 66,7 % anterior corresponde a D con aproximadamente 4 falsas/h (28/42). Estas comparaciones son descriptivas. Han cambiado tanto el modelo como la calibración y la forma de agrupar avisos. En v1 podía contar una alarma iniciada antes que siguiese activa. V2 exige un inicio nuevo. La localización del episodio se basa en presión y pulso, lo que favorece especialmente al perfil D.

## Por qué aparecen un 50 % y un 71,4 %

Son dos modelos distintos sobre los mismos 86 participantes, 42 episodios y 16.980 ventanas, ambos con el perfil C.

| | Estudio inicial | Modelo final v2 |
|---|---|---|
| Objetivo | Comparar sensores | Avisar a tiempo |
| Modelo | Gradient Boosting, 28 características | Regresión logística, 155 características, cambio personal y doble comprobación |
| Umbral | Elegido sobre las predicciones evaluadas | Elegido con los pacientes de entrenamiento |
| Avisados | 21/42 (50 %) | 30/42 (71,4 %) |
| Falsas alarmas | 175 (3,97/h) | 108 (2,45/h) |
| Antelación mediana | 179 s | 146 s |

La forma de contar no explica la diferencia. Con la regla de v2, que exige un aviso nuevo, el estudio inicial sigue en 21/42. Han cambiado varias cosas a la vez y no se puede atribuir la mejora a una sola. Presentar el 71,4 % junto a la media del 63,6 % en diez repartos adicionales.

## Protocolo

- De los 105 registros corregidos de Klemenc y Bosnić, los autores etiquetaron 56 positivos. Se excluyeron 7 registros por ruido, 11 positivos sin momento localizable y 1 episodio anterior al comienzo de la puntuación. Quedan 86 participantes y 42 episodios. Se conservaron las mismas 16.980 decisiones de v1, incluso las de pacientes con margen insuficiente. La clasificación sí/no procede de los autores. El instante se estimó con las reglas locales de caída de presión y pulso.
- La señal se resume cada diez segundos. Los filtros usan el pasado, los detectores esperan la confirmación del ciclo y las referencias personales se fijan en reposo y al inicio de la inclinación. Se puntúa desde el segundo 480. Los tiempos transcurridos, la duración final, el identificador, la medicación y la etiqueta del paciente quedan fuera de las variables. Las características de pulso derivan de la onda de presión. C incorpora el tiempo entre ECG y llegada del pulso. D incorpora niveles de presión.
- Se probaron regresión logística regularizada, árboles potenciados, varios horizontes y diferentes reglas de aviso en la misma cohorte. Se conservó una regresión logística con clases balanceadas que aprende a distinguir ventanas de 30 a 120 s antes del episodio de las situadas a más de 300 s. Durante la evaluación se puntúan todas. El AUROC usa ventanas con episodio a 120 s o menos como positivas.
- Cinco particiones estratificadas por persona y tres repeticiones con semillas 0, 1 y 2. Para evaluar el grupo i se ajusta con los otros cuatro. Cada uno de esos cuatro recibe puntuaciones de calibración de un ajuste que también excluye su propio grupo. Se calcula un umbral por objetivo usando solo estos resultados internos. La normalización poblacional se ajusta en cada entrenamiento. La evaluación sigue siendo exploratoria porque el desarrollo de perfiles y criterios se hizo sobre esta cohorte.
- Nivel usa la puntuación logística. Cambio resta su media exponencial personal hasta 30 s atrás, con semivida de 100 s y cambio inicial cero. El tercer criterio promedia nivel y cambio. Se confirma con dos decisiones consecutivas y se requieren 90 s sin actividad para rearmar. La calibración se detiene antes de rebasar el objetivo de falsas/h o el 15 % del tiempo de control activo. Estas condiciones son de entrenamiento y las tasas de prueba pueden variar.
- Una detección exige el inicio de un aviso de 30 a 300 s antes del instante estimado. Cuenta una vez por persona y la mediana usa el primer aviso útil. Los avisos que empiezan a menos de 30 s quedan registrados como tardíos. El tiempo de control suma 44,075 h, con todas las ventanas negativas de personas sin episodio y las anteriores a los últimos cinco minutos en positivos. Los intervalos de Wilson describen la incertidumbre del recuento y no corrigen la selección entre alternativas. No hay validación clínica externa.

[Instrucciones para actualizar los resultados](MUNDO.md#avisos-v2).

## Filtros de confirmación

### Qué podemos decir en la exposición

«Con pulso reconstruido y ECG, la doble comprobación eliminó 39 de 147 falsas alarmas y mantuvo los mismos 30 de 42 episodios avisados en la evaluación original. Al repetir la evaluación con otros grupos de pacientes de la misma cohorte, las falsas alarmas bajaron un 24,4 % de media y la cobertura pasó del 65,5 % al 63,6 %. El principal límite sigue siendo que casi todos los participantes sin síncope reciben algún aviso».

### Resultados del perfil C

Los tres criterios comparten la puntuación «Cambio personal», el objetivo de calibración 4, los tiempos de evaluación y las 44,075 horas de control. Cada episodio requiere un inicio nuevo de alarma entre 30 y 300 s antes del momento estimado. El tiempo de rearme sigue siendo de 90 s.

| Criterio | Episodios avisados | Con ≥60 s | Margen mediano | Falsas | Falsas/h | Personas sin síncope con avisos |
|---|---:|---:|---:|---:|---:|---:|
| V2 | 30/42 | 24 | 151 s | 147 | 3,34 | 44/44 |
| Subida sostenida | 30/42 | 23 | 146 s | 116 | 2,63 | 44/44 |
| Doble comprobación | 30/42 | 22 | 146 s | 108 | 2,45 | 42/44 |

En la comparación individual, la doble comprobación conserva los 30 aciertos originales y evita todas las falsas alarmas de dos participantes sin síncope. De las 108 falsas, 71 corresponden a participantes sin síncope y 37 a momentos demasiado tempranos en participantes con síncope. La disminución es de 0,88 falsas/h, calculada antes de redondear las tasas. El intervalo descriptivo del 95 % va de 0,58 a 1,22 falsas/h menos. Se remuestrearon 5.000 veces los mismos participantes por pares, estratificando por desenlace y manteniendo fijas las predicciones. El intervalo no incorpora la selección de filtros ni la incertidumbre de reentrenar.

**Control con un umbral más estricto.** Con objetivo 3 en vez de 4, v2 avisa 26 de 42 episodios a 2,40 falsas/h frente a 30 de 42 a 2,45 con la doble comprobación y objetivo 4. Con doble comprobación y objetivo 3 se baja a 1,93 falsas/h a costa de avisar 24 de 42 episodios. La comparación completa se encuentra en [los agregados](web/data/confirmacion.json).

### Estabilidad

Se mantuvieron fijas las reglas y se realizaron diez repeticiones adicionales con semillas 3 a 32 agrupadas de tres en tres. Cada una repite el procedimiento original de cinco grupos por persona y tres semillas. Los 86 participantes son siempre los mismos. Cada fila resume las diez repeticiones adicionales.

| Criterio | Cobertura media | Falsas/h medias | Personas sin síncope con avisos, media |
|---|---:|---:|---:|
| V2 | 65,5 % | 3,31 | 43,9/44 |
| Subida sostenida | 64,8 % | 2,66 | 43,6/44 |
| Doble comprobación | 63,6 % | 2,50 | 41,6/44 |

La doble comprobación reduce las falsas en los diez repartos. En cuatro iguala o supera la cantidad de episodios avisados por v2 y en seis avisa menos. El resultado original del 71,4 % es una observación favorable dentro de una cohorte usada para diseñar las reglas. Para explorar una aplicación que priorice mantener cobertura, interesa comparar también la subida sostenida por sí sola.

**Dependencia del protocolo.** En el reparto original, la doble comprobación avisó 9 de 18 episodios antes del segundo 2.100 de la prueba y 21 de 24 a partir de entonces. El corte corresponde a la fase de provocación nominal del protocolo. Se agrupa por instante estimado del episodio y no se atribuye causalidad a esa fase. Si todos los instantes estimados se adelantaran 30 s, v2 avisaría 24 episodios y la doble comprobación 22. Este análisis desplaza solo la ventana de evaluación sobre decisiones ya calculadas.

### Cómo se calculan los dos filtros

1. La subida sostenida exige que la media exponencial del cambio de riesgo, con semivida de 20 s, alcance el 80 % del umbral ya calibrado por v2. Solo se puede activar en una ventana que cumple la regla de v2. El historial se reinicia por persona.
2. La doble comprobación exige además que una regresión ridge estime una bajada de presión sistólica. La referencia de entrenamiento compara la mediana normalizada de los últimos 30 s con una mediana anterior de 60 s. El objetivo se recorta a ±0,35. El ajuste y el escalado excluyen el grupo evaluado. La inferencia utiliza 14 cambios de pulso y ECG del perfil C, sin acceder a la columna de presión de la persona evaluada. El pulso se reconstruye de la propia onda de presión. La estimación no expresa mmHg.

Se probaron también ventanas de persistencia, filtros de calidad, descriptores de la onda y alternativas de regresión en la cohorte original. Las repeticiones comprueban estabilidad frente al reparto y siguen siendo una validación interna. El AUROC de la puntuación original no cambia al filtrar notificaciones. El simulador y Twilio aplican esta regla a señales sintéticas y no aportan datos a estas cifras.

[Reproducir la comparación](MUNDO.md#comparar-filtros-de-avisos).

## Vistas de v2 en el Observatorio

AUROC v2, Curvas ROC v2, Tabla v2 y Dispersión v2 leen [los agregados](web/data/v2.json), que se regeneran con `python scripts/export_v2_curves.py`. El exportador se detiene si el AUROC no coincide con `avisos.json`.

- El AUROC del nivel de riesgo de v2 con el perfil C es 0,758 (IC 95 %, 0,698–0,817, remuestreando personas), frente al 0,722 del estudio inicial. No se ha comprobado si la diferencia es significativa.
- El 0,655 corresponde a la subida frente al historial personal, que decide el aviso.
- Al contar como previas las ventanas a 1 o 5 min, el AUROC de C es 0,766 y 0,708. v2 es un único modelo y no se reentrena para cada horizonte, a diferencia del estudio inicial. Los avisados no cambian.
- El punto de Curvas ROC v2 es la proporción de ventanas con la regla de aviso activa, antes de la doble comprobación. Queda fuera de la curva porque la regla usa la subida y la curva, el nivel.
- Avisos, AUROC, Curvas ROC y Tabla de v2 muestran solo el perfil C. La subpestaña «Comparar perfiles» añade A, B y D.
- Dispersión v2 incluye también t-SNE y Pulso y onda con el perfil C.
- La vista Riesgo y subida ordena las 16.980 ventanas por riesgo y por subida. En la décima parte más alta de ambos, 132 de 939 ventanas (14,1 %) preceden a un síncope en 2 min o menos y proceden de 24 personas. La media es del 2,8 %.
