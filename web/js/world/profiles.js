// Illustrations of cumulative study inputs. Device pairing is separate.
export const profiles=[
  {id:'A',color:'#8263c2',shape:[1.44,2.88,.67],title:'Pulso',label:'Pulso',
   sensor:'Sensor óptico · frecuencia cardiaca',
   text:'La pulsera más sencilla resume el ritmo del corazón en latidos por minuto. El modelo compara el pulso actual con el reposo y los cambios recientes. No utiliza la forma de cada latido.'},
  {id:'B',color:'#007574',shape:[2.64,2.93,.62],title:'La onda de pulso',label:'+ variabilidad, onda y respiración',
   sensor:'Sensor óptico · onda completa',
   text:'Conserva el pulso de A y aprovecha la señal completa del sensor óptico. Así puede comparar los intervalos entre latidos, la forma de la onda y la respiración estimada. No necesita otro sensor.'},
  {id:'C',color:'#d54536',shape:[2.96,2.96,1.48],title:'Pulso y electrocardiograma',label:'+ ECG y tiempo de llegada',
   sensor:'Óptica y electrodos · ECG',
   text:'Añade a B un electrocardiograma (ECG) sincronizado. Los electrodos registran la actividad eléctrica. El modelo mide cuánto tarda en llegar la onda de pulso desde el pico R del ECG.'},
  {id:'D',color:'#365ca8',shape:[3.02,3.04,.81],title:'Presión continua',label:'+ presión continua · referencia',
   sensor:'Óptica y ECG · presión externa',
   text:'Suma a C un registro externo de presión arterial continua. Es la referencia de laboratorio. La presión también ayudó a localizar el síncope, lo que puede favorecer su resultado.'}
];
