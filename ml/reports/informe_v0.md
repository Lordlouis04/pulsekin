# Modelo v0 · resultados (generado por ml/train_v0.py el 2026-12-07)

Datos: 803769 ventanas de 5 s · 772 desmayos simulados · 35 síncopes reales en
114 tilt tests · 218 h de personas sanas reales (PPG-DaLiA + Holter).
Validación cruzada agrupada por persona (5 particiones). Restricción: ≤ 0.1 avisos falsos/h y ≤ 0.02
llamadas falsas/h en las horas sanas reales.

| modelo | t1 / t2 | falsas/h N1 / N2 (sanos) | ídem supuesto "de pie quieta" | avisados sim N1 / N2 | avisados tilt N1 / N2 | antelación tilt (mediana) | N1/h tilt sin síncope |
|---|---|---|---|---|---|---|---|
| reglas v0 (0.35/0.7 a mano) | 0.35 / 0.7 | 0.005 / 0.000 | 9.45 / 4.29 | 58% / 60% | 57% / 46% | 172 / 135 s | 6.11 |
| reglas v0 | 0.35 / 0.4 | 0.005 / 0.005 | 8.94 / 5.39 | 59% / 66% | 57% / 51% | 172 / 162 s | 5.86 |
| regresión logística | 0.65 / 0.95 | 0.096 / 0.037 | 0.08 / 0.03 | 12% / 3% | 0% / 0% | – / – s | 0.26 |
| gradient boosting | 0.3 / 0.15 | 0.069 / 0.018 | 0.07 / 0.04 | 94% / 92% | 0% / 0% | – / – s | 0.43 |

AUROC (≤180 s): reglas 0.748 · logística 0.935 · boosting 0.978
(solo tilt real: 0.635 · 0.644 · 0.650).

**Elegido: gradient boosting, t1 = 0.3, t2 = 0.15** (exportado a web/js/model_v0.json).

Detector de caídas (nivel 3) en BITS-2 (reloj real, 328 caídas / 656 actividades): pico > 1,5 g y quieto (<0,1 g) después
→ sensibilidad 77%, especificidad 92%. Mejores combinaciones:

- pico > 1.5 g, quieto < 0.2 g → sens 80%, espec 89%
- pico > 1.5 g, quieto < 0.1 g → sens 77%, espec 92%
- pico > 2.0 g, quieto < 0.2 g → sens 76%, espec 93%
- pico > 2.0 g, quieto < 0.1 g → sens 73%, espec 95%
- pico > 1.5 g, quieto < 0.05 g → sens 74%, espec 94%

## Síncopes reales (tilt): lo que la muñeca puede y no puede ver

Mediana de p en ventanas ≤180 s antes del síncope vs. resto del tilt: reglas 0.11 vs 0.00 ·
logística 0.03 vs 0.02 · boosting 0.02 vs 0.01 (AUROC ≈ 0,64 en los tres).
Con solo pulso y movimiento de muñeca, el síncope real en mesa basculante apenas se distingue de un tilt sin síncope: la
tensión cae ANTES que el pulso y la pulsera no mide tensión. Las reglas "avisan" muchos síncopes reales solo porque avisan
casi siempre que alguien está quieto de pie:

| modelo | t1 | síncopes tilt avisados ≥30 s antes | antelación mediana | avisos/h tilt sin síncope | avisos/h sanos | avisos/h de pie (día) |
|---|---|---|---|---|---|---|
| reglas | 0.05 | 80% | 295 s | 10.04 | 6.05 | 8.09 |
| reglas | 0.1 | 69% | 188 s | 9.54 | 6.35 | 8.49 |
| reglas | 0.2 | 57% | 225 s | 8.03 | 6.49 | 9.74 |
| reglas | 0.35 | 57% | 172 s | 6.18 | 0.00 | 9.53 |
| boosting | 0.05 | 37% | 420 s | 3.70 | 0.53 | 6.04 |
| boosting | 0.1 | 17% | 112 s | 2.08 | 0.31 | 2.16 |
| boosting | 0.2 | 3% | 55 s | 0.82 | 0.15 | 0.40 |
| boosting | 0.3 | 0% | – | 0.31 | 0.06 | 0.03 |

Conclusión: el modelo elegido prioriza no molestar a gente sana (≤0.1 avisos/h medidos en datos reales) y funciona
con el patrón fisiológico que modela el simulador; para avisar síncopes reales con antelación hace falta otra señal
(tensión, PPG de la forma de onda) o datos del propio paciente → siguiente paso: dataset de PPG de muñeca antes de
síncopes reales y calibración personal con la grabación de Andrea.

Notas honestas:
- Las etiquetas del tilt salen de la señal (caída de tensión + pulso), no del médico; son conservadoras.
- El Holter no tiene acelerómetro: "sanos" asume sentada (realista); "de pie quieta" es la cota pesimista.
- En el tilt el paciente está inmóvil e inclinado 45 min con nitroglicerina: avisos en "tilt sin síncope" no son
  necesariamente falsos (muchos tienen presíncope).
- Figuras: roc_pr_v0.png, umbrales_v0.png, tilt_ejemplos.png.
