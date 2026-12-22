# Sueño y sensación de desmayo

**Pregunta.** ¿Refieren más mareo o sensación de desmayo las personas que duermen menos?

**Datos.** NHANES, agosto de 2021 a agosto de 2023 (CDC, EE. UU.). 5.984 adultos de 20 a 69 años con horas de sueño
entre semana (`SLD012`) y respuesta a la pregunta sobre mareo o sensación de ir a desmayarse en los últimos 12 meses
(`BAQ321D`); 1.178 respondieron que sí. Son datos externos. La muestra de PulseKin no registra el sueño.

| Horas de sueño | Personas | Con sensación de desmayo (IC 95 %) |
|---|---:|---:|
| Menos de 5 | 220 | 30,7 % (26,4–35,3) |
| 5 a 6 | 340 | 26,9 % (21,3–33,3) |
| 6 a 7 | 798 | 21,0 % (18,2–24,1) |
| 7 a 8 | 1.626 | 16,2 % (13,3–19,5) |
| 8 a 9 | 1.772 | 16,7 % (14,7–18,9) |
| 9 a 10 | 784 | 19,5 % (15,6–24,0) |
| 10 o más | 444 | 20,7 % (16,4–25,7) |

**Resultado.** 28,3 % con menos de 6 h (23,9–33,1) frente a 16,8 % con 7 a 9 h (15,4–18,4).

| Menos de 6 h frente a 7–9 h | n | Odds ratio (IC 95 %) |
|---|---:|---:|
| Sin ajustar | 5.984 | 1,95 (1,51–2,50) |
| Ajustado por edad, sexo, origen étnico y renta | 5.031 | 2,02 (1,49–2,74) |
| Además, síntomas depresivos (PHQ sin el ítem de sueño) | 3.626 | 1,59 (1,05–2,41) |

Con los pesos de examen, el último modelo da 1,66 (1,13–2,43). La correlación de Spearman es casi nula en todo el rango
(−0,03) porque la relación no es una línea recta: baja hasta las 7–8 h. Hasta 8 h es −0,08, débil.
Una odds ratio de 2 no significa «el doble de personas».

**Límites.** Es una encuesta en un solo momento: no indica causa ni dirección. Las respuestas son autodeclaradas. La
pregunta mezcla mareo sin giro y sensación de desmayo, y no confirma síncopes. No se ajustó por medicación ni enfermedades.

**Literatura (PubMed).** No encontramos un estudio que midiera directamente horas de sueño y síncope confirmado (búsqueda breve, no
sistemática). Lo más cercano: en 27 pacientes con apnea del sueño y síncope vasovagal recurrente, los episodios bajaron
tras tratar la apnea, sin grupo de control (Puel et al., https://doi.org/10.1016/j.acvd.2025.09.008). Una revisión
relaciona la falta de sueño con alteraciones del sistema nervioso autónomo (Greenlund y Carter,
https://doi.org/10.1152/ajpheart.00590.2021).

**Reproducir.** Descargar `DEMO_L`, `BAQ_L`, `SLQ_L` y `DPQ_L` (.xpt) de NHANES 2021–2023 en `datos/`; ejecutar `analisis.py` y `grafica.py`.
Fuente: https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/BAQ_L.htm y `SLQ_L.htm`.
