# Experimento HRV · ¿un reloj con más sensores predice mejor el desmayo?

*8 dic 2026 · scripts `ml/prep_tilt_beats.py` y `ml/hrv_experiment.py` · resultados `hrv_v1_h{60,120,300}.json`*

## Pregunta

PulseKin usa una Mi Band 4, que solo da el **pulso**. Un Galaxy Watch da además los **intervalos latido a latido (IBI →
HRV)** y la **forma de onda del PPG** (de la que sale la amplitud de cada pulso, que baja cuando baja la tensión).
¿Mejora eso la predicción de un síncope real?

## Datos y método

- **Tilt test de Nova Gorica**: 111 personas con registro válido, **34 con síncope real**, 200 Hz.
- Latidos sacados de la **onda de presión arterial**, la señal más parecida a un PPG. Su intervalo coincide con el RR del
  ECG con una mediana de **5 ms** de diferencia, así que la HRV es fiable.
- **Ventanas cada 10 s** mientras la persona está inclinada (25 308 en total). Se pregunta: «¿habrá síncope en los
  próximos 60 / 120 / 300 s?».
- **Cuatro conjuntos de señales**; los modelos y la validación son los mismos para todos:
  - **A · pulso (Mi Band)**, 9 variables: nivel, tendencias, variación y cambio frente a la línea base tumbado.
  - **B · + HRV (IBI)**, 19 variables: A + RMSSD, SDNN, pNN50, SD1/SD2 y LF/HF, absolutos y relativos a la base.
  - **C · + amplitud del pulso (PPG)**, 22 variables: B + amplitud relativa a la base, su caída en 5 min y su pendiente.
  - **D · + sistólica**, 23 variables: solo como **referencia**. Un reloj no la mide de forma continua, y las etiquetas se
    calcularon a partir de ella.
- **Validación**:
  - Validación cruzada **agrupada por persona**: 5 particiones × 5 repeticiones, nunca se evalúa a alguien que estuvo
    en el entrenamiento.
  - Modelos: regresión logística y gradient boosting.
  - IC 95 % por bootstrap de personas.

## Resultados (AUROC por ventana, mejor modelo = gradient boosting)

| Antelación | A pulso | B + HRV | C + amplitud PPG | D + sistólica (ref.) |
|---|---|---|---|---|
| 5 min | 0,61 (0,55–0,68) | 0,59 (0,53–0,66) | **0,66** (0,58–0,72) | 0,66 (0,58–0,73) |
| 2 min | 0,58 (0,51–0,65) | 0,57 (0,49–0,64) | **0,64** (0,56–0,71) | 0,66 (0,58–0,74) |
| 1 min | 0,63 (0,54–0,71) | 0,65 (0,57–0,73) | **0,69** (0,60–0,78) | 0,70 (0,60–0,78) |

Figuras:
- `hrv_roc_v1_h60.png`, `hrv_roc_v1_h120.png` y `hrv_roc_v1_h300.png`: ROC y barras con IC.
- `hrv_ejemplo_v1_h60.png`: un paciente.

**Por paciente** (como el estudio de Samsung: ¿salta la alarma en los 5 min previos sin haber saltado antes?):
- Ningún conjunto llega al 90 % de sensibilidad con una especificidad útil.
- Si se pide poca falsa alarma (95 % de especificidad), solo se aciertan el **3–15 %** de los síncopes.

## Lo que se ve

1. **La HRV sola no aporta.** B ≈ A en los tres horizontes. Tampoco ayuda tener los intervalos latido a latido
   perfectos (5 ms de error).
2. **La amplitud del pulso sí aporta algo** (+0,05 de AUROC) y rinde casi igual que tener la sistólica. Es lo que de
   verdad añade el PPG de un reloj frente a una pulsera: una «tensión relativa» sin manguito.
   - En los 2 min previos al síncope, la amplitud está al **70 %** de su base, frente al 80 % en quien no se desmaya.
   - La sistólica está al 81 %, frente al 92 %.
3. **La señal es más clara cuanto más cerca del desmayo** (1 min > 5 min). En la mayoría de personas la caída es
   brusca: no se anuncia con 5 minutos.
4. **La dificultad está en las diferencias entre personas**, no en el sensor. Incluso con la sistólica, AUROC ≈ 0,70.
   - Algunas personas sin síncope tienen valores parecidos a otras justo antes de desmayarse.
   - Hace falta conocer a cada persona: línea base y ajuste personal, que es justo lo que hace un reloj que se lleva a
     diario.
5. **Ejemplo** (`hrv_ejemplo_v1_h60.png`):
   - Con solo pulso (A), el modelo da falsas alarmas a lo largo de toda la prueba.
   - Con la amplitud (C), se queda tranquilo y solo sube en el último minuto.
   - Es decir, **menos falsas alarmas**, aunque no más antelación.

## Conclusión para la presentación

- **No** podemos decir «con un Galaxy Watch se resuelve». Los datos reales no lo apoyan.
- **Sí** podemos decir, con datos:
  - «El pulso solo no basta (AUROC 0,61). La amplitud del PPG de un reloj como el Galaxy Watch lo acerca a lo que se
    consigue midiendo la tensión (0,66–0,69 frente a 0,66–0,70) y reduce las falsas alarmas. La HRV por sí sola no
    añade nada.»
  - «Ningún sensor de muñeca avisa con fiabilidad 5 min antes con un modelo genérico. El aviso útil llega en el último
    1–2 min.» Por eso PulseKin está diseñado para **reaccionar rápido** (sentarse, avisar a la familia, a quien esté
    cerca), no para prometer una predicción con mucha antelación.
- El estudio de Samsung (sensibilidad 90 %, especificidad 64 %) usó otra población y otro protocolo. Con este conjunto
  público no lo reproducimos, y conviene decirlo así.

## Limitaciones

- La amplitud sale de la onda de **presión** arterial, no de un PPG de muñeca real. En un reloj sería más ruidosa por
  movimiento, piel y ajuste, así que esto es un **techo optimista** para el PPG.
- Las etiquetas (momento del síncope) se derivaron de la caída de la sistólica (`label_tilt.py`, v3). El instante
  exacto puede variar unos segundos.
- 34 síncopes es poco: los IC son anchos y las diferencias entre A, B y C rozan la significación.
- Modelo genérico. No se probó adaptación personal (reentrenar con los primeros días de cada usuario), que es la mejora
  más prometedora.
