# PulseKin · Avisos v2 en mesa basculante

## Qué contar en el Observatorio

«En una prueba retrospectiva con pulso reconstruido y ECG, el algoritmo avisó antes de 30 de 42 episodios. El margen mediano fue de 2 minutos y 31 segundos entre los avisados. El coste fue alto. Registramos 147 avisos falsos en 44,08 horas de control y las 44 personas sin síncope recibieron alguno».

El resultado describe el prototipo en esta cohorte. La señal procede de mesa basculante, el momento del episodio es una estimación y falta una prueba externa en muñeca. La demo de Metro y Twilio conservan el motor v0. Su resultado histórico de 0 sobre 35 sigue siendo independiente.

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

## Protocolo

- De los 105 registros corregidos de Klemenc y Bosnić, los autores etiquetaron 56 positivos. Se excluyeron 7 registros por ruido, 11 positivos sin momento localizable y 1 episodio anterior al comienzo de la puntuación. Quedan 86 participantes y 42 episodios. Se conservaron las mismas 16.980 decisiones de v1, incluso las de pacientes con margen insuficiente. La clasificación sí/no procede de los autores. El instante se estimó con las reglas locales de caída de presión y pulso.
- La señal se resume cada diez segundos. Los filtros usan el pasado, los detectores esperan la confirmación del ciclo y las referencias personales se fijan en reposo y al inicio de la inclinación. Se puntúa desde el segundo 480. Los tiempos transcurridos, la duración final, el identificador, la medicación y la etiqueta del paciente quedan fuera de las variables. Las características de pulso derivan de la onda de presión. C incorpora el tiempo entre ECG y llegada del pulso. D incorpora niveles de presión.
- Se probaron regresión logística regularizada, árboles potenciados, varios horizontes y diferentes reglas de aviso en la misma cohorte. Se conservó una regresión logística con clases balanceadas que aprende a distinguir ventanas de 30 a 120 s antes del episodio de las situadas a más de 300 s. Durante la evaluación se puntúan todas. El AUROC usa ventanas con episodio a 120 s o menos como positivas.
- Cinco particiones estratificadas por persona y tres repeticiones con semillas 0, 1 y 2. Para evaluar el grupo i se ajusta con los otros cuatro. Cada uno de esos cuatro recibe puntuaciones de calibración de un ajuste que también excluye su propio grupo. Se calcula un umbral por objetivo usando solo estos resultados internos. La normalización poblacional se ajusta en cada entrenamiento. La evaluación sigue siendo exploratoria porque el desarrollo de perfiles y criterios se hizo sobre esta cohorte.
- Nivel usa la puntuación logística. Cambio resta su media exponencial personal hasta 30 s atrás, con semivida de 100 s y cambio inicial cero. El tercer criterio promedia nivel y cambio. Se confirma con dos decisiones consecutivas y se requieren 90 s sin actividad para rearmar. La calibración se detiene antes de rebasar el objetivo de falsas/h o el 15 % del tiempo de control activo. Estas condiciones son de entrenamiento y las tasas de prueba pueden variar.
- Una detección exige el inicio de un aviso de 30 a 300 s antes del instante estimado. Cuenta una vez por persona y la mediana usa el primer aviso útil. Los avisos que empiezan a menos de 30 s quedan registrados como tardíos. El tiempo de control suma 44,075 h, con todas las ventanas negativas de personas sin episodio y las anteriores a los últimos cinco minutos en positivos. Los intervalos de Wilson describen la incertidumbre del recuento y no corrigen la selección entre alternativas. No hay validación clínica externa.

[Instrucciones para actualizar los resultados](MUNDO.md#avisos-v2).
